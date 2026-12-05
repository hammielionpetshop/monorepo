import { and, eq, inArray, isNotNull, or } from 'drizzle-orm';
import { payslips, weeklyPayPayments } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import type { Tx } from '@/modules/access';
import type { WeeklyPaidInput } from '../rules/payslip';
import { longDate, type IsoDate } from '../rules/salary';
import { weekLabel, type WeeklyPayLine } from '../rules/weekly-pay';

// Gaji 2 jenis tahap 3: penghubung uang mingguan ↔ slip bulanan (spec docs/work/specs/2026-12-05-hris-gaji-mingguan-design.md).
// - Slip bulanan mengurangkan uang mingguan yang BENAR-BENAR sudah dibayar untuk hari-hari periodenya.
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
      label: `Uang mingguan ${weekLabel({ start: from, end: to })}`,
      amount,
      date: row.moneyDate,
      details: {
        text: `${days} hari hadir, dibayar ${longDate(row.moneyDate)}.`,
        days: parts.flatMap((l) => l.dates.map((d) => ({ workDate: d, text: `Hadir × ${l.dailyRate.toLocaleString('id-ID')}`, amount: l.dailyRate, note: null }))),
        link: `/payroll/weekly-pay?minggu=${row.weekStart}`,
      },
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
