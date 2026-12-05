import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';
import { effectiveChoices } from '../rules/salary';

// Gaji 2 jenis tahap 1: isian gaji total + tarif harian sekaligus, pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_weekly_rates_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const REASON = 'Isian awal gaji dua jenis untuk uji';

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('./weekly-rates');
let write: typeof import('./write');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'owner' | 'hr' | 'ani' | 'budi' | 'cici' | 'driver', number>;
let choices: string[];
let pokok = 0;
let jabatan = 0;
const noAnnounce = async () => {};

describe.skipIf(!ADMIN_URL)('Gaji 2 jenis tahap 1: isian gaji & tarif harian', () => {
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
    const folder = new URL('hris-db/src/migrations/', root);
    for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
      await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
    }
    process.env.DATABASE_URL = url.toString();
    const { todayWib } = await import('@/modules/employees');
    choices = effectiveChoices(todayWib());
    const [{ id: pusat }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Toko Pusat', -6.2, 106.8) returning id`;
    const person = async (name: string, position: string) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      const [pos] = await sql`select id from hris.positions where name = ${position}`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${pusat}, ${pos.id}, 'EMPLOYEE', '2026-01-01')`;
      return Number(row.id);
    };
    ids = {
      owner: await person('Elan', 'Pemilik'), hr: await person('Nadia HR', 'HR'), ani: await person('Ani', 'Kasir'),
      budi: await person('Budi', 'Pramuniaga'), cici: await person('Cici', 'Kasir'), driver: await person('Dodi', 'Driver'),
    };
    for (const row of await sql`select id, name from hris.salary_component_types`) {
      if (row.name === 'Gaji Pokok') pokok = Number(row.id);
      if (row.name === 'Tunjangan Jabatan') jabatan = Number(row.id);
    }
    svc = await import('./weekly-rates');
    write = await import('./write');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  const save = async (by: number, rows: { employeeId: number; total: number | null; dailyRate: number | null }[], from = choices[0]) =>
    svc.saveWeeklySetup(await actorOf(by), { effectiveFrom: from, reason: REASON, rows }, noAnnounce);

  it('Pemilik mengisi gaji total + tarif dua orang sekaligus; gaji jadi satu komponen Gaji Pokok', async () => {
    const result = await save(ids.owner, [
      { employeeId: ids.ani, total: 2_000_000, dailyRate: 50_000 },
      { employeeId: ids.budi, total: 2_000_000, dailyRate: 0 },
    ]);
    expect(result.ok).toBe(true);
    const lines = await sql`select l.component_type_id, l.amount from hris.salary_change_lines l join hris.salary_changes c on c.id = l.change_id
      where c.employee_id = ${ids.ani} and c.cancelled_at is null`;
    expect(lines.map((l) => [Number(l.component_type_id), Number(l.amount)])).toEqual([[pokok, 2_000_000]]);
    const screen = await svc.weeklySetupScreen(await actorOf(ids.owner));
    const ani = screen.rows.find((r) => r.id === ids.ani)!;
    expect(ani.byPeriod[choices[0]]).toEqual({ total: 2_000_000, rate: 50_000, multiComponent: false });
    expect(screen.rows.find((r) => r.id === ids.budi)!.byPeriod[choices[0]].rate).toBe(0);
  });

  it('driver (berslip mingguan) tidak tampil di layar', async () => {
    const screen = await svc.weeklySetupScreen(await actorOf(ids.owner));
    expect(screen.rows.some((r) => r.id === ids.driver)).toBe(false);
  });

  it('tarif melebihi gaji harian ditolak dan tidak ada yang tersimpan (semua atau tidak sama sekali)', async () => {
    const result = await save(ids.owner, [
      { employeeId: ids.cici, total: 1_800_000, dailyRate: 40_000 },
      { employeeId: ids.ani, total: null, dailyRate: 76_924 },
    ]);
    expect(result).toMatchObject({ ok: false, status: 400 });
    if (!result.ok) expect(result.error).toMatch(/Ani: Tarif harian paling besar 76\.923/);
    const [{ n }] = await sql`select count(*)::int n from hris.salary_changes where employee_id = ${ids.cici}`;
    expect(n).toBe(0);
  });

  it('ganti tarif di tanggal yang sama: baris lama ditandai diganti', async () => {
    expect((await save(ids.owner, [{ employeeId: ids.ani, total: null, dailyRate: 45_000 }])).ok).toBe(true);
    const rows = await sql`select daily_rate, cancel_reason from hris.weekly_pay_rates where employee_id = ${ids.ani} order by id`;
    expect(rows.map((r) => [Number(r.daily_rate), r.cancel_reason])).toEqual([[50_000, 'Diganti isian baru di tanggal yang sama.'], [45_000, null]]);
  });

  it('gaji berisi beberapa komponen tidak diubah dari layar ini', async () => {
    const actor = await actorOf(ids.owner);
    expect((await write.changeSalary(actor, {
      employeeId: ids.cici, effectiveFrom: choices[0], lines: [{ componentTypeId: pokok, amount: 1_500_000 }, { componentTypeId: jabatan, amount: 300_000 }], reason: REASON,
    }, noAnnounce)).ok).toBe(true);
    const result = await save(ids.owner, [{ employeeId: ids.cici, total: 2_000_000, dailyRate: null }]);
    expect(result).toMatchObject({ ok: false, status: 409 });
    expect((await save(ids.owner, [{ employeeId: ids.cici, total: null, dailyRate: 40_000 }])).ok).toBe(true);
  });

  it('penurunan gaji yang membuat tarif lama kebesaran ditolak; HR tidak boleh mengisi', async () => {
    const lowered = await save(ids.owner, [{ employeeId: ids.ani, total: 1_000_000, dailyRate: null }], choices[1]);
    expect(lowered).toMatchObject({ ok: false, status: 400 });
    if (!lowered.ok) expect(lowered.error).toMatch(/paling besar 38\.461/);
    expect(await save(ids.hr, [{ employeeId: ids.budi, total: null, dailyRate: 40_000 }])).toMatchObject({ ok: false, status: 403 });
  });
});
