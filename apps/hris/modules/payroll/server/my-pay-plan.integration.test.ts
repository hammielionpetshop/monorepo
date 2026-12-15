import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';

// Tampilan Gaji Saya "Opsi A + C" (owner 8 Des 2026) pada DB sintetis: rencana sebulan uang mingguan + gaji bulanan,
// perkiraan minggu mendatang dari jadwal dikurangi libur terpilih, dan slip mingguan sendiri. Jalan bila ROLES_TEST_ADMIN_URL diisi.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_gaji_saya_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
// Rabu 9 Des 2026 12.00 WIB.
const NOW = new Date('2026-12-09T05:00:00Z');
const P = '2026-11-26';

let admin: postgres.Sql;
let sql: postgres.Sql;
let weekly: typeof import('./weekly-pay');
let mine: typeof import('./my-pay');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'gm' | 'ani' | 'budi', number>;

describe.skipIf(!ADMIN_URL)('Tampilan Gaji Saya: rencana sebulan', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    process.env.AUTH_COOKIE_ENV = 'staging';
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
    const [{ id: pusat }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Toko Pusat', -6.2, 106.8) returning id`;
    const [{ id: pokok }] = await sql`select id from hris.salary_component_types order by sort_order limit 1`;
    const person = async (name: string, position: string, bank: string | null = 'BCA') => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number, bank_account_holder)
        values (hris.next_employee_code(), ${name}, '2026-01-01', ${bank}, ${bank ? '1234567890' : null}, ${bank ? name : null}) returning id`;
      const [p] = await sql`select id from hris.positions where name = ${position}`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${pusat}, ${p.id}, 'EMPLOYEE', '2026-01-01')`;
      const [pkg] = await sql`insert into hris.salary_changes (employee_id, effective_from, origin, reason, created_by_account_id)
        values (${row.id}, '2026-01-26', 'DIRECT', 'Gaji awal karyawan uji', 1) returning id`;
      await sql`insert into hris.salary_change_lines (change_id, component_type_id, amount) values (${pkg.id}, ${pokok}, 2600000)`;
      return Number(row.id);
    };
    ids = { gm: await person('Gina', 'GM'), ani: await person('Ani', 'Kasir'), budi: await person('Budi', 'Kasir') };
    // Ani bertarif uang mingguan 30 rb/hari sejak 26 Nov; libur terpilih 16 & 23 Des. Budi tanpa tarif (tampilan lama).
    await sql`insert into hris.weekly_pay_rates (employee_id, effective_from, daily_rate, reason, created_by_account_id)
      values (${ids.ani}, '2026-11-26', 30000, 'Tarif uji', 1)`;
    for (const off of ['2026-12-16', '2026-12-23']) {
      await sql`insert into hris.day_off_picks (employee_id, period_start, off_date, origin, created_by_account_id)
        values (${ids.ani}, ${P}, ${off}, 'PICK', 1)`;
    }
    weekly = await import('./weekly-pay');
    mine = await import('./my-pay');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    vi.useRealTimers();
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  it('jadwal tiap Selasa + gaji bulanan; libur terpilih mengurangi perkiraan; jumlah sebulan sama', async () => {
    const data = await mine.myPayScreen(await actorOf(ids.ani), P, NOW);
    const plan = data?.plan;
    expect(plan).toBeTruthy();
    expect(plan!.main).toBe(2_600_000);
    expect(plan!.rate).toBe(30_000);
    expect(plan!.rows.map((r) => r.dateText)).toEqual(['Sel, 8 Des', 'Sel, 15 Des', 'Sel, 22 Des', 'Sel, 29 Des', 'Jum, 1 Jan 2027']);
    // Minggu 15–21 Des: 7 hari dikurangi libur 16 Des = ± 6 hari. Minggu 22–25 Des (bagian periode ini): 4 − libur 23 Des = 3.
    expect(plan!.rows[2]).toMatchObject({ amount: 180_000, estimate: true, detail: '± 6 hari × Rp30.000' });
    expect(plan!.rows[3]).toMatchObject({ amount: 90_000, title: 'Mingguan 22–25 Des' });
    expect(plan!.rows.reduce((s, r) => s + (r.amount ?? 0), 0)).toBe(plan!.total.amount);
    expect(plan!.rows[4].kind).toBe('MONTHLY');
  });

  it('tanpa tarif mingguan: tampilan lama (tanpa rencana)', async () => {
    const data = await mine.myPayScreen(await actorOf(ids.budi), P, NOW);
    expect(data?.plan ?? null).toBeNull();
  });

  it('slip mingguan sendiri: kotak tanggal + hubungan dengan gaji sebulan; slip kantor tanpa gaji sebulan', async () => {
    const own = await weekly.myWeeklyPaySlip(await actorOf(ids.ani), '2026-12-08', NOW);
    expect(own?.grid.map((g) => g.state)).toEqual(['ABSENT', 'LATER', 'LATER', 'LATER', 'LATER', 'LATER', 'LATER']);
    expect(own?.month).toMatchObject({ main: 2_600_000, soFar: 0 });
    const office = await weekly.weeklyPaySlip(await actorOf(ids.gm), ids.ani, '2026-12-08', NOW);
    expect(office && 'month' in office).toBe(false);
  });

  it('absen dibetulkan sesudah minggunya dibayar: slip memberi tanda, Pendapatan Saya dan slip bulanan menjelaskan, orangnya diberi tahu', async () => {
    const later = new Date('2026-12-15T05:00:00Z');
    vi.setSystemTime(later);
    const [{ branch_id: branch }] = await sql`select branch_id from hris.placements where employee_id = ${ids.ani}`;
    const correct = (date: string) => sql`insert into hris.attendance_corrections
      (employee_id, work_date, branch_id, in_at, out_at, reason_code, note, created_by_account_id)
      values (${ids.ani}, ${date}, ${branch}, ${`${date}T08:00:00+07:00`}, ${`${date}T17:00:00+07:00`}, 'OTHER', 'Koreksi uji', 1)`;
    for (const date of ['2026-12-08', '2026-12-09']) await correct(date);
    const [place] = await sql`insert into hris.pay_batches (paid_by_account_id, money_place_id, money_date) values (1, 1, '2026-12-15') returning id`;
    const lines = [{ periodStart: P, from: '2026-12-08', to: '2026-12-14', dates: ['2026-12-08', '2026-12-09'], dailyRate: 30_000, amount: 60_000 }];
    await sql`insert into hris.weekly_pay_payments (employee_id, week_start, week_end, batch_id, days, amount, lines, money_date, method, money_place_id, paid_by_account_id)
      values (${ids.ani}, '2026-12-08', '2026-12-14', ${place.id}, 2, 60000, ${sql.json(lines)}, '2026-12-15', 'CASH', 1, 1)`;
    const ani = await actorOf(ids.ani);
    const before = await weekly.myWeeklyPaySlip(ani, '2026-12-08', later);
    expect(before?.inMonthly).toEqual([]);
    expect(before?.grid[2]).toMatchObject({ date: '2026-12-10', state: 'ABSENT', tag: null });

    await correct('2026-12-10');
    const slip = await weekly.myWeeklyPaySlip(ani, '2026-12-08', later);
    expect(slip).toMatchObject({ days: 2, amount: 60_000 });
    expect(slip?.grid[2]).toMatchObject({ state: 'LATE_DAY', tag: 'Dibetulkan' });
    expect(slip?.inMonthly).toEqual([expect.stringContaining('Uangnya Rp30.000 tidak hilang: ikut gaji bulanan')]);

    const data = await mine.myPayScreen(ani, P, later);
    expect(data?.plan?.rows.find((r) => r.weekStart === '2026-12-08')).toMatchObject({ amount: 60_000, note: '1 hari lagi (10 Des 2026) Rp30.000 ikut gaji bulanan' });

    const { weeklyInMonthlyNotes, weeklyPaidForSlip } = await import('./weekly-paid');
    const notes = await weeklyInMonthlyNotes(ids.ani, P, await weeklyPaidForSlip(ids.ani, P), later);
    expect(notes).toEqual([expect.objectContaining({ sourceKey: 'weekly:after-paid', amount: 30_000 })]);

    const { tellLateWeeklyPay } = await import('./weekly-late-days');
    await tellLateWeeklyPay([ids.ani, ids.budi], '2026-12-10', 1, later);
    await tellLateWeeklyPay([ids.ani], '2026-12-09', 1, later);
    const sent = await sql`select title, link from hris.notifications where kind = 'weekly_pay.late_day'`;
    expect(sent).toEqual([expect.objectContaining({ title: 'Uang kerja 10 Desember 2026 dihitung di gaji bulanan', link: '/earnings/weekly?minggu=2026-12-08' })]);
  });
});
