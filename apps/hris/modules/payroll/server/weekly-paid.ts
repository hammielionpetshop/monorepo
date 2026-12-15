import { and, eq, inArray, isNotNull, or } from 'drizzle-orm';
import { payslips, weeklyPayPayments } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import type { Tx } from '@/modules/access';
import { dayStatusesOf } from '@/modules/attendance';
import { todayWib } from '@/modules/employees';
import { type IN_MONTHLY_KEYS, WEEKLY_AFTER_PAID_KIND, WEEKLY_IN_MONTHLY_KIND, type SlipLine, type WeeklyPaidInput } from '../rules/payslip';
import { addDays, longDate, periodEndOf, type IsoDate } from '../rules/salary';
import { rateOn } from '../rules/weekly-rate';
import { STAFF_WEEKLY_FROM, datesText, staffWeekOf, weekLabel, type WeeklyPayLine } from '../rules/weekly-pay';
import { loadWeeklyRates } from './weekly-rates';
import { activeSettlementsOf, settledUpToByPeriod } from './settlement-data';

// Gaji 2 jenis tahap 3: penghubung uang mingguan ↔ slip bulanan (spec docs/work/specs/2026-12-05-hris-gaji-mingguan-design.md).
// - Slip bulanan mengurangkan uang mingguan yang BENAR-BENAR sudah dibayar untuk hari-hari periodenya.
// - Pelunasan gaji s.d. tanggal (penggajian tahap 2) ikut dikurangkan dengan cara yang sama.
// - Begitu slip bulanan suatu periode pernah ditutup, bagian minggu di periode itu tidak dibayar/dibatalkan lagi lewat
//   Uang Mingguan: hari yang belum dibayar mingguan sudah ikut gaji bulanan.

type Executor = typeof db | Tx;

/** Uang mingguan aktif satu orang untuk hari-hari periode `periodStart` (satu baris per pembayaran). */
export async function weeklyPaidForSlip(employeeId: number, periodStart: IsoDate, executor: Executor = db): Promise<WeeklyPaidInput[]> {
  const rows = await executor.select().from(weeklyPayPayments)
    .where(and(eq(weeklyPayPayments.employeeId, employeeId), eq(weeklyPayPayments.status, 'ACTIVE')));
  const out: WeeklyPaidInput[] = [];
  for (const row of [...rows].sort((a, b) => (a.weekStart < b.weekStart ? -1 : a.weekStart > b.weekStart ? 1 : a.id - b.id))) {
    const parts = (row.lines as WeeklyPayLine[]).filter((l) => l.periodStart === periodStart && l.amount > 0);
    if (!parts.length) continue;
    const amount = parts.reduce((s, l) => s + l.amount, 0);
    const days = parts.reduce((s, l) => s + l.dates.length, 0);
    const from = parts[0].from;
    const to = parts[parts.length - 1].to;
    out.push({
      sourceKey: `weekly:${row.id}`,
      label: `Uang mingguan kerja ${weekLabel({ start: from, end: to })} (${days} hari)`,
      amount,
      date: row.moneyDate,
      details: {
        text: `${days} hari hadir, dibayar ${longDate(row.moneyDate)}.`,
        days: parts.flatMap((l) => l.dates.map((d) => ({ workDate: d, text: `Hadir × ${l.dailyRate.toLocaleString('id-ID')}`, amount: l.dailyRate, note: null }))),
        link: `/payroll/weekly-pay?minggu=${row.weekStart}`,
      },
    });
  }
  // Penggajian tahap 2: pelunasan gaji s.d. tanggal periode ini juga sudah diterima (urut sesudah uang mingguan).
  for (const row of await activeSettlementsOf([employeeId], periodStart, executor)) {
    out.push({
      sourceKey: `settle:${row.id}`,
      label: `Pelunasan gaji ${weekLabel({ start: row.periodStart, end: row.upTo })}`,
      amount: row.amount,
      date: row.moneyDate,
      details: { text: `Gaji sampai ${longDate(row.upTo)}, dibayar ${longDate(row.moneyDate)}.`, link: `/payroll/settle/slip?id=${row.id}` },
    });
  }
  return out;
}

/**
 * Periode yang slip bulanannya terkunci untuk uang mingguan, dari daftar periode satu orang.
 * `pay` (bawaan): pernah ditutup — Ditutup sekarang, atau dibuka kembali sesudah ditutup (nomornya tetap ada) — karena hari yang
 * belum dibayar mingguan sudah ikut gaji bulanannya. `cancel`: hanya yang Ditutup sekarang; slip yang dibuka kembali menghitung ulang.
 */
export async function lockedSlipPeriods(employeeId: number, periodStarts: readonly IsoDate[], executor: Executor = db, purpose: 'pay' | 'cancel' = 'pay'): Promise<Set<IsoDate>> {
  if (!periodStarts.length) return new Set();
  const rows = await executor.select({ periodStart: payslips.periodStart }).from(payslips)
    .where(and(eq(payslips.employeeId, employeeId), eq(payslips.kind, 'MONTHLY'), inArray(payslips.periodStart, [...periodStarts]),
      purpose === 'pay' ? or(eq(payslips.status, 'CLOSED'), isNotNull(payslips.number)) : eq(payslips.status, 'CLOSED')));
  return new Set(rows.map((r) => r.periodStart));
}

/**
 * Catatan slip bulanan (baris NOTE, tidak mengubah angka): hari Hadir periode ini yang TIDAK dibayar lewat uang mingguan,
 * sehingga uangnya ada di gaji bulanan. Perkiraan: bisa masih dibayar Selasa nanti; Ditutup: sudah pasti ikut gaji bulanan.
 * Hari di minggu yang sudah dibayar (absen dibetulkan sesudahnya) dipisah: uangnya pasti lewat gaji bulanan.
 * Kosong bila orangnya tidak bertarif mingguan di periode itu atau semua hari hadirnya sudah dibayar mingguan.
 */
export async function weeklyInMonthlyNotes(employeeId: number, periodStart: IsoDate, paid: readonly WeeklyPaidInput[], now: Date = new Date()): Promise<SlipLine[]> {
  if (periodStart < STAFF_WEEKLY_FROM) return [];
  const rate = rateOn((await loadWeeklyRates([employeeId])).get(employeeId) ?? [], periodStart)?.dailyRate ?? 0;
  if (rate <= 0) return [];
  const end = periodEndOf(periodStart);
  const today = todayWib(now);
  const until = end < today ? end : today;
  const dates: IsoDate[] = [];
  for (let d = periodStart; d <= until; d = addDays(d, 1)) dates.push(d);
  if (!dates.length) return [];
  const statuses = await dayStatusesOf(employeeId, dates, now);
  const covered = new Set(paid.flatMap((p) => (p.details.days ?? []).map((d) => d.workDate)));
  // Hari sampai tanggal pelunasan sudah dibayar lewat pelunasan gaji (penggajian tahap 2).
  const settledUpTo = settledUpToByPeriod(await activeSettlementsOf([employeeId], periodStart), employeeId).get(periodStart) ?? null;
  const unpaid = dates.filter((d) => statuses.get(d) === 'PRESENT' && !covered.has(d) && !(settledUpTo && d <= settledUpTo));
  if (!unpaid.length) return [];
  const payments = await db.select({ weekStart: weeklyPayPayments.weekStart }).from(weeklyPayPayments)
    .where(and(eq(weeklyPayPayments.employeeId, employeeId), eq(weeklyPayPayments.status, 'ACTIVE')));
  const paidWeeks = new Set(payments.map((p) => p.weekStart));
  const note = (days: IsoDate[], sourceKey: (typeof IN_MONTHLY_KEYS)[number], lineKind: string, text: string): SlipLine[] => (days.length ? [{
    section: 'NOTE', group: null, sourceKey, lineKind,
    label: `Kerja ${datesText(days)} (${days.length} hari) ${text}`,
    originPeriod: null, amount: days.length * rate, taken: 0, remaining: 0,
    details: { days: days.map((d) => ({ workDate: d, text: `Hadir, senilai uang mingguan`, amount: rate, note: null })) },
  }] : []);
  return [
    ...note(unpaid.filter((d) => paidWeeks.has(staffWeekOf(d).start)), 'weekly:after-paid', WEEKLY_AFTER_PAID_KIND, 'tidak termasuk uang mingguan minggu itu yang sudah dibayar'),
    ...note(unpaid.filter((d) => !paidWeeks.has(staffWeekOf(d).start)), 'weekly:in-monthly', WEEKLY_IN_MONTHLY_KIND, 'belum dibayar lewat uang mingguan'),
  ];
}
