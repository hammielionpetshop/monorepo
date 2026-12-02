import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// F3-5a Pedoman Lapor (spec F3-5 §7) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_f3_5a_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/guides');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'owner' | 'hr' | 'kasir', number>;

describe.skipIf(!ADMIN_URL)('F3-5a: pedoman lapor', () => {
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
          await sql`insert into hris.branches (name, latitude, longitude) values ('Singaparna', -7.35, 108.1)`;
        }
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    process.env.DATABASE_URL = url.toString();
    process.env.AUTH_COOKIE_ENV = 'staging';
    const branch = Number((await sql`select id from hris.branches where name = 'Singaparna'`)[0].id);
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    const person = async (name: string, positionName: string) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch}, ${await position(positionName)}, 'EMPLOYEE', '2026-01-01')`;
      return Number(row.id);
    };
    ids = { owner: await person('Elan', 'Pemilik'), hr: await person('Hana', 'HR'), kasir: await person('Kiki', 'Kasir') };
    svc = await import('@/modules/guides');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  it('isi awal: 24 baris aktif berurutan, label jenis dari daftar pengajuan', async () => {
    const rows = await svc.listReportGuides();
    expect(rows).toHaveLength(24);
    expect(rows[0]).toMatchObject({ requestType: 'identity_change' });
    expect(rows[0].caseLabel).not.toBe('');
    expect(await svc.reportGuideLine('absence')).toContain('surat dokter');
  });

  it('hak: hanya Pemilik/GM yang mengubah; HR dan kasir ditolak', async () => {
    const input = { requestType: null, caseLabel: 'Kunci toko hilang', reportTo: 'Lapor Kepala Toko.' };
    expect(await svc.saveReportGuide(await actorOf(ids.kasir), null, input)).toMatchObject({ ok: false, status: 403 });
    expect(await svc.saveReportGuide(await actorOf(ids.hr), null, input)).toMatchObject({ ok: false, status: 403 });
    expect(await svc.reportGuidesEditScreen(await actorOf(ids.hr))).toBeNull();
    const made = await svc.saveReportGuide(await actorOf(ids.owner), null, input);
    expect(made.ok).toBe(true);
    const rows = await svc.listReportGuides();
    expect(rows.at(-1)).toMatchObject({ caseLabel: 'Kunci toko hilang', requestType: null });
  });

  it('ubah baris tercatat di riwayat', async () => {
    const owner = await actorOf(ids.owner);
    const row = (await svc.listReportGuides()).find((r) => r.requestType === 'advance')!;
    const saved = await svc.saveReportGuide(owner, row.id, { requestType: 'advance', caseLabel: null, reportTo: 'Ajukan dari Kasbon Saya.' });
    expect(saved.ok).toBe(true);
    expect(await svc.reportGuideLine('advance')).toBe('Ajukan dari Kasbon Saya.');
    const screen = await svc.reportGuidesEditScreen(owner);
    const history = screen!.rows.find((r) => r.id === row.id)!.history;
    expect(history.some((h) => h.what.includes('→ "Ajukan dari Kasbon Saya."'))).toBe(true);
  });

  it('nonaktif tidak tampil di isian pengajuan maupun daftar baca', async () => {
    const owner = await actorOf(ids.owner);
    const row = (await svc.listReportGuides()).find((r) => r.requestType === 'overtime_claim')!;
    expect((await svc.setReportGuideActive(owner, row.id, false)).ok).toBe(true);
    expect(await svc.reportGuideLine('overtime_claim')).toBeNull();
    expect((await svc.reportGuideLinesByType()).has('overtime_claim')).toBe(false);
    expect((await svc.listReportGuides()).some((r) => r.id === row.id)).toBe(false);
    expect((await svc.reportGuidesEditScreen(owner))!.rows.find((r) => r.id === row.id)).toMatchObject({ active: false });
  });

  it('dua baris aktif untuk satu jenis ditolak 409 (tambah maupun aktifkan kembali)', async () => {
    const owner = await actorOf(ids.owner);
    expect(await svc.saveReportGuide(owner, null, { requestType: 'absence', caseLabel: null, reportTo: 'Dobel.' }))
      .toMatchObject({ ok: false, status: 409 });
    // overtime_claim nonaktif (tes sebelumnya): baris baru boleh, lalu yang lama tidak bisa diaktifkan lagi.
    const old = (await svc.reportGuidesEditScreen(owner))!.rows.find((r) => r.requestType === 'overtime_claim' && !r.active)!;
    expect((await svc.saveReportGuide(owner, null, { requestType: 'overtime_claim', caseLabel: null, reportTo: 'Baru.' })).ok).toBe(true);
    expect(await svc.setReportGuideActive(owner, old.id, true)).toMatchObject({ ok: false, status: 409 });
    expect(await svc.reportGuideLine('overtime_claim')).toBe('Baru.');
  });

  it('geser urutan: baris pertama turun satu, urutan dinomori ulang', async () => {
    const owner = await actorOf(ids.owner);
    const [first, second] = await svc.listReportGuides();
    expect((await svc.moveReportGuide(owner, first.id, 'down')).ok).toBe(true);
    const [a, b] = await svc.listReportGuides();
    expect([a.id, b.id]).toEqual([second.id, first.id]);
    expect((await svc.moveReportGuide(owner, a.id, 'up')).ok).toBe(true); // sudah di ujung: tidak berubah
    const orders = (await sql`select sort_order from hris.report_guides order by sort_order`).map((r) => Number(r.sort_order));
    expect(orders).toEqual(orders.map((_, i) => i + 1));
  });
});
