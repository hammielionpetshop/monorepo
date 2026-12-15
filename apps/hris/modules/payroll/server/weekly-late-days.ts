import { and, eq, inArray } from 'drizzle-orm';
import { payslipLines, payslips, weeklyPayPayments } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { activeHrisAccounts } from '@/modules/accounts';
import { dayStatusesOf } from '@/modules/attendance';
import { notify } from '@/modules/notifications';
import { IN_MONTHLY_KEYS, type SlipLineDetails } from '../rules/payslip';
import { addDays, longDate, type IsoDate } from '../rules/salary';
import { lateDaysOf, lateDaysShort, lateDaysText, type LateDaySlip, type LateDays } from '../rules/weekly-late-days';
import { STAFF_WEEKLY_FROM, staffWeekOf, weekSegments, type StaffWeek, type WeeklyPayLine } from '../rules/weekly-pay';
import { rateOn } from '../rules/weekly-rate';
import { loadPeriodPeople, type PayrollPerson } from './data';
import { monthlyPayDate } from './pay-date';
import { activeSettlementsOf, settledUpToByPeriod } from './settlement-data';
import { loadWeeklyRates } from './weekly-rates';

// Penjelasan hari Hadir yang tidak ikut uang mingguan yang sudah dibayar (owner 15 Des 2026). Hanya membaca, kecuali notifikasi.

export type LateDaysView = LateDays & { text: string; short: string };

/** Slip bulanan orang ini untuk periode-periode itu: ditutup?, dan hari yang sudah tercatat ikut gaji bulanannya. */
async function slipsOf(employeeId: number, periodStarts: readonly IsoDate[]): Promise<Map<IsoDate, LateDaySlip>> {
  const out = new Map<IsoDate, LateDaySlip>();
  const slips = await db.select().from(payslips)
    .where(and(eq(payslips.employeeId, employeeId), eq(payslips.kind, 'MONTHLY'), inArray(payslips.periodStart, [...periodStarts])));
  for (const slip of slips) {
    const closed = slip.status === 'CLOSED';
    const notes = closed ? await db.select({ details: payslipLines.details }).from(payslipLines)
      .where(and(eq(payslipLines.payslipId, slip.id), eq(payslipLines.version, slip.version), eq(payslipLines.status, 'ACTIVE'),
        inArray(payslipLines.sourceKey, [...IN_MONTHLY_KEYS]))) : [];
    out.set(slip.periodStart, {
      closed, everClosed: closed || slip.number != null,
      noted: new Set(notes.flatMap((n) => ((n.details ?? {}) as SlipLineDetails).days?.map((d) => d.workDate) ?? [])),
    });
  }
  return out;
}

/** Hari Hadir minggu ini yang tidak ada di pembayaran `lines`, per periode dan keadaannya. */
export async function lateDaysFor(person: PayrollPerson, week: StaffWeek, lines: readonly WeeklyPayLine[], now: Date): Promise<LateDaysView[]> {
  const dates: IsoDate[] = [];
  for (let d = week.start; d <= week.end; d = addDays(d, 1)) dates.push(d);
  const paidDates = lines.flatMap((l) => l.dates);
  const statuses = await dayStatusesOf(person.id, dates, now);
  const presentDates = dates.filter((d) => statuses.get(d) === 'PRESENT');
  if (presentDates.every((d) => paidDates.includes(d))) return [];
  const [rates, slips, settlements] = await Promise.all([
    loadWeeklyRates([person.id]), slipsOf(person.id, weekSegments(week).map((s) => s.periodStart)), activeSettlementsOf([person.id]),
  ]);
  const settled = settledUpToByPeriod(settlements, person.id);
  const groups = lateDaysOf({
    week, presentDates, paidDates,
    rateOf: (p) => rateOn(rates.get(person.id) ?? [], p)?.dailyRate ?? 0,
    slipOf: (p) => slips.get(p), settledUpTo: (p) => settled.get(p) ?? null,
    stopBefore: person.lastStatus?.kind === 'DEACTIVATE' ? person.lastStatus.effectiveOn : null,
  });
  return Promise.all(groups.map(async (g) => ({ ...g, text: lateDaysText(g, await monthlyPayDate(g.periodStart)), short: lateDaysShort(g) })));
}

/**
 * Sesudah absen dibetulkan (Koreksi Absen atau penjelasan disetujui): bila minggu itu sudah dibayar dan harinya kini Hadir,
 * orangnya diberi tahu uang hari itu diterima di mana. Gagal memberi tahu tidak membatalkan koreksinya.
 */
export async function tellLateWeeklyPay(employeeIds: readonly number[], workDate: IsoDate, actorAccountId: number, now: Date = new Date()): Promise<void> {
  try {
    if (workDate < STAFF_WEEKLY_FROM || !employeeIds.length) return;
    const week = staffWeekOf(workDate);
    const payments = await db.select().from(weeklyPayPayments)
      .where(and(inArray(weeklyPayPayments.employeeId, [...employeeIds]), eq(weeklyPayPayments.weekStart, week.start), eq(weeklyPayPayments.status, 'ACTIVE')));
    if (!payments.length) return;
    const people = await loadPeriodPeople(week.start, week.end, 'MONTHLY');
    for (const payment of payments) {
      const person = people.find((p) => p.id === payment.employeeId);
      const account = (await activeHrisAccounts([payment.employeeId])).get(payment.employeeId);
      if (!person || !account) continue;
      const group = (await lateDaysFor(person, week, payment.lines as WeeklyPayLine[], now)).find((g) => g.dates.includes(workDate));
      if (!group) continue;
      const where = group.kind === 'NEXT_SLIP' ? 'dihitung di slip gaji bulanan berikutnya' : 'dihitung di gaji bulanan';
      await db.transaction(async (tx) => notify(tx, [account], {
        kind: 'weekly_pay.late_day', title: `Uang kerja ${longDate(workDate)} ${where}`, body: group.text,
        entity: 'weekly_pay_payment', entityId: payment.id, link: `/earnings/weekly?minggu=${week.start}`,
      }, actorAccountId));
    }
  } catch (error) {
    console.error('tellLateWeeklyPay', error);
  }
}
