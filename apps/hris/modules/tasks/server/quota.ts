import { and, gte, inArray, lte, sql } from 'drizzle-orm';
import { taskReports, tasks } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { taskDayStatuses } from '@/modules/attendance';
import { slotsFor, type DayFact, type DayStatus, type IsoDate, type ReportFact, type ReportStatus, type Slot, type TaskKind } from '../rules/tasks';

// Satu fungsi jatah (spec F4-1 §3, KIN-74, WAJ-04): Tugas Saya, Kemajuan Tim, dan rapor (F4-3) memanggil ini.

export type CoverageRow = { taskId: number; workDate: IsoDate; employeeId: number; employeeName: string; branchId: number; positionId: number };

/**
 * Siapa terkena tugas rutin apa, per hari (KIN-32, 73; tugas sekali jalan tidak berjatah, KIN-38): penempatan hari itu (`placements_on`) cocok dengan sasaran
 * jabatan per cabang, dan tugasnya berjalan hari itu. Orang pindah otomatis terkena tugas barunya mulai tanggal pindah.
 */
export async function coverageRows(
  from: IsoDate, to: IsoDate, filter: { taskIds?: number[]; employeeIds?: number[]; branchIds?: number[] } = {},
): Promise<CoverageRow[]> {
  if (to < from) return [];
  const list = (ids: number[]) => sql.join(ids.map((id) => sql`${id}`), sql`, `);
  if ((filter.taskIds && !filter.taskIds.length) || (filter.employeeIds && !filter.employeeIds.length) || (filter.branchIds && !filter.branchIds.length)) return [];
  const rows = await db.execute<{ task_id: number; work_date: string; employee_id: number; employee_name: string; branch_id: number; position_id: number }>(sql`
    select tt.task_id, d::date::text as work_date, p.employee_id, p.employee_name, p.branch_id, p.position_id
    from generate_series(${from}::date, ${to}::date, interval '1 day') d
    cross join lateral hris.placements_on(d::date) p
    join hris.task_targets tt on tt.branch_id = p.branch_id and tt.position_id = p.position_id
    join hris.tasks t on t.id = tt.task_id and t.kind <> 'ONCE' and t.starts_on <= d::date and (t.stopped_from is null or d::date < t.stopped_from)
    where p.active
      ${filter.taskIds ? sql`and tt.task_id in (${list(filter.taskIds)})` : sql``}
      ${filter.employeeIds ? sql`and p.employee_id in (${list(filter.employeeIds)})` : sql``}
      ${filter.branchIds ? sql`and p.branch_id in (${list(filter.branchIds)})` : sql``}
    order by d, p.employee_id`);
  return rows.map((row) => ({
    taskId: Number(row.task_id), workDate: String(row.work_date).slice(0, 10), employeeId: Number(row.employee_id),
    employeeName: row.employee_name, branchId: Number(row.branch_id), positionId: Number(row.position_id),
  }));
}

/** Status hari dari Kehadiran untuk banyak orang, termasuk hari ini (KIN-33): dibaca, tidak dihitung sendiri. */
export async function dayStatusMap(employeeIds: number[], from: IsoDate, to: IsoDate, now: Date = new Date()): Promise<Map<string, DayStatus>> {
  return (await taskDayStatuses(employeeIds, from, to, now)) as Map<string, DayStatus>;
}

type ReportRow = { taskId: number; workDate: IsoDate; reporterId: number; branchId: number; team: boolean; status: ReportStatus };

export async function reportRows(taskIds: number[], from: IsoDate, to: IsoDate): Promise<ReportRow[]> {
  if (!taskIds.length) return [];
  const rows = await db.select({
    taskId: taskReports.taskId, workDate: taskReports.workDate, reporterId: taskReports.reporterId, branchId: taskReports.branchId,
    team: taskReports.team, status: taskReports.status,
  }).from(taskReports).where(and(
    inArray(taskReports.taskId, taskIds), gte(taskReports.workDate, from), lte(taskReports.workDate, to),
    // Laporan Tidak sah tidak dihitung (spec F4-2 §7).
    sql`not hris.report_is_invalid('TASK', ${taskReports.id})`,
  ));
  return rows.map((row) => ({ ...row, status: row.status as ReportStatus }));
}

export type PersonTaskSlots = { taskId: number; employeeId: number; employeeName: string; branchIds: number[]; slots: Slot[] };

/**
 * Jatah per orang per tugas dalam rentang [from, to] (sampai hari ini). Laporan tim cabang berlaku untuk anggota yang
 * terkena di cabang itu pada hari itu (KIN-37).
 */
export async function taskQuota(
  from: IsoDate, to: IsoDate, today: IsoDate, filter: { taskIds?: number[]; employeeIds?: number[]; branchIds?: number[] } = {}, now: Date = new Date(),
): Promise<PersonTaskSlots[]> {
  const until = to < today ? to : today;
  const coverage = await coverageRows(from, until, filter);
  if (!coverage.length) return [];
  const taskIds = [...new Set(coverage.map((row) => row.taskId))];
  const [taskRows, reports] = await Promise.all([
    db.select({ id: tasks.id, kind: tasks.kind, mode: tasks.mode }).from(tasks).where(inArray(tasks.id, taskIds)),
    reportRows(taskIds, from, until),
  ]);
  const kindOf = new Map(taskRows.map((task) => [task.id, task.kind as TaskKind]));
  const statuses = await dayStatusMap([...new Set(coverage.map((row) => row.employeeId))], from, until, now);

  const groups = new Map<string, CoverageRow[]>();
  for (const row of coverage) {
    const key = `${row.taskId}|${row.employeeId}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const out: PersonTaskSlots[] = [];
  for (const rows of groups.values()) {
    const { taskId, employeeId, employeeName } = rows[0];
    const branchOn = new Map(rows.map((row) => [row.workDate, row.branchId]));
    const days: DayFact[] = rows.map((row) => ({ date: row.workDate, covered: true, status: statuses.get(`${employeeId}|${row.workDate}`) ?? null }));
    const facts: ReportFact[] = reports
      .filter((r) => r.taskId === taskId && (r.team ? branchOn.get(r.workDate) === r.branchId : r.reporterId === employeeId))
      .map((r) => ({ workDate: r.workDate, status: r.status }));
    out.push({
      taskId, employeeId, employeeName, branchIds: [...new Set(rows.map((row) => row.branchId))],
      slots: slotsFor(kindOf.get(taskId) ?? 'DAILY', days, facts),
    });
  }
  return out;
}

/** Sudah absen masuk hari ini (untuk tugas tim, KIN-37). */
export async function presentToday(employeeId: number, today: IsoDate, now: Date = new Date()): Promise<boolean> {
  return (await taskDayStatuses([employeeId], today, today, now)).get(`${employeeId}|${today}`) === 'PRESENT';
}
