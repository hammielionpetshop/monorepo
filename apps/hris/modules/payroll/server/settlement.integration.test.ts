import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';

// Penggajian tahap 2: Pelunasan Gaji s.d. tanggal pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
// Tanggal lampau: periode 26 Okt – 25 Nov 2026; "sekarang" 10 November 2026; pelunasan sampai 5 November.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_settle_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const NOW = new Date('2026-11-10T05:00:00Z');
const TODAY = '2026-11-10';
const P = '2026-10-26';
const noAnnounce = async () => {};

let admin: postgres.Sql;
let sql: postgres.Sql;
let slip: typeof import('./payslip');
let settle: typeof import('./settlement');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'owner' | 'owner2' | 'gm' | 'hr' | 'finance' | 'ani' | 'budi' | 'cici' | 'dodi', number>;
let rekening: number;

describe.skipIf(!ADMIN_URL)('Pelunasan gaji s.d. tanggal', () => {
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
    ids = {
      owner: await person('Elan', 'Pemilik'), owner2: await person('Irma', 'Pemilik'), gm: await person('Gina', 'GM'), hr: await person('Nadia HR', 'HR'),
      finance: await person('Fani', 'Finance'), ani: await person('Ani', 'Kasir'), budi: await person('Budi', 'Kasir', 'Mandiri'), cici: await person('Cici', 'Kasir', null),
      dodi: await person('Dodi', 'Kasir'),
    };
    rekening = Number((await sql`insert into petshop.money_places (name, kind, branch_id, bank_name, account_number) values ('Rekening Kantor', 'BANK', 1, 'BCA', '1234500001') returning id`)[0].id);
    slip = await import('./payslip');
    settle = await import('./settlement');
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

  const UP_TO = '2026-11-05';
  const netOf = async (employeeId: number, upTo?: string) => {
    const people = await (await import('./data')).loadPeriodPeople(P, '2026-11-25', 'MONTHLY');
    const result = await slip.computeSlip(people.find((p) => p.id === employeeId)!, P, NOW, upTo);
    return result!.computation;
  };

  it('dibayar sebesar hitungan slip s.d. tanggal; gaji bulanan dikurangi tepat sebesar itu', async () => {
    const full = (await netOf(ids.ani)).net;
    const partial = await netOf(ids.ani, UP_TO);
    expect(partial.net).toBeGreaterThan(0);
    expect(partial.net).toBeLessThan(full);
    const owner = await actorOf(ids.owner);
    const screen = await settle.settlementScreen(owner, UP_TO, NOW);
    const row = screen!.rows.find((r) => r.employeeId === ids.ani)!;
    expect(row).toMatchObject({ canPay: true, amount: partial.net, income: partial.income, alreadyPaid: 0, workStatus: 'Karyawan' });
    const result = await settle.paySettlement(owner, { upTo: UP_TO, employeeIds: [ids.ani], sourceId: rekening, moneyDate: TODAY }, noAnnounce, NOW);
    expect(result.ok && result.data.outcomes[0]).toMatchObject({ result: 'PAID', amount: partial.net });
    const after = await netOf(ids.ani);
    expect(after.net).toBe(full - partial.net);
    expect(after.lines.some((l) => l.sourceKey.startsWith('settle:') && l.taken === partial.net)).toBe(true);
    // Pendapatan slip (dasar biaya gaji) tetap penuh.
    expect(after.income).toBe((await netOf(ids.budi)).income);
  });

  it('tidak bisa dibayar dua kali sampai tanggal yang sama; tanggal sesudahnya hanya selisihnya', async () => {
    const owner = await actorOf(ids.owner);
    const again = await settle.paySettlement(owner, { upTo: UP_TO, employeeIds: [ids.ani], sourceId: rekening, moneyDate: TODAY }, noAnnounce, NOW);
    expect(again.ok && again.data.outcomes[0]).toMatchObject({ result: 'FAILED' });
    const later = '2026-11-08';
    const first = Number((await sql`select amount from hris.salary_settlements where employee_id = ${ids.ani} and status = 'ACTIVE'`)[0].amount);
    const expected = (await netOf(ids.ani, later)).net;
    const budiLater = (await netOf(ids.budi, later)).net;
    expect(expected).toBe(budiLater - first);
    const second = await settle.paySettlement(owner, { upTo: later, employeeIds: [ids.ani], sourceId: rekening, moneyDate: TODAY }, noAnnounce, NOW);
    expect(second.ok && second.data.outcomes[0]).toMatchObject({ result: 'PAID', amount: expected });
  });

  it('hanya pelunasan terakhir yang bisa dibatalkan; Finance tidak berhak; tanggal hari ini & tanggal 25 ditolak', async () => {
    const owner = await actorOf(ids.owner);
    const rows = await sql`select id from hris.salary_settlements where employee_id = ${ids.ani} and status = 'ACTIVE' order by up_to`;
    const firstCancel = await settle.cancelSettlement(owner, Number(rows[0].id), 'Salah tanggal pelunasan, dibayar ulang', noAnnounce);
    expect(firstCancel.ok).toBe(false);
    const lastCancel = await settle.cancelSettlement(owner, Number(rows[1].id), 'Salah tanggal pelunasan, dibayar ulang', noAnnounce);
    expect(lastCancel.ok).toBe(true);
    const finance = await actorOf(ids.finance);
    expect((await settle.paySettlement(finance, { upTo: UP_TO, employeeIds: [ids.budi], sourceId: rekening, moneyDate: TODAY }, noAnnounce, NOW)).ok).toBe(false);
    expect(await settle.settlementScreen(finance, UP_TO, NOW)).toBeNull();
    const today = await settle.paySettlement(owner, { upTo: TODAY, employeeIds: [ids.budi], sourceId: rekening, moneyDate: TODAY }, noAnnounce, NOW);
    expect(today.ok).toBe(false);
  });
});
