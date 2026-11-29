import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// F4-3a Rapor Perkiraan + F4-3b Tetapkan & koreksi (spec F4-3 §8) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_f4_3a_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/performance');
let tasks: typeof import('@/modules/tasks');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'hr' | 'head' | 'kasir', number>;
let branchId: number;
let kasirPosition: number;

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
function periodStart(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, d >= 26 ? m - 1 : m - 2, 26)).toISOString().slice(0, 10);
}
function nextPeriod(start: string): string {
  const [y, m] = start.split('-').map(Number);
  return new Date(Date.UTC(y, m, 26)).toISOString().slice(0, 10);
}

describe.skipIf(!ADMIN_URL)('F4-3a: rapor perkiraan', () => {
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
    branchId = Number((await sql`select id from hris.branches where name = 'Singaparna'`)[0].id);
    // Cabang kasir tersambung (omzet dibaca dari view POS).
    const [pos] = await sql`insert into petshop.branches (code, name) values ('SGP', 'Singaparna') returning id`;
    await sql`update hris.branches set kasir_branch_id = ${pos.id} where id = ${branchId}`;
    await sql`insert into petshop.transactions (trx_number, payable_amount, branch_id, status, created_at)
      values ('T1', 300000, ${pos.id}, 'COMPLETED', now() at time zone 'UTC'), ('T2', 50000, ${pos.id}, 'VOID', now() at time zone 'UTC')`;
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    kasirPosition = await position('Kasir');
    const person = async (name: string, positionName: string) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branchId}, ${await position(positionName)}, 'EMPLOYEE', '2026-01-01')`;
      await sql`insert into auth.accounts (id) overriding system value values (${Number(row.id) + 1000})`.catch(async () => {
        await sql`insert into auth.accounts (id) values (${Number(row.id) + 1000})`;
      });
      await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${Number(row.id) + 1000}, 'hris', ${row.id})`;
      return Number(row.id);
    };
    ids = { hr: await person('Hana', 'HR'), head: await person('Kepi', 'Kepala Toko'), kasir: await person('Kiki', 'Kasir') };
    svc = await import('@/modules/performance');
    tasks = await import('@/modules/tasks');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  it('kriteria: kepala toko ditolak; bobot ≠ 100 ditolak; pertama periode berjalan; berikutnya periode depan beralasan', async () => {
    const current = periodStart(today());
    const items = [{ measureCode: 'SALES_TARGET', weight: 60 }, { measureCode: 'PROMO', weight: 40 }];
    expect((await svc.saveCriteria(await actorOf(ids.head), { positionId: kasirPosition, branchId, fromPeriod: current, items, reason: null })).ok).toBe(false);
    const hr = await actorOf(ids.hr);
    const short = await svc.saveCriteria(hr, { positionId: kasirPosition, branchId, fromPeriod: current, items: [{ measureCode: 'SALES_TARGET', weight: 90 }], reason: null });
    expect(short).toMatchObject({ ok: false, error: 'Jumlah bobot harus 100: kurang 10.' });
    const waiting = await svc.saveCriteria(hr, { positionId: kasirPosition, branchId, fromPeriod: current, items, reason: null });
    expect(waiting.ok ? null : waiting.error).toContain('belum menyala');
    const first = await svc.saveCriteria(hr, {
      positionId: kasirPosition, branchId, fromPeriod: current, items: [{ measureCode: 'SALES_TARGET', weight: 70 }, { measureCode: 'ROUTINE_TASKS', weight: 30 }], reason: null,
    });
    expect(first.ok).toBe(true);
    const again = await svc.saveCriteria(hr, { positionId: kasirPosition, branchId, fromPeriod: current, items: [{ measureCode: 'SALES_TARGET', weight: 100 }], reason: 'ganti' });
    expect(again.ok).toBe(false);
    const noReason = await svc.saveCriteria(hr, { positionId: kasirPosition, branchId, fromPeriod: nextPeriod(current), items: [{ measureCode: 'SALES_TARGET', weight: 100 }], reason: null });
    expect(noReason.ok).toBe(false);
    const next = await svc.saveCriteria(hr, { positionId: kasirPosition, branchId, fromPeriod: nextPeriod(current), items: [{ measureCode: 'SALES_TARGET', weight: 100 }], reason: 'Fokus omzet' });
    expect(next.ok).toBe(true);
  });

  it('trigger menjaga jumlah bobot 100 dan menolak hapus/ubah', async () => {
    await expect(sql.begin(async (tx) => {
      const [g] = await tx`insert into hris.criteria_groups (position_id, branch_id, from_period, created_by_account_id) values (${kasirPosition}, null, '2027-06-26', 1) returning id`;
      await tx`insert into hris.criteria_items (group_id, measure_code, weight) values (${g.id}, 'ATTENDANCE', 90)`;
    })).rejects.toThrow(/harus 100/);
    await expect(sql`delete from hris.criteria_items`).rejects.toThrow();
    await expect(sql`update hris.criteria_items set weight = 50`).rejects.toThrow();
    await expect(sql`update hris.criteria_groups set from_period = '2030-01-26'`).rejects.toThrow(/tidak boleh diubah/);
  });

  it('rapor perkiraan: target kosong = belum ada data dan bobotnya dibagi ulang; sesudah target diisi omzet dari view POS', async () => {
    const current = periodStart(today());
    let [report] = await svc.computeReports(current, { employeeIds: [ids.kasir] });
    expect(report.group.allBranches).toBe(false);
    expect(report.lines.find((l) => l.code === 'SALES_TARGET')?.percent).toBeNull();
    expect(report.overall).toBeNull(); // tugas pun belum ada jatah
    const hr = await actorOf(ids.hr);
    expect((await svc.saveTarget(hr, { branchId, periodStart: current, amount: 600000, reason: null })).ok).toBe(true);
    expect((await svc.saveTarget(hr, { branchId, periodStart: current, amount: 500000, reason: 'turun' })).ok).toBe(false);
    [report] = await svc.computeReports(current, { employeeIds: [ids.kasir] });
    const line = report.lines.find((l) => l.code === 'SALES_TARGET')!;
    expect(line.raw).toMatchObject({ omzet: 300000, target: 600000 });
    expect(line.percent).toBe(50);
    expect(line.weightUsed).toBeCloseTo(100);
    expect(report.overall).toBeCloseTo(50);
    // HR tidak punya kriteria → tidak punya rapor.
    expect(await svc.computeReports(current, { employeeIds: [ids.hr] })).toHaveLength(0);
  });

  it('tanda masuk rapor tugas lama berlaku mulai periode berikutnya', async () => {
    const current = periodStart(today());
    const [task] = await sql`insert into hris.tasks (kind, mode, starts_on, created_by_account_id) values ('DAILY', 'INDIVIDUAL', '2026-01-05', 1) returning id`;
    const result = await tasks.setInReport(await actorOf(ids.hr), Number(task.id), true);
    expect(result).toMatchObject({ ok: true, data: { fromPeriod: nextPeriod(current) } });
    expect((await tasks.reportTaskIds(current)).has(Number(task.id))).toBe(false);
    expect((await tasks.reportTaskIds(nextPeriod(current))).has(Number(task.id))).toBe(true);
  });

  it('F4-3b Tetapkan: kepala toko ditolak; "semua yang siap" melewati yang bertanda; satu per satu boleh; salinan terkunci', async () => {
    const current = periodStart(today());
    expect((await svc.finalizeReports(await actorOf(ids.head), { periodStart: current, employeeIds: [ids.kasir], mode: 'ONE' })).ok).toBe(false);
    const hr = await actorOf(ids.hr);
    const [live] = await svc.computeReports(current, { employeeIds: [ids.kasir] });
    const flagged = live.pending.reports + live.pending.attendance + live.pending.undetermined > 0;
    const ready = await svc.finalizeReports(hr, { periodStart: current, employeeIds: [ids.kasir], mode: 'READY' });
    expect(ready.ok).toBe(true);
    if (flagged && ready.ok) {
      expect(ready.data.finalized).toBe(0);
      expect(ready.data.skipped[0].reason).toContain('Bertanda');
      const one = await svc.finalizeReports(hr, { periodStart: current, employeeIds: [ids.kasir], mode: 'ONE' });
      expect(one).toMatchObject({ ok: true, data: { finalized: 1 } });
    }
    const again = await svc.finalizeReports(hr, { periodStart: current, employeeIds: [ids.kasir], mode: 'ONE' });
    expect(again).toMatchObject({ ok: true, data: { finalized: 0, skipped: [{ reason: 'Sudah ditetapkan' }] } });
    // Data sumber berubah sesudah ditetapkan: hitungan hidup naik, salinan tetap.
    const [pos] = await sql`select kasir_branch_id from hris.branches where id = ${branchId}`;
    await sql`insert into petshop.transactions (trx_number, payable_amount, branch_id, status, created_at)
      values ('T3', 300000, ${pos.kasir_branch_id}, 'COMPLETED', now() at time zone 'UTC')`;
    const [after] = await svc.computeReports(current, { employeeIds: [ids.kasir] });
    expect(after.lines.find((l) => l.code === 'SALES_TARGET')?.percent).toBe(100);
    const final = (await svc.loadFinalized(current, [ids.kasir])).get(ids.kasir)!;
    expect(final.final).toMatchObject({ version: 1, stage: 'FINAL' });
    expect(final.lines.find((l) => l.code === 'SALES_TARGET')?.percent).toBe(50);
    const mine = await svc.myPerformanceScreen(await actorOf(ids.kasir), current);
    expect(mine?.report?.final?.stage).toBe('FINAL');
    const notes = await sql`select count(*)::int as n from hris.notifications where kind = 'performance.finalized'`;
    expect(notes[0].n).toBe(1);
    await expect(sql`update hris.performance_reports set overall = 1`).rejects.toThrow();
    await expect(sql`delete from hris.performance_report_lines`).rejects.toThrow();
  });

  it('F4-3b Tidak sah terkunci sesudah ditetapkan; dari Catatan Koreksi boleh', async () => {
    const [task] = await sql`select id from hris.tasks order by id limit 1`;
    const [report] = await sql`insert into hris.task_reports (task_id, task_version, branch_id, work_date, reporter_id, status, before_at, done_at)
      values (${task.id}, 1, ${branchId}, ${today()}, ${ids.kasir}, 'DONE', now(), now()) returning id`;
    const hr = await actorOf(ids.hr);
    const locked = await tasks.decideReport(hr, { reportKind: 'TASK', reportId: Number(report.id), decision: 'INVALID', reason: 'Foto bukan rak ini' });
    expect(locked).toMatchObject({ ok: false, error: 'Rapor periode ini sudah ditetapkan — perbaiki lewat Catatan Koreksi.' });
    const fromCorrection = await tasks.decideReport(hr, { reportKind: 'TASK', reportId: Number(report.id), decision: 'INVALID', reason: 'Foto bukan rak ini', correction: true });
    expect(fromCorrection.ok).toBe(true);
    // Mesin buang foto (spec F4-3 §7): SQL jalan dan aman diulang (laporan uji tanpa foto).
    expect(await tasks.runTaskPhotoPurge(new Date(Date.now() + 120 * 86_400_000))).toMatchObject({ purged: 0, keepDays: 60 });
  });

  it('F4-3b Catatan Koreksi: alasan pendek ditolak; versi baru CORRECTED, versi lama tetap', async () => {
    const current = periodStart(today());
    const hr = await actorOf(ids.hr);
    expect((await svc.saveCorrection(hr, { employeeId: ids.kasir, periodStart: current, cause: 'OTHER', reason: 'pendek' })).ok).toBe(false);
    expect((await svc.saveCorrection(await actorOf(ids.head), { employeeId: ids.kasir, periodStart: current, cause: 'OTHER', reason: 'Omzet terlambat tercatat di kasir' })).ok).toBe(false);
    const saved = await svc.saveCorrection(hr, { employeeId: ids.kasir, periodStart: current, cause: 'OTHER', reason: 'Omzet terlambat tercatat di kasir' });
    expect(saved).toMatchObject({ ok: true, data: { version: 2 } });
    const latest = (await svc.loadFinalized(current, [ids.kasir])).get(ids.kasir)!;
    expect(latest.final).toMatchObject({ version: 2, stage: 'CORRECTED' });
    expect(latest.lines.find((l) => l.code === 'SALES_TARGET')?.percent).toBe(100);
    const old = await svc.personReportScreen(hr, ids.kasir, current, 1);
    expect(old?.report.final?.version).toBe(1);
    expect(old?.versions).toHaveLength(2);
    await expect(sql`delete from hris.performance_corrections`).rejects.toThrow();
  });

  it('F4-4a Bonus Terukur: hanya Pemilik/GM, kapan berlaku, trigger, perkiraan hanya untuk penerima', async () => {
    const [gmPos] = await sql`select id from hris.positions where full_access order by id limit 1`;
    const [gm] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
      values (hris.next_employee_code(), 'Gani', '2026-01-01', 'BCA', '1234567890') returning id`;
    await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
      values (${gm.id}, 'INITIAL', ${branchId}, ${gmPos.id}, 'EMPLOYEE', '2026-01-01')`;
    await sql`insert into auth.accounts (id) overriding system value values (${Number(gm.id) + 1000})`;
    await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${Number(gm.id) + 1000}, 'hris', ${gm.id})`;
    const owner = await actorOf(Number(gm.id));
    const day = (n: number) => { const d = new Date(`${today()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const input = {
      ruleId: null, name: 'Sebulan tanpa telat', metricCode: 'LATE_DAYS', comparator: 'EQ', threshold: 0, span: 'PERIOD', streakPeriods: null,
      amount: 100000, fund: 'OFFICE', positionIds: [kasirPosition], branchId: null, reason: 'Mendorong kasir datang tepat waktu', fromDate: day(1),
    };
    expect((await svc.saveRule(await actorOf(ids.hr), input)).ok).toBe(false);
    expect((await svc.saveRule(owner, { ...input, fromDate: today() })).ok).toBe(false);
    expect((await svc.saveRule(owner, { ...input, positionIds: [Number(gmPos.id)] })).ok).toBe(false);
    const created = await svc.saveRule(owner, input);
    expect(created.ok).toBe(true);
    const ruleId = created.ok ? created.data.id : 0;
    const lower = await svc.saveRule(owner, { ...input, ruleId, amount: 50000 });
    expect(lower.ok ? null : lower.error).toMatch(/merugikan/);
    expect((await svc.saveRule(owner, { ...input, ruleId, amount: 50000, fromDate: day(7) })).ok).toBe(true);
    expect((await svc.stopRule(owner, ruleId, day(6), 'Diganti aturan lain yang baru')).ok).toBe(false);
    await expect(sql`update hris.measured_bonus_rule_versions set amount = 1`).rejects.toThrow(/tidak boleh diubah/);
    await expect(sql`delete from hris.measured_bonus_rules`).rejects.toThrow();
    const current = periodStart(today());
    const [report] = await svc.computeReports(current, { employeeIds: [ids.kasir] });
    const estimates = await svc.estimateBonuses(report, current);
    expect(estimates.map((e) => e.ruleId)).toEqual([ruleId]);
    expect(estimates[0].estimate.recipient).toBe(true);
    await svc.saveRule(owner, { ...input, name: 'Bonus HR saja', positionIds: [Number((await sql`select id from hris.positions where name = 'HR'`)[0].id)] });
    expect((await svc.estimateBonuses(report, current)).map((e) => e.ruleId)).toEqual([ruleId]);
  });

  it('F4-4b Bonus Terukur resmi: Tetapkan → Menunggu, tidak dobel, Dana Disiplin dicek, koreksi membatalkan', async () => {
    const payroll = await import('@/modules/payroll');
    const noAnnounce = async () => {};
    const current = periodStart(today());
    const end = new Date(Date.UTC(Number(nextPeriod(current).slice(0, 4)), Number(nextPeriod(current).slice(5, 7)) - 1, 25)).toISOString().slice(0, 10);
    // Kasir baru di cabang yang sama (target omzet cabang 100%), aturan berlaku sejak awal periode (ditulis langsung untuk uji).
    const [kira] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
      values (hris.next_employee_code(), 'Kira', '2026-01-01', 'BCA', '1234567890') returning id`;
    await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
      values (${kira.id}, 'INITIAL', ${branchId}, ${kasirPosition}, 'EMPLOYEE', '2026-01-01')`;
    await sql`insert into auth.accounts (id) overriding system value values (${Number(kira.id) + 1000})`;
    await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${Number(kira.id) + 1000}, 'hris', ${kira.id})`;
    const kiraId = Number(kira.id);
    const [rule] = await sql`insert into hris.measured_bonus_rules (name, created_by_account_id) values ('Target cabang tercapai', 1) returning id`;
    await sql`insert into hris.measured_bonus_rule_versions (rule_id, metric_code, comparator, threshold, span, amount, fund, position_ids, from_date, reason, created_by_account_id)
      values (${rule.id}, 'PCT_SALES_TARGET', 'GTE', 50, 'PERIOD', 75000, 'DISCIPLINE_FUND', ${`{${kasirPosition}}`}::int[], ${current}, 'Uji Bonus Terukur resmi', 1)`;
    const hr = await actorOf(ids.hr);
    expect(await svc.finalizeReports(hr, { periodStart: current, employeeIds: [kiraId], mode: 'ONE' })).toMatchObject({ ok: true, data: { finalized: 1 } });
    const entries = () => sql`select id, status, amount, fund, origin_key, period_start::text as period_start, occurred_on::text as occurred_on
      from hris.bonus_entries where kind = 'MEASURED' and employee_id = ${kiraId} and measured_rule_id = ${rule.id} order by id`;
    const born = await entries();
    expect(born).toHaveLength(1);
    expect(born[0]).toMatchObject({ status: 'PENDING', amount: 75000, fund: 'DISCIPLINE_FUND', origin_key: `MEASURED:${rule.id}:${kiraId}:${current}`, period_start: current, occurred_on: end });
    const mine = await svc.myPerformanceScreen(await actorOf(kiraId), current);
    expect(mine?.bonuses?.find((b) => b.ruleId === Number(rule.id))).toMatchObject({ estimate: { status: 'MET', amount: 75000 }, official: { bookLabel: 'Menunggu pengesahan' } });
    // Tetapkan dua kali tidak membuat baris kedua.
    expect(await svc.finalizeReports(hr, { periodStart: current, employeeIds: [kiraId], mode: 'ONE' })).toMatchObject({ ok: true, data: { finalized: 0 } });
    expect(await entries()).toHaveLength(1);
    // Dana Disiplin kosong → pengesahan ditolak seluruhnya; diisi → disahkan.
    expect(await payroll.approveMeasuredBonus(hr, [born[0].id], noAnnounce)).toMatchObject({ ok: false, status: 409 });
    expect(await payroll.approveMeasuredBonus(await actorOf(kiraId), [born[0].id], noAnnounce)).toMatchObject({ ok: false, status: 403 });
    const [gmRow] = await sql`select id from hris.employees where name = 'Gani'`;
    expect((await payroll.changeFund(await actorOf(Number(gmRow.id)), { kind: 'OPENING', fund: 'DISCIPLINE', amount: 100000, reason: 'Saldo awal untuk uji Bonus Terukur' }, noAnnounce)).ok).toBe(true);
    expect(await payroll.approveMeasuredBonus(hr, [born[0].id], noAnnounce)).toMatchObject({ ok: true, data: { total: 75000, count: 1 } });
    expect((await entries())[0].status).toBe('APPROVED');
    const screen = await svc.bonusResultsScreen(hr, current);
    expect(screen?.rules.find((r) => r.ruleId === Number(rule.id))).toMatchObject({ judged: 1, met: 1, awarded: 1, total: 75000 });
    // Syarat diperketat lalu Catatan Koreksi: hasil lama digantikan, baris Disahkan dibatalkan.
    await sql`insert into hris.measured_bonus_rule_versions (rule_id, metric_code, comparator, threshold, span, amount, fund, position_ids, from_date, reason, created_by_account_id)
      values (${rule.id}, 'PCT_SALES_TARGET', 'GTE', 100.1, 'PERIOD', 75000, 'DISCIPLINE_FUND', ${`{${kasirPosition}}`}::int[], ${current}, 'Uji koreksi Bonus Terukur', 1)`;
    expect((await svc.saveCorrection(hr, { employeeId: kiraId, periodStart: current, cause: 'OTHER', reason: 'Syarat target dinilai ulang' })).ok).toBe(true);
    const after = await entries();
    expect(after).toHaveLength(1);
    expect(after[0].status).toBe('CANCELLED');
    const results = await sql`select met, awarded, superseded_by from hris.measured_bonus_results where employee_id = ${kiraId} and rule_id = ${rule.id} order by id`;
    expect(results).toHaveLength(2);
    expect(results[0].superseded_by).not.toBeNull();
    expect(results[1]).toMatchObject({ met: false, awarded: false, superseded_by: null });
    await expect(sql`update hris.measured_bonus_results set amount = 1`).rejects.toThrow(/tidak boleh diubah/);
    await expect(sql`delete from hris.measured_bonus_results`).rejects.toThrow();
  });
});
