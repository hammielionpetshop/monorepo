import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { taskFinalReviews, taskPics, taskReportPhotos, taskReports, taskTargets, taskTitles, taskTitleVersions, taskVersions, tasks } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { auditTrail, can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import {
  PHOTO_NEED_LABELS, REPORT_STATUS_LABELS, STOP_REASON_MAX, TASK_KIND_LABELS, TASK_MODE_LABELS, picOn, periodOf, readRangeFor, slotKeyOf, summarize, taskActiveOn,
  taskProblem, titleProblem, type IsoDate, type PhotoNeed, type ReportStatus, type TaskInput, type TaskKind, type TitleInput,
} from '../rules/tasks';
import { DECISION_LABELS, ONCE_KIND_LABEL, STAGE_LABELS, type OnceStage, type ReviewDecision } from '../rules/once';
import {
  accountNames, coversAllTargets, coversAnyTarget, currentVersion, employeeNames, fail, loadTasks, placementsOn, type LoadedTask,
} from './common';
import { attachGuard, type ReportGuard } from './guard';
import { taskQuota } from './quota';
import { markFromPeriod, writeReportMark } from './report-marks';

// Kantor › Tugas (spec F4-1 §5): Master Judul, daftar tugas, buat/hentikan/versi baru, masuk rapor, PIC, Kemajuan Tim.

const TITLE_ENTITY = 'task_title';
const TASK_ENTITY = 'task';

// ---- Master Judul (KIN-L24) ----

export type TitleRow = { id: number; name: string; photoNeed: PhotoNeed; photoNeedLabel: string; howTo: string | null; version: number; active: boolean };

async function latestTitles(): Promise<TitleRow[]> {
  const rows = await db.select({ id: taskTitles.id, active: taskTitles.active, v: taskTitleVersions }).from(taskTitles)
    .innerJoin(taskTitleVersions, eq(taskTitleVersions.titleId, taskTitles.id))
    .orderBy(asc(taskTitles.id), desc(taskTitleVersions.version));
  const seen = new Set<number>();
  const out: TitleRow[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    const photoNeed = row.v.photoNeed as PhotoNeed;
    out.push({ id: row.id, name: row.v.name, photoNeed, photoNeedLabel: PHOTO_NEED_LABELS[photoNeed], howTo: row.v.howTo, version: row.v.version, active: row.active });
  }
  return out.sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'id'));
}

export type TitlesScreen = { rows: TitleRow[]; canManage: boolean };

export async function titlesScreen(actor: Actor | null): Promise<TitlesScreen | null> {
  if (!hasAction(actor, 'task.title.manage') && !hasAction(actor, 'task.manage')) return null;
  return { rows: await latestTitles(), canManage: can(actor, 'task.title.manage') };
}

/** Baru (id null) atau versi baru dari judul yang ada (KIN-72): versi lama tidak pernah diubah. */
export async function saveTitle(actor: Actor | null, id: number | null, input: TitleInput): Promise<ServiceResult<{ id: number }>> {
  if (!actor || !can(actor, 'task.title.manage')) return fail(403, 'Anda tidak berhak mengubah Master Judul.');
  const problem = titleProblem(input);
  if (problem) return fail(400, problem);
  const clean = { name: input.name.trim(), photoNeed: input.photoNeed, howTo: input.howTo?.trim() || null };
  return db.transaction(async (tx) => {
    let titleId = id;
    let version = 1;
    if (titleId == null) {
      const [title] = await tx.insert(taskTitles).values({}).returning({ id: taskTitles.id });
      titleId = title.id;
    } else {
      const [last] = await tx.select({ version: taskTitleVersions.version }).from(taskTitleVersions)
        .where(eq(taskTitleVersions.titleId, titleId)).orderBy(desc(taskTitleVersions.version)).limit(1);
      if (!last) return fail(404, 'Judul tidak ditemukan.');
      version = last.version + 1;
    }
    await tx.insert(taskTitleVersions).values({ titleId, version, ...clean, createdByAccountId: actor.accountId });
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: TITLE_ENTITY, entityId: titleId, action: version === 1 ? 'task_title.create' : 'task_title.version', after: { version, ...clean } });
    return { ok: true, data: { id: titleId } };
  });
}

export async function setTitleActive(actor: Actor | null, id: number, active: boolean): Promise<ServiceResult<{ id: number }>> {
  if (!actor || !can(actor, 'task.title.manage')) return fail(403, 'Anda tidak berhak mengubah Master Judul.');
  return db.transaction(async (tx) => {
    const [row] = await tx.update(taskTitles).set({ active }).where(eq(taskTitles.id, id)).returning({ id: taskTitles.id });
    if (!row) return fail(404, 'Judul tidak ditemukan.');
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: TITLE_ENTITY, entityId: id, action: active ? 'task_title.activate' : 'task_title.deactivate' });
    return { ok: true, data: { id } };
  });
}

// ---- Daftar tugas (KIN-L22) ----

export type TaskListRow = {
  id: number; title: string; kind: string; mode: string; photoNeed: string; targets: string[]; startsOn: IsoDate; stoppedFrom: IsoDate | null;
  stopReason: string | null; inReport: boolean; createdBy: string; version: number; status: 'UPCOMING' | 'ACTIVE' | 'STOPPED';
  /** Tugas sekali jalan: tenggat (spec F4-1 §6). */
  once: boolean; dueDate: IsoDate | null; canChangeDue: boolean;
  pics: { branchId: number; branch: string; name: string }[];
  canManage: boolean; canStop: boolean; canMarkReport: boolean;
  history: { what: string; by: string; at: string }[];
};

const HISTORY_LABELS: Record<string, string> = {
  'task.create': 'Dibuat', 'task.stop': 'Dihentikan', 'task.version': 'Versi baru', 'task.in_report': 'Ditandai masuk rapor',
  'task.out_report': 'Dicabut dari rapor', 'task.pic': 'PIC diganti', 'task.due': 'Tenggat diubah',
};

/** Label jenis, termasuk sekali jalan. */
export function kindLabel(kind: TaskKind | 'ONCE'): string {
  return kind === 'ONCE' ? ONCE_KIND_LABEL : TASK_KIND_LABELS[kind];
}

function statusOf(task: LoadedTask, today: IsoDate): TaskListRow['status'] {
  if (task.stoppedFrom && task.stoppedFrom <= today) return 'STOPPED';
  return task.startsOn > today ? 'UPCOMING' : 'ACTIVE';
}

export type TasksScreen = { rows: TaskListRow[]; canCreate: boolean; branches: { id: number; name: string }[] };

/** Tugas yang terlihat pelaku: HR/Pemilik/GM semua; kepala cabang tugas yang menyasar timnya (KIN-30, 44). */
export async function tasksScreen(actor: Actor | null): Promise<TasksScreen | null> {
  if (!hasAction(actor, 'task.manage') && !hasAction(actor, 'task.progress.view')) return null;
  const today = todayWib();
  const [all, org] = await Promise.all([loadTasks(), getOrgLookup()]);
  const visible = all.filter((task) => coversAnyTarget(actor, 'task.progress.view', task) || coversAnyTarget(actor, 'task.manage', task));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const positionName = new Map(org.positions.map((p) => [p.id, p.name]));
  const [creators, trail] = await Promise.all([
    accountNames(visible.map((task) => task.createdByAccountId)),
    auditTrail(TASK_ENTITY, visible.map((task) => task.id)),
  ]);
  const [people, actors] = await Promise.all([
    employeeNames(visible.flatMap((task) => [...task.pics.map((p) => p.employeeId), ...task.people.map((p) => p.employeeId)])),
    accountNames(trail.map((row) => row.actorAccountId)),
  ]);
  const rows = visible.map((task): TaskListRow => {
    const current = currentVersion(task, today);
    const picBranches = [...new Set(task.pics.map((p) => p.branchId))];
    return {
      id: task.id, title: current.name, kind: kindLabel(task.kind), mode: TASK_MODE_LABELS[task.mode], photoNeed: PHOTO_NEED_LABELS[current.photoNeed],
      targets: [
        ...task.targets.map((t) => `${positionName.get(t.positionId) ?? '?'} · ${branchName.get(t.branchId) ?? '?'}`),
        ...task.people.map((p) => `${people.get(p.employeeId) ?? '?'} · ${branchName.get(p.branchId) ?? '?'}`),
      ],
      once: task.kind === 'ONCE', dueDate: task.dueDate,
      canChangeDue: task.kind === 'ONCE' && !task.stoppedFrom && coversAllTargets(actor, 'task.manage', task),
      startsOn: task.startsOn, stoppedFrom: task.stoppedFrom, stopReason: task.stopReason, inReport: task.inReport,
      createdBy: creators.get(task.createdByAccountId) ?? '-', version: current.version, status: statusOf(task, today),
      pics: picBranches.map((branchId) => {
        const pic = picOn(task.pics.filter((p) => p.branchId === branchId), today) ?? task.pics.find((p) => p.branchId === branchId)!;
        return { branchId, branch: branchName.get(branchId) ?? '?', name: people.get(pic.employeeId) ?? '?' };
      }),
      canManage: coversAllTargets(actor, 'task.manage', task),
      canStop: coversAllTargets(actor, 'task.manage', task) && !task.stoppedFrom,
      canMarkReport: can(actor, 'task.in_report.mark') && task.kind !== 'ONCE',
      history: trail.filter((row) => row.entityId === task.id).map((row) => ({
        what: HISTORY_LABELS[row.action] ?? row.action, by: row.actorAccountId ? actors.get(row.actorAccountId) ?? '-' : 'Sistem', at: row.at,
      })),
    };
  });
  rows.sort((a, b) => ['ACTIVE', 'UPCOMING', 'STOPPED'].indexOf(a.status) - ['ACTIVE', 'UPCOMING', 'STOPPED'].indexOf(b.status) || b.id - a.id);
  const branches = org.branches.filter((b) => b.active && (can(actor, 'task.progress.view', { branchId: b.id }) || can(actor, 'task.manage', { branchId: b.id })))
    .map(({ id, name }) => ({ id, name }));
  return { rows, canCreate: hasAction(actor, 'task.manage'), branches };
}

// ---- Tugas Baru / Versi baru (KIN-L23) ----

export type TaskEditor = {
  today: IsoDate;
  titles: TitleRow[];
  branches: { id: number; name: string }[];
  positions: { id: number; name: string }[];
  people: { employeeId: number; name: string; branchId: number; positionId: number }[];
  canMarkReport: boolean;
  task: { id: number; title: string; titleId: number; photoNeed: PhotoNeed; version: number; mode: string; branchIds: number[]; pics: { branchId: number; employeeId: number }[] } | null;
};

export async function taskEditor(actor: Actor | null, taskId: number | null): Promise<TaskEditor | null> {
  if (!hasAction(actor, 'task.manage')) return null;
  const today = todayWib();
  const [titles, org, people] = await Promise.all([latestTitles(), getOrgLookup(), placementsOn(today)]);
  const branches = org.branches.filter((b) => b.active && can(actor, 'task.manage', { branchId: b.id })).map(({ id, name }) => ({ id, name }));
  const branchIds = new Set(branches.map((b) => b.id));
  let task: TaskEditor['task'] = null;
  if (taskId != null) {
    const [loaded] = await loadTasks([taskId]);
    if (!loaded || !coversAllTargets(actor, 'task.manage', loaded)) return null;
    const current = currentVersion(loaded, today);
    const branchIds = [...new Set(loaded.targets.map((t) => t.branchId))];
    task = {
      id: loaded.id, title: current.name, titleId: current.titleId, photoNeed: current.photoNeed, version: current.version, mode: loaded.mode, branchIds,
      pics: branchIds.flatMap((branchId) => {
        const pic = picOn(loaded.pics.filter((p) => p.branchId === branchId), today);
        return pic ? [{ branchId, employeeId: pic.employeeId }] : [];
      }),
    };
  }
  return {
    today, titles: titles.filter((t) => t.active), branches,
    positions: org.positions.filter((p) => p.active && !p.fullAccess).map(({ id, name }) => ({ id, name })),
    people: people.filter((p) => branchIds.has(p.branchId)),
    canMarkReport: can(actor, 'task.in_report.mark'),
    task,
  };
}

async function titleVersionOf(titleId: number): Promise<{ id: number; active: boolean } | null> {
  const [row] = await db.select({ id: taskTitleVersions.id, active: taskTitles.active }).from(taskTitleVersions)
    .innerJoin(taskTitles, eq(taskTitles.id, taskTitleVersions.titleId))
    .where(eq(taskTitleVersions.titleId, titleId)).orderBy(desc(taskTitleVersions.version)).limit(1);
  return row ?? null;
}

export async function createTask(actor: Actor | null, input: TaskInput): Promise<ServiceResult<{ id: number }>> {
  if (!actor || !hasAction(actor, 'task.manage')) return fail(403, 'Anda tidak berhak membuat tugas.');
  const today = todayWib();
  const problem = taskProblem(input, today);
  if (problem) return fail(400, problem);
  for (const target of input.targets) {
    if (!can(actor, 'task.manage', { branchId: target.branchId })) return fail(403, 'Anda hanya bisa membuat tugas untuk tim Anda sendiri.');
  }
  if (input.inReport && !can(actor, 'task.in_report.mark')) return fail(403, 'Tanda "masuk rapor" hanya diberikan HR, Pemilik, atau GM.');
  const title = await titleVersionOf(input.titleId);
  if (!title || !title.active) return fail(400, 'Judul tidak ditemukan atau sudah nonaktif.');
  if (input.pics.length) {
    const placed = await placementsOn(input.startsOn);
    for (const pic of input.pics) {
      if (!placed.some((p) => p.employeeId === pic.employeeId && p.branchId === pic.branchId)) return fail(400, 'PIC harus orang yang bekerja di cabang itu.');
    }
  }
  return db.transaction(async (tx) => {
    const [task] = await tx.insert(tasks).values({
      kind: input.kind, mode: input.mode, inReport: input.inReport, startsOn: input.startsOn, createdByAccountId: actor.accountId,
    }).returning({ id: tasks.id });
    await tx.insert(taskVersions).values({
      taskId: task.id, version: 1, titleVersionId: title.id, photoNeed: input.photoNeed, effectiveFrom: input.startsOn, createdByAccountId: actor.accountId,
    });
    await tx.insert(taskTargets).values(input.targets.map((t) => ({ taskId: task.id, branchId: t.branchId, positionId: t.positionId })));
    if (input.inReport) await writeReportMark(tx, { taskId: task.id, inReport: true, fromPeriod: periodOf(input.startsOn).start, accountId: actor.accountId });
    if (input.pics.length) {
      await tx.insert(taskPics).values(input.pics.map((p) => ({
        taskId: task.id, branchId: p.branchId, employeeId: p.employeeId, effectiveFrom: input.startsOn, createdByAccountId: actor.accountId,
      })));
    }
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: TASK_ENTITY, entityId: task.id, action: 'task.create', after: input });
    return { ok: true, data: { id: task.id } };
  });
}

async function taskForChange(actor: Actor | null, id: number): Promise<LoadedTask | Extract<ServiceResult, { ok: false }>> {
  const [task] = await loadTasks([id]);
  if (!task) return fail(404, 'Tugas tidak ditemukan.');
  if (!coversAllTargets(actor, 'task.manage', task)) return fail(403, 'Anda tidak berhak mengubah tugas ini.');
  return task;
}

/** Hentikan mulai tanggal (KIN-29): periode sebelumnya tetap terhitung. */
export async function stopTask(actor: Actor | null, id: number, from: IsoDate, reason: string): Promise<ServiceResult<{ id: number }>> {
  const task = await taskForChange(actor, id);
  if ('ok' in task) return task;
  const today = todayWib();
  if (task.stoppedFrom) return fail(409, 'Tugas ini sudah dihentikan.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || from < today) return fail(400, 'Tanggal berhenti paling cepat hari ini.');
  if (from < task.startsOn) return fail(400, 'Tanggal berhenti tidak boleh sebelum tugas mulai.');
  const clean = reason.trim();
  if (clean.length < 3 || clean.length > STOP_REASON_MAX) return fail(400, 'Tulis alasan berhenti (3–300 huruf).');
  return db.transaction(async (tx) => {
    await tx.update(tasks).set({ stoppedFrom: from, stoppedByAccountId: actor!.accountId, stopReason: clean }).where(eq(tasks.id, id));
    await recordAudit(tx, { actorAccountId: actor!.accountId, entity: TASK_ENTITY, entityId: id, action: 'task.stop', after: { from }, reason: clean });
    return { ok: true, data: { id } };
  });
}

/** Versi baru (KIN-29): judul/kebutuhan foto berlaku ke depan; laporan lama tetap memakai versinya. */
export async function newTaskVersion(actor: Actor | null, id: number, input: { titleId: number; photoNeed: string; effectiveFrom: IsoDate }): Promise<ServiceResult<{ id: number }>> {
  const task = await taskForChange(actor, id);
  if ('ok' in task) return task;
  const today = todayWib();
  if (task.stoppedFrom) return fail(409, 'Tugas yang sudah dihentikan tidak bisa dibuat versi baru.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom) || input.effectiveFrom < today) return fail(400, 'Versi baru paling cepat berlaku hari ini.');
  if (!(['NONE', 'ONE', 'BEFORE_AFTER'] as string[]).includes(input.photoNeed)) return fail(400, 'Kebutuhan foto tidak dikenal.');
  const title = await titleVersionOf(input.titleId);
  if (!title || !title.active) return fail(400, 'Judul tidak ditemukan atau sudah nonaktif.');
  const version = Math.max(...task.versions.map((v) => v.version)) + 1;
  return db.transaction(async (tx) => {
    await tx.insert(taskVersions).values({
      taskId: id, version, titleVersionId: title.id, photoNeed: input.photoNeed, effectiveFrom: input.effectiveFrom, createdByAccountId: actor!.accountId,
    });
    await recordAudit(tx, { actorAccountId: actor!.accountId, entity: TASK_ENTITY, entityId: id, action: 'task.version', after: { version, ...input } });
    return { ok: true, data: { id } };
  });
}

/** Masuk rapor (KIN-31): hanya HR/Pemilik/GM; berjejak. */
export async function setInReport(actor: Actor | null, id: number, value: boolean): Promise<ServiceResult<{ id: number; fromPeriod: IsoDate }>> {
  if (!actor || !can(actor, 'task.in_report.mark')) return fail(403, 'Tanda "masuk rapor" hanya diberikan HR, Pemilik, atau GM.');
  return db.transaction(async (tx) => {
    const [task] = await tx.select({ id: tasks.id, kind: tasks.kind, startsOn: tasks.startsOn }).from(tasks).where(eq(tasks.id, id)).for('update');
    if (!task) return fail(404, 'Tugas tidak ditemukan.');
    if (task.kind === 'ONCE') return fail(400, 'Tugas sekali jalan tidak masuk rapor.');
    // Berlaku mulai periode (spec F4-3 §9 no.6); kolom `in_report` = keadaan terakhir untuk layar Tugas.
    const fromPeriod = markFromPeriod(String(task.startsOn), todayWib());
    await tx.update(tasks).set({ inReport: value }).where(eq(tasks.id, id));
    await writeReportMark(tx, { taskId: id, inReport: value, fromPeriod, accountId: actor.accountId });
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: TASK_ENTITY, entityId: id, action: value ? 'task.in_report' : 'task.out_report', after: { fromPeriod } });
    return { ok: true, data: { id, fromPeriod } };
  });
}

/** Ganti PIC tugas tim per cabang, berlaku mulai tanggal (KIN-37). */
export async function changePic(actor: Actor | null, id: number, branchId: number, employeeId: number, from: IsoDate): Promise<ServiceResult<{ id: number }>> {
  const task = await taskForChange(actor, id);
  if ('ok' in task) return task;
  if (task.mode !== 'TEAM') return fail(400, 'PIC hanya untuk tugas tim.');
  if (!task.targets.some((t) => t.branchId === branchId)) return fail(400, 'Cabang ini bukan sasaran tugas.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || from < todayWib()) return fail(400, 'PIC baru paling cepat berlaku hari ini.');
  const placed = await placementsOn(from);
  if (!placed.some((p) => p.employeeId === employeeId && p.branchId === branchId)) return fail(400, 'PIC harus orang yang bekerja di cabang itu.');
  return db.transaction(async (tx) => {
    await tx.insert(taskPics).values({ taskId: id, branchId, employeeId, effectiveFrom: from, createdByAccountId: actor!.accountId });
    await recordAudit(tx, { actorAccountId: actor!.accountId, entity: TASK_ENTITY, entityId: id, action: 'task.pic', after: { branchId, employeeId, from } });
    return { ok: true, data: { id } };
  });
}

// ---- Kemajuan Tim (KIN-L26) ----

export type ProgressRow = {
  taskId: number; title: string; kind: string; inReport: boolean; employeeId: number; name: string; branch: string;
  quota: number; done: number; fallen: number; cancelled: number; estimate: boolean; todayState: string | null;
};

export type ProgressScreen = {
  period: { start: IsoDate; end: IsoDate }; periods: { start: IsoDate; label: string }[];
  branches: { id: number; name: string }[]; branchId: number | null; rows: ProgressRow[];
};

export function periodLabel(start: IsoDate): string {
  const { end } = periodOf(start);
  const fmt = (d: IsoDate) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  return `${fmt(start)} – ${fmt(end)} ${end.slice(0, 4)}`;
}

export async function progressScreen(actor: Actor | null, input: { period: string | null; branchId: number | null }): Promise<ProgressScreen | null> {
  if (!hasAction(actor, 'task.progress.view')) return null;
  const today = todayWib();
  const current = periodOf(today).start;
  const periods = [0, 1, 2, 3].map((n) => {
    const [y, m] = current.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1 - n, 26)).toISOString().slice(0, 10);
    return { start, label: periodLabel(start) };
  });
  const period = periodOf(periods.find((p) => p.start === input.period)?.start ?? current);
  const org = await getOrgLookup();
  const branches = org.branches.filter((b) => b.active && can(actor, 'task.progress.view', { branchId: b.id })).map(({ id, name }) => ({ id, name }));
  const branchId = input.branchId != null && branches.some((b) => b.id === input.branchId) ? input.branchId : (branches.length === 1 ? branches[0].id : null);
  const branchIds = branchId != null ? [branchId] : branches.map((b) => b.id);
  const range = readRangeFor(null, period.start);
  const quota = await taskQuota(range.from, range.to, today, { branchIds });
  const loaded = await loadTasks([...new Set(quota.map((q) => q.taskId))]);
  const byId = new Map(loaded.map((task) => [task.id, task]));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const rows: ProgressRow[] = [];
  for (const item of quota) {
    const task = byId.get(item.taskId);
    if (!task) continue;
    const sum = summarize(item.slots, period.start);
    if (!sum.quota && !sum.fallen && !sum.cancelled) continue;
    let todayState: string | null = null;
    if (today >= period.start && today <= period.end && taskActiveOn(task, today)) {
      const kind = task.kind;
      const open = kind === 'ONCE' ? undefined : item.slots.find((s) => s.key === slotKeyOf(kind, today));
      todayState = open ? (open.done ? 'Sudah' : open.waiting ? 'Menunggu foto sesudah' : 'Belum') : null;
    }
    rows.push({
      taskId: item.taskId, title: currentVersion(task, today).name, kind: kindLabel(task.kind), inReport: task.inReport,
      employeeId: item.employeeId, name: item.employeeName, branch: item.branchIds.map((id) => branchName.get(id) ?? '?').join(', '),
      ...sum, todayState,
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, 'id') || a.title.localeCompare(b.title, 'id'));
  return { period, periods, branches, branchId, rows };
}

export type ReportItem = {
  id: number; workDate: IsoDate; status: string; statusCode: ReportStatus; reporter: string; team: boolean; doneAt: string | null; beforeAt: string | null;
  note: string | null; photos: { stage: string; url: string }[]; location: string | null;
  /** Tugas sekali jalan: Progres / Laporan akhir, dan keputusan periksanya. */
  stage: string | null; stageCode: OnceStage | null;
  review: { decision: string; decisionCode: ReviewDecision; note: string | null; at: string } | null;
  /** Tanda janggal + keputusan Sah/Tidak sah (spec F4-2 §6–§7); diisi oleh `attachGuard`. */
  guard?: ReportGuard | null;
};

export function taskPhotoUrl(fileId: string): string {
  return `/api/tasks/photos/${fileId}`;
}

/** Laporan satu orang untuk satu tugas dalam satu periode (klik angka di Kemajuan Tim). */
export async function personReports(actor: Actor | null, taskId: number, employeeId: number, periodStart: IsoDate): Promise<ServiceResult<{ title: string; name: string; items: ReportItem[] }>> {
  if (!hasAction(actor, 'task.progress.view')) return fail(403, 'Anda tidak berhak melihat kemajuan tim.');
  const [task] = await loadTasks([taskId]);
  if (!task) return fail(404, 'Tugas tidak ditemukan.');
  const today = todayWib();
  if (task.kind === 'ONCE') return fail(400, 'Tugas sekali jalan tidak berjatah.');
  const range = readRangeFor(task.kind, periodOf(periodStart).start);
  const quota = await taskQuota(range.from, range.to, today, { taskIds: [taskId], employeeIds: [employeeId] });
  const mine = quota[0];
  if (!mine || !mine.branchIds.some((branchId) => can(actor, 'task.progress.view', { branchId, personId: employeeId }))) {
    return fail(403, 'Orang ini bukan anggota tim Anda.');
  }
  const rows = await db.select().from(taskReports).where(and(
    eq(taskReports.taskId, taskId), sql`${taskReports.workDate} between ${range.from} and ${range.to}`,
    sql`(${taskReports.reporterId} = ${employeeId} or (${taskReports.team} and ${inArray(taskReports.branchId, mine.branchIds)}))`,
  )).orderBy(desc(taskReports.workDate), desc(taskReports.id));
  return { ok: true, data: { title: currentVersion(task, today).name, name: mine.employeeName, items: await attachGuard(actor, 'TASK', await reportItems(rows), rows) } };
}

export async function reportItems(rows: (typeof taskReports.$inferSelect)[]): Promise<ReportItem[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [photos, names, reviews] = await Promise.all([
    db.select().from(taskReportPhotos).where(inArray(taskReportPhotos.reportId, ids)).orderBy(asc(taskReportPhotos.stage), asc(taskReportPhotos.seq)),
    employeeNames(rows.map((r) => r.reporterId)),
    db.select().from(taskFinalReviews).where(inArray(taskFinalReviews.reportId, ids)),
  ]);
  const stageLabel: Record<string, string> = { BEFORE: 'Sebelum', AFTER: 'Sesudah', ONE: 'Foto' };
  return rows.map((row) => ({
    id: row.id, workDate: row.workDate, statusCode: row.status as ReportStatus, status: REPORT_STATUS_LABELS[row.status as ReportStatus],
    reporter: names.get(row.reporterId) ?? '-', team: row.team, doneAt: row.doneAt?.toISOString() ?? null, beforeAt: row.beforeAt?.toISOString() ?? null,
    note: row.note,
    photos: photos.filter((p) => p.reportId === row.id).map((p) => ({ stage: stageLabel[p.stage] ?? p.stage, url: taskPhotoUrl(p.fileId) })),
    location: row.latitude != null ? `${row.latitude.toFixed(5)}, ${row.longitude!.toFixed(5)}${row.accuracyM != null ? ` (±${Math.round(row.accuracyM)} m)` : ''}` : null,
    stageCode: row.stage as OnceStage | null, stage: row.stage ? STAGE_LABELS[row.stage as OnceStage] : null,
    review: (() => {
      const review = reviews.find((r) => r.reportId === row.id);
      return review ? {
        decisionCode: review.decision as ReviewDecision, decision: DECISION_LABELS[review.decision as ReviewDecision], note: review.note, at: review.createdAt.toISOString(),
      } : null;
    })(),
  }));
}
