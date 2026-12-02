import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import {
  measuredBonusResultDays, measuredBonusResults, measuredBonusRules, measuredBonusRuleVersions, performanceReports,
} from '@petshop/hris-db/schema/performance';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult, type Tx } from '@/modules/access';
import { canWriteRules, createDraft } from '@/modules/announcements';
import { payFacts } from '@/modules/attendance';
import { todayWib } from '@/modules/employees';
import { measuredBookStatus, readFundState, recordMeasuredBonus } from '@/modules/payroll';
import { settingOn } from '@/modules/settings';
import {
  addDays, earliestFrom, evaluateDays, evaluatePeriod, evaluateStreak, FUND_CODE_LABELS, isUnfavorable, METRICS, metricOf, priorStreak,
  ruleProblem, ruleSentence, SPAN_LABELS, versionOn,
  type BonusFundCode, type Comparator, type MetricUnit, type DayFact, type Estimate, type PeriodFact, type RuleInput, type RuleVersion, type Span, type StreakHistory,
} from '../rules/measured-bonus';
import { attendanceMeasures, groupFor, periodOf, shiftPeriod, type CashierShift, type IsoDate } from '../rules/measures';
import { cashierShifts, loadGroups, placementDays, type PersonReport } from './compute';

// Bonus Terukur (spec F4-4): aturan berversi dan perkiraan (F4-4a); penilaian resmi saat rapor ditetapkan / dikoreksi,
// yang menulis hasil + Buku Bonus lewat pintu tulis Gaji (F4-4b).

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type LoadedRule = {
  id: number; name: string; stoppedFrom: IsoDate | null; stopReason: string | null; stopAnnouncementDraftId: number | null;
  createdAt: Date; versions: (RuleVersion & { reason: string; announcementDraftId: number | null; createdAt: Date })[];
};

export async function loadRules(): Promise<LoadedRule[]> {
  const [rules, versions] = await Promise.all([
    db.select().from(measuredBonusRules).orderBy(asc(measuredBonusRules.id)),
    db.select().from(measuredBonusRuleVersions).orderBy(asc(measuredBonusRuleVersions.id)),
  ]);
  return rules.map((r) => ({
    id: r.id, name: r.name, stoppedFrom: r.stoppedFrom, stopReason: r.stopReason, stopAnnouncementDraftId: r.stopAnnouncementDraftId, createdAt: r.createdAt,
    versions: versions.filter((v) => v.ruleId === r.id).map((v) => ({
      id: v.id, ruleId: v.ruleId, metricCode: v.metricCode, comparator: v.comparator as Comparator, threshold: Number(v.threshold), span: v.span as Span,
      streakPeriods: v.streakPeriods, amount: v.amount, fund: v.fund as BonusFundCode, positionIds: v.positionIds, branchId: v.branchId,
      fromDate: v.fromDate, reason: v.reason, announcementDraftId: v.announcementDraftId, createdAt: v.createdAt,
    })),
  }));
}

/** Versi pembanding untuk perubahan: yang terjadwal paling akhir, atau yang berlaku hari ini. */
function latestVersion(rule: LoadedRule) {
  return [...rule.versions].sort((a, b) => (a.fromDate === b.fromDate ? b.id - a.id : a.fromDate < b.fromDate ? 1 : -1))[0] ?? null;
}

// ---- Layar Aturan Bonus Terukur (KIN-L10) ----

export type RuleVersionView = {
  id: number; sentence: string; span: Span; spanLabel: string; metricCode: string; comparator: Comparator; threshold: number; streakPeriods: number | null;
  amount: number; fund: BonusFundCode; fundLabel: string; positionIds: number[]; positions: string; branchId: number | null; branch: string;
  fromDate: IsoDate; reason: string; announcementDraftId: number | null; state: 'CURRENT' | 'SCHEDULED' | 'OLD';
};

export type RuleView = {
  id: number; name: string; stoppedFrom: IsoDate | null; stopReason: string | null; stopAnnouncementDraftId: number | null;
  current: RuleVersionView | null; scheduled: RuleVersionView[]; history: RuleVersionView[];
  /** Jabatan penerima yang belum punya Kriteria Rapor periode ini: orangnya tidak akan dinilai (spec F4-4 §9 no.2). */
  noCriteria: string[];
};

export type RulesScreen = {
  canEdit: boolean; today: IsoDate; tomorrow: IsoDate; inSevenDays: IsoDate;
  metrics: typeof METRICS; positions: { id: number; name: string }[]; branches: { id: number; name: string }[];
  disciplineAvailable: number | null;
  rules: RuleView[];
};

export async function rulesScreen(actor: Actor | null): Promise<RulesScreen | null> {
  if (!actor || (!hasAction(actor, 'measured_bonus.view') && !hasAction(actor, 'measured_bonus.manage'))) return null;
  const today = todayWib();
  const [org, rules, groups, funds] = await Promise.all([getOrgLookup(), loadRules(), loadGroups(), readFundState().catch(() => null)]);
  const positionName = new Map(org.positions.map((p) => [p.id, p.name]));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const current = periodOf(today).start;
  const view = (v: LoadedRule['versions'][number], state: RuleVersionView['state']): RuleVersionView => ({
    id: v.id, sentence: ruleSentence(v), span: v.span, spanLabel: SPAN_LABELS[v.span], metricCode: v.metricCode, comparator: v.comparator,
    threshold: v.threshold, streakPeriods: v.streakPeriods, amount: v.amount, fund: v.fund, fundLabel: FUND_CODE_LABELS[v.fund],
    positionIds: v.positionIds, positions: v.positionIds.map((id) => positionName.get(id) ?? `#${id}`).join(', '),
    branchId: v.branchId, branch: v.branchId == null ? 'Semua cabang' : branchName.get(v.branchId) ?? `#${v.branchId}`,
    fromDate: v.fromDate, reason: v.reason, announcementDraftId: v.announcementDraftId, state,
  });
  const hasCriteria = (positionId: number, branchId: number | null) => {
    const branchIds = branchId != null ? [branchId] : org.branches.filter((b) => b.active).map((b) => b.id);
    return [current, shiftPeriod(current, 1)].some((p) => branchIds.some((b) => groupFor(groups, positionId, b, p)));
  };
  return {
    canEdit: hasAction(actor, 'measured_bonus.manage'), today, tomorrow: addDays(today, 1), inSevenDays: addDays(today, 7),
    metrics: METRICS,
    positions: org.positions.filter((p) => p.active && !p.fullAccess).map(({ id, name }) => ({ id, name })),
    branches: org.branches.filter((b) => b.active).map(({ id, name }) => ({ id, name })),
    disciplineAvailable: funds ? funds.discipline.available : null,
    rules: rules.map((r) => {
      const now = versionOn(r.versions, today, null);
      const latest = latestVersion(r);
      return {
        id: r.id, name: r.name, stoppedFrom: r.stoppedFrom, stopReason: r.stopReason, stopAnnouncementDraftId: r.stopAnnouncementDraftId,
        current: now && !(r.stoppedFrom && r.stoppedFrom <= today) ? view(now, 'CURRENT') : null,
        scheduled: r.versions.filter((v) => v.fromDate > today).map((v) => view(v, 'SCHEDULED')),
        history: r.versions.filter((v) => v.fromDate <= today && v.id !== now?.id).map((v) => view(v, 'OLD')).reverse(),
        noCriteria: latest ? latest.positionIds.filter((id) => !hasCriteria(id, latest.branchId)).map((id) => positionName.get(id) ?? `#${id}`) : [],
      };
    }),
  };
}

// ---- Simpan / hentikan (KIN-L11) ----

export type SaveRuleInput = RuleInput & { ruleId: number | null; fromDate: IsoDate };

async function prepareDraft(actor: Actor, input: { title: string; before: string; after: string; positionIds: number[]; branchId: number | null; effectiveOn: IsoDate; unfavorable: boolean }) {
  if (!canWriteRules(actor)) return null;
  const result = await createDraft(actor, {
    title: input.title, beforeText: input.before, afterText: input.after, askWhom: 'HR', changeKind: input.unfavorable ? 'UNFAVORABLE' : 'FAVORABLE', affectsMoney: true,
    target: { all: false, branchIds: input.branchId != null ? [input.branchId] : [], positionIds: input.positionIds },
    publishesAt: null, effectiveOn: input.effectiveOn, supersedesAnnouncementId: null,
  });
  return result.ok ? result.value.id : null;
}

const recipients = (org: Awaited<ReturnType<typeof getOrgLookup>>, v: Pick<RuleVersion, 'positionIds' | 'branchId'>) =>
  `${v.positionIds.map((id) => org.positions.find((p) => p.id === id)?.name ?? `#${id}`).join(', ')} · ${v.branchId == null ? 'semua cabang' : org.branches.find((b) => b.id === v.branchId)?.name ?? '?'}`;

export async function saveRule(actor: Actor | null, input: SaveRuleInput): Promise<ServiceResult<{ id: number; draftId: number | null }>> {
  if (!actor || !hasAction(actor, 'measured_bonus.manage')) return fail(403, 'Hanya Pemilik atau GM yang membuat dan mengubah aturan Bonus Terukur.');
  const org = await getOrgLookup();
  const forbidden = new Set(org.positions.filter((p) => p.fullAccess).map((p) => p.id));
  const problem = ruleProblem(input, forbidden);
  if (problem) return fail(400, problem);
  if (input.positionIds.some((id) => !org.positions.some((p) => p.id === id && p.active))) return fail(400, 'Jabatan penerima tidak ditemukan.');
  if (input.branchId != null && !org.branches.some((b) => b.id === input.branchId && b.active)) return fail(400, 'Cabang tidak ditemukan.');
  if (!DATE.test(input.fromDate)) return fail(400, 'Pilih tanggal mulai berlaku.');
  const rules = await loadRules();
  const rule = input.ruleId != null ? rules.find((r) => r.id === input.ruleId) : null;
  if (input.ruleId != null && !rule) return fail(404, 'Aturan tidak ditemukan.');
  if (rule?.stoppedFrom) return fail(409, 'Aturan ini sudah dihentikan; buat aturan baru.');
  const name = input.name.trim();
  if (!rule && rules.some((r) => r.name.toLowerCase() === name.toLowerCase())) return fail(409, 'Nama aturan sudah dipakai.');
  const next = {
    metricCode: input.metricCode, comparator: input.comparator as Comparator, threshold: input.threshold, span: input.span as Span,
    streakPeriods: input.span === 'STREAK' ? input.streakPeriods : null, amount: input.amount, fund: input.fund as BonusFundCode,
    positionIds: [...input.positionIds].sort((a, b) => a - b), branchId: input.branchId,
  };
  const prev = rule ? latestVersion(rule) : null;
  const unfavorable = isUnfavorable(prev, next);
  const today = todayWib();
  const earliest = earliestFrom(today, unfavorable);
  if (input.fromDate < earliest) {
    return fail(400, unfavorable
      ? `Perubahan ini merugikan karyawan (nominal turun, syarat diperketat, atau penerima dikurangi): paling cepat berlaku ${earliest}.`
      : `Paling cepat berlaku besok (${earliest}).`);
  }
  if (prev && input.fromDate < prev.fromDate) return fail(400, `Versi terjadwal mulai ${prev.fromDate}; versi baru harus mulai tanggal itu atau sesudahnya.`);
  const reason = input.reason.trim();
  const result = await db.transaction(async (tx) => {
    const ruleId = rule?.id ?? (await tx.insert(measuredBonusRules).values({ name, createdByAccountId: actor.accountId }).returning({ id: measuredBonusRules.id }))[0].id;
    const [row] = await tx.insert(measuredBonusRuleVersions).values({ ruleId, ...next, fromDate: input.fromDate, reason, createdByAccountId: actor.accountId })
      .returning({ id: measuredBonusRuleVersions.id });
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'measured_bonus_rule', entityId: ruleId, action: rule ? 'measured_bonus.change' : 'measured_bonus.create',
      before: prev ? { ...prev } : undefined, after: { name, ...next, fromDate: input.fromDate, versionId: row.id }, reason,
    });
    return { ruleId, versionId: row.id };
  });
  const draftId = await prepareDraft(actor, {
    title: `Bonus Terukur "${rule?.name ?? name}" ${rule ? 'berubah' : 'baru'} mulai ${input.fromDate}`,
    before: prev ? `${ruleSentence(prev)}. Penerima: ${recipients(org, prev)}. Sumber dana ${FUND_CODE_LABELS[prev.fund]}.` : 'Belum ada aturan ini.',
    after: `${ruleSentence(next)}. Penerima: ${recipients(org, next)}. Sumber dana ${FUND_CODE_LABELS[next.fund]}. Dinilai mesin dari data; perkiraannya terlihat di Kinerja Saya.`,
    positionIds: next.positionIds, branchId: next.branchId, effectiveOn: input.fromDate, unfavorable,
  });
  if (draftId) await db.update(measuredBonusRuleVersions).set({ announcementDraftId: draftId }).where(eq(measuredBonusRuleVersions.id, result.versionId));
  return { ok: true, data: { id: result.ruleId, draftId } };
}

export async function stopRule(actor: Actor | null, id: number, fromDate: IsoDate, reasonInput: string): Promise<ServiceResult<{ id: number; draftId: number | null }>> {
  if (!actor || !hasAction(actor, 'measured_bonus.manage')) return fail(403, 'Hanya Pemilik atau GM yang menghentikan aturan Bonus Terukur.');
  const reason = reasonInput.trim();
  if (reason.length < 15) return fail(400, 'Alasan paling sedikit 15 huruf.');
  if (!DATE.test(fromDate)) return fail(400, 'Pilih tanggal berhenti.');
  const earliest = earliestFrom(todayWib(), true);
  if (fromDate < earliest) return fail(400, `Menghentikan aturan merugikan karyawan: paling cepat ${earliest}.`);
  const rule = (await loadRules()).find((r) => r.id === id);
  if (!rule) return fail(404, 'Aturan tidak ditemukan.');
  const stopped = await db.transaction(async (tx) => {
    const done = await tx.update(measuredBonusRules).set({ stoppedFrom: fromDate, stoppedByAccountId: actor.accountId, stopReason: reason })
      .where(and(eq(measuredBonusRules.id, id), isNull(measuredBonusRules.stoppedFrom))).returning({ id: measuredBonusRules.id });
    if (done.length) await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'measured_bonus_rule', entityId: id, action: 'measured_bonus.stop', after: { fromDate }, reason });
    return done.length > 0;
  });
  if (!stopped) return fail(409, 'Aturan ini sudah dihentikan.');
  const latest = latestVersion(rule);
  const org = await getOrgLookup();
  const draftId = latest ? await prepareDraft(actor, {
    title: `Bonus Terukur "${rule.name}" berhenti mulai ${fromDate}`,
    before: `${ruleSentence(latest)}. Penerima: ${recipients(org, latest)}.`, after: `Aturan ini tidak berlaku lagi mulai ${fromDate}.`,
    positionIds: latest.positionIds, branchId: latest.branchId, effectiveOn: fromDate, unfavorable: true,
  }) : null;
  if (draftId) await db.update(measuredBonusRules).set({ stopAnnouncementDraftId: draftId }).where(eq(measuredBonusRules.id, id));
  return { ok: true, data: { id, draftId } };
}

// ---- Perkiraan (KIN-16, 60, 61) ----

export type BonusEstimate = {
  ruleId: number; name: string; ruleText: string; span: Span; unit: MetricUnit; fundLabel: string; estimate: Estimate;
  /** Versi yang dipakai (tanggal 25, atau versi terakhir untuk per hari) dan sumber dananya — dipakai saat ditulis resmi. */
  versionId: number; fund: BonusFundCode;
  /** Hasil resmi sesudah rapor ditetapkan (F4-4b): status barisnya di Buku Bonus. */
  official: { resultId: number; bookLabel: string | null } | null;
};

/** Hasil resmi berturut-turut sebelum periode itu, per aturan (hasil yang belum digantikan koreksi, KIN-61). */
async function streakHistories(employeeId: number, before: IsoDate, executor: typeof db | Tx = db): Promise<Map<number, StreakHistory[]>> {
  const rows = await executor.select({ ruleId: measuredBonusResults.ruleId, periodStart: measuredBonusResults.periodStart, met: measuredBonusResults.met, awarded: measuredBonusResults.awarded })
    .from(measuredBonusResults)
    .where(and(eq(measuredBonusResults.employeeId, employeeId), eq(measuredBonusResults.span, 'STREAK'), isNull(measuredBonusResults.supersededBy), lt(measuredBonusResults.periodStart, before)));
  const out = new Map<number, StreakHistory[]>();
  for (const r of rows) out.set(r.ruleId, [...(out.get(r.ruleId) ?? []), { periodStart: r.periodStart, met: r.met, awarded: r.awarded }]);
  return out;
}

/** Angka harian selisih kasir: Σ |bagian| shift tidak tak wajar; Ditiadakan = 0; hari hanya tak wajar = tanpa data. */
function cashByDay(shifts: readonly CashierShift[]): Map<IsoDate, number> {
  const out = new Map<IsoDate, number>();
  for (const s of shifts) {
    if (!s.closedOn || s.category === 'ANOMALY') continue;
    const value = s.waived || s.category == null ? 0 : Math.abs(s.amount);
    out.set(s.closedOn, (out.get(s.closedOn) ?? 0) + value);
  }
  return out;
}

/**
 * Perkiraan Bonus Terukur untuk orang yang punya rapor (spec F4-4 §4 no.5, §9 no.2), dihitung saat layar dibuka.
 * Aturan yang tidak berlaku bagi orang itu di periode itu tidak dikembalikan.
 */
export async function estimateBonuses(report: PersonReport, periodStart: IsoDate, now: Date = new Date(), preloaded?: LoadedRule[]): Promise<BonusEstimate[]> {
  const rules = (preloaded ?? await loadRules()).filter((r) => r.versions.length);
  if (!rules.length) return [];
  const period = periodOf(periodStart);
  const today = todayWib(now);
  const asOf = period.end < today ? period.end : today;
  const metrics = new Set(rules.flatMap((r) => r.versions.map((v) => v.metricCode)));
  const needCash = metrics.has('CASH_DAY') || metrics.has('CASH_PERIOD');
  const [placements, facts, cashier, tolerance, history] = await Promise.all([
    placementDays(period.start, asOf, [report.employeeId]),
    payFacts(report.employeeId, period.start, now),
    needCash ? cashierShifts([report.employeeId], period.start, asOf) : Promise.resolve(null),
    settingOn<number>('attendance.late_tolerance_minutes', asOf),
    rules.some((r) => r.versions.some((v) => v.span === 'STREAK')) ? streakHistories(report.employeeId, period.start) : Promise.resolve(new Map<number, StreakHistory[]>()),
  ]);
  const days = placements.get(report.employeeId)?.days ?? [];
  const tol = Number(tolerance ?? 5);
  const explained = new Set(facts.lateExplained);
  const att = attendanceMeasures(facts.tracked ? facts.days : null, explained, tol);
  const shifts = cashier?.shifts.get(report.employeeId) ?? [];
  const linked = cashier?.linked.has(report.employeeId) ?? false;
  const cashDays = cashByDay(shifts);
  const lateByDay = new Map<IsoDate, number>();
  if (facts.tracked) {
    for (const d of facts.days) {
      if (d.status !== 'PRESENT') continue;
      const minutes = d.lateMinutes ?? 0;
      lateByDay.set(d.workDate, explained.has(d.workDate) || minutes <= tol ? 0 : minutes);
    }
  }
  const dayValue = (code: string, date: IsoDate): number | null => {
    if (code === 'CASH_DAY') return linked ? cashDays.get(date) ?? null : null;
    if (code === 'LATE_MINUTES_DAY') return lateByDay.get(date) ?? null;
    return null;
  };
  const periodValue = (code: string): { value: number | null; note?: string } => {
    const raw = att.attendance.raw;
    if (code === 'CASH_PERIOD') {
      if (!linked) return { value: null, note: 'Akun kasir belum ditautkan ke karyawan ini.' };
      return cashDays.size ? { value: [...cashDays.values()].reduce((n, x) => n + x, 0) } : { value: null, note: 'Tidak menutup shift kasir di periode ini.' };
    }
    if (code === 'LATE_DAYS') return facts.tracked && att.punctual.raw.present ? { value: att.punctual.raw.late } : { value: null, note: att.punctual.sentence };
    if (code === 'ABSENCE_DAYS') return facts.tracked ? { value: (raw.permit ?? 0) + (raw.sick ?? 0) + (raw.sickLetter ?? 0) + (raw.alpha ?? 0) } : { value: null, note: 'Jabatan ini tidak diabsen QR.' };
    if (code === 'ALPHA_DAYS') return facts.tracked ? { value: raw.alpha ?? 0 } : { value: null, note: 'Jabatan ini tidak diabsen QR.' };
    const measure = metricOf(code)?.measureCode;
    const line = report.lines.find((l) => l.code === measure);
    if (!line) return { value: null, note: 'Ukuran ini tidak ada di kriteria rapor jabatan Anda.' };
    return line.percent == null ? { value: null, note: line.sentence } : { value: Math.round(line.percent * 10) / 10 };
  };
  const out: BonusEstimate[] = [];
  for (const rule of rules) {
    const endVersion = versionOn(rule.versions, period.end, rule.stoppedFrom);
    const shown = endVersion ?? versionOn(rule.versions, asOf, rule.stoppedFrom) ?? latestVersion(rule);
    if (!shown) continue;
    let estimate: Estimate;
    if (shown.span === 'DAY') {
      const dayFacts: DayFact[] = days.map((d) => {
        const v = versionOn(rule.versions, d.date, rule.stoppedFrom);
        return { ...d, value: v ? dayValue(v.metricCode, d.date) : null };
      });
      estimate = evaluateDays(rule.versions.filter((v) => v.span === 'DAY'), rule.stoppedFrom, dayFacts);
    } else {
      const { value, note } = periodValue(shown.metricCode);
      const fact: PeriodFact = { full: !report.partial, positionId: report.positionId, branchId: report.branchId, value, noDataNote: note };
      // Berturut-turut memakai hasil resmi periode-periode sebelumnya (F4-4b) ditambah periode ini.
      estimate = shown.span === 'PERIOD' ? evaluatePeriod(endVersion, fact) : evaluateStreak(endVersion, fact, priorStreak(history.get(rule.id) ?? [], period.start, (s) => shiftPeriod(s, -1)));
    }
    if (!estimate.recipient) continue;
    out.push({
      ruleId: rule.id, name: rule.name, ruleText: ruleSentence(shown), span: shown.span, unit: metricOf(shown.metricCode)?.unit ?? 'RP',
      fundLabel: FUND_CODE_LABELS[shown.fund], estimate, versionId: shown.id, fund: shown.fund, official: null,
    });
  }
  return out;
}

/** Perkiraan untuk layar, atau hasil resmi sesudah rapor ditetapkan: hanya bila pelaku boleh melihatnya. */
export async function bonusEstimatesFor(actor: Actor, report: PersonReport | null, periodStart: IsoDate): Promise<BonusEstimate[] | null> {
  if (!report) return null;
  const self = report.employeeId === actor.personId;
  if (!self && !can(actor, 'measured_bonus.view', { branchId: report.branchId })) return null;
  if (report.final) return officialBonuses(report.employeeId, periodStart);
  return estimateBonuses(report, periodStart);
}

// ---- Resmi saat Tetapkan / Catatan Koreksi (F4-4b, spec F4-4 §6–§7) ----

type ResultRow = typeof measuredBonusResults.$inferSelect;
type Evidence = { sentence: string; ruleText: string; unit: MetricUnit; value: number | null; streak: { count: number; of: number } | null };

/** Hasil resmi yang berlaku (belum digantikan) → bentuk yang sama dengan perkiraan supaya layar tidak dibuat dua kali. */
async function toBonusViews(results: ResultRow[]): Promise<BonusEstimate[]> {
  if (!results.length) return [];
  const ids = results.map((r) => r.id);
  const [rules, days, book] = await Promise.all([
    loadRules(),
    db.select().from(measuredBonusResultDays).where(inArray(measuredBonusResultDays.resultId, ids)).orderBy(asc(measuredBonusResultDays.day)),
    measuredBookStatus(ids),
  ]);
  return results.flatMap((r) => {
    const rule = rules.find((x) => x.id === r.ruleId);
    const version = rule?.versions.find((v) => v.id === r.versionId);
    if (!rule || !version) return [];
    const ev = r.evidence as Evidence;
    const mine = days.filter((d) => d.resultId === r.id);
    return [{
      ruleId: r.ruleId, name: rule.name, ruleText: ev.ruleText ?? ruleSentence(version), span: r.span as Span, unit: ev.unit ?? metricOf(version.metricCode)?.unit ?? 'RP',
      fundLabel: FUND_CODE_LABELS[r.fund as BonusFundCode], versionId: r.versionId, fund: r.fund as BonusFundCode,
      estimate: {
        status: r.status as Estimate['status'], amount: r.amount, sentence: ev.sentence, value: ev.value, recipient: true, streak: ev.streak,
        days: mine.map((d) => ({ date: d.day, value: Number(d.value), met: d.met, amount: d.amount, versionId: d.versionId })),
      },
      official: { resultId: r.id, bookLabel: book.get(r.id)?.label ?? null },
    }];
  });
}

async function currentResults(employeeIds: number[] | null, periodStart: IsoDate): Promise<ResultRow[]> {
  if (employeeIds && !employeeIds.length) return [];
  return db.select().from(measuredBonusResults)
    .where(and(
      eq(measuredBonusResults.periodStart, periodStart), isNull(measuredBonusResults.supersededBy),
      ...(employeeIds ? [inArray(measuredBonusResults.employeeId, employeeIds)] : []),
    ))
    .orderBy(asc(measuredBonusResults.ruleId), asc(measuredBonusResults.id));
}

export async function officialBonuses(employeeId: number, periodStart: IsoDate): Promise<BonusEstimate[]> {
  return toBonusViews(await currentResults([employeeId], periodStart));
}

/** Rapor yang akan ditetapkan beserta penilaian Bonus Terukurnya, dihitung sebelum transaksi Tetapkan dibuka. */
export type FinalizedItem = { reportId: number; report: PersonReport; periodStart: IsoDate; measured: BonusEstimate[]; correctionReason: string | null };

/** Menilai semua aturan untuk rapor-rapor yang akan ditetapkan (satu kali baca aturan). */
export async function prepareMeasured(reports: PersonReport[], periodStart: IsoDate, now: Date = new Date()): Promise<Map<number, BonusEstimate[]>> {
  const rules = (await loadRules()).filter((r) => r.versions.length);
  const out = new Map<number, BonusEstimate[]>();
  if (!rules.length) return out;
  for (const report of reports) out.set(report.employeeId, await estimateBonuses(report, periodStart, now, rules));
  return out;
}

/**
 * Menulis hasil resmi + rincian hari, menggantikan hasil lama (koreksi), lalu menyamakan Buku Bonus lewat pintu tulis
 * Gaji. Aturan yang dulu dinilai tetapi tidak lagi berlaku bagi orang itu sesudah koreksi dinilai ulang = tidak ada bonus.
 */
export async function writeMeasuredResults(tx: Tx, items: FinalizedItem[], actorAccountId: number, now: Date = new Date()): Promise<void> {
  if (!items.length) return;
  const rules = new Map((await tx.select({ id: measuredBonusRules.id, name: measuredBonusRules.name }).from(measuredBonusRules)).map((r) => [r.id, r.name]));
  for (const item of items) {
    const { report, periodStart } = item;
    const previous = await tx.select().from(measuredBonusResults)
      .where(and(eq(measuredBonusResults.employeeId, report.employeeId), eq(measuredBonusResults.periodStart, periodStart), isNull(measuredBonusResults.supersededBy)));
    const entries: { ruleId: number; versionId: number; span: Span; fund: BonusFundCode; estimate: Estimate; evidence: Evidence }[] = item.measured.map((b) => ({
      ruleId: b.ruleId, versionId: b.versionId, span: b.span, fund: b.fund, estimate: b.estimate,
      evidence: { sentence: b.estimate.sentence, ruleText: b.ruleText, unit: b.unit, value: b.estimate.value, streak: b.estimate.streak },
    }));
    for (const old of previous) {
      if (entries.some((e) => e.ruleId === old.ruleId)) continue;
      const ev = old.evidence as Evidence;
      entries.push({
        ruleId: old.ruleId, versionId: old.versionId, span: old.span as Span, fund: old.fund as BonusFundCode,
        estimate: { status: 'NOT_ELIGIBLE', amount: 0, sentence: 'Sesudah koreksi, jabatan dan cabangnya bukan penerima aturan ini di periode ini.', value: null, days: [], streak: null, recipient: false },
        evidence: { ...ev, sentence: 'Sesudah koreksi, jabatan dan cabangnya bukan penerima aturan ini di periode ini.', value: null, streak: null },
      });
    }
    for (const e of entries) {
      const awarded = e.estimate.amount > 0;
      const [row] = await tx.insert(measuredBonusResults).values({
        ruleId: e.ruleId, versionId: e.versionId, employeeId: report.employeeId, periodStart, reportId: item.reportId, span: e.span,
        status: e.estimate.status, met: e.estimate.status === 'MET', daysMet: e.span === 'DAY' ? e.estimate.value ?? 0 : null,
        streakCount: e.span === 'STREAK' ? e.estimate.streak?.count ?? 0 : null, awarded, amount: e.estimate.amount, fund: e.fund,
        evidence: e.evidence, createdByAccountId: actorAccountId,
      }).returning({ id: measuredBonusResults.id });
      if (e.estimate.days.length) {
        await tx.insert(measuredBonusResultDays).values(e.estimate.days.map((d) => ({
          resultId: row.id, day: d.date, value: d.value, met: d.met, amount: d.amount, versionId: d.versionId,
        })));
      }
      const old = previous.find((p) => p.ruleId === e.ruleId);
      if (old) await tx.update(measuredBonusResults).set({ supersededBy: row.id }).where(and(eq(measuredBonusResults.id, old.id), isNull(measuredBonusResults.supersededBy)));
      // Hasil tanpa bonus yang tidak pernah punya baris tidak perlu menyentuh Buku Bonus.
      if (awarded || old?.awarded) {
        await recordMeasuredBonus(tx, {
          resultId: row.id, ruleId: e.ruleId, ruleName: rules.get(e.ruleId) ?? 'Bonus Terukur', employeeId: report.employeeId, periodStart, span: e.span,
          daysMet: e.span === 'DAY' ? e.estimate.value ?? 0 : null, amount: e.estimate.amount, fund: e.fund,
          actorAccountId, branchName: report.branch, correctionReason: item.correctionReason,
        }, now);
      }
    }
  }
}

// ---- Rapor › tab Hasil Penilaian (KIN-L12) ----

async function namesOf(employeeIds: number[]): Promise<{ id: number; name: string }[]> {
  if (!employeeIds.length) return [];
  const rows = await db.execute<{ id: number; name: string }>(sql`select id, name from hris.employees where id in (${sql.join(employeeIds.map((id) => sql`${id}`), sql`, `)})`);
  return rows.map((r) => ({ id: Number(r.id), name: r.name }));
}

/** Angka bukti + rincian hari per hasil, untuk tab Bonus Terukur di Persetujuan Bonus (modul Gaji tidak membaca tabel Kinerja). */
export async function measuredEvidence(resultIds: number[]): Promise<Map<number, { sentence: string; unit: MetricUnit; days: { day: IsoDate; value: number; met: boolean }[] }>> {
  if (!resultIds.length) return new Map();
  const [results, days] = await Promise.all([
    db.select({ id: measuredBonusResults.id, evidence: measuredBonusResults.evidence }).from(measuredBonusResults).where(inArray(measuredBonusResults.id, resultIds)),
    db.select().from(measuredBonusResultDays).where(inArray(measuredBonusResultDays.resultId, resultIds)).orderBy(asc(measuredBonusResultDays.day)),
  ]);
  return new Map(results.map((r) => {
    const ev = r.evidence as Evidence;
    return [r.id, { sentence: ev.sentence, unit: ev.unit, days: days.filter((d) => d.resultId === r.id).map((d) => ({ day: d.day, value: Number(d.value), met: d.met })) }];
  }));
}

export type ResultsScreenPerson = {
  employeeId: number; name: string; branch: string; status: Estimate['status']; sentence: string; amount: number; bookLabel: string | null;
  days: { date: IsoDate; value: number; met: boolean }[]; streak: { count: number; of: number } | null;
};
export type ResultsScreenRule = {
  ruleId: number; name: string; ruleText: string; unit: MetricUnit; judged: number; met: number; awarded: number; total: number; people: ResultsScreenPerson[];
};

export async function measuredResults(actor: Actor | null, periodStart: IsoDate): Promise<ResultsScreenRule[] | null> {
  if (!actor || (!hasAction(actor, 'measured_bonus.view') && !actor.fullAccess)) return null;
  const results = await currentResults(null, periodStart);
  const [views, names, org, reports] = await Promise.all([
    toBonusViews(results),
    namesOf([...new Set(results.map((r) => r.employeeId))]),
    getOrgLookup(),
    results.length ? db.select({ id: performanceReports.id, branchId: performanceReports.branchId }).from(performanceReports).where(inArray(performanceReports.id, results.map((r) => r.reportId))) : [],
  ]);
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const rules = new Map<number, ResultsScreenRule>();
  results.forEach((r) => {
    const view = views.find((v) => v.official?.resultId === r.id);
    if (!view) return;
    const rule = rules.get(r.ruleId) ?? { ruleId: r.ruleId, name: view.name, ruleText: view.ruleText, unit: view.unit, judged: 0, met: 0, awarded: 0, total: 0, people: [] };
    rule.judged += 1;
    if (r.status === 'MET') rule.met += 1;
    if (r.awarded) { rule.awarded += 1; rule.total += r.amount; }
    const branchId = reports.find((x) => x.id === r.reportId)?.branchId;
    rule.people.push({
      employeeId: r.employeeId, name: names.find((n) => n.id === r.employeeId)?.name ?? `#${r.employeeId}`, branch: branchId != null ? branchName.get(branchId) ?? '-' : '-',
      status: view.estimate.status, sentence: view.estimate.sentence, amount: r.amount, bookLabel: view.official?.bookLabel ?? null,
      days: view.estimate.days.map((d) => ({ date: d.date, value: d.value, met: d.met })), streak: view.estimate.streak,
    });
    rules.set(r.ruleId, rule);
  });
  return [...rules.values()].map((r) => ({ ...r, people: r.people.sort((a, b) => a.branch.localeCompare(b.branch, 'id') || a.name.localeCompare(b.name, 'id')) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
}
