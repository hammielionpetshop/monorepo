import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { payslips, posCashierLinks } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { getEmployeeBasic } from '@/modules/employees';
import { periodStartOf, type IsoDate } from '../rules/salary';

/**
 * Batas Pengeluaran Susulan kasir (Back Office, spec docs/work/specs/2026-12-04-multi-laci-design.md Tahap 0):
 * terkunci bila salah satu kasir shift itu (lewat Tautan Akun Kasir) sudah punya slip gaji DITUTUP untuk periode
 * yang memuat tanggal shift. Sesudah itu koreksi lewat Keberatan Potongan.
 */
export async function payslipLockFor(closedOn: IsoDate, posUserIds: number[]): Promise<{ locked: boolean; names: string[] }> {
  if (posUserIds.length === 0) return { locked: false, names: [] };
  const links = await db.select({ employeeId: posCashierLinks.employeeId }).from(posCashierLinks)
    .where(and(inArray(posCashierLinks.posUserId, posUserIds), isNull(posCashierLinks.releasedAt)));
  const employeeIds = [...new Set(links.map((l) => l.employeeId))];
  if (employeeIds.length === 0) return { locked: false, names: [] };
  const rows = await db.selectDistinct({ employeeId: payslips.employeeId }).from(payslips)
    .where(and(
      inArray(payslips.employeeId, employeeIds),
      eq(payslips.status, 'CLOSED'),
      or(
        and(eq(payslips.kind, 'MONTHLY'), eq(payslips.periodStart, periodStartOf(closedOn))),
        and(sql`${payslips.kind} <> 'MONTHLY'`, sql`${closedOn}::date between ${payslips.periodStart} and ${payslips.periodEnd}`),
      ),
    ));
  if (rows.length === 0) return { locked: false, names: [] };
  // Nama lewat pintu modul employees (batas modul HRIS); biasanya hanya 1–2 kasir.
  const people = await Promise.all(rows.map((r) => getEmployeeBasic(r.employeeId)));
  return { locked: true, names: people.map((p, i) => p?.name ?? `Karyawan #${rows[i].employeeId}`) };
}
