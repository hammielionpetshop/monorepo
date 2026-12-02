import { and, gte, inArray, lte, sql } from 'drizzle-orm';
import { rackReports } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { rackSlotsFor, type RackDay, type RackSchedule, type RackSlot } from '../rules/rack';
import type { IsoDate, ReportStatus } from '../rules/tasks';
import { dayStatusMap } from './quota';

// Satu fungsi jatah rak (spec F4-2 §3, WAJ-04): Rak saya, Kerapian Display, dan rapor (F4-3) memanggil ini.

export type RackDayRow = {
  rackId: number; branchId: number; workDate: IsoDate; version: number;
  picEmployeeId: number | null; picName: string | null; schedule: RackSchedule; perWeek: number | null;
  /** Penanggung jawab ditempatkan di cabang rak hari itu. Bila tidak, hari itu rak tanpa penanggung jawab. */
  picPlaced: boolean;
};

type Filter = { rackIds?: number[]; employeeIds?: number[]; branchIds?: number[] };

const list = (ids: number[]) => sql.join(ids.map((id) => sql`${id}`), sql`, `);

/** Per hari per rak: versi yang berlaku, penanggung jawabnya, dan apakah ia ditempatkan di cabang rak itu hari itu. */
export async function rackDayRows(from: IsoDate, to: IsoDate, filter: Filter = {}): Promise<RackDayRow[]> {
  if (to < from) return [];
  if ((filter.rackIds && !filter.rackIds.length) || (filter.employeeIds && !filter.employeeIds.length) || (filter.branchIds && !filter.branchIds.length)) return [];
  const rows = await db.execute<{
    rack_id: number; branch_id: number; work_date: string; version: number; pic_employee_id: number | null; pic_name: string | null;
    schedule_kind: string; per_week: number | null; pic_placed: boolean;
  }>(sql`
    select r.id as rack_id, r.branch_id, d::date::text as work_date, v.version, v.pic_employee_id, e.name as pic_name,
      v.schedule_kind, v.per_week,
      (v.pic_employee_id is not null and exists (
        select 1 from hris.placements_on(d::date) p where p.active and p.employee_id = v.pic_employee_id and p.branch_id = r.branch_id
      )) as pic_placed
    from generate_series(${from}::date, ${to}::date, interval '1 day') d
    join hris.racks r on r.stopped_from is null or d::date < r.stopped_from
    join lateral (
      select * from hris.rack_versions x where x.rack_id = r.id and x.effective_from <= d::date
      order by x.effective_from desc, x.version desc limit 1
    ) v on true
    left join hris.employees e on e.id = v.pic_employee_id
    where true
      ${filter.rackIds ? sql`and r.id in (${list(filter.rackIds)})` : sql``}
      ${filter.branchIds ? sql`and r.branch_id in (${list(filter.branchIds)})` : sql``}
      ${filter.employeeIds ? sql`and v.pic_employee_id in (${list(filter.employeeIds)})` : sql``}
    order by d, r.id`);
  return rows.map((row) => ({
    rackId: Number(row.rack_id), branchId: Number(row.branch_id), workDate: String(row.work_date).slice(0, 10), version: Number(row.version),
    picEmployeeId: row.pic_employee_id == null ? null : Number(row.pic_employee_id), picName: row.pic_name,
    schedule: row.schedule_kind as RackSchedule, perWeek: row.per_week == null ? null : Number(row.per_week), picPlaced: Boolean(row.pic_placed),
  }));
}

export type PersonRackSlots = { rackId: number; branchId: number; employeeId: number; employeeName: string; slots: RackSlot[] };

/**
 * Jatah rak per penanggung jawab per rak dalam [from, to] (sampai hari ini). Hari penanggung jawab tidak ditempatkan di
 * cabang rak bukan jatah siapa pun (rak tanpa penanggung jawab). Hanya laporan penanggung jawab itu yang dihitung.
 */
export async function rackQuota(from: IsoDate, to: IsoDate, today: IsoDate, filter: Filter = {}, now: Date = new Date()): Promise<PersonRackSlots[]> {
  const until = to < today ? to : today;
  const days = (await rackDayRows(from, until, filter)).filter((row) => row.picPlaced && row.picEmployeeId != null);
  if (!days.length) return [];
  const rackIds = [...new Set(days.map((row) => row.rackId))];
  const people = [...new Set(days.map((row) => row.picEmployeeId!))];
  const [statuses, reports] = await Promise.all([
    dayStatusMap(people, from, until, now),
    db.select({ rackId: rackReports.rackId, workDate: rackReports.workDate, reporterId: rackReports.reporterId, status: rackReports.status })
      .from(rackReports).where(and(
        inArray(rackReports.rackId, rackIds), gte(rackReports.workDate, from), lte(rackReports.workDate, until),
        // Laporan Tidak sah tidak dihitung (spec F4-2 §7).
        sql`not hris.report_is_invalid('RACK', ${rackReports.id})`,
      )),
  ]);
  const groups = new Map<string, RackDayRow[]>();
  for (const row of days) {
    const key = `${row.rackId}|${row.picEmployeeId}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const out: PersonRackSlots[] = [];
  for (const rows of groups.values()) {
    const { rackId, branchId, picEmployeeId, picName } = rows[0];
    const employeeId = picEmployeeId!;
    const rackDays: RackDay[] = rows.map((row) => ({
      date: row.workDate, status: statuses.get(`${employeeId}|${row.workDate}`) ?? null, schedule: row.schedule, perWeek: row.perWeek,
    }));
    const held = new Set(rows.map((row) => row.workDate));
    const facts = reports.filter((r) => r.rackId === rackId && r.reporterId === employeeId && held.has(r.workDate))
      .map((r) => ({ workDate: r.workDate, status: r.status as ReportStatus }));
    out.push({ rackId, branchId, employeeId, employeeName: picName ?? '-', slots: rackSlotsFor(rackDays, facts) });
  }
  return out;
}
