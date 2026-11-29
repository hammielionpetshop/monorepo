import { asc, eq, inArray, sql } from 'drizzle-orm';
import { branches } from '@petshop/hris-db/schema/access';
import { rackReportPhotos, rackReports, racks, reportDecisions, reportFlags, taskReportPhotos, taskReports } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { distanceMeters, plannedShiftHours } from '@/modules/attendance';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { settingOn } from '@/modules/settings';
import {
  DECISION_LABELS, FLAG_KINDS, FLAG_LABELS, STATE_LABELS, allowedDecisions, decisionProblem, decisionState, evaluateFlags, flagText,
  type CandidatePhoto, type Decision, type DecisionState, type FlagKind, type ReportKind,
} from '../rules/guard';
import { wibMinutes } from '../rules/once';
import { addDays, type IsoDate } from '../rules/tasks';
import { accountNames, accountsOfEmployees, currentVersion, fail, loadTasks } from './common';
import { reportItems, taskPhotoUrl, type ReportItem } from './office';
import { rackReportItems } from './racks';

// Penjagaan laporan (spec F4-2 §6–§7): tanda janggal saat laporan selesai, Laporan Bertanda, Biarkan sah,
// Usulkan / Tetapkan / Cabut Tidak sah. Tanda tidak menggugurkan; laporan Tidak sah tidak dihitung di jatah.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Laporan bertanda/berkeputusan yang ditampilkan di Laporan Bertanda (hari ke belakang). */
const SCREEN_DAYS = 90;
const SCREEN_LIMIT = 200;

// ---- Penilaian tanda (dipanggil di transaksi yang membuat laporan menjadi Selesai) ----

/** Nilai tanda janggal satu laporan yang baru selesai, lalu simpan. Aman diulang (satu tanda per jenis). */
export async function flagReport(tx: Tx, kind: ReportKind, reportId: number, now: Date): Promise<FlagKind[]> {
  const report = kind === 'TASK'
    ? (await tx.select({ branchId: taskReports.branchId, workDate: taskReports.workDate, reporterId: taskReports.reporterId, latitude: taskReports.latitude, longitude: taskReports.longitude })
      .from(taskReports).where(eq(taskReports.id, reportId)))[0]
    : (await tx.select({ branchId: rackReports.branchId, workDate: rackReports.workDate, reporterId: rackReports.reporterId, latitude: rackReports.latitude, longitude: rackReports.longitude })
      .from(rackReports).where(eq(rackReports.id, reportId)))[0];
  if (!report) return [];
  const [lookback, similarBits, outsideMinutes, radius] = await Promise.all([
    settingOn<number>('tasks.flag_lookback_days', report.workDate),
    settingOn<number>('tasks.flag_similar_bits', report.workDate),
    settingOn<number>('tasks.flag_outside_shift_minutes', report.workDate),
    settingOn<number>('attendance.radius_m', report.workDate, { branchId: report.branchId }),
  ]);
  const photoTable = kind === 'TASK' ? sql`hris.task_report_photos` : sql`hris.rack_report_photos`;
  const own = await tx.execute<{ sha256: string; dhash: string | null }>(sql`
    select f.sha256, p.dhash from ${photoTable} p join hris.files f on f.id = p.file_id where p.report_id = ${reportId}`);
  const from = addDays(report.workDate, -Number(lookback));
  const candidates = await tx.execute<{ report_kind: ReportKind; report_id: number; work_date: string; reporter: string; sha256: string; dhash: string | null }>(sql`
    select 'TASK' as report_kind, r.id as report_id, r.work_date::text as work_date, e.name as reporter, f.sha256, p.dhash
    from hris.task_report_photos p join hris.task_reports r on r.id = p.report_id join hris.files f on f.id = p.file_id
    join hris.employees e on e.id = r.reporter_id
    where r.branch_id = ${report.branchId} and r.work_date between ${from}::date and ${report.workDate}::date
    union all
    select 'RACK', r.id, r.work_date::text, e.name, f.sha256, p.dhash
    from hris.rack_report_photos p join hris.rack_reports r on r.id = p.report_id join hris.files f on f.id = p.file_id
    join hris.employees e on e.id = r.reporter_id
    where r.branch_id = ${report.branchId} and r.work_date between ${from}::date and ${report.workDate}::date`);
  const [branch] = await tx.select({ latitude: branches.latitude, longitude: branches.longitude }).from(branches).where(eq(branches.id, report.branchId));
  const location = report.latitude != null && report.longitude != null ? { latitude: report.latitude, longitude: report.longitude } : null;
  const point = branch?.latitude != null && branch.longitude != null ? { latitude: branch.latitude, longitude: branch.longitude } : null;
  const shift = (await plannedShiftHours([report.reporterId], report.workDate)).get(report.reporterId) ?? null;
  const flags = evaluateFlags({
    report: { kind, id: reportId },
    photos: own.map((row) => ({ sha256: row.sha256, dhash: row.dhash })),
    candidates: candidates.map((row): CandidatePhoto => ({
      reportKind: row.report_kind, reportId: Number(row.report_id), workDate: String(row.work_date).slice(0, 10), reporter: row.reporter,
      sha256: row.sha256, dhash: row.dhash,
    })),
    location, distanceM: location && point ? distanceMeters(location, point) : null, radiusM: Number(radius),
    sentMinutes: wibMinutes(now), shift, similarBits: Number(similarBits), outsideShiftMinutes: Number(outsideMinutes),
  });
  if (flags.length) {
    await tx.insert(reportFlags).values(flags.map((flag) => ({ reportKind: kind, reportId, kind: flag.kind, detail: flag.detail })))
      .onConflictDoNothing();
  }
  return flags.map((flag) => flag.kind);
}

// ---- Keadaan & keputusan per laporan ----

export type ReportGuard = {
  kind: ReportKind;
  flags: { kind: FlagKind; label: string; text: string; against: { reportKind: ReportKind; reportId: number } | null }[];
  state: DecisionState; stateLabel: string;
  /** Alasan keputusan terakhir (Tidak sah / usulan / dikembalikan sah). */
  reason: string | null;
  history: { decision: string; reason: string | null; by: string; at: string }[];
  /** Keputusan yang boleh diambil pelaku sekarang. */
  actions: Decision[];
};

type GuardTarget = { id: number; reporterId: number; branchId: number; status: string; workDate?: IsoDate };

/** Rapor pelapor untuk periode tanggal laporan ini sudah ditetapkan (fungsi SQL migrasi 0070). */
export async function reportFinalizedFor(employeeId: number, workDate: IsoDate | undefined): Promise<boolean> {
  if (!workDate) return false;
  const [row] = await db.execute<{ done: boolean }>(sql`select hris.performance_finalized(${employeeId}, ${workDate}::date) as done`);
  return Boolean(row?.done);
}

function rightsOf(actor: Actor | null, row: GuardTarget) {
  return {
    isReporter: actor?.personId === row.reporterId,
    canReview: can(actor, 'task.flag.review', { branchId: row.branchId }),
    canSet: can(actor, 'task.invalid.set', { branchId: row.branchId }),
  };
}

/** Tanda + keputusan untuk banyak laporan sejenis. */
export async function guardInfo(actor: Actor | null, kind: ReportKind, rows: readonly GuardTarget[]): Promise<Map<number, ReportGuard>> {
  const out = new Map<number, ReportGuard>();
  if (!rows.length) return out;
  const ids = rows.map((row) => row.id);
  const [flags, decisions] = await Promise.all([
    db.select().from(reportFlags).where(sql`${reportFlags.reportKind} = ${kind} and ${inArray(reportFlags.reportId, ids)}`).orderBy(asc(reportFlags.id)),
    db.select().from(reportDecisions).where(sql`${reportDecisions.reportKind} = ${kind} and ${inArray(reportDecisions.reportId, ids)}`).orderBy(asc(reportDecisions.id)),
  ]);
  const by = await accountNames(decisions.map((d) => d.byAccountId));
  for (const row of rows) {
    const mine = decisions.filter((d) => d.reportId === row.id);
    const state = decisionState(mine.map((d) => d.decision as Decision));
    const last = mine.at(-1);
    out.set(row.id, {
      kind,
      flags: flags.filter((f) => f.reportId === row.id).map((f) => {
        const detail = (f.detail ?? {}) as Record<string, unknown>;
        const ref = detail.against as { reportKind: ReportKind; reportId: number } | undefined;
        return { kind: f.kind as FlagKind, label: FLAG_LABELS[f.kind as FlagKind], text: flagText(f.kind as FlagKind, detail), against: ref ? { reportKind: ref.reportKind, reportId: ref.reportId } : null };
      }),
      state, stateLabel: STATE_LABELS[state], reason: last && last.decision !== 'KEEP' ? last.reason : null,
      history: mine.map((d) => ({ decision: DECISION_LABELS[d.decision as Decision], reason: d.reason, by: by.get(d.byAccountId) ?? '-', at: d.createdAt.toISOString() })),
      actions: row.status === 'DONE' ? allowedDecisions(state, rightsOf(actor, row)) : [],
    });
  }
  return out;
}

/** Pasang `guard` pada daftar laporan (urutan `items` sama dengan `rows`). */
export async function attachGuard<T extends ReportItem>(actor: Actor | null, kind: ReportKind, items: T[], rows: readonly GuardTarget[]): Promise<T[]> {
  const info = await guardInfo(actor, kind, rows);
  return items.map((item) => ({ ...item, guard: info.get(item.id) ?? null }));
}

async function loadTarget(kind: ReportKind, reportId: number): Promise<GuardTarget | null> {
  const table = kind === 'TASK' ? taskReports : rackReports;
  const [row] = await db.select({ id: table.id, reporterId: table.reporterId, branchId: table.branchId, status: table.status, workDate: table.workDate }).from(table).where(eq(table.id, reportId));
  return row ?? null;
}

const NOTICE: Partial<Record<Decision, { kind: string; title: string }>> = {
  INVALID: { kind: 'task.report_invalid', title: 'Laporan Anda ditetapkan Tidak sah' },
};

/** Biarkan sah / Usulkan / Tetapkan / Tolak usulan / Cabut Tidak sah (KIN-L28). Hanya bertambah, berjejak. */
export async function decideReport(
  actor: Actor | null, input: { reportKind: ReportKind; reportId: number; decision: Decision; reason: string | null; correction?: boolean },
): Promise<ServiceResult<{ state: DecisionState }>> {
  if (!actor) return fail(403, 'Anda tidak berhak memutuskan laporan.');
  const target = await loadTarget(input.reportKind, input.reportId);
  if (!target) return fail(404, 'Laporan tidak ditemukan.');
  const rights = rightsOf(actor, target);
  if (!rights.canReview && !rights.canSet) return fail(403, 'Laporan ini bukan dari tim Anda.');
  if (target.status !== 'DONE') return fail(409, 'Hanya laporan yang selesai yang bisa diputuskan.');
  // Tidak sah terkunci sesudah rapor pelapor periode itu ditetapkan (spec F4-3 §6); kecuali dari layar Catatan
  // Koreksi oleh pemegang `task.invalid.set` (spec F4-3 §7).
  if (await reportFinalizedFor(target.reporterId, target.workDate) && !(input.correction && rights.canSet)) {
    return fail(409, 'Rapor periode ini sudah ditetapkan — perbaiki lewat Catatan Koreksi.');
  }
  const reason = input.reason?.trim() || null;
  return db.transaction(async (tx) => {
    // Kunci laporan supaya dua pemutus tidak menimpa keadaan yang sama.
    await tx.execute(input.reportKind === 'TASK'
      ? sql`select id from hris.task_reports where id = ${input.reportId} for update`
      : sql`select id from hris.rack_reports where id = ${input.reportId} for update`);
    const previous = await tx.select({ decision: reportDecisions.decision }).from(reportDecisions)
      .where(sql`${reportDecisions.reportKind} = ${input.reportKind} and ${reportDecisions.reportId} = ${input.reportId}`).orderBy(asc(reportDecisions.id));
    const before = decisionState(previous.map((d) => d.decision as Decision));
    const problem = decisionProblem(before, input.decision, rights, reason);
    if (problem) return fail(rights.isReporter ? 403 : 409, problem);
    await tx.insert(reportDecisions).values({ reportKind: input.reportKind, reportId: input.reportId, decision: input.decision, reason, byAccountId: actor.accountId });
    const after = decisionState([...previous.map((d) => d.decision as Decision), input.decision]);
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: input.reportKind === 'TASK' ? 'task_report' : 'rack_report', entityId: input.reportId,
      action: `report.${input.decision.toLowerCase()}`, before: { state: before }, after: { state: after }, reason,
    });
    const account = (await accountsOfEmployees([target.reporterId])).get(target.reporterId);
    const notice = NOTICE[input.decision];
    if (account && notice) {
      await notify(tx, [account], { kind: notice.kind, title: notice.title, body: `Alasan: ${reason}. Laporan ini tidak dihitung di jatah.`, link: '/tasks/mine?tab=history', entity: input.reportKind === 'TASK' ? 'task_report' : 'rack_report', entityId: input.reportId }, actor.accountId);
    } else if (account && input.decision === 'REVOKE_INVALID' && before === 'INVALID') {
      await notify(tx, [account], { kind: 'task.report_valid_again', title: 'Laporan Anda kembali sah', body: `Tidak sah dicabut. Alasan: ${reason}.`, link: '/tasks/mine?tab=history', entity: input.reportKind === 'TASK' ? 'task_report' : 'rack_report', entityId: input.reportId }, actor.accountId);
    }
    return { ok: true, data: { state: after } };
  });
}

// ---- Laporan Bertanda (KIN-L27) ----

type GuardRow = { kind: ReportKind; id: number; branchId: number; reporterId: number; workDate: IsoDate; status: string; flagged: boolean; lastDecision: Decision | null };

/** Laporan tugas/rak di cabang-cabang ini yang bertanda atau sudah berkeputusan, sejak tanggal itu. */
async function guardRows(branchIds: number[], from: IsoDate): Promise<GuardRow[]> {
  if (!branchIds.length) return [];
  const rows = await db.execute<{ kind: ReportKind; id: number; branch_id: number; reporter_id: number; work_date: string; status: string; flagged: boolean; last_decision: string | null }>(sql`
    select * from (
      select b.*,
        exists (select 1 from hris.report_flags f where f.report_kind = b.kind and f.report_id = b.id) as flagged,
        (select d.decision from hris.report_decisions d where d.report_kind = b.kind and d.report_id = b.id order by d.id desc limit 1) as last_decision
      from (
        select 'TASK' as kind, id, branch_id, reporter_id, work_date, status from hris.task_reports
        where work_date >= ${from}::date and branch_id in (${sql.join(branchIds.map((id) => sql`${id}`), sql`, `)})
        union all
        select 'RACK', id, branch_id, reporter_id, work_date, status from hris.rack_reports
        where work_date >= ${from}::date and branch_id in (${sql.join(branchIds.map((id) => sql`${id}`), sql`, `)})
      ) b
    ) x where x.flagged or x.last_decision is not null
    order by x.work_date desc, x.id desc`);
  return rows.map((row) => ({
    kind: row.kind, id: Number(row.id), branchId: Number(row.branch_id), reporterId: Number(row.reporter_id), workDate: String(row.work_date).slice(0, 10),
    status: row.status, flagged: Boolean(row.flagged), lastDecision: (row.last_decision as Decision | null) ?? null,
  }));
}

const STATE_OF = (row: GuardRow): DecisionState => decisionState(row.lastDecision ? [row.lastDecision] : []);

export const FLAG_FILTERS = ['open', 'kept', 'proposed', 'invalid', 'all'] as const;
export type FlagFilter = (typeof FLAG_FILTERS)[number];
const FILTER_STATE: Record<Exclude<FlagFilter, 'all'>, DecisionState> = { open: 'NONE', kept: 'KEPT', proposed: 'PROPOSED', invalid: 'INVALID' };

export type FlaggedRow = {
  key: string; title: string; branch: string; item: ReportItem;
  /** Foto laporan pembanding untuk tanda foto sama/mirip. */
  compare: { text: string; photos: { stage: string; url: string }[] }[];
};

export type FlaggedScreen = {
  branches: { id: number; name: string }[]; branchId: number | null; status: FlagFilter; flag: FlagKind | null;
  flags: { kind: FlagKind; label: string }[]; rows: FlaggedRow[]; counts: Record<Exclude<FlagFilter, 'all'>, number>;
};

function reviewBranches(actor: Actor | null, org: Awaited<ReturnType<typeof getOrgLookup>>) {
  return org.branches.filter((b) => b.active && (can(actor, 'task.flag.review', { branchId: b.id }) || can(actor, 'task.invalid.set', { branchId: b.id })));
}

async function photosOf(kind: ReportKind, ids: number[]): Promise<Map<number, { stage: string; url: string }[]>> {
  const out = new Map<number, { stage: string; url: string }[]>();
  if (!ids.length) return out;
  const table = kind === 'TASK' ? taskReportPhotos : rackReportPhotos;
  const rows = await db.select({ reportId: table.reportId, stage: table.stage, fileId: table.fileId }).from(table).where(inArray(table.reportId, ids)).orderBy(asc(table.stage), asc(table.seq));
  const label: Record<string, string> = { BEFORE: 'Sebelum', AFTER: 'Sesudah', ONE: 'Foto' };
  for (const row of rows) out.set(row.reportId, [...(out.get(row.reportId) ?? []), { stage: label[row.stage] ?? row.stage, url: taskPhotoUrl(row.fileId) }]);
  return out;
}

export async function flaggedScreen(actor: Actor | null, input: { branchId: number | null; status: string | null; flag: string | null }): Promise<FlaggedScreen | null> {
  if (!hasAction(actor, 'task.flag.review') && !hasAction(actor, 'task.invalid.set')) return null;
  const org = await getOrgLookup();
  const visible = reviewBranches(actor, org).map(({ id, name }) => ({ id, name }));
  const branchId = input.branchId != null && visible.some((b) => b.id === input.branchId) ? input.branchId : (visible.length === 1 ? visible[0].id : null);
  const status: FlagFilter = (FLAG_FILTERS as readonly string[]).includes(input.status ?? '') ? input.status as FlagFilter : 'open';
  const flag = (FLAG_KINDS as readonly string[]).includes(input.flag ?? '') ? input.flag as FlagKind : null;
  const all = await guardRows(branchId != null ? [branchId] : visible.map((b) => b.id), addDays(todayWib(), -SCREEN_DAYS));
  const counts = { open: 0, kept: 0, proposed: 0, invalid: 0 };
  for (const row of all) {
    const state = STATE_OF(row);
    if (state === 'NONE' && (!row.flagged || row.status !== 'DONE')) continue;
    counts[(Object.keys(FILTER_STATE) as (keyof typeof FILTER_STATE)[]).find((k) => FILTER_STATE[k] === state)!] += 1;
  }
  let picked = all.filter((row) => status === 'all' || (STATE_OF(row) === FILTER_STATE[status] && (status !== 'open' || row.status === 'DONE')));

  const loadedFlags = flag
    ? await db.select({ reportKind: reportFlags.reportKind, reportId: reportFlags.reportId }).from(reportFlags).where(eq(reportFlags.kind, flag))
    : null;
  if (loadedFlags) {
    const keep = new Set(loadedFlags.map((f) => `${f.reportKind}|${f.reportId}`));
    picked = picked.filter((row) => keep.has(`${row.kind}|${row.id}`));
  }
  picked = picked.slice(0, SCREEN_LIMIT);
  const rows = await buildFlaggedRows(actor, picked, org);
  return { branches: visible, branchId, status, flag, flags: FLAG_KINDS.map((kind) => ({ kind, label: FLAG_LABELS[kind] })), rows, counts };
}

/**
 * Laporan bertanda/berkeputusan satu pelapor di [from, to] untuk layar Catatan Koreksi (spec F4-3 §7 langkah 1):
 * pemegang `task.invalid.set` boleh mengubah Tidak sah dari sana walau rapornya sudah ditetapkan.
 */
export async function reporterGuardRows(actor: Actor | null, employeeId: number, branchIds: number[], from: IsoDate, to: IsoDate): Promise<FlaggedRow[]> {
  if (!hasAction(actor, 'task.invalid.set')) return [];
  const org = await getOrgLookup();
  const picked = (await guardRows(branchIds, from)).filter((row) => row.reporterId === employeeId && row.workDate <= to).slice(0, SCREEN_LIMIT);
  return buildFlaggedRows(actor, picked, org);
}

async function buildFlaggedRows(actor: Actor | null, picked: GuardRow[], org: Awaited<ReturnType<typeof getOrgLookup>>): Promise<FlaggedRow[]> {
  const taskIds = picked.filter((r) => r.kind === 'TASK').map((r) => r.id);
  const rackIds = picked.filter((r) => r.kind === 'RACK').map((r) => r.id);
  const [taskRows, rackRows] = await Promise.all([
    taskIds.length ? db.select().from(taskReports).where(inArray(taskReports.id, taskIds)) : [],
    rackIds.length ? db.select().from(rackReports).where(inArray(rackReports.id, rackIds)) : [],
  ]);
  const [taskItems, rackItems, loadedTasks, rackNames] = await Promise.all([
    reportItems(taskRows).then((items) => attachGuard(actor, 'TASK', items, taskRows)),
    rackReportItems(rackRows).then((items) => attachGuard(actor, 'RACK', items, rackRows)),
    loadTasks([...new Set(taskRows.map((r) => r.taskId))]),
    rackRows.length ? db.select({ id: racks.id, name: racks.name }).from(racks).where(inArray(racks.id, [...new Set(rackRows.map((r) => r.rackId))])) : [],
  ]);
  const againstTask = new Set<number>();
  const againstRack = new Set<number>();
  for (const item of [...taskItems, ...rackItems]) {
    for (const f of item.guard?.flags ?? []) if (f.against) (f.against.reportKind === 'TASK' ? againstTask : againstRack).add(f.against.reportId);
  }
  const [comparedTask, comparedRack] = await Promise.all([photosOf('TASK', [...againstTask]), photosOf('RACK', [...againstRack])]);
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const today = todayWib();
  const rows: FlaggedRow[] = [];
  for (const row of picked) {
    const item = row.kind === 'TASK' ? taskItems.find((i) => i.id === row.id) : rackItems.find((i) => i.id === row.id);
    if (!item) continue;
    let title = '-';
    if (row.kind === 'TASK') {
      const source = taskRows.find((r) => r.id === row.id)!;
      const task = loadedTasks.find((t) => t.id === source.taskId);
      title = task ? (task.versions.find((v) => v.version === source.taskVersion) ?? currentVersion(task, today)).name : '-';
    } else {
      const source = rackRows.find((r) => r.id === row.id)!;
      title = `Rak ${rackNames.find((r) => r.id === source.rackId)?.name ?? '-'}`;
    }
    rows.push({
      key: `${row.kind}-${row.id}`, title, branch: branchName.get(row.branchId) ?? '?', item,
      compare: (item.guard?.flags ?? []).filter((f) => f.against).map((f) => ({
        text: f.text, photos: (f.against!.reportKind === 'TASK' ? comparedTask : comparedRack).get(f.against!.reportId) ?? [],
      })),
    });
  }
  return rows;
}

/**
 * Kartu antrean (spec F4-2 §7): `task-flagged` laporan bertanda perlu diputuskan untuk kepala cabang (bukan
 * laporannya sendiri); `task-invalid-proposed` usulan Tidak sah untuk HR/Pemilik/GM.
 */
export async function flagAttention(actor: Actor | null): Promise<{ open: number; proposed: number; oldestOpen: IsoDate | null; oldestProposed: IsoDate | null } | null> {
  if (!actor || (!hasAction(actor, 'task.flag.review') && !hasAction(actor, 'task.invalid.set'))) return null;
  const org = await getOrgLookup();
  const reviewIds = org.branches.filter((b) => b.active && can(actor, 'task.flag.review', { branchId: b.id })).map((b) => b.id);
  const setIds = new Set(org.branches.filter((b) => b.active && can(actor, 'task.invalid.set', { branchId: b.id })).map((b) => b.id));
  const rows = (await guardRows([...new Set([...reviewIds, ...setIds])], addDays(todayWib(), -SCREEN_DAYS)))
    .filter((row) => row.reporterId !== actor.personId && row.status === 'DONE');
  const reviewSet = new Set(reviewIds);
  // Pemegang "tetapkan" yang juga pemeriksa (HR) cukup melihat usulan; laporan bertanda baru tetap untuk kepala cabang.
  const open = rows.filter((row) => row.flagged && STATE_OF(row) === 'NONE' && reviewSet.has(row.branchId) && !setIds.has(row.branchId));
  const proposed = rows.filter((row) => STATE_OF(row) === 'PROPOSED' && setIds.has(row.branchId));
  if (!open.length && !proposed.length) return null;
  const oldest = (list: GuardRow[]) => list.reduce<IsoDate | null>((min, row) => (!min || row.workDate < min ? row.workDate : min), null);
  return { open: open.length, proposed: proposed.length, oldestOpen: oldest(open), oldestProposed: oldest(proposed) };
}

/** Pemutus laporan boleh membuka fotonya (dan foto pembandingnya di cabang yang sama). */
export function canReviewBranch(actor: Actor | null, branchId: number): boolean {
  return can(actor, 'task.flag.review', { branchId }) || can(actor, 'task.invalid.set', { branchId });
}
