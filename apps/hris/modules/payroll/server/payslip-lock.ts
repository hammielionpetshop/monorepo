import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { employees } from '@petshop/hris-db/schema/employees';
import { payslips, posCashierLinks } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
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
  const rows = await db.selectDistinct({ name: employees.name }).from(payslips)
    .innerJoin(employees, eq(employees.id, payslips.employeeId))
    .where(and(
      inArray(payslips.employeeId, employeeIds),
      eq(payslips.status, 'CLOSED'),
      or(
        and(eq(payslips.kind, 'MONTHLY'), eq(payslips.periodStart, periodStartOf(closedOn))),
        and(sql`${payslips.kind} <> 'MONTHLY'`, sql`${closedOn}::date between ${payslips.periodStart} and ${payslips.periodEnd}`),
      ),
    ));
  return { locked: rows.length > 0, names: rows.map((r) => r.name) };
}
