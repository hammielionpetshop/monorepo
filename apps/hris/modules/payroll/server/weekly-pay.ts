import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { payBatches, payslips, weeklyPayPayments } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { moneyPlaces, payableMoneyPlace } from '@/lib/money-places';
import { can, hasAction, recordAudit, type Actor, type ChangeAnnounce, type ServiceResult, type Tx } from '@/modules/access';
import { activeHrisAccounts } from '@/modules/accounts';
import { dayStatusesOf } from '@/modules/attendance';
import { bankAccountsOf, todayWib } from '@/modules/employees';
import { filesUploadedBy } from '@/modules/files';
import { notify } from '@/modules/notifications';
import { PAY_METHOD_LABELS, moneyDateProblem, tailDigits, type PayMethod } from '../rules/payment';
import { reasonProblem } from '../rules/payslip';
import { addDays, longDate, monthlyTotal, packageOn, periodEndOf, periodName, periodStartOf, rupiah, type IsoDate } from '../rules/salary';
import { rateOn } from '../rules/weekly-rate';
import {
  STAFF_WEEKLY_FROM, datesText, forfeited, isStaffWeekStart, lastEndedWeek, payOpen, previousWeek, staffWeekOf, weekLabel, weeklyPayLines,
  type StaffWeek, type WeeklyPayLine,
} from '../rules/weekly-pay';
import { accountNames, loadPackages, loadPeriodPeople, type PayrollPerson } from './data';
import { wibTime } from './payslip';
import { loadWeeklyRates } from './weekly-rates';
import { lockedSlipPeriods } from './weekly-paid';
import { lateDayTag } from '../rules/weekly-late-days';
import { activeSettlementsOf, settledUpToByPeriod } from './settlement-data';
import { lateDaysFor } from './weekly-late-days';
import { monthlyPayDate } from './pay-date';

// Uang mingguan staf (gaji 2 jenis tahap 2): daftar per minggu Selasa–Senin, Bayar (Finance/Pemilik/GM), Batal bayar, slip.
// Uang tercatat di app Keuangan lewat `apps/finance/modules/money/sources.ts` (Tempat Uang yang dipilih).

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });
class Conflict extends Error {}

export type WeeklyPayRow = typeof weeklyPayPayments.$inferSelect;

/** Boleh membayar uang mingguan orang ini: hak `weekly_pay.pay`, bukan diri sendiri, jabatan bertanda hanya Pemilik/GM. */
function payerProblem(actor: Actor | null, person: PayrollPerson): string | null {
  if (!actor || !hasAction(actor, 'weekly_pay.pay')) return 'Hanya Finance, Pemilik, atau GM yang membayar uang mingguan.';
  if (person.ownerOnly && !actor.fullAccess) return 'Gaji jabatan ini hanya dibayar Pemilik atau GM.';
  if (actor.personId === person.id) return 'Uang mingguan Anda sendiri dibayar orang lain.';
  if (!can(actor, 'weekly_pay.pay', person.target)) return 'Anda tidak berhak membayar orang ini.';
  return null;
}

const canSee = (actor: Actor | null, person: PayrollPerson) => Boolean(actor && hasAction(actor, 'weekly_pay.pay') && (!person.ownerOnly || actor.fullAccess));

export type WeeklyComputation = {
  person: PayrollPerson;
  /** null = tidak diabsen di HRIS (hari hadir tidak bisa dihitung). */
  tracked: boolean;
  lines: WeeklyPayLine[];
  days: number;
  amount: number;
  /** Berhenti tanpa pemberitahuan: tidak dibayar apa pun (hangus). */
  forfeited: boolean;
  /** Ada tarif > 0 di salah satu bagian minggu. */
  hasRate: boolean;
  /** Bagian minggu yang slip bulanannya sudah ditutup: hari hadirnya sudah ikut gaji bulanan, tidak dibayar mingguan (tahap 3). */
  inMonthly: { periodStart: IsoDate; days: number; text: string }[];
};

/** Hitung uang satu orang satu minggu dari absen (hari Hadir) dan tarif yang berlaku tiap periode. */
async function computeFor(person: PayrollPerson, week: StaffWeek, rates: Awaited<ReturnType<typeof loadWeeklyRates>>, now: Date): Promise<WeeklyComputation> {
  const rows = rates.get(person.id) ?? [];
  const rateOf = (periodStart: IsoDate) => rateOn(rows, periodStart)?.dailyRate ?? 0;
  const dates: IsoDate[] = [];
  for (let d = week.start; d <= week.end; d = addDays(d, 1)) dates.push(d);
  const statuses = await dayStatusesOf(person.id, dates, now);
  const tracked = [...statuses.values()].some((s) => s != null);
  const present = dates.filter((d) => statuses.get(d) === 'PRESENT');
  const stopBefore = person.lastStatus?.kind === 'DEACTIVATE' ? person.lastStatus.effectiveOn : null;
  const computed = weeklyPayLines(week, present, rateOf, stopBefore);
  const locked = await lockedSlipPeriods(person.id, computed.lines.map((l) => l.periodStart));
  const inMonthly = await Promise.all(computed.lines.filter((l) => locked.has(l.periodStart) && l.dates.length).map(async (l) => ({
    periodStart: l.periodStart, days: l.dates.length,
    text: `Kerja ${datesText(l.dates)} (${l.dates.length} hari, gaji ${periodName(l.periodStart)}) sudah dibayar lewat gaji bulanan tanggal ${longDate(await monthlyPayDate(l.periodStart))}, karena slip bulanannya sudah ditutup. Tidak dibayar lagi di uang mingguan.`,
  })));
  // Penggajian tahap 2: hari sampai tanggal pelunasan gaji sudah dibayar lewat pelunasan, tidak dibayar mingguan lagi.
  const settledUpTo = settledUpToByPeriod(await activeSettlementsOf([person.id]), person.id);
  for (const l of computed.lines) {
    const upTo = settledUpTo.get(l.periodStart);
    if (!upTo || locked.has(l.periodStart)) continue;
    const covered = l.dates.filter((d) => d <= upTo);
    if (!covered.length) continue;
    inMonthly.push({
      periodStart: l.periodStart, days: covered.length,
      text: `Kerja ${datesText(covered)} (${covered.length} hari) sudah dibayar lewat pelunasan gaji sampai ${longDate(upTo)}. Tidak dibayar lagi di uang mingguan.`,
    });
  }
  const lines = computed.lines.map((l) => {
    if (locked.has(l.periodStart)) return { ...l, dates: [], amount: 0 };
    const upTo = settledUpTo.get(l.periodStart);
    if (!upTo) return l;
    const dates = l.dates.filter((d) => d > upTo);
    return dates.length === l.dates.length ? l : { ...l, dates, amount: dates.length * l.dailyRate };
  });
  return {
    person, tracked, lines, days: lines.reduce((s, l) => s + l.dates.length, 0), amount: lines.reduce((s, l) => s + l.amount, 0),
    forfeited: forfeited(person.lastStatus), hasRate: computed.lines.some((l) => l.dailyRate > 0), inMonthly,
  };
}

/** Kunci baris slip bulanan orang ini untuk periode-periode itu (urutan dengan Tutup slip yang juga mengunci barisnya). */
async function lockSlipRows(tx: Tx, employeeId: number, periodStarts: readonly IsoDate[]): Promise<void> {
  if (!periodStarts.length) return;
  await tx.select({ id: payslips.id }).from(payslips)
    .where(and(eq(payslips.employeeId, employeeId), eq(payslips.kind, 'MONTHLY'), inArray(payslips.periodStart, [...periodStarts]))).for('update');
}

async function activeOf(employeeIds: number[], weekStart: IsoDate, executor: typeof db | Tx = db): Promise<Map<number, WeeklyPayRow>> {
  if (!employeeIds.length) return new Map();
  const rows = await executor.select().from(weeklyPayPayments)
    .where(and(inArray(weeklyPayPayments.employeeId, employeeIds), eq(weeklyPayPayments.weekStart, weekStart), eq(weeklyPayPayments.status, 'ACTIVE')));
  return new Map(rows.map((r) => [r.employeeId, r]));
}

function weekFromKey(key: string | null | undefined, today: IsoDate): StaffWeek | null {
  if (!key) return lastEndedWeek(today);
  return isStaffWeekStart(key) ? staffWeekOf(key) : null;
}

const lineView = (l: WeeklyPayLine) => ({
  periodName: periodName(l.periodStart), from: l.from, to: l.to, range: l.from === l.to ? longDate(l.from) : `${longDate(l.from)} – ${longDate(l.to)}`,
  days: l.dates.length, dailyRate: l.dailyRate, amount: l.amount, dates: l.dates,
});

/** Layar Uang Mingguan: satu minggu, semua orang bertarif (atau sudah dibayar), status bayar, pilihan Bayar. */
export async function weeklyPayScreen(actor: Actor | null, weekKeyInput: string | null, now: Date = new Date()) {
  if (!actor || !hasAction(actor, 'weekly_pay.pay')) return null;
  const today = todayWib(now);
  const week = weekFromKey(weekKeyInput, today);
  if (!week) return null;
  const people = (await loadPeriodPeople(week.start, week.end, 'MONTHLY')).filter((p) => canSee(actor, p));
  const ids = people.map((p) => p.id);
  const [rates, payments, names] = await Promise.all([loadWeeklyRates(ids), allPaymentsOf(ids, week.start), accountNames()]);
  const places = await moneyPlaces();
  const rows = [];
  for (const person of people) {
    const mine = payments.filter((p) => p.employeeId === person.id);
    const active = mine.find((p) => p.status === 'ACTIVE') ?? null;
    const computed = await computeFor(person, week, rates, now);
    if (!computed.hasRate && !mine.length) continue;
    const problem = payerProblem(actor, person);
    const viewPay = (p: WeeklyPayRow) => ({
      id: p.id, amount: p.amount, days: p.days, moneyDate: longDate(p.moneyDate), method: PAY_METHOD_LABELS[p.method as PayMethod],
      place: places.find((s) => s.id === p.moneyPlaceId)?.name ?? '-', by: names.get(p.paidByAccountId) ?? '-', at: wibTime(p.createdAt),
      cancelled: p.status === 'CANCELLED' ? { reason: p.cancelReason, by: names.get(p.cancelledByAccountId ?? 0) ?? '-', at: wibTime(p.cancelledAt!) } : null,
    });
    const blocked = computed.forfeited ? 'Berhenti tanpa pemberitahuan: uang mingguan hangus.'
      : !computed.tracked ? 'Tidak diabsen di HRIS: hari hadir tidak bisa dihitung.'
        : computed.amount <= 0 ? (computed.inMonthly.length ? 'Hari hadir minggu ini sudah dibayar lewat gaji bulanan atau pelunasan gaji.' : 'Tidak ada hari Hadir minggu ini.') : null;
    rows.push({
      employeeId: person.id, name: person.name, branchName: person.branchName, positionName: person.positionName,
      lines: computed.lines.map(lineView), days: computed.days, amount: computed.amount,
      inMonthly: computed.inMonthly.map((m) => m.text),
      paid: active ? viewPay(active) : null,
      history: mine.filter((p) => p.status === 'CANCELLED').map(viewPay),
      blocked,
      canPay: !active && !blocked && !problem && payOpen(week, today),
      canCancel: Boolean(active) && !problem,
      payNote: active ? null : problem,
    });
  }
  rows.sort((a, b) => a.branchName.localeCompare(b.branchName, 'id') || a.name.localeCompare(b.name, 'id'));
  const choices: { start: IsoDate; label: string }[] = [];
  let cursor: StaffWeek | null = staffWeekOf(today);
  for (let i = 0; cursor && i < 10; i += 1) {
    choices.push({ start: cursor.start, label: `${weekLabel(cursor)}${cursor.start === lastEndedWeek(today).start ? ' (dibayar Selasa ini)' : ''}` });
    cursor = previousWeek(cursor);
  }
  if (!choices.some((c) => c.start === week.start)) choices.push({ start: week.start, label: weekLabel(week) });
  const sources = (await moneyPlaces({ payable: true })).map((s) => ({ id: s.id, name: s.name, method: s.method as PayMethod, methodLabel: PAY_METHOD_LABELS[s.method as PayMethod] }));
  return {
    week: { ...week, label: weekLabel(week), payDayText: longDate(week.payDay), open: payOpen(week, today) },
    choices, rows, sources, today,
    totals: {
      unpaid: rows.filter((r) => r.canPay).reduce((s, r) => s + r.amount, 0),
      paid: rows.reduce((s, r) => s + (r.paid?.amount ?? 0), 0),
    },
  };
}

async function allPaymentsOf(employeeIds: number[], weekStart: IsoDate): Promise<WeeklyPayRow[]> {
  if (!employeeIds.length) return [];
  return db.select().from(weeklyPayPayments)
    .where(and(inArray(weeklyPayPayments.employeeId, employeeIds), eq(weeklyPayPayments.weekStart, weekStart)))
    .orderBy(desc(weeklyPayPayments.createdAt));
}

export type WeeklyPayInput = {
  weekStart: unknown; employeeIds: unknown; sourceId: unknown; moneyDate: unknown; dateReason?: unknown; proofFileId?: unknown;
};
export type WeeklyPayOutcome = { employeeId: number; name: string; result: 'PAID' | 'FAILED'; text: string; amount: number };

/**
 * Bayar uang mingguan banyak orang sekaligus (satu Tempat Uang, satu tanggal uang, satu foto bukti).
 * Nominal dihitung ulang dari absen saat dibayar; tidak diketik. Satu orang satu minggu dibayar sekali.
 */
export async function payWeekly(actor: Actor | null, input: WeeklyPayInput, announce: ChangeAnnounce, now: Date = new Date())
  : Promise<ServiceResult<{ outcomes: WeeklyPayOutcome[] }>> {
  if (!actor || !hasAction(actor, 'weekly_pay.pay')) return fail(403, 'Hanya Finance, Pemilik, atau GM yang membayar uang mingguan.');
  if (!isStaffWeekStart(input.weekStart)) return fail(400, 'Minggu tidak sah.');
  const week = staffWeekOf(input.weekStart);
  const today = todayWib(now);
  if (!payOpen(week, today)) return fail(400, `Minggu ini baru bisa dibayar mulai ${longDate(week.payDay)}.`);
  const ids = Array.isArray(input.employeeIds) ? [...new Set(input.employeeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
  if (!ids.length) return fail(400, 'Pilih orang yang dibayar.');
  if (ids.length > 300) return fail(400, 'Paling banyak 300 orang sekali bayar.');
  const source = await payableMoneyPlace(input.sourceId);
  if (!source) return fail(400, 'Pilih tempat uang yang aktif.');
  const moneyDate = String(input.moneyDate ?? '');
  const dateReason = String(input.dateReason ?? '').trim() || null;
  const proofFileId = String(input.proofFileId ?? '').trim() || null;
  if (proofFileId && !(await filesUploadedBy(db as unknown as Tx, actor.accountId, [proofFileId])).length) return fail(400, 'Foto bukti tidak ditemukan. Unggah ulang.');
  const dateProblem = moneyDateProblem({ moneyDate, today, closedOn: week.payDay, reason: dateReason })?.replace('slip ditutup', 'hari bayar minggu ini');
  if (dateProblem) return fail(400, dateProblem);

  const people = await loadPeriodPeople(week.start, week.end, 'MONTHLY');
  const rates = await loadWeeklyRates(ids);
  const banks = source.method === 'TRANSFER' ? await bankAccountsOf(ids) : new Map();
  let batchId: number | null = null;
  const outcomes: WeeklyPayOutcome[] = [];
  for (const employeeId of ids) {
    const person = people.find((p) => p.id === employeeId);
    if (!person || !canSee(actor, person)) { outcomes.push({ employeeId, name: `#${employeeId}`, result: 'FAILED', text: 'Orang tidak ditemukan.', amount: 0 }); continue; }
    const out = (result: WeeklyPayOutcome['result'], text: string, amount = 0): WeeklyPayOutcome => ({ employeeId, name: person.name, result, text, amount });
    const problem = payerProblem(actor, person);
    if (problem) { outcomes.push(out('FAILED', problem)); continue; }
    const computed = await computeFor(person, week, rates, now);
    if (computed.forfeited) { outcomes.push(out('FAILED', 'Berhenti tanpa pemberitahuan: uang mingguan hangus.')); continue; }
    if (!computed.tracked) { outcomes.push(out('FAILED', 'Tidak diabsen di HRIS.')); continue; }
    if (computed.amount <= 0) { outcomes.push(out('FAILED', computed.inMonthly.length ? 'Hari hadir minggu ini sudah dibayar lewat gaji bulanan atau pelunasan gaji.' : 'Tidak ada hari Hadir minggu ini.')); continue; }
    const periodsPaid = computed.lines.filter((l) => l.dates.length > 0).map((l) => l.periodStart);
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`weekly-pay:${employeeId}:${week.start}`}))`);
        if ((await activeOf([employeeId], week.start, tx)).size) throw new Conflict('Sudah dibayar.');
        // Kunci baris slip bulanan periode yang dibayar supaya tidak bersamaan dengan Tutup slip (tahap 3).
        await lockSlipRows(tx, employeeId, periodsPaid);
        if ((await lockedSlipPeriods(employeeId, periodsPaid, tx)).size) throw new Conflict('Slip bulanan periodenya baru saja ditutup. Muat ulang.');
        if (batchId == null) {
          const [batch] = await tx.insert(payBatches).values({ paidByAccountId: actor.accountId, moneyPlaceId: source.id, moneyDate, dateReason, proofFileId }).returning({ id: payBatches.id });
          batchId = batch.id;
        }
        const lines = computed.lines.filter((l) => l.dates.length > 0);
        const [paid] = await tx.insert(weeklyPayPayments).values({
          employeeId, weekStart: week.start, weekEnd: week.end, batchId, days: computed.days, amount: computed.amount, lines,
          moneyDate, method: source.method, moneyPlaceId: source.id, accountTail: source.method === 'TRANSFER' ? tailDigits(banks.get(employeeId)?.accountNumber) : null,
          paidByAccountId: actor.accountId,
        }).returning({ id: weeklyPayPayments.id });
        const summary = { name: person.name, week: weekLabel(week), days: computed.days, amount: computed.amount, moneyDate, source: source.name, method: source.method, batchId };
        await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'weekly_pay_payment', entityId: paid.id, action: 'weekly_pay.pay', before: null, after: summary, reason: dateReason ?? undefined });
        const account = (await activeHrisAccounts([employeeId])).get(employeeId);
        if (account) {
          await notify(tx, [account], {
            kind: 'weekly_pay.paid', title: `Uang mingguan ${weekLabel(week)} ${rupiah(computed.amount)} sudah dibayar.`,
            body: `${computed.days} hari hadir. Tanggal ${longDate(moneyDate)} lewat ${PAY_METHOD_LABELS[source.method as PayMethod]}.`, entity: 'weekly_pay_payment', entityId: paid.id,
            link: mySlipLink(week.start),
          }, actor.accountId);
        }
      });
      outcomes.push(out('PAID', `${rupiah(computed.amount)} dibayar`, computed.amount));
    } catch (error) {
      if (error instanceof Conflict) { outcomes.push(out('FAILED', error.message)); continue; }
      if (String((error as { code?: string })?.code ?? (error as { cause?: { code?: string } })?.cause?.code) === '23505') { outcomes.push(out('FAILED', 'Sudah dibayar.')); continue; }
      throw error;
    }
  }
  const paid = outcomes.filter((o) => o.result === 'PAID');
  if (paid.length) {
    await db.transaction(async (tx) => announce(tx, actor.accountId, {
      what: `membayar uang mingguan ${weekLabel(week)}: ${paid.length} orang, ${rupiah(paid.reduce((s, o) => s + o.amount, 0))} dari ${source.name}`,
      link: `/payroll/weekly-pay?minggu=${week.start}`, entity: 'weekly_pay_payment', entityId: batchId ?? 0,
    }));
  }
  return { ok: true, data: { outcomes } };
}

/** Batal bayar (salah orang/nominal/tempat uang): catatan tetap ada, berstatus Dibatalkan; orangnya bisa dibayar ulang. */
export async function cancelWeeklyPay(actor: Actor | null, paymentId: number, reasonInput: unknown, announce: ChangeAnnounce): Promise<ServiceResult<{ effect: string }>> {
  const [payment] = await db.select().from(weeklyPayPayments).where(eq(weeklyPayPayments.id, paymentId));
  if (!payment) return fail(404, 'Pembayaran tidak ditemukan.');
  const week = staffWeekOf(payment.weekStart);
  const person = (await loadPeriodPeople(week.start, week.end, 'ANY')).find((p) => p.id === payment.employeeId);
  if (!person || !canSee(actor, person)) return fail(404, 'Pembayaran tidak ditemukan.');
  const problem = payerProblem(actor, person);
  if (problem) return fail(403, problem);
  const reason = String(reasonInput ?? '').trim();
  const reasonBad = reasonProblem(reason);
  if (reasonBad) return fail(400, reasonBad);
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(weeklyPayPayments).where(eq(weeklyPayPayments.id, paymentId)).for('update');
    if (!row || row.status !== 'ACTIVE') return fail(409, 'Pembayaran ini sudah dibatalkan.');
    // Tahap 3: uang mingguan yang sudah diperhitungkan di slip bulanan yang ditutup tidak bisa dibatalkan lagi.
    const periods = [...new Set((row.lines as WeeklyPayLine[]).map((l) => l.periodStart))];
    await lockSlipRows(tx, row.employeeId, periods);
    const locked = await lockedSlipPeriods(row.employeeId, periods, tx, 'cancel');
    if (locked.size) {
      return fail(409, `Slip bulanan ${[...locked].map(periodName).join(', ')} sudah ditutup dan sudah mengurangkan uang ini. Bila salah, buka kembali slip itu dulu.`);
    }
    await tx.update(weeklyPayPayments).set({ status: 'CANCELLED', cancelledAt: new Date(), cancelledByAccountId: actor!.accountId, cancelReason: reason })
      .where(eq(weeklyPayPayments.id, row.id));
    await recordAudit(tx, { actorAccountId: actor!.accountId, entity: 'weekly_pay_payment', entityId: row.id, action: 'weekly_pay.cancel', before: { amount: row.amount, status: 'ACTIVE' }, after: { status: 'CANCELLED' }, reason });
    const account = (await activeHrisAccounts([person.id])).get(person.id);
    if (account) {
      await notify(tx, [account], {
        kind: 'weekly_pay.cancelled', title: `Pembayaran uang mingguan ${weekLabel(week)} dibatalkan.`, body: `Alasan: ${reason}`, entity: 'weekly_pay_payment', entityId: row.id,
        link: mySlipLink(week.start),
      }, actor!.accountId);
    }
    await announce(tx, actor!.accountId, {
      what: `membatalkan uang mingguan ${person.name} ${weekLabel(week)} ${rupiah(row.amount)}: ${reason}`, link: `/payroll/weekly-pay?minggu=${week.start}`, entity: 'weekly_pay_payment', entityId: row.id,
    });
    return { ok: true as const, data: { effect: `Pembayaran ${rupiah(row.amount)} dibatalkan. ${person.name} bisa dibayar ulang.` } };
  });
}

/** Slip uang mingguan satu orang satu minggu (layar & cetak): rincian hari hadir per periode dan status bayar. */
export async function weeklyPaySlip(actor: Actor | null, employeeId: number, weekStart: string, now: Date = new Date()) {
  return slipOf(employeeId, weekStart, now, (person) => canSee(actor, person));
}

/** Link slip uang mingguan milik karyawan sendiri (Pendapatan Saya), dipakai notifikasi bayar/batal. */
export const mySlipLink = (weekStart: IsoDate) => `/earnings/weekly?minggu=${weekStart}`;

/**
 * Gaji 2 jenis tahap 4: slip uang mingguan MILIK SENDIRI (Pendapatan Saya). Hanya minggu yang sudah mulai,
 * dan hanya bila orangnya bertarif mingguan atau pernah dibayar minggu itu.
 */
export async function myWeeklyPaySlip(actor: Actor | null, weekStart: string, now: Date = new Date()) {
  if (!actor || !isStaffWeekStart(weekStart) || weekStart > todayWib(now)) return null;
  const data = await slipOf(actor.personId, weekStart, now, () => true);
  if (!data || !(data.paid || data.hasRate)) return null;
  return { ...data, month: await monthLink(actor.personId, staffWeekOf(weekStart), data.unpaidByPeriod) };
}

/**
 * Bagian "Hubungan dengan gaji sebulan" di slip mingguan MILIK SENDIRI (owner 8 Des 2026): gaji utama sebulan, uang mingguan
 * periode itu sampai minggu ini, dan tanggal sisa gaji dibayar. Hanya untuk karyawannya sendiri (kantor tidak melihat gaji di sini).
 */
async function monthLink(employeeId: number, week: StaffWeek, unpaidByPeriod: ReadonlyMap<IsoDate, number>) {
  const periodStart = periodStartOf(week.end);
  const [packages, paid, payDate] = await Promise.all([
    loadPackages([employeeId]),
    db.select().from(weeklyPayPayments).where(and(eq(weeklyPayPayments.employeeId, employeeId), eq(weeklyPayPayments.status, 'ACTIVE'))),
    monthlyPayDate(periodStart),
  ]);
  const pkg = packageOn(packages.get(employeeId) ?? [], periodStart) ?? packageOn(packages.get(employeeId) ?? [], periodEndOf(periodStart));
  const soFar = paid.filter((p) => p.weekStart <= week.start)
    .reduce((sum, p) => sum + (p.lines as WeeklyPayLine[]).filter((l) => l.periodStart === periodStart).reduce((s, l) => s + l.amount, 0), 0)
    + (unpaidByPeriod.get(periodStart) ?? 0);
  return { periodName: periodName(periodStart), main: pkg ? monthlyTotal(pkg.lines) : null, soFar, payDateText: longDate(payDate) };
}

/** Kotak tanggal satu minggu di slip mingguan: Hadir, Hadir di luar pembayaran ini (bertanda), tidak hadir (dicoret), atau belum lewat. */
function weekGrid(week: StaffWeek, present: ReadonlySet<IsoDate>, today: IsoDate, late: ReadonlyMap<IsoDate, string>) {
  const out: { date: IsoDate; text: string; state: 'PRESENT' | 'LATE_DAY' | 'ABSENT' | 'LATER'; tag: string | null }[] = [];
  for (let d = week.start; d <= week.end; d = addDays(d, 1)) {
    out.push({ date: d, text: shortDate(d), state: present.has(d) ? 'PRESENT' : late.has(d) ? 'LATE_DAY' : d < today ? 'ABSENT' : 'LATER', tag: late.get(d) ?? null });
  }
  return out;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const shortDate = (d: IsoDate) => `${Number(d.slice(8, 10))} ${SHORT_MONTHS[Number(d.slice(5, 7)) - 1]}`;

/** "11 hari hadir × Rp30.000" (dua tarif bila minggu terbelah dan tarifnya beda). */
function formulaOf(lines: readonly WeeklyPayLine[]): string {
  const byRate = new Map<number, number>();
  for (const l of lines) if (l.dates.length) byRate.set(l.dailyRate, (byRate.get(l.dailyRate) ?? 0) + l.dates.length);
  return [...byRate].map(([rate, days]) => `${days} hari hadir × ${rupiah(rate)}`).join(' + ');
}

async function slipOf(employeeId: number, weekStart: string, now: Date, allowed: (person: PayrollPerson) => boolean) {
  if (!isStaffWeekStart(weekStart)) return null;
  const week = staffWeekOf(weekStart);
  const person = (await loadPeriodPeople(week.start, week.end, 'MONTHLY')).find((p) => p.id === employeeId);
  if (!person || !allowed(person)) return null;
  const [active] = [...(await activeOf([employeeId], week.start)).values()];
  const places = active ? await moneyPlaces() : [];
  const names = active ? await accountNames() : new Map<number, string>();
  const computed = await computeFor(person, week, await loadWeeklyRates([employeeId]), now);
  const lines = active ? (active.lines as WeeklyPayLine[]) : computed.lines.filter((l) => l.dates.length > 0 || !computed.inMonthly.some((m) => m.periodStart === l.periodStart));
  const late = active ? await lateDaysFor(person, week, lines, now) : [];
  return {
    inMonthly: active ? late.map((g) => g.text) : computed.inMonthly.map((m) => m.text),
    payDayText: longDate(week.payDay),
    name: person.name, code: person.code, branchName: person.branchName, positionName: person.positionName,
    week: { start: week.start, label: weekLabel(week), payDayText: longDate(week.payDay) },
    lines: lines.map(lineView), days: lines.reduce((s, l) => s + l.dates.length, 0), amount: lines.reduce((s, l) => s + l.amount, 0),
    paid: active ? {
      moneyDate: longDate(active.moneyDate), method: PAY_METHOD_LABELS[active.method as PayMethod], place: places.find((s) => s.id === active.moneyPlaceId)?.name ?? '-',
      by: names.get(active.paidByAccountId) ?? '-', accountTail: active.accountTail,
    } : null,
    hasRate: computed.hasRate,
    forfeited: !active && computed.forfeited,
    printedAt: wibTime(now),
    formula: formulaOf(lines),
    grid: weekGrid(week, new Set(lines.flatMap((l) => l.dates)), todayWib(now), new Map(late.flatMap((g) => g.dates.map((d) => [d, lateDayTag(g.kind)] as const)))),
    /** Uang minggu ini yang BELUM dibayar per periode (untuk "uang mingguan sejauh ini"). */
    unpaidByPeriod: new Map<IsoDate, number>(active ? [] : lines.map((l) => [l.periodStart, l.amount])),
  };
}

/** Foto bukti pembayaran uang mingguan: hanya yang boleh membayar orangnya. */
export async function openWeeklyPayProof(actor: Actor | null, paymentId: number): Promise<string | null> {
  const [row] = await db.select({ employeeId: weeklyPayPayments.employeeId, weekStart: weeklyPayPayments.weekStart, proof: payBatches.proofFileId })
    .from(weeklyPayPayments).innerJoin(payBatches, eq(payBatches.id, weeklyPayPayments.batchId)).where(eq(weeklyPayPayments.id, paymentId));
  if (!row?.proof) return null;
  const week = staffWeekOf(row.weekStart);
  const person = (await loadPeriodPeople(week.start, week.end, 'ANY')).find((p) => p.id === row.employeeId);
  return person && canSee(actor, person) ? row.proof : null;
}

export type MyWeeklyState = 'PAID' | 'PENDING' | 'RUNNING' | 'LATE' | 'IN_MONTHLY' | 'FORFEITED' | 'UNTRACKED' | 'NONE';
export type MyWeeklyRow = {
  weekStart: IsoDate; label: string; state: MyWeeklyState; stateLabel: string; text: string;
  /** Hari Hadir dan uang bagian PERIODE INI saja (minggu yang melewati tanggal 25/26 terbelah dua). */
  days: number; amount: number;
  /** Minggu ini terbelah dua periode gaji. */
  split: boolean;
  /** Minggunya (Selasa–Senin, hari bayar) dan tanggal Hadir bagian periode ini (tampilan Gaji Saya, owner 8 Des 2026). */
  week: StaffWeek;
  presentDates: IsoDate[];
  /** Hari Hadir periode ini di luar pembayaran yang sudah diterima (absen dibetulkan sesudahnya). */
  lateNote: string | null;
};

const STATE_LABELS: Record<MyWeeklyState, string> = {
  PAID: 'Sudah diterima', PENDING: 'Akan dibayar', RUNNING: 'Minggu berjalan', LATE: 'Belum dibayar', IN_MONTHLY: 'Ikut gaji bulanan',
  FORFEITED: 'Hangus', UNTRACKED: 'Tidak dihitung', NONE: 'Tidak ada hari Hadir',
};

/**
 * Gaji 2 jenis tahap 4: daftar uang mingguan karyawan sendiri untuk satu periode gaji 26–25 (Pendapatan Saya › Ringkasan).
 * Tiap minggu Selasa–Senin yang menyentuh periode ini dan sudah mulai: sudah diterima (tanggal, cara), akan dibayar
 * Selasa kapan, atau ikut gaji bulanan. Null bila orangnya tidak bertarif mingguan dan belum pernah dibayar mingguan.
 */
export async function myWeeklyPays(personId: number, periodStart: IsoDate, now: Date = new Date()) {
  const today = todayWib(now);
  const periodEnd = periodEndOf(periodStart);
  const last = periodEnd < today ? periodEnd : today;
  if (last < STAFF_WEEKLY_FROM) return null;
  const weeks: StaffWeek[] = [];
  for (let w: StaffWeek | null = staffWeekOf(last); w && w.end >= periodStart; w = previousWeek(w)) weeks.push(w);
  const [payments, rates] = await Promise.all([
    db.select().from(weeklyPayPayments).where(and(eq(weeklyPayPayments.employeeId, personId), inArray(weeklyPayPayments.weekStart, weeks.map((w) => w.start)),
      eq(weeklyPayPayments.status, 'ACTIVE'))),
    loadWeeklyRates([personId]),
  ]);
  if (!payments.length && !(rates.get(personId) ?? []).some((r) => !r.cancelled && r.dailyRate > 0)) return null;
  const rows: MyWeeklyRow[] = [];
  for (const week of weeks) {
    const split = week.start < periodStart || week.end > periodEnd;
    const paid = payments.find((p) => p.weekStart === week.start);
    const base = { weekStart: week.start, label: weekLabel(week), split, week, lateNote: null };
    const person = (await loadPeriodPeople(week.start, week.end, 'MONTHLY')).find((p) => p.id === personId);
    if (paid) {
      const mine = (paid.lines as WeeklyPayLine[]).filter((l) => l.periodStart === periodStart);
      const late = person ? (await lateDaysFor(person, week, paid.lines as WeeklyPayLine[], now)).filter((g) => g.periodStart === periodStart) : [];
      if (!mine.length && !late.length) continue;
      rows.push({
        ...base, lateNote: late.map((g) => g.short).join('; ') || null, state: 'PAID', stateLabel: STATE_LABELS.PAID, days: mine.reduce((s, l) => s + l.dates.length, 0), amount: mine.reduce((s, l) => s + l.amount, 0),
        presentDates: mine.flatMap((l) => l.dates),
        text: `Diterima ${longDate(paid.moneyDate)} lewat ${PAY_METHOD_LABELS[paid.method as PayMethod]}${paid.accountTail ? ` ke rekening •••${paid.accountTail}` : ''}.`,
      });
      continue;
    }
    if (!person) continue;
    const computed = await computeFor(person, week, rates, now);
    if (!computed.hasRate) continue;
    const mine = computed.lines.filter((l) => l.periodStart === periodStart);
    const days = mine.reduce((s, l) => s + l.dates.length, 0);
    const amount = mine.reduce((s, l) => s + l.amount, 0);
    const inMonthly = computed.inMonthly.find((m) => m.periodStart === periodStart);
    const state: MyWeeklyState = computed.forfeited ? 'FORFEITED' : !computed.tracked ? 'UNTRACKED' : inMonthly && !days ? 'IN_MONTHLY'
      : !days ? 'NONE' : week.end >= today ? 'RUNNING' : today > week.payDay ? 'LATE' : 'PENDING';
    const text = {
      PAID: '',
      PENDING: `Akan dibayar Selasa, ${longDate(week.payDay)}. Angka masih bisa berubah bila absen dibetulkan.`,
      RUNNING: `Dihitung dari hari Hadir sampai hari ini. Dibayar Selasa, ${longDate(week.payDay)}.`,
      LATE: `Jadwal bayarnya Selasa, ${longDate(week.payDay)}, tetapi belum tercatat dibayar. Tanyakan ke Finance.`,
      IN_MONTHLY: inMonthly?.text ?? '',
      FORFEITED: 'Tidak dibayar: berhenti tanpa pemberitahuan.',
      UNTRACKED: 'Hari Hadir tidak bisa dihitung karena absen Anda tidak tercatat di HRIS minggu ini.',
      NONE: 'Tidak ada hari Hadir di minggu ini.',
    }[state];
    rows.push({
      ...base, state, stateLabel: STATE_LABELS[state], days, amount: state === 'FORFEITED' || state === 'IN_MONTHLY' ? 0 : amount, text,
      presentDates: state === 'FORFEITED' || state === 'IN_MONTHLY' ? [] : mine.flatMap((l) => l.dates),
    });
  }
  const paidRows = rows.filter((r) => r.state === 'PAID');
  return {
    rows,
    /** Tarif harian uang mingguan yang berlaku untuk periode ini. */
    rate: rateOn(rates.get(personId) ?? [], periodStart)?.dailyRate ?? 0,
    received: paidRows.reduce((s, r) => s + r.amount, 0),
    coming: rows.filter((r) => r.state === 'PENDING' || r.state === 'RUNNING' || r.state === 'LATE').reduce((s, r) => s + r.amount, 0),
  };
}
