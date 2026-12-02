import { and, desc, inArray, lte, sql } from 'drizzle-orm';
import { taskReportMarks } from '@petshop/hris-db/schema/performance';
import { db } from '@/lib/db';
import type { Tx } from '@/modules/access';
import { periodOf, type IsoDate } from '../rules/tasks';

// Tanda "masuk rapor" bertanggal (spec F4-3 §2, §9 no.6): berlaku mulai awal periode 26, bukan di tengah periode.

/** Awal periode berikutnya sesudah `periodStart`. */
function nextPeriod(periodStart: IsoDate): IsoDate {
  const [y, m] = periodStart.split('-').map(Number);
  return new Date(Date.UTC(y, m, 26)).toISOString().slice(0, 10);
}

/**
 * Periode tanda baru mulai berlaku: periode berjalan bila tugas baru mulai di periode ini atau nanti (periode
 * mulainya), selain itu periode berikutnya — supaya tugas tidak tiba-tiba masuk/keluar rapor di tengah periode.
 */
export function markFromPeriod(startsOn: IsoDate, today: IsoDate): IsoDate {
  const current = periodOf(today).start;
  const startPeriod = periodOf(startsOn).start;
  return startPeriod >= current ? startPeriod : nextPeriod(current);
}

export async function writeReportMark(tx: Tx, input: { taskId: number; inReport: boolean; fromPeriod: IsoDate; accountId: number }) {
  await tx.insert(taskReportMarks).values({ taskId: input.taskId, inReport: input.inReport, fromPeriod: input.fromPeriod, byAccountId: input.accountId });
}

/** Tugas yang masuk rapor di periode P: baris tanda terakhir dengan `from_period` ≤ P bernilai masuk. */
export async function reportTaskIds(periodStart: IsoDate, taskIds?: number[]): Promise<Set<number>> {
  if (taskIds && !taskIds.length) return new Set();
  const rows = await db.select({ taskId: taskReportMarks.taskId, inReport: taskReportMarks.inReport })
    .from(taskReportMarks)
    .where(and(lte(taskReportMarks.fromPeriod, periodStart), taskIds ? inArray(taskReportMarks.taskId, taskIds) : sql`true`))
    .orderBy(taskReportMarks.taskId, desc(taskReportMarks.fromPeriod), desc(taskReportMarks.id));
  const seen = new Set<number>();
  const out = new Set<number>();
  for (const row of rows) {
    if (seen.has(row.taskId)) continue;
    seen.add(row.taskId);
    if (row.inReport) out.add(row.taskId);
  }
  return out;
}

/** Tanda yang terjadwal ke depan (untuk layar Tugas): periode mulai berlaku tanda terakhir sebuah tugas. */
export async function latestMarks(taskIds: number[]): Promise<Map<number, { inReport: boolean; fromPeriod: IsoDate }>> {
  if (!taskIds.length) return new Map();
  const rows = await db.select({ taskId: taskReportMarks.taskId, inReport: taskReportMarks.inReport, fromPeriod: taskReportMarks.fromPeriod })
    .from(taskReportMarks).where(inArray(taskReportMarks.taskId, taskIds))
    .orderBy(taskReportMarks.taskId, desc(taskReportMarks.fromPeriod), desc(taskReportMarks.id));
  const out = new Map<number, { inReport: boolean; fromPeriod: IsoDate }>();
  for (const row of rows) if (!out.has(row.taskId)) out.set(row.taskId, { inReport: row.inReport, fromPeriod: row.fromPeriod });
  return out;
}
