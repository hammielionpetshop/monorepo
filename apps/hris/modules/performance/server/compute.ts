import { asc, eq, inArray, sql } from 'drizzle-orm';
import { branches } from '@petshop/hris-db/schema/access';
import { criteriaGroups, criteriaItems, performanceMeasures, salesTargets } from '@petshop/hris-db/schema/performance';
import { db } from '@/lib/db';
import { getOrgLookup } from '@/modules/access';
import { payFacts, slipHoldFacts } from '@/modules/attendance';
import { todayWib } from '@/modules/employees';
import { settingOn } from '@/modules/settings';
import { promoMeasureFacts } from '@/modules/promo';
import { performanceSlots, undecidedReportCounts, type SlotCount } from '@/modules/tasks';
import {
  attendanceMeasures, cashierMeasure, combine, promoMeasure, groupFor, isPartialPeriod, longestPlace, periodOf, salesMeasure, slotMeasure,
  type CashierShift, type CriteriaItem, type GroupRow, type IsoDate, type MeasureResult, type PlacementDay,
} from '../rules/measures';

// Rapor Perkiraan (spec F4-3 §3–§4): satu fungsi menghitung semua orang yang diminta dari angka milik modul
// lain (WAJ-03, 04). Tidak disimpan; dihitung tiap layar dibuka (keputusan §9 no.7).

export type MeasureInfo = { code: string; name: string; formula: string; rawFields: string; source: string; state: string; waitingNote: string | null };

export async function loadMeasures(): Promise<MeasureInfo[]> {
  return db.select({
    code: performanceMeasures.code, name: performanceMeasures.name, formula: performanceMeasures.formula, rawFields: performanceMeasures.rawFields,
    source: performanceMeasures.source, state: performanceMeasures.state, waitingNote: performanceMeasures.waitingNote,
  }).from(performanceMeasures).orderBy(asc(performanceMeasures.sortOrder));
}

export type LoadedGroup = GroupRow & {
  reason: string | null; announcementDraftId: number | null; stopReason: string | null; createdByAccountId: number; createdAt: Date;
  items: CriteriaItem[];
};

export async function loadGroups(): Promise<LoadedGroup[]> {
  const [groups, items] = await Promise.all([
    db.select().from(criteriaGroups).orderBy(asc(criteriaGroups.id)),
    db.select().from(criteriaItems).orderBy(asc(criteriaItems.id)),
  ]);
  return groups.map((g) => ({
    id: g.id, positionId: g.positionId, branchId: g.branchId, fromPeriod: g.fromPeriod, stoppedFromPeriod: g.stoppedFromPeriod,
    reason: g.reason, announcementDraftId: g.announcementDraftId, stopReason: g.stopReason, createdByAccountId: g.createdByAccountId, createdAt: g.createdAt,
    items: items.filter((i) => i.groupId === g.id).map((i) => ({ measureCode: i.measureCode, weight: i.weight })),
  }));
}

/** Target yang berlaku per cabang untuk satu periode (baris terakhir). */
export async function targetsFor(periodStart: IsoDate): Promise<Map<number, number>> {
  const rows = await db.select({ branchId: salesTargets.branchId, amount: salesTargets.amount })
    .from(salesTargets).where(eq(salesTargets.periodStart, periodStart)).orderBy(asc(salesTargets.id));
  return new Map(rows.map((r) => [r.branchId, Number(r.amount)]));
}

/** Omzet bersih per cabang HRIS dari view POS (penjualan − retur − revisi), atau null bila tak tersambung kasir. */
export async function omzetFor(branchIds: number[], from: IsoDate, to: IsoDate): Promise<Map<number, number | null>> {
  const out = new Map<number, number | null>();
  if (!branchIds.length) return out;
  const rows = await db.select({ id: branches.id, kasirBranchId: branches.kasirBranchId }).from(branches).where(inArray(branches.id, branchIds));
  const linked = rows.filter((r) => r.kasirBranchId != null);
  for (const r of rows) out.set(r.id, null);
  if (!linked.length) return out;
  const sums = await db.execute<{ kasir_branch_id: number; net: string }>(sql`
    select kasir_branch_id, (coalesce(sum(sales), 0) - coalesce(sum(returns), 0) - coalesce(sum(revision), 0))::text as net
    from hris.pos_branch_daily_sales
    where sale_on between ${from}::date and ${to}::date
      and kasir_branch_id in (${sql.join(linked.map((r) => sql`${r.kasirBranchId}`), sql`, `)})
    group by kasir_branch_id`);
  const net = new Map(sums.map((s) => [Number(s.kasir_branch_id), Number(s.net)]));
  for (const r of linked) out.set(r.id, net.get(r.kasirBranchId as number) ?? 0);
  return out;
}

/**
 * Shift kasir yang ikut ditutup orang itu (bagian kasnya > 0) lewat tautan akun kasir, beserta bagian minus/lebih kas
 * yang sudah disalin modul Gaji (L4c) — pembagian sama dengan potongan slip.
 */
export async function cashierShifts(employeeIds: number[], from: IsoDate, to: IsoDate): Promise<{ shifts: Map<number, CashierShift[]>; linked: Set<number> }> {
  const shifts = new Map<number, CashierShift[]>();
  const linked = new Set<number>();
  if (!employeeIds.length) return { shifts, linked };
  const ids = sql.join(employeeIds.map((id) => sql`${id}`), sql`, `);
  const [links, rows] = await Promise.all([
    db.execute<{ employee_id: number }>(sql`select distinct employee_id from hris.pos_cashier_links where employee_id in (${ids})`),
    db.execute<{ employee_id: number; shift_id: number; closed_on: string; category: string | null; amount: number | null; waived: boolean }>(sql`
      select distinct on (l.employee_id, v.shift_id) l.employee_id, v.shift_id, v.closed_on::text as closed_on, cs.category, cs.amount, (cs.waived_at is not null) as waived
      from hris.pos_shift_variances v
      join hris.pos_shift_cash_shares s on s.shift_id = v.shift_id and s.cash > 0
      join hris.pos_cashier_links l on l.pos_user_id = s.pos_user_id
        and (l.released_at is null or (l.released_at at time zone 'Asia/Jakarta')::date > v.closed_on)
      left join hris.cash_shortages cs on cs.pos_shift_id = v.shift_id and cs.pos_user_id = s.pos_user_id
      where v.closed_on between ${from}::date and ${to}::date and l.employee_id in (${ids})
      order by l.employee_id, v.shift_id, cs.amount nulls last`),
  ]);
  for (const r of links) linked.add(Number(r.employee_id));
  for (const r of rows) {
    const list = shifts.get(Number(r.employee_id)) ?? [];
    list.push({ shiftId: Number(r.shift_id), closedOn: String(r.closed_on).slice(0, 10), category: (r.category as CashierShift['category']) ?? null, amount: Number(r.amount ?? 0), waived: Boolean(r.waived) });
    shifts.set(Number(r.employee_id), list);
  }
  return { shifts, linked };
}

export type ReportLineView = {
  code: string; name: string; weight: number; weightUsed: number | null; percent: number | null; sentence: string; raw: Record<string, number>;
};

export type PersonReport = {
  employeeId: number; name: string;
  positionId: number; position: string; branchId: number; branch: string;
  /** "Kasir Toko Raja (18 hari), sebelumnya Kasir Toko Sentosa (12 hari)" bila pindah di tengah periode. */
  placeNote: string | null;
  partial: boolean;
  group: { id: number; fromPeriod: IsoDate; allBranches: boolean };
  lines: ReportLineView[];
  overall: number | null;
  /** Hal yang belum diputuskan (KIN-81): laporan bertanda/usulan Tidak sah, tinjauan/klarifikasi absen/klaim lembur. */
  pending: { reports: number; attendance: number; undetermined: number };
  tasks: SlotCount[]; racks: SlotCount[];
  /** Kosong = Perkiraan; terisi = salinan rapor yang ditetapkan (spec F4-3 §6). */
  final: FinalInfo | null;
};

export type FinalInfo = {
  reportId: number; version: number; stage: 'FINAL' | 'CORRECTED'; finalizedAt: string; finalizedBy: string;
  groupReason: string; correction: { cause: string; reason: string } | null;
};

export type ComputeFilter = { employeeIds?: number[]; branchIds?: number[] };

/** Hari aktif per orang dalam periode (sampai `asOf`) dengan jabatan dan cabang hari itu. */
export async function placementDays(from: IsoDate, to: IsoDate, employeeIds?: number[]): Promise<Map<number, { name: string; days: PlacementDay[] }>> {
  const out = new Map<number, { name: string; days: PlacementDay[] }>();
  if (employeeIds && !employeeIds.length) return out;
  const rows = await db.execute<{ d: string; employee_id: number; employee_name: string; branch_id: number; position_id: number }>(sql`
    select d::date::text as d, p.employee_id, p.employee_name, p.branch_id, p.position_id
    from generate_series(${from}::date, ${to}::date, interval '1 day') d
    cross join lateral hris.placements_on(d::date) p
    where p.active ${employeeIds ? sql`and p.employee_id in (${sql.join(employeeIds.map((id) => sql`${id}`), sql`, `)})` : sql``}`);
  for (const r of rows) {
    const id = Number(r.employee_id);
    const entry = out.get(id) ?? { name: r.employee_name, days: [] };
    entry.days.push({ date: String(r.d).slice(0, 10), positionId: Number(r.position_id), branchId: Number(r.branch_id) });
    out.set(id, entry);
  }
  return out;
}

type Base = { employeeId: number; name: string; days: PlacementDay[]; positionId: number; branchId: number; placeNote: string | null; group: LoadedGroup };

/** Siapa punya rapor di periode itu (KIN-05) dan kelompok kriterianya, tanpa menghitung ukuran. */
async function reportBases(periodStart: IsoDate, filter: ComputeFilter, now: Date, org: Awaited<ReturnType<typeof getOrgLookup>>, groups: LoadedGroup[]): Promise<Base[]> {
  const period = periodOf(periodStart);
  const today = todayWib(now);
  const asOf = period.end < today ? period.end : today;
  if (asOf < period.start) return [];
  const people = await placementDays(period.start, asOf, filter.employeeIds);
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const positionName = new Map(org.positions.map((p) => [p.id, p.name]));
  const place = (positionId: number, branchId: number) => `${positionName.get(positionId) ?? '?'} ${branchName.get(branchId) ?? '?'}`;
  const bases: Base[] = [];
  for (const [employeeId, entry] of people) {
    const longest = longestPlace(entry.days);
    if (!longest) continue;
    const group = groupFor(groups, longest.positionId, longest.branchId, period.start);
    if (!group) continue;
    if (filter.branchIds && !filter.branchIds.includes(longest.branchId)) continue;
    const placeNote = longest.others.length
      ? `${place(longest.positionId, longest.branchId)} (${longest.days} hari), sebelumnya ${longest.others.map((o) => `${place(o.positionId, o.branchId)} (${o.days} hari)`).join(', ')}`
      : null;
    bases.push({ employeeId, name: entry.name, days: entry.days, positionId: longest.positionId, branchId: longest.branchId, placeNote, group });
  }
  return bases;
}

/** Orang yang punya rapor di periode itu (untuk kartu "rapor belum ditetapkan"), tanpa menghitung ukuran. */
export async function reportPeople(periodStart: IsoDate, filter: ComputeFilter = {}, now: Date = new Date()): Promise<{ employeeId: number; branchId: number }[]> {
  const [org, groups] = await Promise.all([getOrgLookup(), loadGroups()]);
  return (await reportBases(periodStart, filter, now, org, groups)).map((b) => ({ employeeId: b.employeeId, branchId: b.branchId }));
}

export async function computeReports(periodStart: IsoDate, filter: ComputeFilter = {}, now: Date = new Date()): Promise<PersonReport[]> {
  const period = periodOf(periodStart);
  const today = todayWib(now);
  const asOf = period.end < today ? period.end : today;
  if (asOf < period.start) return [];
  const [groups, measures, org] = await Promise.all([loadGroups(), loadMeasures(), getOrgLookup()]);
  const measureName = new Map(measures.map((m) => [m.code, m.name]));
  const activeMeasures = new Set(measures.filter((m) => m.state === 'ACTIVE').map((m) => m.code));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const positionName = new Map(org.positions.map((p) => [p.id, p.name]));
  const bases = await reportBases(periodStart, filter, now, org, groups);
  if (!bases.length) return [];
  const ids = bases.map((b) => b.employeeId);
  const needs = new Set(bases.flatMap((b) => b.group.items.map((i) => i.measureCode)));
  // Kehadiran selalu dibaca: hari "belum ditentukan" membuat rapor bertanda (spec F4-3 §6).
  const needAttendance = needs.has('ATTENDANCE') || needs.has('PUNCTUAL');
  const [attendance, slots, cashier, targets, omzet, tolerance, undecided, holds, promo] = await Promise.all([
    Promise.all(bases.map((b) => payFacts(b.employeeId, period.start, now))),
    performanceSlots(ids, period.start, today, now),
    needs.has('CASHIER_ACCURACY') ? cashierShifts(ids, period.start, asOf) : Promise.resolve(null),
    needs.has('SALES_TARGET') ? targetsFor(period.start) : Promise.resolve(new Map<number, number>()),
    needs.has('SALES_TARGET') ? omzetFor([...new Set(bases.map((b) => b.branchId))], period.start, asOf) : Promise.resolve(new Map<number, number | null>()),
    settingOn<number>('attendance.late_tolerance_minutes', asOf),
    undecidedReportCounts(ids, period.start, asOf),
    slipHoldFacts(ids, period.start, period.end),
    needs.has('PROMO') ? promoMeasureFacts(period.start, [...new Set(bases.map((b) => b.branchId))]) : Promise.resolve(null),
  ]);

  return bases.map((base, index) => {
    const results = new Map<string, MeasureResult>();
    const facts = attendance[index];
    if (needAttendance) {
      const { attendance: att, punctual } = attendanceMeasures(facts.tracked ? facts.days : null, new Set(facts.lateExplained), Number(tolerance ?? 5));
      results.set('ATTENDANCE', att);
      results.set('PUNCTUAL', punctual);
    }
    const mine = slots.get(base.employeeId) ?? { tasks: [], racks: [] };
    results.set('ROUTINE_TASKS', slotMeasure(mine.tasks, 'TASK'));
    results.set('DISPLAY', slotMeasure(mine.racks, 'RACK'));
    if (cashier) results.set('CASHIER_ACCURACY', cashierMeasure(cashier.shifts.get(base.employeeId) ?? [], cashier.linked.has(base.employeeId)));
    results.set('SALES_TARGET', salesMeasure(omzet.get(base.branchId) ?? null, targets.get(base.branchId) ?? null));
    if (promo) results.set('PROMO', promoMeasure(promo.get(base.branchId) ?? []));
    for (const code of needs) if (!activeMeasures.has(code)) results.delete(code);
    const { lines, overall } = combine(base.group.items, results);
    const hold = holds.get(base.employeeId);
    return {
      employeeId: base.employeeId, name: base.name, positionId: base.positionId, position: positionName.get(base.positionId) ?? '?',
      branchId: base.branchId, branch: branchName.get(base.branchId) ?? '?', placeNote: base.placeNote,
      partial: isPartialPeriod(base.days.map((d) => d.date), period.start, asOf),
      group: { id: base.group.id, fromPeriod: base.group.fromPeriod, allBranches: base.group.branchId == null },
      lines: lines.map((line) => ({
        code: line.measureCode, name: measureName.get(line.measureCode) ?? line.measureCode, weight: line.weight, weightUsed: line.weightUsed,
        percent: line.result.percent, sentence: line.result.sentence, raw: line.result.raw,
      })),
      overall,
      pending: {
        reports: undecided.get(base.employeeId) ?? 0,
        attendance: hold ? hold.outsideReviews.length + hold.clarifications.length + hold.overtimeClaims.length : 0,
        undetermined: facts.tracked ? facts.days.filter((d) => d.status === 'UNDETERMINED').length : 0,
      },
      tasks: mine.tasks, racks: mine.racks, final: null,
    };
  }).sort((a, b) => a.branch.localeCompare(b.branch, 'id') || a.name.localeCompare(b.name, 'id'));
}
