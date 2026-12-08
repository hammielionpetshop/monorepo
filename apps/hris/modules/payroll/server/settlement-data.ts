import { and, asc, eq, inArray } from 'drizzle-orm';
import { salarySettlements } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import type { Tx } from '@/modules/access';
import type { IsoDate } from '../rules/salary';

// Pelunasan gaji s.d. tanggal (penggajian tahap 2): pembacaan dasar, dipakai slip bulanan & uang mingguan
// (dipisah dari settlement.ts supaya weekly-paid/weekly-pay tidak bergantung pada payslip.ts).

type Executor = typeof db | Tx;
export type SettlementRow = typeof salarySettlements.$inferSelect;

/** Pelunasan aktif orang-orang ini (bawaan: semua periode), urut tanggal s.d. lalu id. */
export async function activeSettlementsOf(employeeIds: readonly number[], periodStart?: IsoDate, executor: Executor = db): Promise<SettlementRow[]> {
  if (!employeeIds.length) return [];
  return executor.select().from(salarySettlements)
    .where(and(inArray(salarySettlements.employeeId, [...employeeIds]), eq(salarySettlements.status, 'ACTIVE'),
      periodStart ? eq(salarySettlements.periodStart, periodStart) : undefined))
    .orderBy(asc(salarySettlements.upTo), asc(salarySettlements.id));
}

/** Tanggal terakhir yang sudah dilunasi per periode, satu orang (periodStart → up_to terbesar). */
export function settledUpToByPeriod(rows: readonly SettlementRow[], employeeId: number): Map<IsoDate, IsoDate> {
  const out = new Map<IsoDate, IsoDate>();
  for (const r of rows) {
    if (r.employeeId !== employeeId) continue;
    const prev = out.get(r.periodStart);
    if (!prev || r.upTo > prev) out.set(r.periodStart, r.upTo);
  }
  return out;
}
