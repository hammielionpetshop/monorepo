import { asc, inArray } from 'drizzle-orm';
import { salesTargets } from '@petshop/hris-db/schema/performance';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, type Actor } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { earliestFromPeriod, periodLabel, periodOf, shiftPeriod, type IsoDate } from '../rules/measures';
import { computeReports, loadGroups, loadMeasures, omzetFor, type MeasureInfo, type PersonReport } from './compute';
import { bonusEstimatesFor, measuredResults, type BonusEstimate, type ResultsScreenRule } from './measured-bonus';
import { myPromoCard, type MyPromoCard } from '@/modules/promo';
import { reporterGuardRows, type FlaggedRow } from '@/modules/tasks';
import { CORRECTION_CAUSES, CORRECTION_CAUSE_LABELS, type CorrectionCause } from '../rules/finalize';
import {
  correctionPreview, finalizeScreen, finalizeWindow, groupReasonOf, loadFinalized, loadVersion, versionsOf, withFinalized,
  type CorrectionPreview, type FinalizeScreen, type FinalizeWindow, type VersionRow,
} from './finalize';

// Layar Rapor (spec F4-3 §5, KIN-L01 s.d. L03, L06, L08, L09). Semua angka Perkiraan.

export type PeriodChoice = { start: IsoDate; label: string };

function periodChoices(today: IsoDate, back = 3, ahead = 0): PeriodChoice[] {
  const current = periodOf(today).start;
  const out: PeriodChoice[] = [];
  for (let n = ahead; n >= -back; n -= 1) {
    const start = shiftPeriod(current, n);
    out.push({ start, label: periodLabel(start) });
  }
  return out;
}

function pickPeriod(input: string | null, choices: PeriodChoice[], fallback: IsoDate): IsoDate {
  return choices.find((c) => c.start === input)?.start ?? fallback;
}

// ---- Kinerja Saya (KIN-L01) ----

export type MyPerformanceScreen = { periods: PeriodChoice[]; period: PeriodChoice; report: PersonReport | null; bonuses: BonusEstimate[] | null;
  /** Kartu Penjualan Promo (F4-5b); tampil juga tanpa rapor bila orang itu melapor promo. */
  promo: MyPromoCard | null;
};

export async function myPerformanceScreen(actor: Actor | null, periodInput: string | null): Promise<MyPerformanceScreen | null> {
  if (!actor || !can(actor, 'performance.self.view', { personId: actor.personId })) return null;
  const today = todayWib();
  const periods = periodChoices(today);
  const start = pickPeriod(periodInput, periods, periods[0].start);
  // Sesudah ditetapkan, Kinerja Saya membaca salinan, bukan hitungan hidup (spec F4-3 §6).
  const final = (await loadFinalized(start, [actor.personId])).get(actor.personId);
  const report = final ?? (await computeReports(start, { employeeIds: [actor.personId] }))[0];
  const [bonuses, promo] = await Promise.all([bonusEstimatesFor(actor, report ?? null, start), myPromoCard(actor.personId, start)]);
  return { periods, period: periods.find((p) => p.start === start)!, report: report ?? null, bonuses, promo };
}

// ---- Rapor (KIN-L02) & Rapor Seseorang (KIN-L03) ----

export type ReportListScreen = {
  periods: PeriodChoice[]; period: PeriodChoice; branches: { id: number; name: string }[]; branchId: number | null;
  measures: { code: string; name: string }[]; rows: PersonReport[];
  /** Tombol "Tetapkan semua yang siap" (spec F4-3 §6). */
  finalize: { can: boolean; window: FinalizeWindow } ;
  /** Tautan Hasil Penilaian Bonus Terukur (spec F4-4 §6). */
  bonusResults: boolean;
};

function viewBranches(actor: Actor, org: Awaited<ReturnType<typeof getOrgLookup>>) {
  return org.branches.filter((b) => can(actor, 'performance.report.view', { branchId: b.id })).map(({ id, name }) => ({ id, name }));
}

export async function reportListScreen(actor: Actor | null, input: { period: string | null; branchId: number | null }): Promise<ReportListScreen | null> {
  if (!actor || !hasAction(actor, 'performance.report.view')) return null;
  const today = todayWib();
  const periods = periodChoices(today);
  const start = pickPeriod(input.period, periods, periods[0].start);
  const org = await getOrgLookup();
  const branches = viewBranches(actor, org);
  const branchId = input.branchId != null && branches.some((b) => b.id === input.branchId) ? input.branchId : (branches.length === 1 ? branches[0].id : null);
  const live = await computeReports(start, { branchIds: branchId != null ? [branchId] : branches.map((b) => b.id) });
  const allowed = new Set(branchId != null ? [branchId] : branches.map((b) => b.id));
  const rows = (await withFinalized(start, live)).filter((r) => allowed.has(r.branchId));
  const codes = [...new Set(rows.flatMap((r) => r.lines.map((l) => l.code)))];
  const measures = (await loadMeasures()).filter((m) => codes.includes(m.code)).map(({ code, name }) => ({ code, name }));
  return {
    periods, period: periods.find((p) => p.start === start)!, branches, branchId, measures, rows,
    finalize: { can: hasAction(actor, 'performance.finalize'), window: await finalizeWindow(start) },
    bonusResults: hasAction(actor, 'measured_bonus.view') || actor.fullAccess,
  };
}

// ---- Rapor › Hasil Penilaian Bonus Terukur (KIN-L12, spec F4-4 §6) ----

export type BonusResultsScreen = { periods: PeriodChoice[]; period: PeriodChoice; rules: ResultsScreenRule[] };

export async function bonusResultsScreen(actor: Actor | null, periodInput: string | null): Promise<BonusResultsScreen | null> {
  const periods = periodChoices(todayWib());
  const start = pickPeriod(periodInput, periods, periods[0].start);
  const rules = await measuredResults(actor, start);
  if (!rules) return null;
  return { periods, period: periods.find((p) => p.start === start)!, rules };
}

export type PersonReportScreen = {
  period: PeriodChoice; periods: PeriodChoice[]; report: PersonReport; criteriaLabel: string;
  versions: VersionRow[]; latestVersion: number | null;
  /** Tombol Tetapkan rapor ini / Catatan Koreksi (bukan rapornya sendiri). */
  canFinalize: boolean; window: FinalizeWindow;
  /** Perkiraan Bonus Terukur (spec F4-4 §5); null = tidak berhak melihat nominal. */
  bonuses: BonusEstimate[] | null;
};

export async function personReportScreen(actor: Actor | null, employeeId: number, periodInput: string | null, versionInput: number | null = null): Promise<PersonReportScreen | null> {
  if (!actor || !hasAction(actor, 'performance.report.view')) return null;
  const today = todayWib();
  const periods = periodChoices(today);
  const start = pickPeriod(periodInput, periods, periods[0].start);
  const versions = await versionsOf(employeeId, start);
  const latestVersion = versions.at(-1)?.version ?? null;
  const report = versionInput != null && versions.some((v) => v.version === versionInput)
    ? await loadVersion(employeeId, start, versionInput)
    : (await loadFinalized(start, [employeeId])).get(employeeId) ?? (await computeReports(start, { employeeIds: [employeeId] }))[0];
  if (!report || !can(actor, 'performance.report.view', { branchId: report.branchId })) return null;
  const criteriaLabel = report.final?.groupReason ?? groupReasonOf(report);
  return {
    period: periods.find((p) => p.start === start)!, periods, report, criteriaLabel, versions, latestVersion,
    canFinalize: employeeId !== actor.personId && can(actor, 'performance.finalize', { branchId: report.branchId }),
    window: await finalizeWindow(start),
    bonuses: await bonusEstimatesFor(actor, report, start),
  };
}

// ---- Daftar Ukuran (KIN-L09) ----

export async function measuresScreen(actor: Actor | null): Promise<MeasureInfo[] | null> {
  if (!actor || (!hasAction(actor, 'performance.report.view') && !hasAction(actor, 'performance.criteria.manage'))) return null;
  return loadMeasures();
}

// ---- Kriteria Rapor (KIN-L06) ----

export type CriteriaGroupView = {
  id: number; positionId: number; position: string; branchId: number | null; branch: string; fromPeriod: IsoDate; fromLabel: string;
  stoppedFromPeriod: IsoDate | null; stoppedLabel: string | null; stopReason: string | null; reason: string | null;
  items: { code: string; name: string; weight: number }[];
  state: 'CURRENT' | 'SCHEDULED' | 'REPLACED' | 'STOPPED'; announcementDraftId: number | null;
};

export type CriteriaScreen = {
  canEdit: boolean; currentPeriod: IsoDate; currentLabel: string; nextPeriod: IsoDate;
  periods: PeriodChoice[];
  positions: { id: number; name: string }[]; branches: { id: number; name: string }[];
  measures: { code: string; name: string; active: boolean; note: string | null }[];
  groups: CriteriaGroupView[];
  /** Jabatan + cabang (atau semua cabang) yang sudah pernah punya kelompok: perubahan berikutnya mulai periode depan. */
  usedScopes: string[];
};

export const scopeKey = (positionId: number, branchId: number | null) => `${positionId}|${branchId ?? 'ALL'}`;

export async function criteriaScreen(actor: Actor | null): Promise<CriteriaScreen | null> {
  if (!actor || (!hasAction(actor, 'performance.criteria.manage') && !hasAction(actor, 'performance.report.view'))) return null;
  const today = todayWib();
  const current = periodOf(today).start;
  const [org, groups, measures] = await Promise.all([getOrgLookup(), loadGroups(), loadMeasures()]);
  const measureName = new Map(measures.map((m) => [m.code, m.name]));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const positionName = new Map(org.positions.map((p) => [p.id, p.name]));
  const views: CriteriaGroupView[] = groups.map((g) => {
    const sameScope = groups.filter((o) => o.positionId === g.positionId && o.branchId === g.branchId);
    const newer = sameScope.some((o) => o.id !== g.id && o.fromPeriod <= current && (o.fromPeriod > g.fromPeriod || (o.fromPeriod === g.fromPeriod && o.id > g.id)));
    const state: CriteriaGroupView['state'] = g.stoppedFromPeriod && g.stoppedFromPeriod <= current ? 'STOPPED'
      : g.fromPeriod > current ? 'SCHEDULED' : newer ? 'REPLACED' : 'CURRENT';
    return {
      id: g.id, positionId: g.positionId, position: positionName.get(g.positionId) ?? '?', branchId: g.branchId,
      branch: g.branchId == null ? 'Semua cabang' : branchName.get(g.branchId) ?? '?', fromPeriod: g.fromPeriod, fromLabel: periodLabel(g.fromPeriod),
      stoppedFromPeriod: g.stoppedFromPeriod, stoppedLabel: g.stoppedFromPeriod ? periodLabel(g.stoppedFromPeriod) : null, stopReason: g.stopReason,
      reason: g.reason, items: g.items.map((i) => ({ code: i.measureCode, name: measureName.get(i.measureCode) ?? i.measureCode, weight: i.weight })),
      state, announcementDraftId: g.announcementDraftId,
    };
  }).sort((a, b) => a.position.localeCompare(b.position, 'id') || a.branch.localeCompare(b.branch, 'id') || (a.fromPeriod < b.fromPeriod ? 1 : -1) || b.id - a.id);
  return {
    canEdit: hasAction(actor, 'performance.criteria.manage'), currentPeriod: current, currentLabel: periodLabel(current), nextPeriod: shiftPeriod(current, 1),
    periods: periodChoices(today, 0, 3).reverse().filter((p) => p.start >= current),
    positions: org.positions.filter((p) => p.active && !p.fullAccess).map(({ id, name }) => ({ id, name })),
    branches: org.branches.filter((b) => b.active).map(({ id, name }) => ({ id, name })),
    measures: measures.map((m) => ({ code: m.code, name: m.name, active: m.state === 'ACTIVE', note: m.waitingNote })),
    groups: views,
    usedScopes: [...new Set(groups.map((g) => scopeKey(g.positionId, g.branchId)))],
  };
}

/** Periode paling awal untuk kelompok baru jabatan + cabang ini (keputusan §9 no.8). */
export async function earliestFor(positionId: number, branchId: number | null): Promise<IsoDate> {
  const groups = await loadGroups();
  return earliestFromPeriod(periodOf(todayWib()).start, groups.some((g) => g.positionId === positionId && g.branchId === branchId));
}

// ---- Target Omzet Cabang (KIN-L08) ----

export type TargetRow = {
  branchId: number; branch: string; linked: boolean; target: number | null; omzet: number | null; percent: number | null;
  history: { amount: number; reason: string | null; at: string }[];
};

export type TargetsScreen = { canEdit: boolean; periods: PeriodChoice[]; period: PeriodChoice; currentPeriod: IsoDate; rows: TargetRow[] };

export async function targetsScreen(actor: Actor | null, periodInput: string | null): Promise<TargetsScreen | null> {
  if (!actor || (!hasAction(actor, 'performance.criteria.manage') && !hasAction(actor, 'performance.report.view'))) return null;
  const today = todayWib();
  const current = periodOf(today).start;
  const periods = periodChoices(today, 3, 2);
  const start = pickPeriod(periodInput, periods, current);
  const org = await getOrgLookup();
  const canEdit = hasAction(actor, 'performance.criteria.manage');
  const branchRows = org.branches.filter((b) => b.active && (canEdit || can(actor, 'performance.report.view', { branchId: b.id })));
  const ids = branchRows.map((b) => b.id);
  const end = periodOf(start).end;
  const [history, omzet] = await Promise.all([
    ids.length ? db.select().from(salesTargets).where(inArray(salesTargets.branchId, ids)).orderBy(asc(salesTargets.id)) : [],
    start <= current ? omzetFor(ids, start, end < today ? end : today) : Promise.resolve(new Map<number, number | null>()),
  ]);
  const linkedIds = new Set([...(await omzetFor(ids, start, start)).entries()].filter(([, v]) => v != null).map(([k]) => k));
  const rows: TargetRow[] = branchRows.map((b) => {
    const mine = history.filter((h) => h.branchId === b.id && h.periodStart === start);
    const target = mine.length ? Number(mine[mine.length - 1].amount) : null;
    const value = omzet.get(b.id) ?? null;
    return {
      branchId: b.id, branch: b.name, linked: linkedIds.has(b.id), target, omzet: value,
      percent: target && value != null ? Math.min(100, (value / target) * 100) : null,
      history: mine.map((h) => ({ amount: Number(h.amount), reason: h.reason, at: h.createdAt.toISOString() })).reverse(),
    };
  });
  return { canEdit, periods, period: periods.find((p) => p.start === start)!, currentPeriod: current, rows };
}

// ---- Tetapkan Rapor (KIN-L04) & Catatan Koreksi (KIN-L05) ----

export type FinalizePageScreen = { periods: PeriodChoice[]; screen: FinalizeScreen };

export async function finalizePageScreen(actor: Actor | null, input: { period: string | null; branchId: number | null }): Promise<FinalizePageScreen | null> {
  const periods = periodChoices(todayWib());
  const start = pickPeriod(input.period, periods, periods[1]?.start ?? periods[0].start);
  const screen = await finalizeScreen(actor, { periodStart: start, branchId: input.branchId });
  return screen ? { periods, screen } : null;
}

export type CorrectionScreen = {
  period: PeriodChoice; preview: CorrectionPreview;
  causes: { code: CorrectionCause; label: string }[];
  /** Laporan bertanda/berkeputusan orang itu di periode itu: Tidak sah boleh diubah dari sini (spec F4-3 §7). */
  reports: FlaggedRow[]; canSetInvalid: boolean;
};

export async function correctionScreen(actor: Actor | null, employeeId: number, periodInput: string | null): Promise<CorrectionScreen | null> {
  const periods = periodChoices(todayWib(), 6);
  const start = periods.find((p) => p.start === periodInput)?.start;
  if (!start) return null;
  const preview = await correctionPreview(actor, employeeId, start);
  if (!preview.ok) return null;
  const { end } = periodOf(start);
  const org = await getOrgLookup();
  const reports = await reporterGuardRows(actor, employeeId, org.branches.map((b) => b.id), start, end);
  return {
    period: periods.find((p) => p.start === start)!, preview: preview.data,
    causes: CORRECTION_CAUSES.map((code) => ({ code, label: CORRECTION_CAUSE_LABELS[code] })),
    reports, canSetInvalid: hasAction(actor, 'task.invalid.set'),
  };
}
