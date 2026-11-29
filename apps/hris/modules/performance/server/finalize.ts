import { asc, eq, inArray, sql } from 'drizzle-orm';
import {
  criteriaGroups, performanceCorrections, performanceReportLines, performanceReports, performanceSlotCounts,
} from '@petshop/hris-db/schema/performance';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { achievementRows, confirmAchievements, unconfirmedPromoBranches, type AchievementRow, type ConfirmResult } from '@/modules/promo';
import { settingOn } from '@/modules/settings';
import {
  CORRECTION_CAUSE_LABELS, compareLines, correctionProblem, finalizeOpensAt, finalizeProblem, finalizeWindowOpen, flagReasons,
  type CorrectionCause,
} from '../rules/finalize';
import { periodLabel, periodOf, shiftPeriod, type IsoDate } from '../rules/measures';
import { computeReports, loadMeasures, reportPeople, type FinalInfo, type PersonReport } from './compute';
import { prepareMeasured, writeMeasuredResults, type FinalizedItem } from './measured-bonus';

// Tetapkan rapor & Catatan Koreksi (spec F4-3 §6–§7, KIN-09, 10, 49, 56, 57, 81). Rapor yang ditetapkan disimpan
// sebagai salinan (hanya bertambah); Kinerja Saya dan Rapor membaca salinan itu, bukan hitungan hidup.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

/** Mode uji staging (penanda yang sama dengan mode uji tutup slip): periode berjalan juga bisa ditetapkan. */
export const finalizeTestMode = () => process.env.AUTH_COOKIE_ENV === 'staging';

const timeFormat = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export type FinalizeWindow = { open: boolean; opensText: string; testMode: boolean };

export async function finalizeWindow(periodStart: IsoDate, now: Date = new Date()): Promise<FinalizeWindow> {
  const openDay = Number(await settingOn<number>('payroll.slip_close_open_day', periodStart)) || 29;
  const current = periodOf(todayWib(now)).start;
  const testMode = finalizeTestMode();
  return {
    open: finalizeWindowOpen(periodStart, current, openDay, now, testMode),
    opensText: timeFormat.format(finalizeOpensAt(periodStart, openDay)),
    testMode,
  };
}

/**
 * Titik sambung Bonus Terukur (F4-4b) dan Pemasti promo (F4-5): dipanggil di transaksi Tetapkan / Catatan Koreksi.
 * Penilaian dihitung sebelum transaksi (`prepareMeasured`); di sini hanya ditulis.
 */
export async function onReportFinalized(tx: Tx, items: FinalizedItem[], actorAccountId: number, now: Date = new Date()): Promise<void> {
  await writeMeasuredResults(tx, items, actorAccountId, now);
}

// ---- Membaca salinan ----

async function accountsOf(employeeIds: number[]): Promise<Map<number, number>> {
  if (!employeeIds.length) return new Map();
  const rows = await db.execute<{ account_id: number; local_user_id: number }>(sql`
    select account_id, local_user_id from auth.account_links
    where app_code = 'hris' and local_user_id in (${sql.join(employeeIds.map((id) => sql`${id}`), sql`, `)})`);
  return new Map(rows.map((r) => [Number(r.local_user_id), Number(r.account_id)]));
}

async function namesOfAccounts(ids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ account_id: number; name: string }>(sql`
    select l.account_id, e.name from auth.account_links l join hris.employees e on e.id = l.local_user_id
    where l.app_code = 'hris' and l.account_id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`);
  return new Map(rows.map((r) => [Number(r.account_id), r.name]));
}

async function employeeNames(ids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ id: number; name: string }>(sql`select id, name from hris.employees where id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`);
  return new Map(rows.map((r) => [Number(r.id), r.name]));
}

type ReportRow = typeof performanceReports.$inferSelect;

/** Salinan rapor → bentuk yang sama dengan Perkiraan supaya layar tidak dibuat dua kali. */
async function toPersonReports(rows: ReportRow[]): Promise<PersonReport[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [lines, counts, corrections, groups, measures, org, names, finalizers] = await Promise.all([
    db.select().from(performanceReportLines).where(inArray(performanceReportLines.reportId, ids)).orderBy(asc(performanceReportLines.id)),
    db.select().from(performanceSlotCounts).where(inArray(performanceSlotCounts.reportId, ids)).orderBy(asc(performanceSlotCounts.id)),
    db.select().from(performanceCorrections).where(inArray(performanceCorrections.newReportId, ids)),
    db.select({ id: criteriaGroups.id, fromPeriod: criteriaGroups.fromPeriod, branchId: criteriaGroups.branchId }).from(criteriaGroups)
      .where(inArray(criteriaGroups.id, [...new Set(rows.map((r) => r.groupId))])),
    loadMeasures(),
    getOrgLookup(),
    employeeNames(rows.map((r) => r.employeeId)),
    namesOfAccounts(rows.map((r) => r.finalizedByAccountId)),
  ]);
  const measureName = new Map(measures.map((m) => [m.code, m.name]));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const positionName = new Map(org.positions.map((p) => [p.id, p.name]));
  return rows.map((row) => {
    const group = groups.find((g) => g.id === row.groupId);
    const flags = (row.flags ?? {}) as Partial<PersonReport['pending']>;
    const correction = corrections.find((c) => c.newReportId === row.id);
    const final: FinalInfo = {
      reportId: row.id, version: row.version, stage: row.stage as FinalInfo['stage'], finalizedAt: row.finalizedAt.toISOString(),
      finalizedBy: finalizers.get(row.finalizedByAccountId) ?? '-', groupReason: row.groupReason,
      correction: correction ? { cause: CORRECTION_CAUSE_LABELS[correction.cause as CorrectionCause] ?? correction.cause, reason: correction.reason } : null,
    };
    const mine = counts.filter((c) => c.reportId === row.id);
    const slot = (c: (typeof mine)[number]) => ({ id: c.sourceId, name: c.name, quota: c.quota, done: c.done, fallen: c.fallen });
    return {
      employeeId: row.employeeId, name: names.get(row.employeeId) ?? '-',
      positionId: row.positionId, position: positionName.get(row.positionId) ?? '?', branchId: row.branchId, branch: branchName.get(row.branchId) ?? '?',
      placeNote: null, partial: !row.fullPeriod,
      group: { id: row.groupId, fromPeriod: group?.fromPeriod ?? row.periodStart, allBranches: group ? group.branchId == null : false },
      lines: lines.filter((l) => l.reportId === row.id).map((l) => ({
        code: l.measureCode, name: measureName.get(l.measureCode) ?? l.measureCode, weight: l.weight,
        weightUsed: l.weightUsed == null ? null : Number(l.weightUsed), percent: l.noData || l.percent == null ? null : Number(l.percent),
        sentence: l.sentence, raw: (l.raw ?? {}) as Record<string, number>,
      })),
      overall: row.overall == null ? null : Number(row.overall),
      pending: { reports: Number(flags.reports ?? 0), attendance: Number(flags.attendance ?? 0), undetermined: Number(flags.undetermined ?? 0) },
      tasks: mine.filter((c) => c.kind === 'TASK').map(slot),
      racks: mine.filter((c) => c.kind === 'RACK').map(slot),
      final,
    };
  });
}

/** Versi berlaku (terbesar) per orang untuk satu periode. */
export async function loadFinalized(periodStart: IsoDate, employeeIds?: number[]): Promise<Map<number, PersonReport>> {
  if (employeeIds && !employeeIds.length) return new Map();
  const rows = await db.select().from(performanceReports)
    .where(employeeIds
      ? sql`${performanceReports.periodStart} = ${periodStart} and ${inArray(performanceReports.employeeId, employeeIds)}`
      : eq(performanceReports.periodStart, periodStart))
    .orderBy(asc(performanceReports.version));
  const latest = new Map<number, ReportRow>();
  for (const row of rows) latest.set(row.employeeId, row);
  const reports = await toPersonReports([...latest.values()]);
  return new Map(reports.map((r) => [r.employeeId, r]));
}

/** Satu versi tertentu (versi lama tetap bisa dibuka, KIN-10). */
export async function loadVersion(employeeId: number, periodStart: IsoDate, version: number): Promise<PersonReport | null> {
  const rows = await db.select().from(performanceReports)
    .where(sql`${performanceReports.employeeId} = ${employeeId} and ${performanceReports.periodStart} = ${periodStart} and ${performanceReports.version} = ${version}`);
  return (await toPersonReports(rows))[0] ?? null;
}

export type VersionRow = { version: number; stage: string; at: string };

export async function versionsOf(employeeId: number, periodStart: IsoDate): Promise<VersionRow[]> {
  const rows = await db.select({ version: performanceReports.version, stage: performanceReports.stage, at: performanceReports.finalizedAt }).from(performanceReports)
    .where(sql`${performanceReports.employeeId} = ${employeeId} and ${performanceReports.periodStart} = ${periodStart}`).orderBy(asc(performanceReports.version));
  return rows.map((r) => ({ version: r.version, stage: r.stage, at: r.at.toISOString() }));
}

/** Perkiraan hidup yang sudah ditetapkan diganti salinannya; yang ditetapkan tapi tak lagi terhitung tetap tampil. */
export async function withFinalized(periodStart: IsoDate, live: PersonReport[], employeeIds?: number[]): Promise<PersonReport[]> {
  const finals = await loadFinalized(periodStart, employeeIds);
  const out = live.map((r) => finals.get(r.employeeId) ?? r);
  const seen = new Set(live.map((r) => r.employeeId));
  for (const [id, report] of finals) if (!seen.has(id)) out.push(report);
  return out.sort((a, b) => a.branch.localeCompare(b.branch, 'id') || a.name.localeCompare(b.name, 'id'));
}

// ---- Menulis salinan ----

export function groupReasonOf(report: PersonReport): string {
  const base = `Kriteria ${report.position} ${report.group.allBranches ? 'semua cabang' : report.branch}, berlaku mulai periode ${periodLabel(report.group.fromPeriod)}`;
  return report.placeNote ? `${base}; tempat paling lama: ${report.placeNote}` : base;
}

const num = (n: number | null) => (n == null ? null : n.toFixed(3));

async function writeSnapshot(tx: Tx, report: PersonReport, periodStart: IsoDate, version: number, accountId: number): Promise<number | null> {
  const [row] = await tx.insert(performanceReports).values({
    employeeId: report.employeeId, periodStart, version, stage: version === 1 ? 'FINAL' : 'CORRECTED',
    groupId: report.group.id, groupReason: report.final?.groupReason ?? groupReasonOf(report),
    positionId: report.positionId, branchId: report.branchId, fullPeriod: !report.partial, overall: num(report.overall),
    flags: report.pending, finalizedByAccountId: accountId,
  }).onConflictDoNothing().returning({ id: performanceReports.id });
  if (!row) return null;
  if (report.lines.length) {
    await tx.insert(performanceReportLines).values(report.lines.map((l) => ({
      reportId: row.id, measureCode: l.code, weight: l.weight, weightUsed: num(l.weightUsed), percent: num(l.percent),
      raw: l.raw, sentence: l.sentence, noData: l.percent == null,
    })));
  }
  const slots = [
    ...report.tasks.map((t) => ({ kind: 'TASK', ...t })),
    ...report.racks.map((r) => ({ kind: 'RACK', ...r })),
  ];
  if (slots.length) {
    await tx.insert(performanceSlotCounts).values(slots.map((s) => ({
      reportId: row.id, kind: s.kind, sourceId: s.id, name: s.name, quota: s.quota, done: s.done, fallen: s.fallen,
    })));
  }
  return row.id;
}

/** Jabatan yang memegang hak Tetapkan: rapornya hanya ditetapkan Pemilik/GM (KIN-49). */
async function finalizerPositions(): Promise<Set<number>> {
  const rows = await db.execute<{ position_id: number }>(sql`select distinct position_id from hris.position_grants where action = 'performance.finalize'`);
  return new Set(rows.map((r) => Number(r.position_id)));
}

function problemFor(actor: Actor, report: PersonReport, finalizers: Set<number>): string | null {
  return finalizeProblem(report.employeeId, {
    actorPersonId: actor.personId, actorFullAccess: actor.fullAccess,
    canBranch: can(actor, 'performance.finalize', { branchId: report.branchId }),
    targetIsFinalizer: finalizers.has(report.positionId),
  });
}

/** Rapor orang di cabang berpromo menunggu capaian cabangnya dipastikan (spec F4-5 §7, §9 no.4). */
function promoProblem(report: PersonReport, waiting: Map<number, string>): string | null {
  const branch = waiting.get(report.branchId);
  return branch ? `Capaian promo cabang ${branch} belum dipastikan` : null;
}

export type FinalizeResult = { finalized: number; skipped: { name: string; reason: string }[] };

/**
 * Tetapkan (KIN-L04): `mode` ONE = rapor yang dipilih satu per satu (yang bertanda tetap boleh), READY = hanya
 * yang siap — rapor bertanda dilewati (KIN-81). Hitung ulang dengan fungsi ukuran, lalu simpan dalam satu transaksi.
 */
export async function finalizeReports(
  actor: Actor | null, input: { periodStart: IsoDate; employeeIds: number[]; mode: 'ONE' | 'READY' }, now: Date = new Date(),
): Promise<ServiceResult<FinalizeResult>> {
  if (!actor || !hasAction(actor, 'performance.finalize')) return fail(403, 'Hanya HR, Pemilik, atau GM yang menetapkan rapor.');
  if (!input.employeeIds.length) return fail(400, 'Pilih rapor yang ditetapkan.');
  const window = await finalizeWindow(input.periodStart, now);
  if (!window.open) return fail(409, `Tombol Tetapkan aktif mulai ${window.opensText}.`);
  const [live, finals, finalizers] = await Promise.all([
    computeReports(input.periodStart, { employeeIds: input.employeeIds }, now),
    loadFinalized(input.periodStart, input.employeeIds),
    finalizerPositions(),
  ]);
  const promoWaiting = await unconfirmedPromoBranches(input.periodStart, [...new Set(live.map((r) => r.branchId))]);
  const skipped: FinalizeResult['skipped'] = [];
  const picked: PersonReport[] = [];
  for (const report of live) {
    if (finals.has(report.employeeId)) { skipped.push({ name: report.name, reason: 'Sudah ditetapkan' }); continue; }
    const problem = problemFor(actor, report, finalizers) ?? promoProblem(report, promoWaiting);
    if (problem) { skipped.push({ name: report.name, reason: problem }); continue; }
    const reasons = flagReasons(report.pending);
    if (input.mode === 'READY' && reasons.length) { skipped.push({ name: report.name, reason: `Bertanda: ${reasons.join('; ')}` }); continue; }
    picked.push(report);
  }
  if (!picked.length) return { ok: true, data: { finalized: 0, skipped } };
  const [accounts, measured] = await Promise.all([accountsOf(picked.map((r) => r.employeeId)), prepareMeasured(picked, input.periodStart, now)]);
  const label = periodLabel(input.periodStart);
  const done = await db.transaction(async (tx) => {
    const items: FinalizedItem[] = [];
    for (const report of picked) {
      const id = await writeSnapshot(tx, report, input.periodStart, 1, actor.accountId);
      if (id == null) { skipped.push({ name: report.name, reason: 'Sudah ditetapkan' }); continue; }
      items.push({ reportId: id, report, periodStart: input.periodStart, measured: measured.get(report.employeeId) ?? [], correctionReason: null });
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'performance_report', entityId: id, action: 'performance.finalize',
        after: { employeeId: report.employeeId, periodStart: input.periodStart, overall: report.overall, flags: report.pending },
      });
      const account = accounts.get(report.employeeId);
      if (account) {
        await notify(tx, [account], {
          kind: 'performance.finalized', title: `Rapor Anda periode ${label} ditetapkan`,
          body: report.overall == null ? 'Belum ada data untuk dinilai.' : `Nilai keseluruhan ${report.overall.toFixed(1).replace('.', ',')}.`,
          link: `/my-performance?period=${input.periodStart}`, entity: 'performance_report', entityId: id,
        }, actor.accountId);
      }
    }
    await onReportFinalized(tx, items, actor.accountId, now);
    return items.length;
  });
  return { ok: true, data: { finalized: done, skipped } };
}

// ---- Layar Tetapkan Rapor (KIN-L04) ----

export type FinalizeCandidate = { employeeId: number; name: string; position: string; branch: string; overall: number | null; reasons: string[] };

export type FinalizeScreen = {
  periodStart: IsoDate; periodLabel: string; window: FinalizeWindow;
  branches: { id: number; name: string }[]; branchId: number | null;
  ready: FinalizeCandidate[]; flagged: FinalizeCandidate[]; blocked: FinalizeCandidate[]; finalized: number;
  /** Pastikan Capaian Promo per cabang (F4-5b), di atas daftar rapor. */
  promo: AchievementRow[];
};

export async function finalizeScreen(actor: Actor | null, input: { periodStart: IsoDate; branchId: number | null }, now: Date = new Date()): Promise<FinalizeScreen | null> {
  if (!actor || !hasAction(actor, 'performance.finalize')) return null;
  const org = await getOrgLookup();
  const branches = org.branches.filter((b) => can(actor, 'performance.finalize', { branchId: b.id })).map(({ id, name }) => ({ id, name }));
  const branchId = input.branchId != null && branches.some((b) => b.id === input.branchId) ? input.branchId : null;
  const [window, live, finalizers] = await Promise.all([
    finalizeWindow(input.periodStart, now),
    computeReports(input.periodStart, { branchIds: branchId != null ? [branchId] : branches.map((b) => b.id) }, now),
    finalizerPositions(),
  ]);
  const [finals, promo] = await Promise.all([
    loadFinalized(input.periodStart, live.map((r) => r.employeeId)),
    achievementRows(input.periodStart, branchId != null ? [branchId] : branches.map((b) => b.id)),
  ]);
  const promoWaiting = new Map(promo.filter((p) => !p.confirmed).map((p) => [p.branchId, p.branch]));
  const out: FinalizeScreen = {
    periodStart: input.periodStart, periodLabel: periodLabel(input.periodStart), window, branches, branchId,
    ready: [], flagged: [], blocked: [], finalized: 0, promo,
  };
  for (const report of live) {
    if (finals.has(report.employeeId)) { out.finalized += 1; continue; }
    const row = { employeeId: report.employeeId, name: report.name, position: report.position, branch: report.branch, overall: report.overall, reasons: [] as string[] };
    const problem = problemFor(actor, report, finalizers) ?? promoProblem(report, promoWaiting);
    if (problem) { out.blocked.push({ ...row, reasons: [problem] }); continue; }
    const reasons = flagReasons(report.pending);
    if (reasons.length) out.flagged.push({ ...row, reasons });
    else out.ready.push(row);
  }
  return out;
}

// ---- Pastikan Capaian Promo (spec F4-5 §7) ----

/** Jendelanya sama dengan Tetapkan (mulai tgl 29; mode uji staging periode berjalan). */
export async function confirmPromo(
  actor: Actor | null, input: { periodStart: IsoDate; branchIds: number[] }, now: Date = new Date(),
): Promise<ServiceResult<ConfirmResult>> {
  if (!actor || !hasAction(actor, 'performance.finalize')) return fail(403, 'Hanya HR, Pemilik, atau GM yang memastikan capaian promo.');
  const window = await finalizeWindow(input.periodStart, now);
  if (!window.open) return fail(409, `Tombol Pastikan aktif mulai ${window.opensText}.`);
  return confirmAchievements(actor, input, now);
}

// ---- Catatan Koreksi (KIN-L05) ----

export type CorrectionPreview = {
  before: PersonReport; after: PersonReport | null;
  diff: ReturnType<typeof compareLines>; overallBefore: number | null; overallAfter: number | null;
};

async function correctionBase(actor: Actor | null, employeeId: number, periodStart: IsoDate, now: Date): Promise<{ ok: true; before: PersonReport; after: PersonReport | null } | Fail> {
  if (!actor || !hasAction(actor, 'performance.finalize')) return fail(403, 'Hanya HR, Pemilik, atau GM yang menulis Catatan Koreksi.');
  const before = (await loadFinalized(periodStart, [employeeId])).get(employeeId);
  if (!before) return fail(404, 'Rapor ini belum ditetapkan.');
  const problem = problemFor(actor, before, await finalizerPositions());
  if (problem) return fail(403, problem);
  const [after] = await computeReports(periodStart, { employeeIds: [employeeId] }, now);
  return { ok: true, before, after: after ?? null };
}

export async function correctionPreview(actor: Actor | null, employeeId: number, periodStart: IsoDate, now: Date = new Date()): Promise<ServiceResult<CorrectionPreview>> {
  const base = await correctionBase(actor, employeeId, periodStart, now);
  if (!base.ok) return base;
  return {
    ok: true,
    data: {
      before: base.before, after: base.after, diff: compareLines(base.before.lines, base.after?.lines ?? []),
      overallBefore: base.before.overall, overallAfter: base.after?.overall ?? null,
    },
  };
}

export async function saveCorrection(
  actor: Actor | null, input: { employeeId: number; periodStart: IsoDate; cause: string; reason: string }, now: Date = new Date(),
): Promise<ServiceResult<{ version: number }>> {
  const problem = correctionProblem(input.cause, input.reason);
  if (problem) return fail(400, problem);
  const base = await correctionBase(actor, input.employeeId, input.periodStart, now);
  if (!base.ok) return base;
  if (!base.after) return fail(409, 'Hitungan sekarang tidak menghasilkan rapor (kriteria atau penempatan berubah); koreksi tidak bisa disimpan.');
  const after = base.after;
  const version = (base.before.final?.version ?? 1) + 1;
  const reason = input.reason.trim();
  const account = (await accountsOf([input.employeeId])).get(input.employeeId);
  const measured = (await prepareMeasured([after], input.periodStart, now)).get(input.employeeId) ?? [];
  const result = await db.transaction(async (tx) => {
    const id = await writeSnapshot(tx, after, input.periodStart, version, actor!.accountId);
    if (id == null) return null;
    await tx.insert(performanceCorrections).values({
      oldReportId: base.before.final!.reportId, newReportId: id, cause: input.cause, reason, byAccountId: actor!.accountId,
    });
    await recordAudit(tx, {
      actorAccountId: actor!.accountId, entity: 'performance_report', entityId: id, action: 'performance.correct',
      before: { reportId: base.before.final!.reportId, overall: base.before.overall }, after: { version, overall: after.overall, cause: input.cause }, reason,
    });
    if (account) {
      await notify(tx, [account], {
        kind: 'performance.corrected', title: `Rapor Anda periode ${periodLabel(input.periodStart)} dikoreksi`,
        body: `Versi ${version}. Alasan: ${reason}`, link: `/my-performance?period=${input.periodStart}`, entity: 'performance_report', entityId: id,
      }, actor!.accountId);
    }
    await onReportFinalized(tx, [{ reportId: id, report: after, periodStart: input.periodStart, measured, correctionReason: reason }], actor!.accountId, now);
    return id;
  });
  if (result == null) return fail(409, 'Rapor ini baru saja dikoreksi orang lain; buka ulang halamannya.');
  return { ok: true, data: { version } };
}

// ---- Kartu antrean "rapor belum ditetapkan" (spec F4-3 §6) ----

/** Mulai 07.00 tanggal buka (29) periode yang baru berakhir, untuk pemegang `performance.finalize`. */
export async function unfinalizedAttention(actor: Actor | null, now: Date = new Date()): Promise<{ count: number; periodStart: IsoDate; label: string } | null> {
  if (!actor || !hasAction(actor, 'performance.finalize')) return null;
  const periodStart = shiftPeriod(periodOf(todayWib(now)).start, -1);
  const openDay = Number(await settingOn<number>('payroll.slip_close_open_day', periodStart)) || 29;
  const cardAt = finalizeOpensAt(periodStart, openDay).getTime() + 7 * 3600_000;
  if (now.getTime() < cardAt) return null;
  const people = (await reportPeople(periodStart, {}, now))
    .filter((p) => p.employeeId !== actor.personId && can(actor, 'performance.finalize', { branchId: p.branchId }));
  if (!people.length) return null;
  const done = await db.select({ employeeId: performanceReports.employeeId }).from(performanceReports)
    .where(sql`${performanceReports.periodStart} = ${periodStart} and ${inArray(performanceReports.employeeId, people.map((p) => p.employeeId))}`);
  const finalized = new Set(done.map((d) => d.employeeId));
  const count = people.filter((p) => !finalized.has(p.employeeId)).length;
  return count ? { count, periodStart, label: periodLabel(periodStart) } : null;
}
