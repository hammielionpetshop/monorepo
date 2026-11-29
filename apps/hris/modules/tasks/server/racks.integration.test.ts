import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// F4-2a Rak (spec F4-2 §8) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_f4_2a_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9]);
const photo = (takenAt: Date) => ({ file: new File([JPEG], 'foto.jpg', { type: 'image/jpeg' }), takenAt });

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/tasks');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'hr' | 'head' | 'kasir' | 'other', number>;
let branches: { main: number; other: number };

describe.skipIf(!ADMIN_URL)('F4-2a: rak', () => {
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
        if (folder.pathname.includes('hris-db') && file.startsWith('0031')) {
          await sql`insert into hris.branches (name, latitude, longitude) values ('Singaparna', -7.35, 108.1), ('Toko Lain', -7.36, 108.2)`;
        }
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    process.env.DATABASE_URL = url.toString();
    process.env.AUTH_COOKIE_ENV = 'staging';
    const branchId = async (name: string) => Number((await sql`select id from hris.branches where name = ${name}`)[0].id);
    branches = { main: await branchId('Singaparna'), other: await branchId('Toko Lain') };
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    const person = async (name: string, positionName: string, branch = branches.main) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch}, ${await position(positionName)}, 'EMPLOYEE', '2026-01-01')`;
      await sql`insert into auth.accounts (id) overriding system value values (${Number(row.id) + 1000})`.catch(async () => {
        await sql`insert into auth.accounts (id) values (${Number(row.id) + 1000})`;
      });
      await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${Number(row.id) + 1000}, 'hris', ${row.id})`;
      return Number(row.id);
    };
    ids = { hr: await person('Hana', 'HR'), head: await person('Kepi', 'Kepala Toko'), kasir: await person('Kiki', 'Kasir'), other: await person('Lala', 'Kasir', branches.other) };
    svc = await import('@/modules/tasks');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  let rackId: number;
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const input = (over: Partial<{ picEmployeeId: number | null; schedule: string; perWeek: number | null }> = {}) => ({
    name: 'Rak Makanan Kucing', schedule: 'EVERY_WORKDAY', perWeek: null, picEmployeeId: ids.kasir, effectiveFrom: today(), ...over,
  });

  it('Daftar Rak: HR membuat; kepala toko hanya melihat cabangnya; penanggung jawab harus di cabang rak', async () => {
    expect(await svc.createRack(await actorOf(ids.head), branches.main, input())).toMatchObject({ ok: false, status: 403 });
    expect(await svc.createRack(await actorOf(ids.hr), branches.main, input({ picEmployeeId: ids.other }))).toMatchObject({ ok: false, status: 400 });
    const made = await svc.createRack(await actorOf(ids.hr), branches.main, input());
    expect(made.ok).toBe(true);
    rackId = (made as { data: { id: number } }).data.id;
    expect(await svc.createRack(await actorOf(ids.hr), branches.main, input())).toMatchObject({ ok: false, status: 409 });
    const screen = await svc.racksScreen(await actorOf(ids.head), { branchId: null });
    expect(screen).toMatchObject({ canManage: false, branchId: branches.main });
    expect(screen!.rows.map((r) => r.id)).toEqual([rackId]);
  });

  it('Lapor Rak: hanya penanggung jawab; sebelum → 5 menit → sesudah; laporan kedua hari itu ditolak', async () => {
    const now = new Date();
    expect(await svc.submitRackReport(await actorOf(ids.other), { rackId, step: 'BEFORE', reportId: null, note: null, location: null, photos: [photo(now)] }, now))
      .toMatchObject({ ok: false, status: 403 });
    const kasir = await actorOf(ids.kasir);
    const cards = await svc.myRackCards(kasir, now);
    expect(cards).toHaveLength(1);
    expect(cards[0].canReport).toBe(true);
    const before = await svc.submitRackReport(kasir, { rackId, step: 'BEFORE', reportId: null, note: null, location: null, photos: [photo(now)] }, now);
    expect(before.ok).toBe(true);
    const reportId = (before as { data: { reportId: number } }).data.reportId;
    const soon = new Date(now.getTime() + 60_000);
    expect(await svc.submitRackReport(kasir, { rackId, step: 'AFTER', reportId, note: null, location: null, photos: [photo(soon)] }, soon)).toMatchObject({ ok: false, status: 409 });
    const later = new Date(now.getTime() + 6 * 60_000);
    expect(await svc.submitRackReport(kasir, { rackId, step: 'AFTER', reportId, note: 'Rapi', location: null, photos: [photo(later)] }, later))
      .toMatchObject({ ok: true, data: { done: true } });
    expect(await svc.submitRackReport(kasir, { rackId, step: 'BEFORE', reportId: null, note: null, location: null, photos: [photo(later)] }, later))
      .toMatchObject({ ok: false, status: 409 });
    const quota = await svc.rackQuota(today(), today(), today(), { rackIds: [rackId] });
    expect(quota[0].slots[0]).toMatchObject({ quota: 1, done: 1 });
  });

  it('laporan rak tidak bisa diubah/dihapus di DB; batalkan lalu lapor ulang', async () => {
    const [row] = await sql`select id from hris.rack_reports where rack_id = ${rackId} and status = 'DONE'`;
    await expect(sql`update hris.rack_reports set status = 'WAITING_AFTER' where id = ${row.id}`).rejects.toThrow(/tidak sah/);
    await expect(sql`delete from hris.rack_reports where id = ${row.id}`).rejects.toThrow(/tidak boleh dihapus/);
    await expect(sql`update hris.rack_versions set per_week = 2`).rejects.toThrow();
    expect((await svc.cancelRackReport(await actorOf(ids.other), Number(row.id))).ok).toBe(false);
    expect((await svc.cancelRackReport(await actorOf(ids.kasir), Number(row.id))).ok).toBe(true);
    expect((await svc.myRackCards(await actorOf(ids.kasir)))[0].canReport).toBe(true);
  });

  it('mesin gugur menggugurkan rangkaian rak kemarin, aman diulang', async () => {
    const yesterday = new Date(Date.now() - 86_400_000);
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(yesterday);
    await sql`insert into hris.rack_reports (rack_id, rack_version, branch_id, work_date, reporter_id, status, before_at)
      values (${rackId}, 1, ${branches.main}, ${date}, ${ids.kasir}, 'WAITING_AFTER', ${yesterday})`;
    expect(await svc.runTaskChainFall()).toEqual({ fallen: 0, racksFallen: 1 });
    expect(await svc.runTaskChainFall()).toEqual({ fallen: 0, racksFallen: 0 });
  });

  it('ganti penanggung jawab = versi baru beralasan; tanpa penanggung jawab ditandai', async () => {
    const hr = await actorOf(ids.hr);
    expect(await svc.changeRack(hr, rackId, { ...input({ picEmployeeId: null }), reason: '' })).toMatchObject({ ok: false, status: 400 });
    expect((await svc.changeRack(hr, rackId, { ...input({ picEmployeeId: null }), reason: 'Kiki pindah tugas' })).ok).toBe(true);
    expect(await svc.myRackCards(await actorOf(ids.kasir))).toHaveLength(0);
    expect(await svc.rackNoPicAttention(await actorOf(ids.head))).toMatchObject({ count: 1 });
    const screen = await svc.racksScreen(hr, { branchId: branches.main });
    expect(screen!.rows[0]).toMatchObject({ noPic: true });
    expect(screen!.rows[0].versions.map((v) => v.version)).toEqual([2, 1]);
    expect((await svc.stopRack(hr, rackId, today(), 'Rak dibongkar')).ok).toBe(true);
    expect(await svc.rackNoPicAttention(await actorOf(ids.head))).toBeNull();
  });
});
