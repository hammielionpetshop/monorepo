import { and, asc, desc, eq, gt, gte, inArray, like, lt, lte, or, sql } from 'drizzle-orm';
import {
  bonusEntries, bonusTypes, deductionCarryovers, fundEntries, inventoryLosses, manualCashShortages, otherDeductionInstallments, otherDeductions,
  otherDeductionTypes, otherReceivables, payslipLines, payslipObjections, payslipPayments, payslipSteps, payslips, tripWageValues,
} from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, listEmployeesWithAnyAction, recordAudit, type Actor, type ChangeAnnounce, type ServiceResult } from '@/modules/access';
import { activeHrisAccounts } from '@/modules/accounts';
import { advanceSlipItems, markAdvanceLines } from '@/modules/advances';
import { slipHoldFacts } from '@/modules/attendance';
import { placementOn, todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { settingOn } from '@/modules/settings';
import { LINE_LABELS, dayOffGrantOn } from '../rules/attendance-pay';
import { entryKindLabel } from '../rules/bonus';
import { GROUP_LABELS, type DeductionGroup } from '../rules/deductions';
import {
  PAYSLIP_FROM, SLIP_STATUS_LABELS, WEEKLY_EXCESS_KIND, applyResignFine, isWeeklyPaidLine, attendanceInputs, buildSlip, closeOpensAt, closeWindowOpen, correctionInputs, dayOffGrantNote, fundMovements, holdsFrom,
  lastSlipLeftovers, objectionUntil, reasonProblem, slipNumber,
  type DeductionInput, type IncomeInput, type SlipComputation, type SlipHold, type SlipLine, type SlipLineDetails, type SlipStatus,
} from '../rules/payslip';
import { addPeriods, longDate, packageOn, periodEndOf, periodStartOf, rupiah, type IsoDate } from '../rules/salary';
import {
  WEEKLY_SLIP_FROM, isWeeklyKind, parsePeriodKey, weekKey, weeklyReminderDue, weeklySlipNumber,
  SLIP_KIND_LABELS, type SlipKind,
} from '../rules/wage-week';
import { prevWeek, weekOf, weekStartsBetween, type WeekRange } from '@/modules/logistics';
import { computeAttendancePay } from './attendance-pay';
import { shortageAmountsOf } from './cash-shortages';
import { accountNames, loadPackages, loadPeriodPeople, type PayrollPerson } from './data';
import { fineRefundItems, fineSlipItems, waivedFineCarries } from './driver-fine-slip';
import { loadTimelines } from './deduction-data';
import { lockFunds } from './funds';
import { lossSplitOf } from './losses';
import { slippedSourceKeys } from './slip-state';
import { soSlipItems } from './so-variance';
import { loadWeekRegimes, slipEndOf, slipPhrase, slipRangeText, weeklyCloseOpens } from './slip-period';
import { computeWeeklySlip, ensureWeeklySkeletons, weeklyLastOf, weeklyPeople, type WeeklyResult } from './weekly-slip';
import { weeklyInMonthlyNotes, weeklyPaidForSlip } from './weekly-paid';
import { monthlyPayDate } from './pay-date';

// Periode Slip, Slip, penahan, dan langkah tutup (spec L4e-1). Satu penghitung `computeSlip` dipakai semua layar dan langkah tutup.

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

/** Mode uji tutup slip (spec L4e §3.4, §9 butir 3): hanya di staging (penanda staging yang sudah dipasang compose). */
export const payslipTestMode = () => process.env.AUTH_COOKIE_ENV === 'staging';

export const periodLabel = (start: IsoDate) => `${longDate(start)} – ${longDate(periodEndOf(start))}`;
const timeFormat = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const wibTime = (d: Date) => timeFormat.format(d);

async function openDayOf(periodStart: IsoDate): Promise<number> {
  return Number(await settingOn<number>('payroll.slip_close_open_day', periodStart)) || 29;
}

/** Periode yang slip orang ini sudah ditutup. */
async function closedPeriodsOf(employeeId: number): Promise<Set<IsoDate>> {
  const rows = await db.select({ periodStart: payslips.periodStart }).from(payslips)
    .where(and(eq(payslips.employeeId, employeeId), eq(payslips.kind, 'MONTHLY'), eq(payslips.status, 'CLOSED')));
  return new Set(rows.map((r) => r.periodStart));
}

/**
 * Periode sumber yang masuk slip P (GAJ-50, 86): P sendiri, ditambah periode sebelumnya yang slipnya sudah ditutup berturut-turut
 * tepat sebelum P (sumber yang disahkan sesudah slip periodenya ditutup ikut slip terbuka berikutnya).
 */
function sourcePeriods(periodStart: IsoDate, closed: Set<IsoDate>): IsoDate[] {
  const list = [periodStart];
  let prev = addPeriods(periodStart, -1);
  while (prev >= PAYSLIP_FROM && closed.has(prev)) {
    list.push(prev);
    prev = addPeriods(prev, -1);
  }
  return list;
}

const isOwnerOrGm = (person: PayrollPerson) => person.isOwnerPosition || person.isGmPosition;
const origin = (q: IsoDate, p: IsoDate) => (q === p ? null : q);

export type SlipResult = {
  computation: SlipComputation;
  stop: IsoDate;
  /** Slip terakhir (GAJ-82): orang berhenti di periode ini. */
  last: boolean;
  /** Berhenti tanpa pemberitahuan (GAJ-58): bonus Hangus dan bersih menjadi denda. */
  withoutNotice: boolean;
  /** Bonus Disahkan yang menjadi Hangus saat ditutup. */
  forfeitBonusIds: number[];
  /** Sisa potongan dari sumber yang sudah ditiadakan (keberatan): tidak diambil, ditandai batal saat ditutup. */
  voidCarryIds: number[];
};

/** Slip terakhir: hari nonaktif (sehari sesudah hari terakhir bekerja) jatuh di dalam periode atau tepat sehari sesudahnya. */
export function lastSlipOf(person: Pick<PayrollPerson, 'lastStatus'>, periodStart: IsoDate): boolean {
  const s = person.lastStatus;
  return s?.kind === 'DEACTIVATE' && s.effectiveOn > periodStart && s.effectiveOn <= addDays(periodEndOf(periodStart), 1);
}

/** Jumlah hari kalender dari `from` sampai `to` (keduanya ikut). */
const calendarDays = (from: IsoDate, to: IsoDate) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/**
 * Hitung slip satu orang satu periode (GAJ-91, spec L4e §3.2). Tidak menyimpan apa pun. Null = belum ada gaji berlaku.
 * Pendapatan: kehadiran + bonus Disahkan. Potongan: (a) kehadiran; (b) kehilangan, minus kas; (c) cicilan Potongan Lain,
 * koreksi bonus minus; sisa dari slip sebelumnya diambil lebih dulu di kelompoknya. L4e-2: Koreksi Periode Lalu,
 * pengembalian potongan yang ditiadakan sesudah terpotong, seluruh sisa cicilan di slip terakhir, Hangus + denda GAJ-58.
 */
export async function computeSlip(person: PayrollPerson, periodStart: IsoDate, now: Date = new Date(), upTo?: IsoDate): Promise<SlipResult | null> {
  const pay = await computeAttendancePay(person, periodStart, now, upTo);
  if (!pay) return null;
  const end = periodEndOf(periodStart);
  const periods = sourcePeriods(periodStart, await closedPeriodsOf(person.id));
  const oldest = periods[periods.length - 1];
  const last = lastSlipOf(person, periodStart);
  const withoutNotice = last && Boolean(person.lastStatus?.withoutNotice);
  const forfeitBonusIds: number[] = [];
  const voidCarryIds: number[] = [];
  const att = attendanceInputs(pay.lines, periodStart, LINE_LABELS);
  if (upTo && upTo < end) {
    // Tampilan karyawan "gaji sampai hari ini": sebut rentang hari kalender yang dihitung di baris gaji tetap.
    const from = person.joinedOn > periodStart ? person.joinedOn : periodStart;
    const base = att.income.find((i) => i.lineKind === 'BASE');
    if (base && from <= upTo) base.label = `Gaji tetap ${longDate(from)} – ${longDate(upTo)} (${calendarDays(from, upTo)} dari ${calendarDays(periodStart, end)} hari)`;
  }
  const income: IncomeInput[] = [...att.income];
  const deductions: DeductionInput[] = [...att.deductions];

  // Bonus Disahkan yang belum masuk slip tertutup (GAJ-86).
  const bonusRows = await db.select({ entry: bonusEntries, typeName: bonusTypes.name }).from(bonusEntries)
    .leftJoin(bonusTypes, eq(bonusTypes.id, bonusEntries.typeId))
    .where(and(eq(bonusEntries.employeeId, person.id), eq(bonusEntries.status, 'APPROVED'), inArray(bonusEntries.periodStart, periods)))
    .orderBy(asc(bonusEntries.occurredOn), asc(bonusEntries.id));
  const bonusGroups = new Map<string, IncomeInput & { ids: number[]; count: number }>();
  for (const { entry, typeName } of bonusRows) {
    const label = entryKindLabel(entry.kind, typeName);
    if (withoutNotice && entry.amount > 0) {
      // Bonus Hitung SO tidak pernah hangus (SO-5, G4): tidak masuk slip ini (bersihnya jadi denda), tetap Disahkan
      // sehingga dibayar lewat tagihan luar slip sesudah slip terakhir dibayar.
      if (entry.kind === 'SO_HELP') continue;
      // GAJ-58: bonus yang belum masuk slip menjadi Hangus (dana terpesan dilepas saat ditutup).
      forfeitBonusIds.push(entry.id);
      continue;
    }
    if (entry.amount < 0) {
      deductions.push({
        group: 'c', sourceKey: `bonus:${entry.id}`, lineKind: 'BONUS_CORRECTION', label: `Koreksi bonus ${label.toLowerCase()}`, date: entry.occurredOn,
        amount: -entry.amount, originPeriod: origin(entry.periodStart, periodStart), details: { text: entry.note ?? undefined, bonusIds: [entry.id] },
      });
      continue;
    }
    const key = `bonus:${entry.kind}:${entry.typeId ?? ''}:${entry.fund}:${entry.periodStart}`;
    const group = bonusGroups.get(key) ?? {
      sourceKey: key, lineKind: entry.kind, label: `Bonus ${label.toLowerCase()}${entry.fund === 'DISCIPLINE_FUND' ? ' (Dana Disiplin)' : ''}`,
      amount: 0, originPeriod: origin(entry.periodStart, periodStart), details: {}, ids: [], count: 0,
    };
    group.amount += entry.amount;
    group.ids.push(entry.id);
    group.count += 1;
    bonusGroups.set(key, group);
  }
  for (const g of bonusGroups.values()) {
    const details: SlipLineDetails = { text: `${g.count} baris Buku Bonus`, bonusIds: g.ids, link: `/payroll/${person.id}/bonuses?periode=${g.originPeriod ?? periodStart}` };
    if (g.sourceKey.includes(':DISCIPLINE_FUND:')) details.fund = 'DISCIPLINE_FUND';
    income.push({ sourceKey: g.sourceKey, lineKind: g.lineKind, label: g.label, amount: g.amount, originPeriod: g.originPeriod, details });
  }

  // Potongan di luar kehadiran; jabatan Pemilik dan GM tidak dikenai (GAJ-09).
  if (!isOwnerOrGm(person)) {
    const candidates: DeductionInput[] = [];
    const losses = await db.select().from(inventoryLosses).where(and(eq(inventoryLosses.status, 'ACTIVE'), gte(inventoryLosses.foundOn, oldest), lte(inventoryLosses.foundOn, end)));
    for (const loss of losses) {
      const q = periodStartOf(loss.foundOn);
      if (!periods.includes(q)) continue;
      const share = (await lossSplitOf(loss.branchId, loss.foundOn, loss.amount, loss.id))?.shares.find((s) => s.employeeId === person.id);
      if (share?.amount) {
        candidates.push({
          group: 'b', sourceKey: `loss:${loss.id}`, lineKind: 'LOSS', label: `Kehilangan barang ${longDate(loss.foundOn)}`, date: loss.foundOn, amount: share.amount,
          originPeriod: origin(q, periodStart),
          details: { text: `Barang hilang di cabang ${rupiah(loss.amount)} (${loss.description}); ini bagian Anda.`, link: `/deductions/lost-items/${loss.id}` },
        });
      }
    }
    for (const q of periods) {
      const shortage = await shortageAmountsOf(person.id, q);
      if (shortage.pos.net > 0) {
        // Minus POS disahkan sesudah slip periodenya ditutup: hanya selisih yang belum terpotong (spec L4e §3.2).
        const already = await db.select({ total: sql<number>`coalesce(sum(${payslipLines.amount}), 0)::int` }).from(payslipLines)
          .innerJoin(payslips, eq(payslips.id, payslipLines.payslipId))
          .where(and(eq(payslipLines.employeeId, person.id), like(payslipLines.sourceKey, `pos:${q}%`), eq(payslipLines.status, 'ACTIVE'), eq(payslips.status, 'CLOSED')));
        const done = Number(already[0]?.total ?? 0);
        const amount = shortage.pos.net - done;
        if (amount > 0) {
          candidates.push({
            group: 'b', sourceKey: done ? `pos:${q}@${periodStart}` : `pos:${q}`, lineKind: 'POS_SHORTAGE',
            label: `Minus kas POS (minus ${rupiah(shortage.pos.minus)} − lebih ${rupiah(shortage.pos.plus)})`, date: periodEndOf(q), amount,
            originPeriod: origin(q, periodStart), details: { link: '/deductions/cash-shortages' },
          });
        }
      }
      for (const m of shortage.manual) {
        candidates.push({
          group: 'b', sourceKey: `manual:${m.id}`, lineKind: 'MANUAL_SHORTAGE', label: `Minus kas ${longDate(m.occurredOn)}`, date: m.occurredOn, amount: m.amount,
          originPeriod: origin(q, periodStart), details: { text: m.reason, link: '/deductions/cash-shortages' },
        });
      }
    }
    const due = await db.select({
      id: otherDeductionInstallments.id, amount: otherDeductionInstallments.amount, sequence: otherDeductionInstallments.sequence, periodStart: otherDeductionInstallments.periodStart,
      total: otherDeductions.installments, createdAt: otherDeductions.createdAt, typeName: otherDeductionTypes.name, reason: otherDeductions.reason,
    }).from(otherDeductionInstallments).innerJoin(otherDeductions, eq(otherDeductions.id, otherDeductionInstallments.deductionId))
      .innerJoin(otherDeductionTypes, eq(otherDeductionTypes.id, otherDeductions.typeId))
      // Slip terakhir: seluruh sisa cicilan ikut (GAJ-82), termasuk yang terjadwal sesudah periode ini.
      .where(and(eq(otherDeductions.employeeId, person.id), eq(otherDeductions.status, 'ACTIVE'),
        last ? or(inArray(otherDeductionInstallments.periodStart, periods), gt(otherDeductionInstallments.periodStart, periodStart)) : inArray(otherDeductionInstallments.periodStart, periods),
        sql`${otherDeductionInstallments.cancelledAt} is null`));
    for (const d of due) {
      const early = d.periodStart > periodStart;
      candidates.push({
        group: 'c', sourceKey: `other:${d.id}`, lineKind: 'OTHER', label: `${d.typeName} (cicilan ${d.sequence} dari ${d.total})${early ? ', dipercepat karena slip terakhir' : ''}`,
        date: d.createdAt.toISOString().slice(0, 10), amount: d.amount, originPeriod: early ? null : origin(d.periodStart, periodStart), details: { text: d.reason, link: '/deductions/other' },
      });
    }
    // Selisih SO Bulanan (kelompok b) dan denda terlambat SO (kelompok a), SO-4.
    candidates.push(...await soSlipItems(person.id, periods, periodStart, now));
    const slipped = await slippedSourceKeys(candidates.map((c) => c.sourceKey), person.id);
    deductions.push(...candidates.filter((c) => !slipped.has(c.sourceKey)));
    // Denda driver & kenek (kelompok a, L7c) orang Bulanan yang ikut trip: periode tanggal kejadian, atau slip berikutnya.
    const fines = await fineSlipItems(person.id, { from: oldest, to: end }, (d) => origin(periodStartOf(d), periodStart));
    deductions.push(...fines.filter((f) => periods.includes(periodStartOf(f.date))));
  }

  // Cicilan kasbon (kelompok d, DRV-133): semua orang berslip utama, termasuk Pemilik dan GM (kasbon bukan potongan GAJ-09).
  const advanceItems = await advanceSlipItems(person.id, periods, periodStart, last);
  const advanceSlipped = await slippedSourceKeys(advanceItems.map((i) => i.sourceKey), person.id);
  deductions.push(...advanceItems.filter((i) => !advanceSlipped.has(i.sourceKey)));

  // Sisa potongan dari slip sebelumnya (GAJ-52, 75), termasuk slip mingguan orang yang berganti slip utama (DRV-140).
  const carries = await db.select({ carry: deductionCarryovers }).from(deductionCarryovers)
    .innerJoin(payslips, eq(payslips.id, deductionCarryovers.fromPayslipId))
    .where(and(eq(deductionCarryovers.employeeId, person.id), eq(deductionCarryovers.status, 'CARRIED'), inArray(payslips.kind, ['MONTHLY', 'WEEKLY']), sql`${payslips.periodStart} < ${periodStart}`));
  const waived = await waivedSources(carries.map((c) => c.carry.sourceKey).filter((k): k is string => Boolean(k)));
  const waivedFines = await waivedFineCarries(carries.map((c) => c.carry));
  for (const { carry } of carries) {
    if ((carry.sourceKey && waived.has(carry.sourceKey)) || waivedFines.has(carry.id)) {
      voidCarryIds.push(carry.id);
      continue;
    }
    deductions.push({
      group: carry.deductionGroup as DeductionGroup, sourceKey: `carry:${carry.id}`, lineKind: carry.lineKind, label: carry.label, date: carry.originPeriod,
      amount: carry.amount, originPeriod: carry.originPeriod, carried: true,
      details: { carryId: carry.id, text: 'Sisa potongan dari slip sebelumnya', ...(carry.sourceKey ? { originKey: carry.sourceKey } : {}) },
    });
  }

  // Koreksi Periode Lalu dan pengembalian potongan (L4e-2): hanya di slip terbuka paling awal orang itu.
  const adjust = await pastAdjustments(person, periodStart, now);
  income.push(...adjust.income);
  deductions.push(...adjust.deductions);
  const [earlierOpen] = await db.select({ id: payslips.id }).from(payslips)
    .where(and(eq(payslips.employeeId, person.id), eq(payslips.kind, 'MONTHLY'), eq(payslips.status, 'ESTIMATE'), lt(payslips.periodStart, periodStart))).limit(1);
  if (!earlierOpen) income.push(...await fineRefundItems(person.id));

  const stop = person.lastStatus?.kind === 'DEACTIVATE' && person.lastStatus.effectiveOn <= end && person.lastStatus.effectiveOn > periodStart
    ? addDays(person.lastStatus.effectiveOn, -1) : end;
  // Gaji 2 jenis (tahap 3): uang mingguan yang sudah dibayar untuk hari-hari periode ini diambil paling dulu; bersih = gaji bulanan.
  const weeklyPaid = await weeklyPaidForSlip(person.id, periodStart);
  const built = buildSlip(income, deductions, weeklyPaid);
  const computation = withoutNotice ? applyResignFine(built, end) : built;
  // Catatan hari hadir yang tidak dibayar mingguan (uangnya ada di gaji bulanan ini); hanya keterangan, angka tidak berubah.
  if (!withoutNotice) computation.lines.push(...await weeklyInMonthlyNotes(person.id, periodStart, weeklyPaid, now));
  const grant = dayOffGrantOn(periodStart);
  if (grant != null && pay.grantedDaysOff) computation.lines.push(dayOffGrantNote(pay.grantedDaysOff, grant, addPeriods(periodStart, 1)));
  return { computation, stop, last, withoutNotice, forfeitBonusIds, voidCarryIds };
}

/** Baris tersimpan (versi berlaku) slip tertutup orang ini yang kunci sumbernya cocok pola `like`. */
async function closedLinesLike(employeeId: number, pattern: string) {
  return db.select({ line: payslipLines }).from(payslipLines).innerJoin(payslips, eq(payslips.id, payslipLines.payslipId))
    .where(and(eq(payslipLines.employeeId, employeeId), like(payslipLines.sourceKey, pattern), eq(payslipLines.status, 'ACTIVE'),
      eq(payslips.status, 'CLOSED'), sql`${payslipLines.version} = ${payslips.version}`))
    .then((rows) => rows.map((r) => r.line));
}

/**
 * Sumber potongan yang sudah ditiadakan lewat keberatan (L4c, GAJ-81): cicilan Potongan Lain berstatus Ditiadakan dan
 * minus kas catat tangan Ditiadakan. Minus kas POS dihitung terpisah per periode (selisih bersih).
 */
async function waivedSources(keys: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>();
  const ids = (prefix: string) => keys.filter((k) => k.startsWith(prefix)).map((k) => Number(k.slice(prefix.length))).filter(Number.isInteger);
  const other = ids('other:');
  if (other.length) {
    const rows = await db.select({ id: otherDeductionInstallments.id }).from(otherDeductionInstallments)
      .innerJoin(otherDeductions, eq(otherDeductions.id, otherDeductionInstallments.deductionId))
      .where(and(inArray(otherDeductionInstallments.id, other), eq(otherDeductions.status, 'WAIVED')));
    for (const r of rows) out.add(`other:${r.id}`);
  }
  const manual = ids('manual:');
  if (manual.length) {
    const rows = await db.select({ id: manualCashShortages.id }).from(manualCashShortages).where(and(inArray(manualCashShortages.id, manual), eq(manualCashShortages.status, 'WAIVED')));
    for (const r of rows) out.add(`manual:${r.id}`);
  }
  return out;
}

/**
 * Koreksi Periode Lalu (GAJ-L11) dan koreksi plus keberatan (spec L4e §3.7), dihitung untuk slip terbuka paling awal
 * orang itu supaya tidak muncul di dua slip sekaligus. Dibandingkan dengan baris versi berlaku slip-slip tertutupnya.
 */
export async function pastAdjustments(person: PayrollPerson, periodStart: IsoDate, now: Date): Promise<{ income: IncomeInput[]; deductions: DeductionInput[] }> {
  const empty = { income: [], deductions: [] };
  const [earlierOpen] = await db.select({ id: payslips.id }).from(payslips)
    .where(and(eq(payslips.employeeId, person.id), eq(payslips.kind, 'MONTHLY'), eq(payslips.status, 'ESTIMATE'), lt(payslips.periodStart, periodStart))).limit(1);
  if (earlierOpen) return empty;
  const closed = await db.select().from(payslips)
    .where(and(eq(payslips.employeeId, person.id), eq(payslips.kind, 'MONTHLY'), eq(payslips.status, 'CLOSED'), lt(payslips.periodStart, periodStart))).orderBy(asc(payslips.periodStart));
  if (!closed.length) return empty;
  const income: IncomeInput[] = [];
  const deductions: DeductionInput[] = [];

  // Gaji tetap ikut dibandingkan hanya untuk periode yang paketnya hasil Pembetulan gaji periode lalu (spec L4g §3.6).
  const packages = (await loadPackages([person.id])).get(person.id) ?? [];
  for (const slip of closed) {
    const pay = await computeAttendancePay(person, slip.periodStart, now);
    if (!pay) continue;
    const stored = (await storedLines(slip)).filter((l) => l.sourceKey.startsWith('att:'));
    const corrected = await closedLinesLike(person.id, `corr:${slip.periodStart}:%`);
    const includeBase = packageOn(packages, slip.periodStart)?.origin === 'CORRECTION';
    const c = correctionInputs(slip.periodStart, pay.lines, stored, corrected.map((l) => ({ section: l.section as SlipLine['section'], lineKind: l.lineKind, amount: l.amount, details: (l.details ?? {}) as SlipLineDetails })), LINE_LABELS, { includeBase });
    income.push(...c.income);
    deductions.push(...c.deductions);
  }

  // Pengembalian: potongan yang Ditiadakan sesudah terpotong di slip tertutup kembali sebagai pendapatan.
  const closedDeductions = (await closedLinesLike(person.id, '%')).filter((l) => l.section === 'DEDUCTION');
  const taken = closedDeductions.filter((l) => l.taken > 0);
  const refunded = new Map<string, number>();
  for (const l of await closedLinesLike(person.id, 'refund:%')) {
    const key = l.sourceKey.slice('refund:'.length);
    refunded.set(key, (refunded.get(key) ?? 0) + l.amount);
  }
  const carryIds = taken.filter((l) => l.sourceKey.startsWith('carry:')).map((l) => Number(l.sourceKey.slice(6)));
  const carrySource = new Map<number, string | null>();
  if (carryIds.length) {
    for (const r of await db.select({ id: deductionCarryovers.id, sourceKey: deductionCarryovers.sourceKey }).from(deductionCarryovers).where(inArray(deductionCarryovers.id, carryIds))) {
      carrySource.set(r.id, r.sourceKey);
    }
  }
  const originOf = (l: { sourceKey: string }) => (l.sourceKey.startsWith('carry:') ? carrySource.get(Number(l.sourceKey.slice(6))) ?? null : l.sourceKey);
  const waived = await waivedSources(taken.map(originOf).filter((k): k is string => Boolean(k)));
  for (const l of taken) {
    const source = originOf(l);
    if (!source || !waived.has(source)) continue;
    const amount = l.taken - (refunded.get(l.sourceKey) ?? 0);
    if (amount <= 0) continue;
    income.push({
      sourceKey: `refund:${l.sourceKey}`, lineKind: l.lineKind, label: `Pengembalian ${l.label.charAt(0).toLowerCase()}${l.label.slice(1)}`, amount,
      originPeriod: l.originPeriod, details: { text: 'Potongan ini ditiadakan lewat keberatan sesudah terpotong.', originKey: source, link: '/deductions/other' },
    });
  }
  // Minus kas POS: bila bersih periode itu turun (ditiadakan) di bawah yang sudah dipotong, selisihnya dikembalikan.
  const posByPeriod = new Map<IsoDate, { amount: number; taken: number }>();
  for (const l of closedDeductions.filter((x) => x.sourceKey.startsWith('pos:'))) {
    const q = l.sourceKey.slice(4, 14);
    const cur = posByPeriod.get(q) ?? { amount: 0, taken: 0 };
    posByPeriod.set(q, { amount: cur.amount + l.amount, taken: cur.taken + l.taken });
  }
  for (const [q, done] of posByPeriod) {
    const net = (await shortageAmountsOf(person.id, q)).pos.net;
    const amount = Math.min(done.taken, done.amount - net) - (refunded.get(`pos:${q}`) ?? 0);
    if (amount <= 0) continue;
    income.push({
      sourceKey: `refund:pos:${q}`, lineKind: 'POS_SHORTAGE', label: `Pengembalian minus kas POS periode ${longDate(q)}`, amount, originPeriod: q,
      details: { text: 'Minus kas ini ditiadakan lewat keberatan sesudah terpotong.', link: '/deductions/cash-shortages' },
    });
  }
  return { income, deductions };
}

function addDays(date: IsoDate, days: number): IsoDate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---- Kerangka slip, hak, penahan ----

/** Kerangka slip Perkiraan untuk semua orang periode itu (idempoten, GAJ-91). */
export async function ensureSkeletons(periodStart: IsoDate): Promise<PayrollPerson[]> {
  const people = await loadPeriodPeople(periodStart, periodEndOf(periodStart));
  if (periodStart < PAYSLIP_FROM || !people.length) return people;
  await db.insert(payslips).values(people.map((p) => ({ employeeId: p.id, periodStart }))).onConflictDoNothing();
  return people;
}

/** Hak lihat slip (GAJ-46): slip jabatan bertanda "Gaji hanya terlihat Pemilik dan GM" tidak dikirim ke selain Pemilik/GM. */
export function canSeeSlip(actor: Actor | null, person: Pick<PayrollPerson, 'ownerOnly' | 'target'>): boolean {
  if (!actor) return false;
  if (person.ownerOnly && !actor.fullAccess) return false;
  return Boolean(actor.fullAccess) || can(actor, 'payslip.view', person.target);
}

/** Pelaku boleh menutup slip orang ini (spec L4e §3.4, §9 butir 6); null = boleh. */
async function closeProblem(actor: Actor | null, person: PayrollPerson): Promise<string | null> {
  if (!actor || !canSeeSlip(actor, person)) return 'Slip ini tidak ditemukan.';
  if (!actor.fullAccess && !can(actor, 'payslip.close', person.target)) return 'Anda tidak berhak menutup slip.';
  if (person.ownerOnly && !actor.fullAccess) return 'Slip ini hanya ditutup Pemilik atau GM.';
  if (actor.personId === person.id) {
    const position = (await getOrgLookup()).positions.find((p) => p.id === actor.positionId);
    if (position?.name.trim().toLowerCase() !== 'gm') return 'Slip Anda sendiri ditutup Pemilik lain atau GM.';
  }
  return null;
}

async function holdsOf(people: PayrollPerson[], periodStart: IsoDate, hasSalary: Map<number, boolean>): Promise<Map<number, SlipHold[]>> {
  const facts = await slipHoldFacts(people.map((p) => p.id), periodStart, periodEndOf(periodStart));
  const empty = { outsideReviews: [], clarifications: [], overtimeClaims: [] };
  // Penahan 5 (L4e-2): slip terakhir menunggu bonus Menunggu/Ditahan diputus, karena tidak ada slip sesudahnya.
  // Penahan 6 (usulan berhenti tanpa pemberitahuan) tidak ada: di HRIS ini hanya Pemilik/GM yang menetapkannya langsung (L2c).
  const lastIds = people.filter((p) => lastSlipOf(p, periodStart)).map((p) => p.id);
  const waiting = lastIds.length
    ? await db.select({ employeeId: bonusEntries.employeeId, on: bonusEntries.occurredOn }).from(bonusEntries)
      .where(and(inArray(bonusEntries.employeeId, lastIds), inArray(bonusEntries.status, ['PENDING', 'HELD']), lte(bonusEntries.periodStart, periodStart)))
    : [];
  return new Map(people.map((p) => [p.id, holdsFrom(facts.get(p.id) ?? empty, hasSalary.get(p.id) ?? true, p.id, waiting.filter((w) => w.employeeId === p.id).map((w) => w.on))]));
}

export type SlipRow = typeof payslips.$inferSelect;

async function slipRowsOf(periodStart: IsoDate): Promise<Map<number, SlipRow>> {
  const rows = await db.select().from(payslips).where(and(eq(payslips.periodStart, periodStart), eq(payslips.kind, 'MONTHLY')));
  return new Map(rows.map((r) => [r.employeeId, r]));
}

async function windowOf(periodStart: IsoDate, now: Date) {
  const openDay = await openDayOf(periodStart);
  const opensAt = closeOpensAt(periodStart, openDay);
  return { opensAt: opensAt.toISOString(), opensText: wibTime(opensAt), open: closeWindowOpen(periodStart, openDay, now, payslipTestMode()), testMode: payslipTestMode() };
}

// ---- Layar Periode Slip (GAJ-L08) ----

export async function periodsScreen(actor: Actor | null, now: Date = new Date()) {
  if (!actor || !(actor.fullAccess || hasAction(actor, 'payslip.view') || hasAction(actor, 'payslip.view_periods'))) return null;
  const current = periodStartOf(todayWib(now));
  const starts: IsoDate[] = [];
  for (let p = current; p >= PAYSLIP_FROM; p = addPeriods(p, -1)) starts.push(p);
  const counts = starts.length ? await db.select({ periodStart: payslips.periodStart, status: payslips.status, n: sql<number>`count(*)::int` }).from(payslips)
    .where(and(inArray(payslips.periodStart, starts), eq(payslips.kind, 'MONTHLY'))).groupBy(payslips.periodStart, payslips.status) : [];
  // Dibayar = pembayaran berlaku (L4f, spec L4f §2); slip Rp0 Dibayar tanpa uang ikut terhitung.
  const paidRows = starts.length ? await db.select({ periodStart: payslips.periodStart, n: sql<number>`count(*)::int` }).from(payslipPayments)
    .innerJoin(payslips, eq(payslips.id, payslipPayments.payslipId))
    .where(and(inArray(payslips.periodStart, starts), eq(payslips.kind, 'MONTHLY'), eq(payslipPayments.status, 'ACTIVE'))).groupBy(payslips.periodStart) : [];
  const rows = [];
  for (const start of starts) {
    const of = (s: SlipStatus) => Number(counts.find((c) => c.periodStart === start && c.status === s)?.n ?? 0);
    const estimate = of('ESTIMATE');
    const closed = of('CLOSED');
    const paid = Number(paidRows.find((r) => r.periodStart === start)?.n ?? 0);
    const win = await windowOf(start, now);
    const status = start === current && closed === 0 ? 'Berjalan'
      : estimate === 0 && closed > 0 && paid === closed ? 'Lunas'
        : estimate === 0 && closed > 0 ? 'Semua ditutup' : closed > 0 ? 'Sebagian ditutup' : start === current ? 'Berjalan' : 'Belum ditutup';
    rows.push({ start, label: periodLabel(start), status, estimate, closed, paid, opensText: win.opensText });
  }
  return {
    rows, weeks: await weeksList(now), canOpen: Boolean(actor.fullAccess) || hasAction(actor, 'payslip.view'),
    canSummary: Boolean(actor.fullAccess) || hasAction(actor, 'payroll_summary.view'), from: longDate(PAYSLIP_FROM), weeklyFrom: longDate(WEEKLY_SLIP_FROM),
  };
}

/** Daftar minggu upah (slip mingguan L7b) untuk layar Periode Slip, terbaru dulu. */
async function weeksList(now: Date) {
  const regimes = await loadWeekRegimes();
  const current = weekOf(todayWib(now), regimes);
  if (current.start < WEEKLY_SLIP_FROM) return [];
  await ensureWeeklySkeletons(current.start, regimes);
  const starts = weekStartsBetween(WEEKLY_SLIP_FROM, current.start, regimes).slice(0, 26);
  const weekly = inArray(payslips.kind, ['WEEKLY', 'WEEKLY_EXTRA']);
  const counts = await db.select({ periodStart: payslips.periodStart, status: payslips.status, n: sql<number>`count(*)::int` }).from(payslips)
    .where(and(inArray(payslips.periodStart, starts), weekly)).groupBy(payslips.periodStart, payslips.status);
  const paidRows = await db.select({ periodStart: payslips.periodStart, n: sql<number>`count(*)::int` }).from(payslipPayments)
    .innerJoin(payslips, eq(payslips.id, payslipPayments.payslipId))
    .where(and(inArray(payslips.periodStart, starts), weekly, eq(payslipPayments.status, 'ACTIVE'))).groupBy(payslips.periodStart);
  const rows = [];
  for (const start of starts) {
    const range = weekOf(start, regimes);
    const of = (s: SlipStatus) => Number(counts.find((c) => c.periodStart === start && c.status === s)?.n ?? 0);
    const estimate = of('ESTIMATE');
    const closed = of('CLOSED');
    const paid = Number(paidRows.find((r) => r.periodStart === start)?.n ?? 0);
    const opens = await weeklyCloseOpens(range.end);
    const status = start === current.start ? 'Berjalan'
      : estimate === 0 && closed > 0 && paid === closed ? 'Lunas'
        : estimate === 0 && closed > 0 ? 'Semua ditutup' : closed > 0 ? 'Sebagian ditutup' : estimate ? 'Belum ditutup' : 'Tanpa slip';
    rows.push({ key: weekKey(start), start, label: `${longDate(range.start)} – ${longDate(range.end)}`, status, estimate, closed, paid, opensText: wibTime(opens) });
  }
  return rows;
}

// ---- Satu periode (GAJ-L28) ----

/** Satu periode slip. `key` = tanggal 26 (bulanan) atau `W` + awal minggu upah (mingguan, L7b). */
export async function periodScreen(actor: Actor | null, key: string, now: Date = new Date()): Promise<PeriodScreenData | null> {
  const parsed = parsePeriodKey(key);
  if (!parsed) return null;
  return parsed.weekly ? weeklyPeriodScreen(actor, parsed.start, now) : monthlyPeriodScreen(actor, parsed.start, now);
}

async function monthlyPeriodScreen(actor: Actor | null, periodStart: IsoDate, now: Date) {
  if (!actor || !(actor.fullAccess || hasAction(actor, 'payslip.view'))) return null;
  if (periodStart < PAYSLIP_FROM || periodStart > periodStartOf(todayWib(now)) || periodStartOf(periodStart) !== periodStart) return null;
  const people = (await ensureSkeletons(periodStart)).filter((p) => canSeeSlip(actor, p));
  const slips = await slipRowsOf(periodStart);
  const closedIds = [...slips.values()].filter((s) => s.status === 'CLOSED').map((s) => s.id);
  const paidKinds = new Map((closedIds.length ? await db.select({ id: payslipPayments.payslipId, kind: payslipPayments.kind }).from(payslipPayments)
    .where(and(inArray(payslipPayments.payslipId, closedIds), eq(payslipPayments.status, 'ACTIVE'))) : []).map((r) => [r.id, r.kind]));
  const computed = new Map<number, SlipResult | null>();
  for (const p of people) if (slips.get(p.id)?.status !== 'CLOSED') computed.set(p.id, await computeSlip(p, periodStart, now));
  const holds = await holdsOf(people.filter((p) => slips.get(p.id)?.status !== 'CLOSED'), periodStart, new Map([...computed].map(([id, r]) => [id, r != null])));
  const win = await windowOf(periodStart, now);
  const rows = people.map((p) => {
    const slip = slips.get(p.id)!;
    const closed = slip.status === 'CLOSED';
    const result = computed.get(p.id);
    const own = holds.get(p.id) ?? [];
    return {
      slipId: slip.id, employeeId: p.id, name: p.name, positionName: closed ? slip.positionName ?? p.positionName : p.positionName,
      branchName: closed ? slip.branchName ?? p.branchName : p.branchName, status: slip.status as SlipStatus,
      statusLabel: paidKinds.get(slip.id) === 'NO_MONEY' ? 'Dibayar tanpa uang' : paidKinds.has(slip.id) ? 'Dibayar' : SLIP_STATUS_LABELS[slip.status as SlipStatus],
      paid: paidKinds.has(slip.id), number: slip.number, version: slip.version,
      income: closed ? slip.income : result?.computation.income ?? null, taken: closed ? slip.taken : result?.computation.taken ?? null,
      net: closed ? slip.net : result?.computation.net ?? null, carried: closed ? slip.carried ?? 0 : result?.computation.carried ?? 0,
      lastSlip: lastSlipOf(p, periodStart), kindLabel: null as string | null,
      holds: closed ? [] : own, ready: !closed && !own.length,
    };
  }).sort((a, b) => a.branchName.localeCompare(b.branchName) || a.name.localeCompare(b.name));
  const steps = await db.select().from(payslipSteps).where(eq(payslipSteps.periodStart, periodStart)).orderBy(desc(payslipSteps.createdAt)).limit(200);
  const names = await accountNames();
  const visibleSlipIds = new Set(rows.map((r) => r.slipId));
  const canClose = Boolean(actor.fullAccess) || hasAction(actor, 'payslip.close');
  // Tab Koreksi Periode Lalu (GAJ-L11): baris koreksi dan pengembalian yang masuk slip periode ini. Tanpa tombol ubah angka.
  const isAdjustment = (key: string) => key.startsWith('corr:') || key.startsWith('refund:');
  const corrections: { slipId: number; name: string; label: string; amount: number; plus: boolean; closed: boolean }[] = [];
  for (const p of people) {
    const slip = slips.get(p.id)!;
    const lines = slip.status === 'CLOSED'
      ? (await storedLines(slip)).filter((l) => isAdjustment(l.sourceKey))
      : (computed.get(p.id)?.computation.lines ?? []).filter((l) => isAdjustment(l.sourceKey));
    for (const l of lines) corrections.push({ slipId: slip.id, name: p.name, label: l.label, amount: l.amount, plus: l.section === 'INCOME', closed: slip.status === 'CLOSED' });
  }
  return {
    period: { start: periodStart, key: periodStart, label: periodLabel(periodStart), weekly: false },
    window: win,
    counts: {
      estimate: rows.filter((r) => r.status === 'ESTIMATE').length, held: rows.filter((r) => r.holds.length).length, closed: rows.filter((r) => r.status === 'CLOSED').length,
      paid: rows.filter((r) => r.paid).length,
    },
    rows,
    corrections,
    history: steps.filter((s) => s.payslipId == null || visibleSlipIds.has(s.payslipId)).map((s) => ({
      id: s.id, action: s.action, at: wibTime(s.createdAt), by: names.get(s.actorAccountId) ?? '-', reason: s.reason,
      text: stepText(s.action, s.summary as Record<string, unknown> | null),
    })),
    can: { close: canClose && win.open },
  };
}

export type PeriodScreenData = NonNullable<Awaited<ReturnType<typeof monthlyPeriodScreen>>>;

/** Satu minggu upah (spec L7 §4): slip utama mingguan dan slip di luar slip utama, bentuk sama dengan satu periode bulanan. */
async function weeklyPeriodScreen(actor: Actor | null, start: IsoDate, now: Date): Promise<PeriodScreenData | null> {
  if (!actor || !(actor.fullAccess || hasAction(actor, 'payslip.view'))) return null;
  const regimes = await loadWeekRegimes();
  const range = weekOf(start, regimes);
  if (range.start !== start || start < WEEKLY_SLIP_FROM || start > todayWib(now)) return null;
  await ensureWeeklySkeletons(start, regimes);
  const slipRows = await db.select().from(payslips).where(and(eq(payslips.periodStart, start), inArray(payslips.kind, ['WEEKLY', 'WEEKLY_EXTRA'])));
  const [mainPeople, anyPeople] = await Promise.all([weeklyPeople('WEEKLY', range), weeklyPeople('WEEKLY_EXTRA', range)]);
  const personOf = (slip: SlipRow) => (slip.kind === 'WEEKLY' ? mainPeople : anyPeople).find((p) => p.id === slip.employeeId)
    ?? anyPeople.find((p) => p.id === slip.employeeId) ?? null;
  const pairs = slipRows.map((slip) => ({ slip, person: personOf(slip) })).filter((x): x is { slip: SlipRow; person: PayrollPerson } => x.person != null && canSeeSlip(actor, x.person));
  const closedIds = pairs.filter((x) => x.slip.status === 'CLOSED').map((x) => x.slip.id);
  const paidKinds = new Map((closedIds.length ? await db.select({ id: payslipPayments.payslipId, kind: payslipPayments.kind }).from(payslipPayments)
    .where(and(inArray(payslipPayments.payslipId, closedIds), eq(payslipPayments.status, 'ACTIVE'))) : []).map((r) => [r.id, r.kind]));
  const computed = new Map<number, WeeklyResult>();
  for (const { slip, person } of pairs) if (slip.status !== 'CLOSED') computed.set(slip.id, await computeWeeklySlip(person, { kind: slip.kind as SlipKind, periodStart: start }, now, regimes));
  const win = await weeklyWindowOf(range, now);
  const rows = pairs.map(({ slip, person: p }) => {
    const closed = slip.status === 'CLOSED';
    const result = computed.get(slip.id);
    const own = closed ? [] : result?.holds ?? [];
    return {
      slipId: slip.id, employeeId: p.id, name: p.name, positionName: closed ? slip.positionName ?? p.positionName : p.positionName,
      branchName: closed ? slip.branchName ?? p.branchName : p.branchName, status: slip.status as SlipStatus,
      statusLabel: paidKinds.get(slip.id) === 'NO_MONEY' ? 'Dibayar tanpa uang' : paidKinds.has(slip.id) ? 'Dibayar' : SLIP_STATUS_LABELS[slip.status as SlipStatus],
      paid: paidKinds.has(slip.id), number: slip.number, version: slip.version,
      income: closed ? slip.income : result?.computation.income ?? null, taken: closed ? slip.taken : result?.computation.taken ?? null,
      net: closed ? slip.net : result?.computation.net ?? null, carried: closed ? slip.carried ?? 0 : result?.computation.carried ?? 0,
      lastSlip: weeklyLastOf(p, range), kindLabel: SLIP_KIND_LABELS[slip.kind as SlipKind] as string | null,
      holds: own, ready: !closed && !own.length,
    };
  }).sort((a, b) => a.branchName.localeCompare(b.branchName) || a.name.localeCompare(b.name) || (a.kindLabel ?? '').localeCompare(b.kindLabel ?? ''));
  const visible = new Set(rows.map((r) => r.slipId));
  const steps = await db.select().from(payslipSteps).where(eq(payslipSteps.periodStart, start)).orderBy(desc(payslipSteps.createdAt)).limit(200);
  const names = await accountNames();
  const corrections: PeriodScreenData['corrections'] = [];
  for (const { slip, person } of pairs) {
    const lines = slip.status === 'CLOSED' ? await storedLines(slip) : computed.get(slip.id)?.computation.lines ?? [];
    for (const l of lines.filter((x) => x.sourceKey.startsWith('tripcorr:') || x.originPeriod)) {
      corrections.push({ slipId: slip.id, name: person.name, label: l.label, amount: l.amount, plus: l.section === 'INCOME', closed: slip.status === 'CLOSED' });
    }
  }
  const canClose = Boolean(actor.fullAccess) || hasAction(actor, 'payslip.close');
  return {
    period: { start, key: weekKey(start), label: `minggu ${longDate(range.start)} – ${longDate(range.end)}`, weekly: true },
    window: win,
    counts: {
      estimate: rows.filter((r) => r.status === 'ESTIMATE').length, held: rows.filter((r) => r.holds.length).length, closed: rows.filter((r) => r.status === 'CLOSED').length,
      paid: rows.filter((r) => r.paid).length,
    },
    rows,
    corrections,
    history: steps.filter((s) => s.payslipId != null && visible.has(s.payslipId)).map((s) => ({
      id: s.id, action: s.action, at: wibTime(s.createdAt), by: names.get(s.actorAccountId) ?? '-', reason: s.reason,
      text: stepText(s.action, s.summary as Record<string, unknown> | null),
    })),
    can: { close: canClose && win.open },
  };
}

async function weeklyWindowOf(range: WeekRange, now: Date) {
  const opensAt = await weeklyCloseOpens(range.end);
  return { opensAt: opensAt.toISOString(), opensText: wibTime(opensAt), open: payslipTestMode() || now.getTime() >= opensAt.getTime(), testMode: payslipTestMode() };
}

function stepText(action: string, summary: Record<string, unknown> | null): string {
  const who = summary?.name ? ` ${String(summary.name)}` : '';
  if (action === 'CLOSE') return `Menutup slip${who} ${String(summary?.number ?? '')}: bersih ${rupiah(Number(summary?.net ?? 0))}`;
  if (action === 'EARLY_CLOSE') return `Menutup lebih cepat slip terakhir${who} ${String(summary?.number ?? '')}: bersih ${rupiah(Number(summary?.net ?? 0))}`;
  if (action === 'PRINT') return `Membuka cetakan slip${summary?.estimate ? ' perkiraan' : ''}${who} ${String(summary?.number ?? '')}`;
  if (action === 'REOPEN') return `Membuka kembali slip${who} ${String(summary?.number ?? '')} (versi ${String(summary?.version ?? '')})`;
  if (action === 'REOPEN_REQUEST') return `Meminta buka kembali slip${who} ${String(summary?.number ?? '')}`;
  if (action === 'PAY') return `Menandai Dibayar slip${who} ${String(summary?.number ?? '')}: ${rupiah(Number(summary?.net ?? 0))} dari ${String(summary?.source ?? '')}`;
  if (action === 'PAY_CANCEL') return `Membatalkan pembayaran slip${who} ${String(summary?.number ?? '')}: ${rupiah(Number(summary?.net ?? 0))}`;
  if (action === 'PAY_ZERO') return `Slip${who} ${String(summary?.number ?? '')} bersih Rp0: Dibayar tanpa uang`;
  if (action === 'TRANSFER_VIEW') return `Membuka Daftar Transfer (${String(summary?.count ?? 0)} orang)`;
  if (action === 'TRANSFER_DOWNLOAD') return `Mengunduh Daftar Transfer (${String(summary?.count ?? 0)} orang)`;
  if (action === 'TOTALS_DOWNLOAD') return `Mengunduh Total Diterima per Orang (${String(summary?.count ?? 0)} orang, sejak ${String(summary?.from ?? '')})`;
  return `Mencetak ${String(summary?.count ?? 0)} slip sekaligus`;
}

// ---- Slip (GAJ-L29) ----

export type SlipView = {
  slipId: number; employeeId: number; name: string; positionName: string; branchName: string;
  period: { start: IsoDate; label: string; key: string; weekly: boolean; end: IsoDate; kindLabel: string };
  status: SlipStatus; statusLabel: string; number: string | null; version: number;
  closedAt: string | null; closedBy: string | null; objectionUntil: string | null;
  income: SlipLine[]; deductions: { group: DeductionGroup; label: string; lines: SlipLine[] }[];
  /** Uang mingguan yang sudah diterima untuk hari-hari periode ini (gaji 2 jenis): bukan potongan, ditampilkan terpisah. */
  weekly: SlipLine[];
  /** Catatan tanpa angka berubah (mis. hari hadir yang tidak dibayar mingguan sehingga ikut gaji bulanan). */
  notes: SlipLine[];
  /** Tanggal bayar menurut aturan (slip bulanan), mis. "1 Januari 2027". Null bila tidak diketahui. */
  payDateText: string | null;
  /** `taken` = potongan saja (tanpa uang mingguan); `net` = yang dibayar di slip ini; `weekly` = uang mingguan sudah diterima. */
  totals: { income: number; taken: number; net: number; carried: number; weekly: number };
};

export async function loadSlip(id: number) {
  const [slip] = await db.select().from(payslips).where(eq(payslips.id, id));
  if (!slip) return null;
  const person = await slipPerson(slip);
  return person ? { slip, person } : null;
}

/** Orang pemilik slip pada periodenya (bulanan: berslip bulanan; mingguan: menurut jenis slip). */
export async function slipPerson(slip: SlipRow): Promise<PayrollPerson | null> {
  if (!isWeeklyKind(slip.kind)) return (await loadPeriodPeople(slip.periodStart, periodEndOf(slip.periodStart))).find((p) => p.id === slip.employeeId) ?? null;
  const range = { start: slip.periodStart, end: slipEndOf(slip) };
  return (await weeklyPeople(slip.kind as SlipKind, range)).find((p) => p.id === slip.employeeId)
    ?? (await loadPeriodPeople(range.start, range.end, 'ANY')).find((p) => p.id === slip.employeeId) ?? null;
}

async function storedLines(slip: SlipRow): Promise<SlipLine[]> {
  const rows = await db.select().from(payslipLines).where(and(eq(payslipLines.payslipId, slip.id), eq(payslipLines.version, slip.version), eq(payslipLines.status, 'ACTIVE')))
    .orderBy(asc(payslipLines.sortOrder));
  return rows.map((r) => ({
    section: r.section as SlipLine['section'], group: (r.deductionGroup as DeductionGroup | null) ?? null, sourceKey: r.sourceKey, lineKind: r.lineKind, label: r.label,
    originPeriod: r.originPeriod, amount: r.amount, taken: r.taken, remaining: r.remaining, details: (r.details ?? {}) as SlipLineDetails,
  }));
}

function toView(slip: SlipRow, person: PayrollPerson, lines: SlipLine[], sums: Omit<SlipView['totals'], 'weekly'>, names: Map<number, string>, payDate: IsoDate | null = null): SlipView {
  const closed = slip.status === 'CLOSED';
  const weekly = lines.filter(isWeeklyPaidLine);
  const weeklyTotal = weekly.reduce((s, l) => s + l.taken, 0);
  const totals = { ...sums, taken: sums.taken - weeklyTotal, weekly: weeklyTotal };
  const groups: DeductionGroup[] = ['a', 'b', 'c', 'd'];
  return {
    slipId: slip.id, employeeId: person.id, name: person.name, positionName: closed ? slip.positionName ?? person.positionName : person.positionName,
    branchName: closed ? slip.branchName ?? person.branchName : person.branchName,
    period: {
      start: slip.periodStart, label: slipRangeText(slip), key: isWeeklyKind(slip.kind) ? weekKey(slip.periodStart) : slip.periodStart, weekly: isWeeklyKind(slip.kind),
      end: slipEndOf(slip), kindLabel: SLIP_KIND_LABELS[slip.kind as SlipKind] ?? 'Slip',
    },
    status: slip.status as SlipStatus, statusLabel: SLIP_STATUS_LABELS[slip.status as SlipStatus], number: slip.number, version: slip.version,
    closedAt: slip.closedAt ? wibTime(slip.closedAt) : null, closedBy: slip.closedByAccountId ? names.get(slip.closedByAccountId) ?? '-' : null,
    objectionUntil: slip.objectionUntil ? wibTime(slip.objectionUntil) : null,
    income: lines.filter((l) => l.section === 'INCOME'),
    deductions: groups.map((g) => ({ group: g, label: GROUP_LABELS[g], lines: lines.filter((l) => l.section === 'DEDUCTION' && l.group === g) })),
    weekly,
    notes: lines.filter((l) => l.section === 'NOTE'),
    payDateText: payDate ? longDate(payDate) : null,
    totals,
  };
}

/**
 * Rincian tiap bonus (tanggal, jasa, nota, rupiah) untuk baris bonus slip (owner 1 Jan 2027): dibaca dari Buku Bonus lewat
 * `bonusIds` saat slip ditampilkan, jadi slip yang sudah ditutup juga mendapatnya. Nominal baris slip tidak berubah.
 */
async function withBonusRows(lines: SlipLine[]): Promise<SlipLine[]> {
  const needs = (l: SlipLine) => l.section === 'INCOME' && !l.details.days?.length && Boolean(l.details.bonusIds?.length);
  const ids = lines.filter(needs).flatMap((l) => l.details.bonusIds ?? []);
  if (!ids.length) return lines;
  const entries = await db.select().from(bonusEntries).where(inArray(bonusEntries.id, ids)).orderBy(asc(bonusEntries.occurredOn), asc(bonusEntries.id));
  return lines.map((l) => {
    if (!needs(l)) return l;
    const own = entries.filter((e) => l.details.bonusIds!.includes(e.id));
    if (!own.length) return l;
    return {
      ...l,
      details: {
        ...l.details, text: `${own.length} bonus:`,
        days: own.map((e) => ({
          workDate: e.occurredOn, amount: e.amount, note: null,
          text: [
            e.serviceName ?? e.note ?? e.reason ?? 'Bonus', e.trxNumber ? `nota ${e.trxNumber}` : null,
            e.percent != null ? `${e.percent}% dari ${rupiah(e.baseAmount)}` : null,
          ].filter(Boolean).join(' · '),
        })),
      },
    };
  });
}

/** Isi slip: tersimpan bila Ditutup, dihitung bila Perkiraan. */
export async function slipContent(slip: SlipRow, person: PayrollPerson, now: Date, upTo?: IsoDate) {
  const names = await accountNames();
  const payDate = isWeeklyKind(slip.kind) ? null : await monthlyPayDate(slip.periodStart);
  if (slip.status === 'CLOSED') {
    const lines = await withBonusRows(await storedLines(slip));
    return { view: toView(slip, person, lines, { income: slip.income ?? 0, taken: slip.taken ?? 0, net: slip.net ?? 0, carried: slip.carried ?? 0 }, names, payDate), hasSalary: true };
  }
  const result = await computeAny(slip, person, now, upTo);
  const c = result?.computation ?? { lines: [], income: 0, taken: 0, net: 0, carried: 0 };
  return { view: toView(slip, person, await withBonusRows(c.lines), { income: c.income, taken: c.taken, net: c.net, carried: c.carried }, names, payDate), hasSalary: result != null };
}

/** Penghitung menurut jenis slip: bulanan `computeSlip`, mingguan `computeWeeklySlip`. Null = slip bulanan tanpa gaji berlaku. */
export async function computeAny(slip: SlipRow, person: PayrollPerson, now: Date, upTo?: IsoDate): Promise<(SlipResult & { tripValueIds?: number[]; holds?: SlipHold[] }) | null> {
  if (isWeeklyKind(slip.kind)) return computeWeeklySlip(person, { kind: slip.kind as SlipKind, periodStart: slip.periodStart }, now);
  return computeSlip(person, slip.periodStart, now, upTo);
}

/** Penahan slip menurut jenisnya. */
async function holdsFor(slip: SlipRow, person: PayrollPerson, result: Awaited<ReturnType<typeof computeAny>>): Promise<SlipHold[]> {
  if (isWeeklyKind(slip.kind)) return result?.holds ?? [];
  return (await holdsOf([person], slip.periodStart, new Map([[person.id, result != null]]))).get(person.id) ?? [];
}

/** Jendela tutup menurut jenis slip. */
async function windowFor(slip: SlipRow, now: Date) {
  return isWeeklyKind(slip.kind) ? weeklyWindowOf({ start: slip.periodStart, end: slipEndOf(slip) }, now) : windowOf(slip.periodStart, now);
}

/** Versi lama slip yang dibuka kembali (baris Diganti), hanya baca (Slip Saya, spec L4g §3.3). Null bila versi itu tidak ada. */
export async function slipVersionView(slip: SlipRow, person: PayrollPerson, version: number): Promise<SlipView | null> {
  // Slip Ditutup versi v menyimpan versi < v sebagai Diganti; slip yang sedang dibetulkan (Perkiraan) juga versi v-nya sendiri.
  if (version > slip.version || (slip.status === 'CLOSED' && version === slip.version)) return null;
  const rows = await db.select().from(payslipLines)
    .where(and(eq(payslipLines.payslipId, slip.id), eq(payslipLines.version, version), eq(payslipLines.status, 'REPLACED'))).orderBy(asc(payslipLines.sortOrder));
  if (!rows.length) return null;
  const lines: SlipLine[] = rows.map((r) => ({
    section: r.section as SlipLine['section'], group: (r.deductionGroup as DeductionGroup | null) ?? null, sourceKey: r.sourceKey, lineKind: r.lineKind, label: r.label,
    originPeriod: r.originPeriod, amount: r.amount, taken: r.taken, remaining: r.remaining, details: (r.details ?? {}) as SlipLineDetails,
  }));
  const income = lines.filter((l) => l.section === 'INCOME').reduce((s, l) => s + l.amount, 0);
  const deductions = lines.filter((l) => l.section === 'DEDUCTION');
  const taken = deductions.reduce((s, l) => s + l.taken, 0);
  const carried = deductions.reduce((s, l) => s + l.remaining, 0);
  const old: SlipRow = { ...slip, version, status: 'CLOSED', closedAt: null, closedByAccountId: null, objectionUntil: null };
  return toView(old, person, await withBonusRows(lines), { income, taken, net: Math.max(0, income - taken), carried }, new Map());
}

export async function slipScreen(actor: Actor | null, id: number, now: Date = new Date()) {
  const loaded = await loadSlip(id);
  if (!loaded || !canSeeSlip(actor, loaded.person)) return null;
  const { slip, person } = loaded;
  const { view, hasSalary } = await slipContent(slip, person, now);
  const holds = slip.status === 'CLOSED' ? [] : await holdsFor(slip, person, await computeAny(slip, person, now));
  const win = await windowFor(slip, now);
  const problem = await closeProblem(actor, person);
  return {
    slip: view, holds, window: win, computedAt: now.toISOString(),
    can: { close: slip.status === 'ESTIMATE' && !problem && win.open && !holds.length, print: slip.status === 'CLOSED' || hasSalary },
    closeBlocked: slip.status !== 'ESTIMATE' ? null : problem ?? (!win.open ? `Tombol Tutup aktif mulai ${win.opensText}.` : holds.length ? 'Slip tertahan; putuskan dulu urusannya.' : null),
  };
}

/** Tab Slip di Gaji Seseorang: daftar slip orang itu. */
export async function personSlipsScreen(actor: Actor | null, employeeId: number, now: Date = new Date()) {
  if (!actor || !(actor.fullAccess || hasAction(actor, 'payslip.view'))) return null;
  const current = periodStartOf(todayWib(now));
  const person = (await loadPeriodPeople(current, periodEndOf(current))).find((p) => p.id === employeeId)
    ?? (await loadPeriodPeople(addPeriods(current, -1), periodEndOf(addPeriods(current, -1)))).find((p) => p.id === employeeId)
    // Orang berslip mingguan (L7b) tidak punya slip bulanan.
    ?? (await loadPeriodPeople(addPeriods(current, -1), periodEndOf(current), 'ANY')).find((p) => p.id === employeeId);
  if (!person || !canSeeSlip(actor, person)) return null;
  await ensureSkeletons(current);
  const rows = await db.select().from(payslips).where(eq(payslips.employeeId, employeeId)).orderBy(desc(payslips.periodStart));
  return {
    person: { id: person.id, name: person.name },
    rows: rows.map((r) => ({
      id: r.id, period: isWeeklyKind(r.kind) ? `${SLIP_KIND_LABELS[r.kind as SlipKind]} · ${slipRangeText(r)}` : periodLabel(r.periodStart),
      status: SLIP_STATUS_LABELS[r.status as SlipStatus], number: r.number, net: r.net, version: r.version,
    })),
  };
}

// ---- Tutup slip (GAJ-L30; spec L4e §3.5) ----

class Conflict extends Error {}

export type CloseOutcome = { slipId: number; name: string; result: 'CLOSED' | 'HELD' | 'FAILED'; text: string };

/** Tutup lebih cepat slip terakhir (GAJ-96): Pemilik/GM, mulai 00.00 sesudah hari terakhir bekerja; null = boleh. */
export function earlyCloseProblem(actor: Actor, person: PayrollPerson, periodStart: IsoDate, now: Date, week?: WeekRange): string | null {
  if (!actor.fullAccess) return 'Tutup lebih cepat hanya oleh Pemilik atau GM.';
  if (!(week ? weeklyLastOf(person, week) : lastSlipOf(person, periodStart))) return 'Tutup lebih cepat hanya untuk slip terakhir orang yang berhenti.';
  const from = person.lastStatus!.effectiveOn;
  if (todayWib(now) < from) return `Tutup lebih cepat bisa mulai ${longDate(from)} pukul 00.00 (sesudah hari terakhir bekerja).`;
  return null;
}

async function closeOne(actor: Actor, slipId: number, announce: ChangeAnnounce, now: Date, early: string | null = null): Promise<CloseOutcome> {
  const loaded = await loadSlip(slipId);
  if (!loaded) return { slipId, name: `#${slipId}`, result: 'FAILED', text: 'Slip tidak ditemukan.' };
  const { slip, person } = loaded;
  const out = (result: CloseOutcome['result'], text: string): CloseOutcome => ({ slipId, name: person.name, result, text });
  const problem = await closeProblem(actor, person);
  if (problem) return out('FAILED', problem);
  if (slip.status === 'CLOSED') return out('FAILED', await closedText(slip));
  if (early != null) {
    const earlyProblem = earlyCloseProblem(actor, person, slip.periodStart, now, isWeeklyKind(slip.kind) ? { start: slip.periodStart, end: slipEndOf(slip) } : undefined) ?? reasonProblem(early);
    if (earlyProblem) return out('FAILED', earlyProblem);
  } else {
    const win = await windowFor(slip, now);
    if (!win.open) return out('FAILED', `Tombol Tutup aktif mulai ${win.opensText}.`);
  }
  const result = await computeAny(slip, person, now);
  const holds = await holdsFor(slip, person, result);
  if (holds.length || !result) return out('HELD', holds.map((h) => h.text).join('; ') || 'Belum ada gaji berlaku.');
  const c = result.computation;
  try {
    const closedNumber = await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(payslips).where(eq(payslips.id, slip.id)).for('update');
      if (!locked || locked.status !== 'ESTIMATE') throw new Conflict(locked ? await closedText(locked) : 'Slip tidak ditemukan.');
      if (!isWeeklyKind(locked.kind)) {
        // Uang mingguan dibayar/dibatalkan di antara hitung dan tutup: hitungan slip sudah basi (Bayar mingguan mengunci baris slip ini juga).
        const paidNow = (await weeklyPaidForSlip(person.id, locked.periodStart, tx)).map((w) => `${w.sourceKey}=${w.amount}`).sort().join(',');
        const amountsThen = new Map<string, number>();
        for (const l of c.lines) {
          if (!isWeeklyPaidLine(l) && l.lineKind !== WEEKLY_EXCESS_KIND) continue;
          const key = l.sourceKey.replace(/:lebih$/, '');
          amountsThen.set(key, (amountsThen.get(key) ?? 0) + l.amount);
        }
        const then = [...amountsThen].map(([k, v]) => `${k}=${v}`).sort().join(',');
        if (paidNow !== then) throw new Conflict('Uang mingguan orang ini baru saja berubah. Muat ulang lalu tutup lagi.');
      }
      await lockFunds(tx);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('hris.payslip_number'))`);
      let number = locked.number;
      if (!number) {
        const weekly = isWeeklyKind(locked.kind);
        const numberOf = (n: number) => (weekly ? weeklySlipNumber(slipEndOf(locked), n) : slipNumber(locked.periodStart, n));
        const prefix = numberOf(1).slice(0, -4);
        const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(payslips).where(like(payslips.number, `${prefix}%`));
        number = numberOf(Number(row?.n ?? 0) + 1);
      }
      const version = locked.version + 1;
      const place = await placeOn(person.id, result.stop);
      const closedAt = now;
      await tx.update(payslips).set({
        status: 'CLOSED', number, version, branchId: place.branchId, branchName: place.branchName, positionName: place.positionName,
        income: c.income, taken: c.taken, net: c.net, carried: result.last ? 0 : c.carried, lastSlip: result.last,
        closedAt, closedByAccountId: actor.accountId, objectionUntil: objectionUntil(closedAt),
      }).where(eq(payslips.id, locked.id));
      if (c.lines.length) {
        await tx.insert(payslipLines).values(c.lines.map((l, index) => ({
          payslipId: locked.id, version, employeeId: person.id, section: l.section, deductionGroup: l.group, sourceKey: l.sourceKey, lineKind: l.lineKind,
          label: l.label, originPeriod: l.originPeriod, amount: l.amount, taken: l.taken, remaining: l.remaining, details: l.details, sortOrder: index + 1,
        })));
      }
      // Sisa lama terambil → Terpotong; yang tidak tertampung → sisa baru Dibawa (GAJ-94 langkah 8).
      for (const l of c.lines.filter((x) => x.details.carryId != null)) {
        const done = await tx.update(deductionCarryovers).set({ status: 'TAKEN', takenInPayslipId: locked.id })
          .where(and(eq(deductionCarryovers.id, l.details.carryId!), eq(deductionCarryovers.status, 'CARRIED'))).returning({ id: deductionCarryovers.id });
        if (!done.length) throw new Conflict('Sisa potongan berubah sejak dihitung. Muat ulang, lalu ulangi.');
      }
      const leftovers = c.lines.filter((l) => l.section === 'DEDUCTION' && l.remaining > 0);
      const lastLeft = result.last ? lastSlipLeftovers(c.lines) : null;
      if (lastLeft) {
        // Slip terakhir (GAJ-82): (a) Tidak tertagih, tidak dibawa; (b), (c) menjadi Piutang Lain.
        if (lastLeft.receivables.length) {
          await tx.insert(otherReceivables).values(lastLeft.receivables.map((r) => ({ employeeId: person.id, payslipId: locked.id, deductionGroup: r.group, amount: r.amount })));
        }
      } else if (leftovers.length) {
        await tx.insert(deductionCarryovers).values(leftovers.map((l) => ({
          employeeId: person.id, fromPayslipId: locked.id, deductionGroup: l.group!, lineKind: l.lineKind, label: l.label,
          originPeriod: l.originPeriod ?? locked.periodStart, amount: l.remaining,
          sourceKey: l.details.originKey ?? (l.sourceKey.startsWith('carry:') ? null : l.sourceKey),
        })));
      }
      // Upah ritase yang dimuat slip mingguan: slip pemuatnya dicatat (pagar Betulkan salah ketik, koreksi sesudah dibayar).
      if (result.tripValueIds?.length) {
        await tx.update(tripWageValues).set({ payslipId: locked.id }).where(and(inArray(tripWageValues.id, result.tripValueIds), sql`${tripWageValues.payslipId} is null`));
      }
      // Tandai cicilan kasbon (DRV-133): terpotong / sebagian; slip terakhir → dialihkan ke Piutang Lain (DRV-139).
      await markAdvanceLines(tx, { payslipId: locked.id, employeeId: person.id, lines: c.lines, last: result.last, actorAccountId: actor.accountId });
      // Sisa dari sumber yang ditiadakan lewat keberatan: tidak diambil lagi.
      if (result.voidCarryIds.length) {
        await tx.update(deductionCarryovers).set({ status: 'CANCELLED' })
          .where(and(inArray(deductionCarryovers.id, result.voidCarryIds), eq(deductionCarryovers.status, 'CARRIED')));
      }
      // Bonus → Masuk slip (dana terpesan berubah menjadi mutasi keluar di bawah).
      const bonusIds = c.lines.flatMap((l) => l.details.bonusIds ?? []);
      if (bonusIds.length) {
        const moved = await tx.update(bonusEntries).set({ status: 'IN_SLIP', payslipId: locked.id })
          .where(and(inArray(bonusEntries.id, bonusIds), eq(bonusEntries.status, 'APPROVED'))).returning({ id: bonusEntries.id });
        if (moved.length !== bonusIds.length) throw new Conflict('Bonus orang ini berubah sejak dihitung. Muat ulang, lalu ulangi.');
      }
      // Berhenti tanpa pemberitahuan (GAJ-58): bonus yang belum masuk slip Hangus; dana terpesan ikut lepas.
      if (result.forfeitBonusIds.length) {
        const gone = await tx.update(bonusEntries).set({ status: 'FORFEITED', payslipId: locked.id })
          .where(and(inArray(bonusEntries.id, result.forfeitBonusIds), eq(bonusEntries.status, 'APPROVED'))).returning({ id: bonusEntries.id });
        if (gone.length !== result.forfeitBonusIds.length) throw new Conflict('Bonus orang ini berubah sejak dihitung. Muat ulang, lalu ulangi.');
      }
      // Mutasi Dana Disiplin dan Dana Tidak Hadir (GAJ-87, 88).
      const movements = fundMovements(c.lines, number);
      if (movements.length) {
        await tx.insert(fundEntries).values(movements.map((m) => ({
          fund: m.fund, kind: 'SLIP', amount: m.amount, branchId: place.branchId, periodStart: locked.periodStart, reason: m.reason,
          payslipId: locked.id, createdByAccountId: actor.accountId,
        })));
      }
      const summary = {
        number, name: person.name, net: c.net, lines: c.lines.length, carried: lastLeft ? 0 : c.carried, version,
        funds: movements.map((m) => ({ fund: m.fund, amount: m.amount })), bonuses: bonusIds.length,
        ...(lastLeft ? { lastSlip: true, uncollectible: lastLeft.uncollectible, receivables: lastLeft.receivables, forfeited: result.forfeitBonusIds.length } : {}),
      };
      await tx.insert(payslipSteps).values({ payslipId: locked.id, periodStart: locked.periodStart, action: early != null ? 'EARLY_CLOSE' : 'CLOSE', reason: early, summary, actorAccountId: actor.accountId });
      // Slip bersih Rp0 langsung Dibayar tanpa uang (GAJ-102, spec L4f §3.2): tidak masuk Jadwal Bayar.
      if (c.net === 0) {
        await tx.insert(payslipPayments).values({ payslipId: locked.id, kind: 'NO_MONEY', amount: 0, moneyDate: todayWib(closedAt), paidByAccountId: actor.accountId });
        await tx.insert(payslipSteps).values({ payslipId: locked.id, periodStart: locked.periodStart, action: 'PAY_ZERO', summary: { number, name: person.name, net: 0 }, actorAccountId: actor.accountId });
      }
      await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'payslip', entityId: locked.id, action: early != null ? 'payslip.early_close' : 'payslip.close', before: { status: 'ESTIMATE' }, after: summary, reason: early ?? undefined });
      const account = (await activeHrisAccounts([person.id])).get(person.id);
      if (account) {
        await notify(tx, [account], {
          kind: 'payslip.closed', title: `Slip gaji ${slipPhrase(locked)} sudah ditutup.`,
          body: `Gaji bersih ${rupiah(c.net)}. Rinciannya ada di Pendapatan Saya.`, entity: 'payslip', entityId: locked.id, link: `/earnings/payslips/${locked.id}`,
        }, actor.accountId);
      }
      if (actor.personId === person.id) await announce(tx, actor.accountId, { what: `menutup slip gajinya sendiri ${number}`, link: `/payroll/payslips/${locked.id}`, entity: 'payslip', entityId: locked.id });
      return number;
    });
    return out('CLOSED', `${closedNumber}: bersih ${rupiah(c.net)}`);
  } catch (error) {
    if (error instanceof Conflict) return out('FAILED', error.message);
    throw error;
  }
}

async function closedText(slip: SlipRow): Promise<string> {
  const by = slip.closedByAccountId ? (await accountNames()).get(slip.closedByAccountId) ?? 'orang lain' : 'orang lain';
  return `Sudah ditutup oleh ${by}${slip.closedAt ? ` pukul ${wibTime(slip.closedAt)}` : ''}.`;
}

/** Cabang dan jabatan pada hari terakhir bekerja di periode itu (GAJ-40). */
async function placeOn(employeeId: number, date: IsoDate) {
  const timeline = (await loadTimelines()).find((t) => t.employeeId === employeeId);
  const placement = timeline ? placementOn(timeline.placements, date) : null;
  const org = await getOrgLookup();
  return {
    branchId: placement?.branchId ?? null,
    branchName: org.branches.find((b) => b.id === placement?.branchId)?.name ?? '-',
    positionName: org.positions.find((p) => p.id === placement?.positionId)?.name ?? '-',
  };
}

/** Tutup satu slip atau semua yang siap di satu periode; tiap slip satu langkah tersendiri (GAJ-92). */
export async function closeSlips(
  actor: Actor | null, input: { slipIds: number[] | null; periodStart: IsoDate | null; early?: string | null }, announce: ChangeAnnounce, now: Date = new Date(),
): Promise<ServiceResult<{ outcomes: CloseOutcome[] }>> {
  if (!actor || !(actor.fullAccess || hasAction(actor, 'payslip.close'))) return fail(403, 'Anda tidak berhak menutup slip.');
  if (input.early != null) {
    // Tutup lebih cepat: satu slip terakhir, oleh Pemilik/GM, dengan alasan (GAJ-96).
    if (!actor.fullAccess || !hasAction(actor, 'payslip.early_close')) return fail(403, 'Tutup lebih cepat hanya oleh Pemilik atau GM.');
    if (input.slipIds?.length !== 1) return fail(400, 'Tutup lebih cepat satu slip saja.');
    return { ok: true, data: { outcomes: [await closeOne(actor, input.slipIds[0], announce, now, input.early.trim())] } };
  }
  let ids = input.slipIds ?? [];
  if (!input.slipIds) {
    if (!input.periodStart) return fail(400, 'Pilih slip atau periode.');
    const screen = await periodScreen(actor, input.periodStart, now);
    if (!screen) return fail(404, 'Periode tidak ditemukan.');
    ids = screen.rows.filter((r) => r.status === 'ESTIMATE').map((r) => r.slipId);
  }
  if (!ids.length) return fail(409, 'Tidak ada slip Perkiraan yang bisa ditutup.');
  const outcomes: CloseOutcome[] = [];
  for (const id of ids) outcomes.push(await closeOne(actor, id, announce, now));
  const failed = outcomes.filter((o) => o.result === 'FAILED');
  if (failed.length && ids.length > 1) {
    await db.transaction((tx) => announce(tx, actor.accountId, { what: `menutup slip: ${failed.length} gagal (${failed.map((f) => f.name).join(', ')})`, link: '/payroll/periods', entity: 'payslip', entityId: failed[0].slipId }));
  }
  return { ok: true, data: { outcomes } };
}

/** Pratinjau langkah 1–2 Tutup Slip: yang siap, yang tertahan, dan hal yang perlu diketahui. */
export async function closePreviewScreen(actor: Actor | null, periodStart: IsoDate, slipId: number | null, now: Date = new Date()) {
  const screen = await periodScreen(actor, periodStart, now);
  if (!screen) return null;
  const rows = screen.rows.filter((r) => r.status === 'ESTIMATE' && (slipId == null || r.slipId === slipId));
  if (slipId != null && !rows.length) return null;
  const ready = rows.filter((r) => r.ready);
  return {
    period: screen.period, window: screen.window, can: screen.can,
    ready: ready.map((r) => ({ slipId: r.slipId, name: r.name, branchName: r.branchName, net: r.net ?? 0, carried: r.carried, lastSlip: r.lastSlip })),
    held: rows.filter((r) => !r.ready).map((r) => ({ slipId: r.slipId, name: r.name, holds: r.holds })),
    totalNet: ready.reduce((s, r) => s + (r.net ?? 0), 0),
    zeroNet: ready.filter((r) => (r.net ?? 0) === 0).map((r) => r.name),
    withCarry: ready.filter((r) => r.carried > 0).map((r) => ({ name: r.name, carried: r.carried })),
    // Keberatan slip Menunggu tidak menahan slip, hanya diberitahukan di langkah Periksa (spec L4g §3.5).
    objectionsWaiting: await pendingObjectionsOn(ready.map((r) => r.slipId)),
    single: slipId != null,
  };
}

// ---- Cetakan (GAJ-L32) ----

export async function printScreen(actor: Actor | null, input: { slipId: number | null; periodStart: IsoDate | null }, now: Date = new Date()) {
  if (!actor || !(actor.fullAccess || hasAction(actor, 'payslip.view'))) return null;
  let slips: { slip: SlipRow; person: PayrollPerson }[] = [];
  if (input.slipId != null) {
    const loaded = await loadSlip(input.slipId);
    if (!loaded || !canSeeSlip(actor, loaded.person)) return null;
    // Perkiraan boleh dipratinjau dan diunduh kantor (owner 1 Jan 2027), bertanda PERKIRAAN; tanpa gaji tidak ada isinya.
    if (loaded.slip.status !== 'CLOSED' && !(await slipContent(loaded.slip, loaded.person, now)).hasSalary) return null;
    slips = [loaded];
  } else if (input.periodStart) {
    const parsed = parsePeriodKey(input.periodStart);
    if (!parsed) return null;
    if (parsed.weekly) {
      const rows = await db.select().from(payslips)
        .where(and(eq(payslips.periodStart, parsed.start), inArray(payslips.kind, ['WEEKLY', 'WEEKLY_EXTRA']), eq(payslips.status, 'CLOSED')));
      for (const slip of rows) {
        const person = await slipPerson(slip);
        if (person && canSeeSlip(actor, person)) slips.push({ slip, person });
      }
      slips.sort((a, b) => (a.slip.number ?? '').localeCompare(b.slip.number ?? ''));
    } else {
      const people = (await loadPeriodPeople(parsed.start, periodEndOf(parsed.start))).filter((p) => canSeeSlip(actor, p));
      const rows = await slipRowsOf(parsed.start);
      slips = people.map((p) => ({ slip: rows.get(p.id)!, person: p })).filter((s) => s.slip?.status === 'CLOSED')
        .sort((a, b) => (a.slip.number ?? '').localeCompare(b.slip.number ?? ''));
    }
  }
  if (!slips.length) return null;
  const views: SlipView[] = [];
  for (const s of slips) views.push((await slipContent(s.slip, s.person, now)).view);
  // Tiap cetak dicatat (GAJ-97).
  await db.transaction(async (tx) => {
    if (slips.length === 1 && input.slipId != null) {
      await tx.insert(payslipSteps).values({ payslipId: slips[0].slip.id, periodStart: slips[0].slip.periodStart, action: 'PRINT', summary: { number: slips[0].slip.number, name: slips[0].person.name, estimate: slips[0].slip.status !== 'CLOSED' }, actorAccountId: actor.accountId });
    } else {
      await tx.insert(payslipSteps).values({ payslipId: null, periodStart: slips[0].slip.periodStart, action: 'PRINT_MANY', summary: { count: slips.length }, actorAccountId: actor.accountId });
    }
  });
  return { slips: views, printedAt: wibTime(now) };
}

// ---- Mesin terjadwal (spec L4e §6) ----

/** 04.55 WIB: kerangka slip periode berjalan dan periode lalu. */
export async function runPayslipSkeleton(now: Date = new Date()) {
  const current = periodStartOf(todayWib(now));
  const made: Record<string, number> = {};
  for (const p of [addPeriods(current, -1), current]) {
    if (p < PAYSLIP_FROM) continue;
    made[p] = (await ensureSkeletons(p)).length;
  }
  return { periods: made };
}

/**
 * 00.15 WIB tiap hari (spec L7 §6 `payslip-weekly-skeleton`): kerangka slip minggu berjalan dan minggu lalu. Dijalankan tiap hari,
 * bukan hanya Jumat, supaya hari awal minggu yang diganti ikut terlayani; hasilnya idempoten.
 */
export async function runWeeklySkeleton(now: Date = new Date()) {
  const regimes = await loadWeekRegimes();
  const current = weekOf(todayWib(now), regimes);
  const made: Record<string, { main: number; extra: number }> = {};
  for (const w of [prevWeek(current.start, regimes), current]) {
    if (w.start < WEEKLY_SLIP_FROM) continue;
    const r = await ensureWeeklySkeletons(w.start, regimes);
    made[w.start] = { main: r.main.length, extra: r.extraIds.length };
  }
  return { weeks: made };
}

/** Tiap jam (spec L7 §6 `payslip-weekly-reminder`): slip mingguan Perkiraan yang jendela tutupnya sudah terbuka. */
export async function runWeeklyReminder(now: Date = new Date()) {
  const regimes = await loadWeekRegimes();
  const today = todayWib(now);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }).format(now)) % 24;
  const sent: { week: IsoDate; estimate: number }[] = [];
  const recipients = await activeHrisAccounts(await listEmployeesWithAnyAction(['payslip.close']));
  for (let w = prevWeek(weekOf(today, regimes).start, regimes); w.start >= WEEKLY_SLIP_FROM; w = prevWeek(w.start, regimes)) {
    const remindHour = Number(await settingOn<number>('payroll.weekly_close_remind_hour', w.end));
    if (!weeklyReminderDue(w.end, today, hour, Number.isInteger(remindHour) ? remindHour : 15)) continue;
    if (now.getTime() < (await weeklyCloseOpens(w.end)).getTime()) continue;
    const open = await db.select().from(payslips)
      .where(and(eq(payslips.periodStart, w.start), inArray(payslips.kind, ['WEEKLY', 'WEEKLY_EXTRA']), eq(payslips.status, 'ESTIMATE')));
    if (!open.length || !recipients.size) continue;
    let held = 0;
    for (const slip of open) {
      const person = await slipPerson(slip);
      if (person && (await computeWeeklySlip(person, { kind: slip.kind as SlipKind, periodStart: w.start }, now, regimes)).holds.length) held += 1;
    }
    await db.transaction((tx) => notify(tx, [...recipients.values()], {
      kind: 'payslip.reminder', title: `Slip minggu ${longDate(w.start)} – ${longDate(w.end)}: ${open.length} belum ditutup (${open.length - held} siap, ${held} tertahan).`,
      body: 'Gaji mingguan jatuh bayar dua hari sesudah minggu berakhir.', link: `/payroll/periods/${weekKey(w.start)}`,
    }, null));
    sent.push({ week: w.start, estimate: open.length });
  }
  return { sent };
}

/** 07.00 WIB mulai batas tutup: pengingat harian selama periode masih punya slip Perkiraan (GAJ-92). */
export async function runPayslipReminder(now: Date = new Date()) {
  const current = periodStartOf(todayWib(now));
  const sent: { period: IsoDate; estimate: number }[] = [];
  for (let p = addPeriods(current, -1); p >= PAYSLIP_FROM; p = addPeriods(p, -1)) {
    if (now.getTime() < closeOpensAt(p, await openDayOf(p)).getTime()) continue;
    const people = await ensureSkeletons(p);
    const slips = await slipRowsOf(p);
    const open = people.filter((person) => slips.get(person.id)?.status === 'ESTIMATE');
    if (!open.length) continue;
    const salary = new Map<number, boolean>();
    for (const person of open) salary.set(person.id, (await computeAttendancePay(person, p, now)) != null);
    const holds = await holdsOf(open, p, salary);
    const held = open.filter((person) => (holds.get(person.id) ?? []).length);
    const recipients = await activeHrisAccounts(await listEmployeesWithAnyAction(['payslip.close']));
    const heldText = held.slice(0, 10).map((person) => `${person.name}: ${(holds.get(person.id) ?? []).map((h) => `${h.text} → ${h.resolver}`).join('; ')}`).join('\n');
    await db.transaction((tx) => notify(tx, [...recipients.values()], {
      kind: 'payslip.reminder', title: `Slip periode ${periodLabel(p)}: ${open.length} belum ditutup (${open.length - held.length} siap, ${held.length} tertahan).`,
      body: heldText || null, link: `/payroll/periods/${p}`,
    }, null));
    sent.push({ period: p, estimate: open.length });
  }
  return { sent };
}

export type SlipCloseCard = { key: string; title: string; detail?: string; href: string; tone?: 'danger'; since: string };

/**
 * Kartu "slip belum ditutup" (spec F3-4 §5, B41 + B58): pasangan pengingat `payslip.reminder` dan `payslip-weekly-reminder`,
 * dihitung dari data sehingga hilang sendiri saat slipnya ditutup. Satu kartu per periode/minggu yang jendela tutupnya
 * sudah terbuka dan masih punya slip Perkiraan. Penyelesai penahan (HOLD_LABELS) semuanya HR, Pemilik, atau GM, jadi
 * penerimanya sama: pemegang `payslip.close` dan akses penuh. Tidak membuat kerangka slip (itu tugas mesin 04.55).
 */
export async function slipCloseAttention(actor: Actor | null, now: Date = new Date()): Promise<SlipCloseCard[]> {
  if (!actor || !(actor.fullAccess || hasAction(actor, 'payslip.close'))) return [];
  const current = periodStartOf(todayWib(now));
  const cards: SlipCloseCard[] = [];
  for (let p = addPeriods(current, -1); p >= PAYSLIP_FROM; p = addPeriods(p, -1)) {
    const openDay = await openDayOf(p);
    if (!closeWindowOpen(p, openDay, now, payslipTestMode())) continue;
    const slips = await slipRowsOf(p);
    const open = (await loadPeriodPeople(p, periodEndOf(p))).filter((person) => slips.get(person.id)?.status === 'ESTIMATE');
    if (!open.length) continue;
    const packages = await loadPackages(open.map((person) => person.id));
    const salary = new Map(open.map((person) => {
      const list = packages.get(person.id) ?? [];
      return [person.id, (packageOn(list, p) ?? packageOn(list, periodEndOf(p))) != null] as const;
    }));
    const holds = await holdsOf(open, p, salary);
    const held = open.filter((person) => (holds.get(person.id) ?? []).length).length;
    cards.push({
      key: `payslip-held-${p}`, title: `Slip periode ${periodLabel(p)}: ${open.length} belum ditutup`,
      detail: held ? `${open.length - held} siap, ${held} tertahan — selesaikan penahannya lalu Tutup slip` : 'Semua siap ditutup',
      href: `/payroll/periods/${p}`, tone: held ? 'danger' : undefined, since: closeOpensAt(p, openDay).toISOString(),
    });
  }
  // Slip mingguan (L7b): minggu yang sudah berakhir dan jendela tutupnya terbuka.
  const weekly = await db.select({ periodStart: payslips.periodStart, n: sql<number>`count(*)::int` }).from(payslips)
    .where(and(inArray(payslips.kind, ['WEEKLY', 'WEEKLY_EXTRA']), eq(payslips.status, 'ESTIMATE'), gte(payslips.periodStart, WEEKLY_SLIP_FROM)))
    .groupBy(payslips.periodStart);
  if (weekly.length) {
    const regimes = await loadWeekRegimes();
    const today = todayWib(now);
    for (const row of weekly.sort((a, b) => b.periodStart.localeCompare(a.periodStart))) {
      const w = weekOf(row.periodStart, regimes);
      if (w.end >= today) continue;
      const opens = await weeklyCloseOpens(w.end);
      if (now.getTime() < opens.getTime()) continue;
      cards.push({
        key: `payslip-held-${weekKey(w.start)}`, title: `Slip minggu ${longDate(w.start)} – ${longDate(w.end)}: ${Number(row.n)} belum ditutup`,
        detail: 'Gaji mingguan jatuh bayar dua hari sesudah minggu berakhir', href: `/payroll/periods/${weekKey(w.start)}`, since: opens.toISOString(),
      });
    }
  }
  return cards;
}

/** Isi potongan satu orang satu periode untuk tab Potongan (GAJ-L19): tersimpan bila slipnya Ditutup, selain itu perkiraan. */
export async function slipLinesFor(person: PayrollPerson, periodStart: IsoDate, now: Date = new Date()): Promise<(SlipComputation & { closed: boolean }) | null> {
  const [slip] = await db.select().from(payslips).where(and(eq(payslips.employeeId, person.id), eq(payslips.kind, 'MONTHLY'), eq(payslips.periodStart, periodStart), eq(payslips.status, 'CLOSED')));
  if (slip) return { lines: await storedLines(slip), income: slip.income ?? 0, taken: slip.taken ?? 0, net: slip.net ?? 0, carried: slip.carried ?? 0, closed: true };
  const result = await computeSlip(person, periodStart, now);
  return result ? { ...result.computation, closed: false } : null;
}

/** Jumlah keberatan slip Menunggu atas slip-slip ini (langkah Periksa Tutup Slip, spec L4g §3.5). */
async function pendingObjectionsOn(slipIds: readonly number[]): Promise<number> {
  if (!slipIds.length) return 0;
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(payslipObjections)
    .where(and(inArray(payslipObjections.payslipId, [...slipIds]), eq(payslipObjections.state, 'PENDING')));
  return Number(row?.n ?? 0);
}

/**
 * Perkiraan bersih slip utama berikutnya orang ini (keterangan pembantu keputusan kasbon, DRV-125): slip periode berjalan,
 * atau periode berikutnya bila slip itu sudah ditutup. Dibaca dari `computeSlip`, tidak dihitung ulang. Null = belum ada gaji.
 */
export async function nextSlipEstimate(employeeId: number, now: Date = new Date()): Promise<number | null> {
  const today = todayWib(now);
  const person = (await loadPeriodPeople(periodStartOf(today), periodEndOf(periodStartOf(today)))).find((p) => p.id === employeeId);
  if (!person) return null;
  const current = periodStartOf(today);
  const closed = await closedPeriodsOf(employeeId);
  const period = closed.has(current) ? addPeriods(current, 1) : current;
  const result = await computeSlip(person, period, now);
  return result?.computation.net ?? null;
}
