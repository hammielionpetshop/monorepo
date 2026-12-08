import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { payBatches, salarySettlements } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { moneyPlaces, payableMoneyPlace } from '@/lib/money-places';
import { hasAction, recordAudit, type Actor, type ChangeAnnounce, type ServiceResult } from '@/modules/access';
import { activeHrisAccounts } from '@/modules/accounts';
import { bankAccountsOf, todayWib } from '@/modules/employees';
import { filesUploadedBy } from '@/modules/files';
import { notify } from '@/modules/notifications';
import type { Tx } from '@/modules/access';
import { PAY_METHOD_LABELS, moneyDateProblem, tailDigits, type PayMethod } from '../rules/payment';
import { isWeeklyPaidLine, reasonProblem, type SlipLine } from '../rules/payslip';
import { addDays, longDate, periodEndOf, periodName, periodStartOf, rupiah, type IsoDate } from '../rules/salary';
import { weekLabel } from '../rules/weekly-pay';
import { calendarDays, tenureText, upToProblem } from '../rules/settlement';
import { accountNames, loadPeriodPeople, type PayrollPerson } from './data';
import { monthlyPayDate } from './pay-date';
import { payerProblem } from './payment';
import { computeSlip, wibTime } from './payslip';
import { activeSettlementsOf, settledUpToByPeriod, type SettlementRow } from './settlement-data';
import { lockedSlipPeriods } from './weekly-paid';

// Pelunasan gaji s.d. tanggal (penggajian tahap 2, keputusan owner 7–8 Des 2026; spec
// docs/work/specs/2026-12-08-hris-pelunasan-gaji-design.md). Gaji periode berjalan dibayar penuh sampai tanggal X:
// hitungan slip yang sama dengan "gaji sampai hari ini" (gaji × hari kalender ÷ hari periode, potongan, bonus),
// dikurangi uang mingguan & pelunasan yang sudah diterima. Slip bulanan mengurangkannya (weekly-paid.ts), jadi
// potongan tidak terpotong dua kali. Hak: `payslip.pay` (Pemilik/GM). Tercatat di app Keuangan (sources.ts).

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });
class Conflict extends Error {}

const canSee = (actor: Actor | null, person: PayrollPerson) => Boolean(actor?.fullAccess && hasAction(actor, 'payslip.pay') && (!person.ownerOnly || actor.fullAccess));

export type SettlementComputation = {
  person: PayrollPerson;
  periodStart: IsoDate;
  /** Pendapatan s.d. tanggal (gaji tetap prorata + tambahan + bonus). */
  income: number;
  /** Uang mingguan & pelunasan sebelumnya yang dikurangkan. */
  alreadyPaid: number;
  /** Potongan yang terambil. */
  deducted: number;
  /** Yang dibayar sekarang (bersih). */
  amount: number;
  lines: SlipLine[];
  /** Sebab tidak bisa dibayar (selain hak), atau null. */
  blocked: string | null;
  /** Sudah dilunasi sampai tanggal ini (pelunasan aktif terakhir periode ini), atau null. */
  settledUpTo: IsoDate | null;
};

async function computeFor(person: PayrollPerson, upTo: IsoDate, settlements: readonly SettlementRow[], now: Date): Promise<SettlementComputation> {
  const periodStart = periodStartOf(upTo);
  const settledUpTo = settledUpToByPeriod(settlements, person.id).get(periodStart) ?? null;
  const base = { person, periodStart, income: 0, alreadyPaid: 0, deducted: 0, amount: 0, lines: [] as SlipLine[], settledUpTo };
  if (person.joinedOn > upTo) return { ...base, blocked: `Mulai bekerja ${longDate(person.joinedOn)}, sesudah tanggal ini.` };
  if (person.lastStatus?.kind === 'DEACTIVATE' && person.lastStatus.withoutNotice) return { ...base, blocked: 'Berhenti tanpa pemberitahuan: tidak dibayar pelunasan.' };
  if (settledUpTo && settledUpTo >= upTo) return { ...base, blocked: `Sudah dilunasi sampai ${longDate(settledUpTo)}.` };
  if ((await lockedSlipPeriods(person.id, [periodStart])).size) return { ...base, blocked: `Slip bulanan ${periodName(periodStart)} sudah ditutup: bayar lewat gaji bulanan.` };
  const result = await computeSlip(person, periodStart, now, upTo);
  if (!result) return { ...base, blocked: 'Belum ada gaji berlaku. Isi di Data Gaji.' };
  const c = result.computation;
  const lines = c.lines.filter((l) => l.section !== 'NOTE');
  const alreadyPaid = lines.filter(isWeeklyPaidLine).reduce((s, l) => s + l.taken, 0);
  const deducted = c.taken - alreadyPaid;
  const amount = Math.max(0, c.net);
  return {
    ...base, income: c.income, alreadyPaid, deducted, amount, lines,
    blocked: amount <= 0 ? 'Tidak ada yang perlu dibayar (pendapatan habis oleh potongan atau uang yang sudah diterima).' : null,
  };
}

const lineView = (l: SlipLine) => ({
  section: l.section, label: l.label, amount: l.section === 'INCOME' ? l.amount : l.taken,
  weekly: isWeeklyPaidLine(l), remaining: l.remaining, text: l.details?.text ?? null,
});

/** Layar Pelunasan Gaji: semua orang bergaji bulanan, gaji s.d. tanggal, potongan, yang sudah diterima, yang dibayar. */
export async function settlementScreen(actor: Actor | null, upToInput: string | null, now: Date = new Date()) {
  if (!actor?.fullAccess || !hasAction(actor, 'payslip.pay')) return null;
  const today = todayWib(now);
  const upTo = upToInput && /^\d{4}-\d{2}-\d{2}$/.test(upToInput) ? upToInput : addDays(today, -1);
  const problem = upToProblem(upTo, today);
  const periodStart = periodStartOf(upTo);
  const periodEnd = periodEndOf(periodStart);
  const people = (await loadPeriodPeople(periodStart, periodEnd, 'MONTHLY')).filter((p) => canSee(actor, p));
  const ids = people.map((p) => p.id);
  const [settlements, history, names, places] = await Promise.all([
    activeSettlementsOf(ids, periodStart),
    ids.length ? db.select().from(salarySettlements).where(and(inArray(salarySettlements.employeeId, ids), eq(salarySettlements.periodStart, periodStart)))
      .orderBy(desc(salarySettlements.createdAt)) : Promise.resolve([]),
    accountNames(),
    moneyPlaces(),
  ]);
  const rows = [];
  for (const person of people) {
    const computed = problem ? null : await computeFor(person, upTo, settlements, now);
    const payer = payerProblem(actor, person, 'payslip.pay');
    const mine = history.filter((h) => h.employeeId === person.id);
    const latest = settlements.filter((s) => s.employeeId === person.id).at(-1) ?? null;
    rows.push({
      employeeId: person.id, name: person.name, branchName: person.branchName, positionName: person.positionName,
      workStatus: person.workStatus === 'TRAINING' ? 'Training' : 'Karyawan', tenure: tenureText(person.joinedOn, upTo), joinedOn: longDate(person.joinedOn),
      income: computed?.income ?? 0, alreadyPaid: computed?.alreadyPaid ?? 0, deducted: computed?.deducted ?? 0, amount: computed?.amount ?? 0,
      lines: (computed?.lines ?? []).map(lineView),
      blocked: computed?.blocked ?? null,
      payNote: payer,
      canPay: Boolean(computed && !computed.blocked && !payer),
      settlements: mine.map((s) => ({
        id: s.id, upTo: longDate(s.upTo), amount: s.amount, moneyDate: longDate(s.moneyDate), method: PAY_METHOD_LABELS[s.method as PayMethod],
        place: places.find((p) => p.id === s.moneyPlaceId)?.name ?? '-', by: names.get(s.paidByAccountId) ?? '-', at: wibTime(s.createdAt),
        cancelled: s.status === 'CANCELLED' ? { reason: s.cancelReason, by: names.get(s.cancelledByAccountId ?? 0) ?? '-', at: wibTime(s.cancelledAt!) } : null,
        // Hanya pelunasan aktif TERAKHIR yang bisa dibatalkan (yang sesudahnya dihitung dengan mengurangkannya).
        canCancel: s.status === 'ACTIVE' && latest?.id === s.id && !payer,
      })),
    });
  }
  rows.sort((a, b) => a.branchName.localeCompare(b.branchName, 'id') || a.name.localeCompare(b.name, 'id'));
  const sources = (await moneyPlaces({ payable: true })).map((s) => ({ id: s.id, name: s.name, method: s.method as PayMethod, methodLabel: PAY_METHOD_LABELS[s.method as PayMethod] }));
  return {
    upTo, today, problem,
    range: { label: weekLabel({ start: periodStart, end: upTo }), days: calendarDays(periodStart, upTo), periodDays: calendarDays(periodStart, periodEnd), periodName: periodName(periodStart) },
    monthlyPayText: longDate(await monthlyPayDate(periodStart)),
    rows, sources,
    totals: { payable: rows.filter((r) => r.canPay).reduce((s, r) => s + r.amount, 0) },
  };
}

export type SettlementInput = { upTo: unknown; employeeIds: unknown; sourceId: unknown; moneyDate: unknown; dateReason?: unknown; proofFileId?: unknown };
export type SettlementOutcome = { employeeId: number; name: string; result: 'PAID' | 'FAILED'; text: string; amount: number };

/** Kunci baris slip bulanan orang ini untuk periode itu (urutan dengan Tutup slip yang juga mengunci barisnya). */
async function lockSlipRow(tx: Tx, employeeId: number, periodStart: IsoDate): Promise<void> {
  await tx.execute(sql`select id from hris.payslips where employee_id = ${employeeId} and kind = 'MONTHLY' and period_start = ${periodStart} for update`);
}

/**
 * Bayar pelunasan banyak orang sekaligus (satu Tempat Uang, satu tanggal uang, satu foto bukti).
 * Nominal dihitung ulang saat dibayar; tidak diketik.
 */
export async function paySettlement(actor: Actor | null, input: SettlementInput, announce: ChangeAnnounce, now: Date = new Date())
  : Promise<ServiceResult<{ outcomes: SettlementOutcome[] }>> {
  if (!actor?.fullAccess || !hasAction(actor, 'payslip.pay')) return fail(403, 'Hanya Pemilik atau GM yang membayar pelunasan gaji.');
  const today = todayWib(now);
  const upTo = String(input.upTo ?? '');
  const upToBad = upToProblem(upTo, today);
  if (upToBad) return fail(400, upToBad);
  const periodStart = periodStartOf(upTo);
  const ids = Array.isArray(input.employeeIds) ? [...new Set(input.employeeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
  if (!ids.length) return fail(400, 'Pilih orang yang dibayar.');
  if (ids.length > 300) return fail(400, 'Paling banyak 300 orang sekali bayar.');
  const source = await payableMoneyPlace(input.sourceId);
  if (!source) return fail(400, 'Pilih tempat uang yang aktif.');
  const moneyDate = String(input.moneyDate ?? '');
  const dateReason = String(input.dateReason ?? '').trim() || null;
  const proofFileId = String(input.proofFileId ?? '').trim() || null;
  if (proofFileId && !(await filesUploadedBy(db as unknown as Tx, actor.accountId, [proofFileId])).length) return fail(400, 'Foto bukti tidak ditemukan. Unggah ulang.');
  const dateProblem = moneyDateProblem({ moneyDate, today, closedOn: addDays(upTo, 1), reason: dateReason })?.replace('sebelum slip ditutup', 'sebelum hari sesudah tanggal pelunasan');
  if (dateProblem) return fail(400, dateProblem);

  const people = await loadPeriodPeople(periodStart, periodEndOf(periodStart), 'MONTHLY');
  const banks = source.method === 'TRANSFER' ? await bankAccountsOf(ids) : new Map();
  const rangeText = weekLabel({ start: periodStart, end: upTo });
  let batchId: number | null = null;
  const outcomes: SettlementOutcome[] = [];
  for (const employeeId of ids) {
    const person = people.find((p) => p.id === employeeId);
    if (!person || !canSee(actor, person)) { outcomes.push({ employeeId, name: `#${employeeId}`, result: 'FAILED', text: 'Orang tidak ditemukan.', amount: 0 }); continue; }
    const out = (result: SettlementOutcome['result'], text: string, amount = 0): SettlementOutcome => ({ employeeId, name: person.name, result, text, amount });
    const problem = payerProblem(actor, person, 'payslip.pay');
    if (problem) { outcomes.push(out('FAILED', problem)); continue; }
    try {
      const paidAmount = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`salary-settle:${employeeId}:${periodStart}`}))`);
        await lockSlipRow(tx, employeeId, periodStart);
        // Hitung di dalam kunci: pelunasan lain orang ini di periode yang sama tidak bisa menyelinap di antaranya.
        const computed = await computeFor(person, upTo, await activeSettlementsOf([employeeId], periodStart, tx), now);
        if (computed.blocked) throw new Conflict(computed.blocked);
        if (batchId == null) {
          const [batch] = await tx.insert(payBatches).values({ paidByAccountId: actor.accountId, moneyPlaceId: source.id, moneyDate, dateReason, proofFileId }).returning({ id: payBatches.id });
          batchId = batch.id;
        }
        const [paid] = await tx.insert(salarySettlements).values({
          employeeId, periodStart, upTo, batchId, income: computed.income, alreadyPaid: computed.alreadyPaid, deducted: computed.deducted,
          amount: computed.amount, lines: computed.lines, moneyDate, method: source.method,
          moneyPlaceId: source.id, accountTail: source.method === 'TRANSFER' ? tailDigits(banks.get(employeeId)?.accountNumber) : null,
          paidByAccountId: actor.accountId,
        }).returning({ id: salarySettlements.id });
        const summary = { name: person.name, range: rangeText, income: computed.income, alreadyPaid: computed.alreadyPaid, deducted: computed.deducted, amount: computed.amount, moneyDate, source: source.name, method: source.method, batchId };
        await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'salary_settlement', entityId: paid.id, action: 'salary_settlement.pay', before: null, after: summary, reason: dateReason ?? undefined });
        const account = (await activeHrisAccounts([employeeId])).get(employeeId);
        if (account) {
          await notify(tx, [account], {
            kind: 'salary_settlement.paid', title: `Gaji ${rangeText} ${rupiah(computed.amount)} sudah dibayar.`,
            body: `Pelunasan gaji sampai ${longDate(upTo)}. Tanggal ${longDate(moneyDate)} lewat ${PAY_METHOD_LABELS[source.method as PayMethod]}. Gaji bulanan nanti dikurangi jumlah ini.`,
            entity: 'salary_settlement', entityId: paid.id, link: '/earnings',
          }, actor.accountId);
        }
        return computed.amount;
      });
      outcomes.push(out('PAID', `${rupiah(paidAmount)} dibayar`, paidAmount));
    } catch (error) {
      if (error instanceof Conflict) { outcomes.push(out('FAILED', error.message)); continue; }
      if (String((error as { code?: string })?.code ?? (error as { cause?: { code?: string } })?.cause?.code) === '23505') { outcomes.push(out('FAILED', 'Sudah dibayar.')); continue; }
      throw error;
    }
  }
  const paid = outcomes.filter((o) => o.result === 'PAID');
  if (paid.length) {
    await db.transaction(async (tx) => announce(tx, actor.accountId, {
      what: `membayar pelunasan gaji ${rangeText}: ${paid.length} orang, ${rupiah(paid.reduce((s, o) => s + o.amount, 0))} dari ${source.name}`,
      link: `/payroll/settle?sampai=${upTo}`, entity: 'salary_settlement', entityId: batchId ?? 0,
    }));
  }
  return { ok: true, data: { outcomes } };
}

/** Batal bayar pelunasan (salah orang/nominal/tempat uang): hanya pelunasan aktif terakhir orang itu di periodenya. */
export async function cancelSettlement(actor: Actor | null, id: number, reasonInput: unknown, announce: ChangeAnnounce): Promise<ServiceResult<{ effect: string }>> {
  if (!actor?.fullAccess || !hasAction(actor, 'payslip.pay')) return fail(403, 'Hanya Pemilik atau GM yang membatalkan pelunasan gaji.');
  const [row] = await db.select().from(salarySettlements).where(eq(salarySettlements.id, id));
  if (!row) return fail(404, 'Pelunasan tidak ditemukan.');
  const person = (await loadPeriodPeople(row.periodStart, periodEndOf(row.periodStart), 'ANY')).find((p) => p.id === row.employeeId);
  if (!person || !canSee(actor, person)) return fail(404, 'Pelunasan tidak ditemukan.');
  const problem = payerProblem(actor, person, 'payslip.pay');
  if (problem) return fail(403, problem);
  const reason = String(reasonInput ?? '').trim();
  const reasonBad = reasonProblem(reason);
  if (reasonBad) return fail(400, reasonBad);
  const rangeText = weekLabel({ start: row.periodStart, end: row.upTo });
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`salary-settle:${row.employeeId}:${row.periodStart}`}))`);
    await lockSlipRow(tx, row.employeeId, row.periodStart);
    const [current] = await tx.select().from(salarySettlements).where(eq(salarySettlements.id, id)).for('update');
    if (!current || current.status !== 'ACTIVE') return fail(409, 'Pelunasan ini sudah dibatalkan.');
    const later = (await activeSettlementsOf([row.employeeId], row.periodStart, tx)).filter((s) => s.id !== id && (s.upTo > row.upTo || s.createdAt > row.createdAt));
    if (later.length) return fail(409, `Ada pelunasan sesudahnya (sampai ${longDate(later[later.length - 1].upTo)}) yang dihitung dengan mengurangkan ini. Batalkan yang terakhir dulu.`);
    if ((await lockedSlipPeriods(row.employeeId, [row.periodStart], tx, 'cancel')).size) {
      return fail(409, `Slip bulanan ${periodName(row.periodStart)} sudah ditutup dan sudah mengurangkan uang ini. Bila salah, buka kembali slip itu dulu.`);
    }
    await tx.update(salarySettlements).set({ status: 'CANCELLED', cancelledAt: new Date(), cancelledByAccountId: actor.accountId, cancelReason: reason })
      .where(eq(salarySettlements.id, id));
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'salary_settlement', entityId: id, action: 'salary_settlement.cancel', before: { amount: row.amount, status: 'ACTIVE' }, after: { status: 'CANCELLED' }, reason });
    const account = (await activeHrisAccounts([person.id])).get(person.id);
    if (account) {
      await notify(tx, [account], {
        kind: 'salary_settlement.cancelled', title: `Pembayaran gaji ${rangeText} dibatalkan.`, body: `Alasan: ${reason}`,
        entity: 'salary_settlement', entityId: id, link: '/earnings',
      }, actor.accountId);
    }
    await announce(tx, actor.accountId, {
      what: `membatalkan pelunasan gaji ${person.name} ${rangeText} ${rupiah(row.amount)}: ${reason}`, link: `/payroll/settle?sampai=${row.upTo}`,
      entity: 'salary_settlement', entityId: id,
    });
    return { ok: true as const, data: { effect: `Pelunasan ${rupiah(row.amount)} dibatalkan. ${person.name} bisa dibayar ulang.` } };
  });
}

/** Slip pelunasan (layar & cetak): rincian saat dibayar. Pemilik/GM, atau orangnya sendiri. */
export async function settlementSlip(actor: Actor | null, id: number, now: Date = new Date()) {
  if (!actor) return null;
  const [row] = await db.select().from(salarySettlements).where(eq(salarySettlements.id, id));
  if (!row) return null;
  const person = (await loadPeriodPeople(row.periodStart, periodEndOf(row.periodStart), 'ANY')).find((p) => p.id === row.employeeId);
  if (!person) return null;
  if (actor.personId !== person.id && !canSee(actor, person)) return null;
  const [names, places] = await Promise.all([accountNames(), moneyPlaces()]);
  return {
    name: person.name, code: person.code, branchName: person.branchName, positionName: person.positionName,
    range: weekLabel({ start: row.periodStart, end: row.upTo }), periodName: periodName(row.periodStart),
    days: calendarDays(row.periodStart, row.upTo), periodDays: calendarDays(row.periodStart, periodEndOf(row.periodStart)),
    income: row.income, alreadyPaid: row.alreadyPaid, deducted: row.deducted, amount: row.amount,
    lines: (row.lines as SlipLine[]).map(lineView),
    paid: {
      moneyDate: longDate(row.moneyDate), method: PAY_METHOD_LABELS[row.method as PayMethod], place: places.find((p) => p.id === row.moneyPlaceId)?.name ?? '-',
      by: names.get(row.paidByAccountId) ?? '-', accountTail: row.accountTail,
    },
    cancelled: row.status === 'CANCELLED' ? { reason: row.cancelReason, by: names.get(row.cancelledByAccountId ?? 0) ?? '-', at: wibTime(row.cancelledAt!) } : null,
    monthlyPayText: longDate(await monthlyPayDate(row.periodStart)),
    printedAt: wibTime(now),
  };
}
