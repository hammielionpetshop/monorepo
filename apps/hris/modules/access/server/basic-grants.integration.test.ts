import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';

// Hak dasar jabatan baru (perbaikan Logistik Tahap 2) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_basic_grants_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let owner: Actor;
let access: typeof import('@/modules/access');

describe.skipIf(!ADMIN_URL)('Hak dasar jabatan baru', () => {
  beforeAll(async () => {
    const adminUrl = new URL(ADMIN_URL!);
    adminUrl.pathname = '/postgres';
    admin = postgres(adminUrl.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`create database "${databaseName}"`);
    const url = new URL(ADMIN_URL!);
    url.pathname = `/${databaseName}`;
    sql = postgres(url.toString(), { max: 4, onnotice: () => {} });
    await sql`create schema petshop`;
    await sql`create table petshop.branches (id serial primary key, code varchar(20) not null, name varchar(100) not null, is_active boolean not null default true)`;
    await sql.unsafe(readFileSync(new URL('hris-db/test-stubs/petshop-pos.sql', root), 'utf8'));
    const { drizzle } = requireAuth('drizzle-orm/postgres-js');
    const { migrate } = requireAuth('drizzle-orm/postgres-js/migrator');
    const migrationClient = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await migrate(drizzle(migrationClient), {
      migrationsFolder: fileURLToPath(new URL('auth/src/migrations/', root)), migrationsSchema: 'drizzle', migrationsTable: '__migrations_auth',
    });
    await migrationClient.end();
    for (const folder of [new URL('logistics/src/migrations/', root), new URL('hris-db/src/migrations/', root)]) {
      for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    process.env.DATABASE_URL = url.toString();
    process.env.AUTH_COOKIE_ENV = 'staging';

    const [{ id: branch }] = await sql`insert into hris.branches (name) values ('Gudang') returning id`;
    const [row] = await sql`insert into hris.employees (code, name, joined_on) values (hris.next_employee_code(), 'Elan', '2026-01-01') returning id`;
    const [p] = await sql`select id from hris.positions where name = 'Pemilik'`;
    await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
      values (${row.id}, 'INITIAL', ${branch}, ${p.id}, 'EMPLOYEE', '2026-01-01')`;
    access = await import('@/modules/access');
    owner = await access.loadActor(Number(row.id) + 1000, Number(row.id));
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  it('jabatan baru otomatis diberi 14 hak dasar (termasuk Absen sendiri) dan tercatat; ubah jabatan tidak menambah hak', async () => {
    const [dept] = await sql`select id from hris.departments order by id limit 1`;
    const created = await access.savePosition(owner, { name: 'Helper Uji', departmentId: Number(dept.id), highRights: false, active: true });
    if (!created.ok) throw new Error(created.error);
    const grants = await sql`select action, scope from hris.position_grants where position_id = ${created.data.id}`;
    expect(grants).toHaveLength(14);
    expect(grants).toContainEqual({ action: 'attendance.self.check', scope: 'SELF' });
    expect(await sql`select 1 from hris.audit_events where entity = 'position_grant' and entity_id = ${created.data.id}`).toHaveLength(1);

    await sql`delete from hris.position_grants where position_id = ${created.data.id} and action = 'promo.report'`;
    const updated = await access.savePosition(owner, { id: created.data.id, name: 'Helper Uji 2', departmentId: Number(dept.id), highRights: false, active: true });
    expect(updated).toMatchObject({ ok: true });
    expect(await sql`select 1 from hris.position_grants where position_id = ${created.data.id}`).toHaveLength(13);
  });
});
