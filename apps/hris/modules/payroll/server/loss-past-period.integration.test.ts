import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';
import { addDays, addPeriods, periodStartOf } from '../rules/salary';

// Kehilangan barang dan gaji periode lalu (spec 2027-01-01) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
// Tanggal dihitung dari hari ini yang sebenarnya, karena pagar DB pengaturan memakai jam server DB.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_loss_past_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const CURRENT = periodStartOf(TODAY);
const PAST = addPeriods(CURRENT, -1);
const FOUND = addDays(CURRENT, -2);
const noAnnounce = async () => {};
const SKIP = { skipReason: 'Uji' };
const REASON = 'Alasan untuk uji coba';

let admin: postgres.Sql;
let sql: postgres.Sql;
let losses: typeof import('./losses');
let waivers: typeof import('./loss-waivers');
let salary: typeof import('./write');
let screens: typeof import('./screens');
let pay: typeof import('./attendance-pay');
let people: typeof import('@/modules/employees');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'owner' | 'hr' | 'budi' | 'citra' | 'tia' | 'serli', number>;
let pusat: number;
let depan: number;
let pokok: number;

describe.skipIf(!ADMIN_URL)('kehilangan barang dan gaji periode lalu', () => {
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
    [{ id: pusat }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Toko Pusat', -6.2, 106.8) returning id`;
    [{ id: depan }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Toko Depan', -6.2, 106.8) returning id`;
    [{ id: pokok }] = await sql`select id from hris.salary_component_types order by sort_order, id limit 1`;
    const person = async (name: string, position: string, workStatus = 'EMPLOYEE') => {
      const from = addPeriods(PAST, -5);
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, ${from}, 'BCA', '1234567890') returning id`;
      const [pos] = await sql`select id from hris.positions where name = ${position}`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${pusat}, ${pos.id}, ${workStatus}, ${from})`;
      return Number(row.id);
    };
    ids = {
      owner: await person('Elan', 'Pemilik'), hr: await person('Nadia HR', 'HR'), budi: await person('Budi', 'Kasir'),
      citra: await person('Citra', 'Kasir'), tia: await person('Tia', 'Kasir', 'TRAINING'), serli: await person('Serli', 'HR'),
    };
    // Serli berhenti beberapa hari sebelum periode lalu berakhir.
    await sql`insert into hris.employment_events (employee_id, kind, effective_on, reason_kind, resignation_notice, note, created_by_account_id)
      values (${ids.serli}, 'DEACTIVATE', ${addDays(CURRENT, -6)}, 'RESIGNED', 'WITHOUT_NOTICE', 'Uji berhenti', ${ids.owner + 1000})`;
    losses = await import('./losses');
    waivers = await import('./loss-waivers');
    salary = await import('./write');
    screens = await import('./screens');
    pay = await import('./attendance-pay');
    people = await import('@/modules/employees');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  const latestId = async (branchId: number) => {
    const [row] = await sql`select max(id)::int as id from hris.setting_values where key = 'payroll.loss_office_percent' and target_id = ${branchId}`;
    return row.id as number | null;
  };
  const savePercent = async (by: number, branchId: number, value: number, effectiveFrom: string) => losses.saveOfficePercent(
    await actorOf(by), { branchId, value, effectiveFrom, reason: REASON, expectedLatestId: await latestId(branchId) }, noAnnounce, SKIP,
  );
  const closeSlip = (employeeId: number, period: string) => sql`insert into hris.payslips (employee_id, period_start, status, number, version, net, closed_at, objection_until)
    values (${employeeId}, ${period}, 'CLOSED', ${`UJI-${employeeId}-${period}`}, 1, 0, now(), now() + interval '3 days')`;
  const lines = (amount: number) => [{ componentTypeId: pokok, amount }];
  const change = async (employeeId: number, effectiveFrom: string, amount: number) => salary.changeSalary(
    await actorOf(ids.owner), { employeeId, effectiveFrom, lines: lines(amount), reason: REASON }, noAnnounce,
  );
  let lossId = 0;

  it('persen kantor: Pemilik mengisi satu periode lalu; dua periode lalu dan HR ditolak', async () => {
    expect((await savePercent(ids.hr, pusat, 50, PAST)).ok).toBe(false);
    expect((await savePercent(ids.owner, pusat, 50, addPeriods(PAST, -1))).ok).toBe(false);
    expect(await savePercent(ids.owner, pusat, 50, PAST)).toMatchObject({ ok: true });
    expect(await losses.officePercentOn(pusat, PAST)).toBe(50);
    expect(await losses.officePercentOn(pusat, CURRENT)).toBe(50);
  });

  it('Training tidak ikut menanggung', async () => {
    const split = await losses.lossSplitOf(pusat, FOUND, 1_000_000);
    expect(split?.shares.map((s) => [s.name, s.amount])).toEqual([['Budi', 250_000], ['Citra', 250_000]]);
  });

  it('persen kantor dibetulkan: nilai lama ditandai batal, yang menanggung diberi tahu bagian barunya', async () => {
    const attachmentId = randomUUID();
    await sql`insert into hris.files (id, mime, size_bytes, sha256, uploaded_by_account_id) values (${attachmentId}, 'image/png', 10, 'x', ${ids.owner + 1000})`;
    const recorded = await losses.recordLossDirect(await actorOf(ids.owner), { branchId: pusat, foundOn: FOUND, amount: 1_000_000, description: 'Hasil opname uji coba', attachmentId }, noAnnounce);
    lossId = recorded.ok ? recorded.data.id : 0;
    expect(await savePercent(ids.owner, pusat, 0, PAST)).toMatchObject({ ok: true });
    const rows = await sql`select value, status from hris.setting_values where key = 'payroll.loss_office_percent' and target_id = ${pusat} order by id`;
    expect(rows.map((r) => [Number(r.value), r.status])).toEqual([[50, 'CANCELLED'], [0, 'ACTIVE']]);
    const [note] = await sql`select body from hris.notifications where kind = 'inventory_loss.active' and recipient_account_id = ${ids.budi + 1000} order by id desc limit 1`;
    expect(note.body).toContain('sekarang Rp500.000');
  });

  it('pagar DB: kunci lain yang sudah berlaku tetap tidak bisa dibatalkan', async () => {
    const [row] = await sql`insert into hris.setting_values (key, target_kind, value, effective_from, status, reason)
      values ('payroll.so_late_fine', 'ALL', '1'::jsonb, ${CURRENT}, 'ACTIVE', 'Uji') returning id`;
    await expect(sql`update hris.setting_values set status = 'CANCELLED', cancelled_at = now(), cancelled_by_account_id = 1, cancel_reason = 'Uji' where id = ${row.id}`).rejects.toThrow();
  });

  it('bagian satu orang ditiadakan: ditanggung kantor, orang lain tetap, bisa dibatalkan', async () => {
    expect((await waivers.waiveLossShare(await actorOf(ids.hr), { lossId, employeeId: ids.budi, reason: REASON }, noAnnounce)).ok).toBe(false);
    expect((await waivers.waiveLossShare(await actorOf(ids.owner), { lossId, employeeId: ids.budi, reason: '' }, noAnnounce)).ok).toBe(false);
    const waived = await waivers.waiveLossShare(await actorOf(ids.owner), { lossId, employeeId: ids.budi, reason: REASON }, noAnnounce);
    expect(waived.ok).toBe(true);
    expect((await waivers.waiveLossShare(await actorOf(ids.owner), { lossId, employeeId: ids.budi, reason: REASON }, noAnnounce)).ok).toBe(false);
    const split = await losses.lossSplitOf(pusat, FOUND, 1_000_000, lossId);
    expect(split?.shares.map((s) => s.amount)).toEqual([0, 500_000]);
    expect(split?.office.total).toBe(500_000);
    const screen = await pay.waiversScreen(await actorOf(ids.owner), { period: PAST, branchId: null, employeeId: null, status: null });
    expect(screen.rows.filter((r) => r.kind === 'LOSS').map((r) => [r.name, r.status, r.amount])).toEqual([['Budi', 'WAIVED', 0], ['Citra', 'CUT', 500_000]]);
    const id = waived.ok ? waived.data.id : 0;
    await expect(sql`delete from hris.inventory_loss_waivers where id = ${id}`).rejects.toThrow();
    expect((await waivers.cancelLossWaiver(await actorOf(ids.owner), id, REASON, noAnnounce)).ok).toBe(true);
    expect((await losses.lossSplitOf(pusat, FOUND, 1_000_000, lossId))?.shares.map((s) => s.amount)).toEqual([500_000, 500_000]);
  });

  it('yang berhenti di periode lalu tetap bisa diisi dan dibetulkan gajinya, hanya untuk periode itu', async () => {
    const owner = await actorOf(ids.owner);
    expect((await screens.salaryPersonScreen(owner, ids.serli))?.person.stopped).toBe(true);
    expect((await screens.salaryEditScreen(owner, ids.serli, false))?.choices.map((c) => c.from)).toEqual([PAST]);
    expect((await change(ids.serli, CURRENT, 2_000_000)).ok).toBe(false);
    expect(await change(ids.serli, PAST, 2_000_000)).toMatchObject({ ok: true });
    expect(await change(ids.serli, PAST, 1_800_000)).toMatchObject({ ok: true });
    const rows = await sql`select cancelled_at is null as active from hris.salary_changes where employee_id = ${ids.serli} order by id`;
    expect(rows.map((r) => r.active)).toEqual([false, true]);
  });

  it('promosi Training mulai periode lalu: hanya Pemilik/GM; ikut menanggung dan memakai Gaji Standar', async () => {
    const [{ id: standardId }] = await sql`insert into hris.salary_standards (kind, effective_from, reason, created_by_account_id)
      values ('EMPLOYEE', ${addPeriods(PAST, -5)}, 'Uji', 1) returning id`;
    await sql`insert into hris.salary_standard_lines (standard_id, component_type_id, amount) values (${standardId}, ${pokok}, 1500000)`;
    expect(await change(ids.tia, PAST, 1_200_000)).toMatchObject({ ok: true });
    expect((await salary.promotionPastStarts([ids.tia])).get(ids.tia)).toEqual([CURRENT, PAST]);
    const promote = async (by: number, effectiveOn: string) => people.decidePromotion(
      await actorOf(by), ids.tia, { decision: 'APPROVE', effectiveOn }, salary.schedulePromotionSalary, salary.promotionStartProblem,
    );
    expect((await promote(ids.hr, PAST)).ok).toBe(false);
    expect((await promote(ids.owner, addPeriods(PAST, -1))).ok).toBe(false);
    expect(await promote(ids.owner, PAST)).toMatchObject({ ok: true, data: { effectiveOn: PAST } });
    expect((await losses.lossSplitOf(pusat, FOUND, 900_000))?.shares.map((s) => s.name)).toEqual(['Budi', 'Citra', 'Tia']);
    const [line] = await sql`select l.amount from hris.salary_changes c join hris.salary_change_lines l on l.change_id = c.id
      where c.employee_id = ${ids.tia} and c.cancelled_at is null and c.effective_from = ${PAST}`;
    expect(line.amount).toBe(1_500_000);
  });

  it('sesudah ada slip ditutup: persen terkunci, isi pertama hanya 100%, gaji dan promosi periode itu terkunci', async () => {
    await closeSlip(ids.serli, PAST);
    const locked = await savePercent(ids.owner, pusat, 25, PAST);
    expect(!locked.ok && locked.error).toContain('ditutup');
    expect((await savePercent(ids.owner, depan, 50, PAST)).ok).toBe(false);
    expect(await savePercent(ids.owner, depan, 100, PAST)).toMatchObject({ ok: true });
    expect(await screens.salaryPersonScreen(await actorOf(ids.owner), ids.serli)).toBeNull();
    expect((await change(ids.serli, PAST, 1_900_000)).ok).toBe(false);
    await closeSlip(ids.citra, PAST);
    expect((await salary.promotionPastStarts([ids.citra])).get(ids.citra)).toEqual([CURRENT]);
  });
});
