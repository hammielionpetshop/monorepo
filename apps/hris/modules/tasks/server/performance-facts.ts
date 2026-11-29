import { inArray, sql } from 'drizzle-orm';
import { racks } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { summarizeRack } from '../rules/rack';
import { periodOf, readRangeFor, summarize, type IsoDate } from '../rules/tasks';
import { currentVersion, loadTasks } from './common';
import { taskQuota } from './quota';
import { rackQuota } from './rack-quota';
import { reportTaskIds } from './report-marks';

// Angka Tugas & Rak untuk rapor (spec F4-3 §3): dibaca dari fungsi jatah yang sama dengan Kemajuan Tim dan
// Kerapian Display (WAJ-04), tidak dihitung ulang.

export type SlotCount = { id: number; name: string; quota: number; done: number; fallen: number };
export type PerformanceSlots = { tasks: SlotCount[]; racks: SlotCount[] };

export async function performanceSlots(employeeIds: number[], periodStart: IsoDate, today: IsoDate, now: Date = new Date()): Promise<Map<number, PerformanceSlots>> {
  const out = new Map<number, PerformanceSlots>();
  if (!employeeIds.length) return out;
  const get = (id: number) => {
    let row = out.get(id);
    if (!row) { row = { tasks: [], racks: [] }; out.set(id, row); }
    return row;
  };
  const range = readRangeFor(null, periodStart);
  const [taskSlots, rackSlots, inReport] = await Promise.all([
    taskQuota(range.from, range.to, today, { employeeIds }, now),
    rackQuota(range.from, range.to, today, { employeeIds }, now),
    reportTaskIds(periodStart),
  ]);
  const counted = taskSlots.filter((item) => inReport.has(item.taskId));
  const [loaded, rackRows] = await Promise.all([
    loadTasks([...new Set(counted.map((item) => item.taskId))]),
    rackSlots.length ? db.select({ id: racks.id, name: racks.name }).from(racks).where(inArray(racks.id, [...new Set(rackSlots.map((r) => r.rackId))])) : [],
  ]);
  const end = periodOf(periodStart).end;
  const asOf = end < today ? end : today;
  const taskName = new Map(loaded.map((task) => [task.id, currentVersion(task, asOf).name]));
  const rackName = new Map(rackRows.map((r) => [r.id, r.name]));
  for (const item of counted) {
    const sum = summarize(item.slots, periodStart);
    if (!sum.quota && !sum.fallen) continue;
    get(item.employeeId).tasks.push({ id: item.taskId, name: taskName.get(item.taskId) ?? '-', quota: sum.quota, done: sum.done, fallen: sum.fallen });
  }
  for (const item of rackSlots) {
    const sum = summarizeRack(item.slots, periodStart);
    if (!sum.quota && !sum.fallen) continue;
    get(item.employeeId).racks.push({ id: item.rackId, name: rackName.get(item.rackId) ?? '-', quota: sum.quota, done: sum.done, fallen: sum.fallen });
  }
  return out;
}

/**
 * Laporan tugas/rak selesai di [from, to] per pelapor yang bertanda tapi belum diputuskan, atau usulan Tidak sahnya
 * menunggu (KIN-81): tanda rapor "laporan bertanda belum diputuskan".
 */
export async function undecidedReportCounts(employeeIds: number[], from: IsoDate, to: IsoDate): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  if (!employeeIds.length) return out;
  const rows = await db.execute<{ reporter_id: number; n: number }>(sql`
    select reporter_id, count(*)::int as n from (
      select b.reporter_id,
        exists (select 1 from hris.report_flags f where f.report_kind = b.kind and f.report_id = b.id) as flagged,
        (select d.decision from hris.report_decisions d where d.report_kind = b.kind and d.report_id = b.id order by d.id desc limit 1) as last_decision
      from (
        select 'TASK' as kind, id, reporter_id from hris.task_reports
        where status = 'DONE' and work_date between ${from}::date and ${to}::date and reporter_id in (${sql.join(employeeIds.map((id) => sql`${id}`), sql`, `)})
        union all
        select 'RACK', id, reporter_id from hris.rack_reports
        where status = 'DONE' and work_date between ${from}::date and ${to}::date and reporter_id in (${sql.join(employeeIds.map((id) => sql`${id}`), sql`, `)})
      ) b
    ) x
    where (x.flagged and x.last_decision is null) or x.last_decision = 'PROPOSE_INVALID'
    group by reporter_id`);
  for (const row of rows) out.set(Number(row.reporter_id), Number(row.n));
  return out;
}
