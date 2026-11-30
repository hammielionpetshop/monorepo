import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import {
  taskDueChanges, taskFinalReviews, taskPics, taskReportPhotos, taskReports, taskTargetPeople, taskTargets, taskTitles, taskTitleVersions, taskVersions, tasks,
} from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { settingOn } from '@/modules/settings';
import {
  ONCE_STATE_LABELS, dueChangeProblem, onceSummary, onceTaskProblem, reviewProblem, stageProblem, workdaysSince,
  type DueChange, type OnceReportFact, type OnceStage, type OnceState, type OnceTaskInput, type ReviewDecision,
} from '../rules/once';
import { PHOTO_NEED_LABELS, afterAllowedAt, photoAgeProblem, photoCountProblem, taskActiveOn, versionOn, type IsoDate, type PhotoNeed, type ReportStatus } from '../rules/tasks';
import { accountsOfEmployees, coversAllTargets, currentVersion, employeeNames, fail, loadTasks, placementsOn, type LoadedTask } from './common';
import { reportItems, type ReportItem } from './office';
import { flagReport } from './guard';
import { savePhotos, teamRule, type PhotoUpload } from './report-shared';

// Tugas sekali jalan (spec F4-1 §6, KIN-38, KIN-49, KIN-L25): tenggat, lapor progres + laporan akhir, Periksa Laporan
// Akhir, ubah tenggat berjejak. Tidak berjatah dan belum masuk rapor.

const TASK_ENTITY = 'task';
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Tugas yang sudah disetujui masih tampil di Tugas Saya selama sekian hari. */
const APPROVED_VISIBLE_DAYS = 7;

type ReportRow = typeof taskReports.$inferSelect;

/** Satu pelapor tugas sekali jalan: orang (individu) atau cabang (tim). */
export type OnceUnit = { task: LoadedTask; branchId: number; team: boolean };

async function activeOnceTasks(today: IsoDate): Promise<LoadedTask[]> {
  const rows = await db.select({ id: tasks.id }).from(tasks).where(and(
    eq(tasks.kind, 'ONCE'), lte(tasks.startsOn, today), or(isNull(tasks.stoppedFrom), sql`${tasks.stoppedFrom} > ${today}`),
  ));
  return loadTasks(rows.map((row) => row.id));
}

/** Tugas sekali jalan yang mengenai orang ini hari ini: ia sasaran langsung, atau penempatannya cocok dengan sasaran jabatan. */
export async function myOnceUnits(employeeId: number, today: IsoDate): Promise<OnceUnit[]> {
  const list = await activeOnceTasks(today);
  if (!list.length) return [];
  const placed = (await placementsOn(today)).filter((p) => p.employeeId === employeeId);
  const out: OnceUnit[] = [];
  for (const task of list) {
    if (!taskActiveOn(task, today)) continue;
    const person = task.people.find((p) => p.employeeId === employeeId);
    if (person) {
      out.push({ task, branchId: person.branchId, team: false });
      continue;
    }
    const match = placed.find((p) => task.targets.some((t) => t.branchId === p.branchId && t.positionId === p.positionId));
    if (match) out.push({ task, branchId: match.branchId, team: task.mode === 'TEAM' });
  }
  return out;
}

/** Laporan sekali jalan milik pelapor ini (orangnya sendiri, atau laporan tim cabangnya). */
async function unitReports(unit: OnceUnit, employeeId: number): Promise<ReportRow[]> {
  return db.select().from(taskReports).where(and(
    eq(taskReports.taskId, unit.task.id), isNotNull(taskReports.stage),
    unit.team ? and(eq(taskReports.team, true), eq(taskReports.branchId, unit.branchId)) : and(eq(taskReports.team, false), eq(taskReports.reporterId, employeeId)),
  )).orderBy(asc(taskReports.id));
}

async function reviewsOf(reportIds: number[]) {
  if (!reportIds.length) return [];
  return db.select().from(taskFinalReviews).where(inArray(taskFinalReviews.reportId, reportIds));
}

async function dueChangesOf(taskIds: number[]): Promise<Map<number, DueChange[]>> {
  const out = new Map<number, DueChange[]>();
  if (!taskIds.length) return out;
  const rows = await db.select().from(taskDueChanges).where(inArray(taskDueChanges.taskId, taskIds)).orderBy(asc(taskDueChanges.id));
  for (const row of rows) out.set(row.taskId, [...(out.get(row.taskId) ?? []), { oldDue: row.oldDue, newDue: row.newDue, at: row.createdAt }]);
  return out;
}

function facts(rows: ReportRow[], reviews: Awaited<ReturnType<typeof reviewsOf>>): OnceReportFact[] {
  return rows.map((row) => {
    const review = reviews.find((r) => r.reportId === row.id);
    return {
      id: row.id, stage: row.stage as OnceStage, status: row.status as ReportStatus, workDate: row.workDate, doneAt: row.doneAt,
      review: review ? { decision: review.decision as ReviewDecision, note: review.note, at: review.createdAt } : null,
    };
  });
}

// ---- Tugas Saya › Sekali jalan ----

export type MyOnceCard = {
  taskId: number; title: string; howTo: string | null; photoNeed: PhotoNeed; photoNeedLabel: string; team: boolean; branchId: number; pic: string | null;
  dueDate: IsoDate; state: OnceState; stateLabel: string; late: boolean; overdue: boolean; revisionNote: string | null; progressCount: number;
  canReport: boolean; blocked: string | null; canFinal: boolean;
  waiting: { reportId: number; beforeAt: string; afterAllowedAt: string; beforeCount: number } | null;
  reports: ReportItem[];
};

export async function myOnceCards(actor: Actor, now: Date = new Date()): Promise<MyOnceCard[]> {
  const me = actor.personId;
  const today = todayWib(now);
  const units = await myOnceUnits(me, today);
  if (!units.length) return [];
  const gap = await settingOn<number>('tasks.photo_gap_minutes', today);
  const changes = await dueChangesOf(units.map((u) => u.task.id));
  const picNames = await employeeNames(units.flatMap((u) => u.task.pics.map((p) => p.employeeId)));
  const cards: MyOnceCard[] = [];
  for (const unit of units) {
    const { task } = unit;
    const rows = await unitReports(unit, me);
    const reviews = await reviewsOf(rows.map((r) => r.id));
    const sum = onceSummary(facts(rows, reviews), task.dueDate!, today, changes.get(task.id) ?? []);
    if (sum.state === 'APPROVED') {
      const approvedAt = reviews.find((r) => r.reportId === sum.latestFinalId)?.createdAt;
      if (approvedAt && now.getTime() - approvedAt.getTime() > APPROVED_VISIBLE_DAYS * 86_400_000) continue;
    }
    const version = versionOn(task.versions, today) ?? currentVersion(task, today);
    let blocked: string | null = null;
    let pic: number | null = null;
    if (unit.team) {
      const rule = await teamRule(task, unit.branchId, me, today, now);
      pic = rule.pic;
      blocked = rule.reason;
    }
    const waitingRow = rows.find((r) => r.status === 'WAITING_AFTER');
    if (waitingRow && waitingRow.reporterId !== me) blocked = 'Rekan tim sedang mengerjakan laporan ini.';
    if (!blocked && sum.state === 'APPROVED') blocked = 'Laporan akhir sudah disetujui.';
    const beforeCount = waitingRow && waitingRow.reporterId === me
      ? (await db.select({ n: sql<number>`count(*)::int` }).from(taskReportPhotos).where(and(eq(taskReportPhotos.reportId, waitingRow.id), eq(taskReportPhotos.stage, 'BEFORE'))))[0].n
      : 0;
    cards.push({
      taskId: task.id, title: version.name, howTo: version.howTo, photoNeed: version.photoNeed, photoNeedLabel: PHOTO_NEED_LABELS[version.photoNeed],
      team: unit.team, branchId: unit.branchId, pic: pic != null ? picNames.get(pic) ?? null : null,
      dueDate: task.dueDate!, state: sum.state, stateLabel: ONCE_STATE_LABELS[sum.state], late: sum.late, overdue: sum.overdue,
      revisionNote: sum.revisionNote, progressCount: sum.progressCount,
      canReport: !blocked && !waitingRow, blocked: waitingRow && waitingRow.reporterId === me ? null : blocked,
      canFinal: !blocked && !waitingRow && stageProblem(sum.state, 'FINAL') == null,
      waiting: waitingRow && waitingRow.reporterId === me && waitingRow.beforeAt ? {
        reportId: waitingRow.id, beforeAt: waitingRow.beforeAt.toISOString(), afterAllowedAt: afterAllowedAt(waitingRow.beforeAt, gap).toISOString(), beforeCount,
      } : null,
      reports: (await reportItems([...rows].reverse())),
    });
  }
  const order: Record<OnceState, number> = { REVISION: 0, OPEN: 1, WAITING_REVIEW: 2, APPROVED: 3 };
  return cards.sort((a, b) => order[a.state] - order[b.state] || a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, 'id'));
}

// ---- Lapor progres / laporan akhir (langkah pertama; foto sesudah lewat jalur rutin) ----

export type OnceReportStart = {
  taskId: number; step: 'BEFORE' | 'ONE' | 'NONE' | 'AFTER'; stage: OnceStage; note: string | null; photos: PhotoUpload[];
  location: { latitude: number; longitude: number; accuracy: number | null } | null;
};

export async function startOnceReport(actor: Actor, input: OnceReportStart, now: Date = new Date()): Promise<ServiceResult<{ reportId: number; done: boolean }>> {
  const me = actor.personId;
  const today = todayWib(now);
  const unit = (await myOnceUnits(me, today)).find((u) => u.task.id === input.taskId);
  if (!unit) return fail(403, 'Tugas ini tidak ditujukan kepada Anda.');
  const { task } = unit;
  const version = versionOn(task.versions, today);
  if (!version) return fail(409, 'Tugas ini belum berlaku.');
  const expected = version.photoNeed === 'BEFORE_AFTER' ? 'BEFORE' : version.photoNeed;
  if (input.step !== expected) return fail(409, 'Kebutuhan foto tugas ini berubah. Muat ulang halaman.');
  if (unit.team) {
    const rule = await teamRule(task, unit.branchId, me, today, now);
    if (!rule.ok) return fail(403, rule.reason ?? 'Anda tidak bisa melapor tugas tim ini.');
  }
  const rows = await unitReports(unit, me);
  const sum = onceSummary(facts(rows, await reviewsOf(rows.map((r) => r.id))), task.dueDate!, today);
  const problem = stageProblem(sum.state, input.stage);
  if (problem) return fail(409, problem);
  if (sum.waiting) return fail(409, 'Masih ada laporan yang menunggu foto sesudah.');
  const maxAge = await settingOn<number>('tasks.photo_max_age_minutes', today);
  if (input.step !== 'NONE') {
    const photoProblem = photoCountProblem(input.photos.length, null) ?? photoAgeProblem(input.photos.map((p) => ({ takenAt: p.takenAt, receivedAt: now })), maxAge);
    if (photoProblem) return fail(400, photoProblem);
  } else if (input.photos.length) {
    return fail(400, 'Tugas ini tanpa foto.');
  }
  const saved = await savePhotos(actor, input.photos);
  if (!saved.ok) return saved;
  const done = input.step !== 'BEFORE';
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.insert(taskReports).values({
        taskId: task.id, taskVersion: version.version, branchId: unit.branchId, workDate: today, reporterId: me, team: unit.team, stage: input.stage,
        status: done ? 'DONE' : 'WAITING_AFTER', beforeAt: done ? null : now, doneAt: done ? now : null, note: done ? input.note : null,
        latitude: done ? input.location?.latitude ?? null : null, longitude: done ? input.location?.longitude ?? null : null,
        accuracyM: done ? input.location?.accuracy ?? null : null,
      }).returning({ id: taskReports.id });
      if (saved.data.ids.length) {
        await tx.insert(taskReportPhotos).values(saved.data.ids.map((fileId, seq) => ({
          reportId: row.id, stage: input.step === 'BEFORE' ? 'BEFORE' : 'ONE', seq, fileId, takenAt: input.photos[seq].takenAt, receivedAt: now,
          dhash: input.photos[seq].dhash ?? null,
        })));
      }
      if (done) await flagReport(tx, 'TASK', row.id, now);
      if (done && input.stage === 'FINAL') await notifyFinalSubmitted(tx, row.id);
      return { ok: true as const, data: { reportId: row.id, done } };
    });
  } catch (error) {
    if (String((error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code) === '23505') {
      return fail(409, 'Laporan ini sudah dikirim (mungkin oleh rekan tim). Muat ulang halaman.');
    }
    throw error;
  }
}

/** Laporan akhir masuk: pembuat tugas diberi tahu (pemeriksa lain melihatnya di Periksa Laporan Akhir). */
export async function notifyFinalSubmitted(tx: Tx, reportId: number): Promise<void> {
  const [row] = await tx.select({ taskId: taskReports.taskId, reporterId: taskReports.reporterId, creator: tasks.createdByAccountId })
    .from(taskReports).innerJoin(tasks, eq(tasks.id, taskReports.taskId)).where(eq(taskReports.id, reportId));
  if (!row) return;
  const names = await employeeNames([row.reporterId]);
  await notify(tx, [row.creator], {
    kind: 'task.final_submitted', title: 'Laporan akhir tugas menunggu diperiksa',
    body: `${names.get(row.reporterId) ?? 'Karyawan'} mengirim laporan akhir. Setujui atau minta revisi.`,
    link: '/tasks/review', entity: 'task_report', entityId: reportId,
  }, null);
}

// ---- Buat tugas sekali jalan ----

async function titleVersionOf(titleId: number): Promise<{ id: number; active: boolean } | null> {
  const [row] = await db.select({ id: taskTitleVersions.id, active: taskTitles.active }).from(taskTitleVersions)
    .innerJoin(taskTitles, eq(taskTitles.id, taskTitleVersions.titleId))
    .where(eq(taskTitleVersions.titleId, titleId)).orderBy(desc(taskTitleVersions.version)).limit(1);
  return row ?? null;
}

export type OnceTaskDraft = Omit<OnceTaskInput, 'people'> & { people: number[] };
export type PreparedOnceTask = { actor: Actor; input: OnceTaskInput; titleVersionId: number };

/** Periksa isian tugas sekali jalan tanpa menulis apa pun; hasilnya ditulis `insertOnceTask` di transaksi pemanggil. */
export async function prepareOnceTask(actor: Actor | null, input: OnceTaskDraft): Promise<ServiceResult<PreparedOnceTask>> {
  if (!actor || !hasAction(actor, 'task.manage')) return fail(403, 'Anda tidak berhak membuat tugas.');
  const today = todayWib();
  const placed = await placementsOn(today);
  const people: OnceTaskInput['people'] = [];
  for (const employeeId of input.people) {
    const place = placed.find((p) => p.employeeId === employeeId);
    if (!place) return fail(400, 'Orang sasaran harus karyawan yang sedang bekerja.');
    people.push({ employeeId, branchId: place.branchId });
  }
  const full: OnceTaskInput = { ...input, people };
  const problem = onceTaskProblem(full, today);
  if (problem) return fail(400, problem);
  for (const branchId of new Set([...full.targets.map((t) => t.branchId), ...people.map((p) => p.branchId)])) {
    if (!can(actor, 'task.manage', { branchId })) return fail(403, 'Anda hanya bisa membuat tugas untuk tim Anda sendiri.');
  }
  const title = await titleVersionOf(full.titleId);
  if (!title || !title.active) return fail(400, 'Judul tidak ditemukan atau sudah nonaktif.');
  for (const pic of full.pics) {
    if (!placed.some((p) => p.employeeId === pic.employeeId && p.branchId === pic.branchId)) return fail(400, 'PIC harus orang yang bekerja di cabang itu.');
  }
  return { ok: true, data: { actor, input: full, titleVersionId: title.id } };
}

export async function createOnceTask(actor: Actor | null, input: OnceTaskDraft): Promise<ServiceResult<{ id: number }>> {
  const prepared = await prepareOnceTask(actor, input);
  if (!prepared.ok) return prepared;
  return { ok: true, data: { id: await db.transaction((tx) => insertOnceTask(tx, prepared.data)) } };
}

/** Tulis tugas yang sudah diperiksa + kabar ke sasaran orang, di transaksi pemanggil (Catatan Rapat, spec F4-6 §4). */
export async function insertOnceTask(tx: Tx, { actor, input: full, titleVersionId }: PreparedOnceTask): Promise<number> {
  const { people } = full;
  const [task] = await tx.insert(tasks).values({
    kind: 'ONCE', mode: full.mode, inReport: false, startsOn: full.startsOn, dueDate: full.dueDate, createdByAccountId: actor.accountId,
  }).returning({ id: tasks.id });
  await tx.insert(taskVersions).values({
    taskId: task.id, version: 1, titleVersionId, photoNeed: full.photoNeed, effectiveFrom: full.startsOn, createdByAccountId: actor.accountId,
  });
  if (full.targets.length) await tx.insert(taskTargets).values(full.targets.map((t) => ({ taskId: task.id, branchId: t.branchId, positionId: t.positionId })));
  if (people.length) await tx.insert(taskTargetPeople).values(people.map((p) => ({ taskId: task.id, employeeId: p.employeeId, branchId: p.branchId })));
  if (full.pics.length) {
    await tx.insert(taskPics).values(full.pics.map((p) => ({
      taskId: task.id, branchId: p.branchId, employeeId: p.employeeId, effectiveFrom: full.startsOn, createdByAccountId: actor.accountId,
    })));
  }
  await recordAudit(tx, { actorAccountId: actor.accountId, entity: TASK_ENTITY, entityId: task.id, action: 'task.create', after: { ...full, kind: 'ONCE' } });
  const accounts = await accountsOfEmployees(people.map((p) => p.employeeId));
  await notify(tx, [...accounts.values()], {
    kind: 'task.once_assigned', title: 'Tugas sekali jalan baru untuk Anda', body: `Tenggat ${full.dueDate}. Lihat di Tugas Saya › Sekali jalan.`,
    link: '/tasks/mine?tab=once', entity: TASK_ENTITY, entityId: task.id,
  }, actor.accountId);
  return task.id;
}

/** Keadaan tugas sekali jalan untuk layar lain (Catatan Rapat): judul, sasaran, tenggat, dan kemajuan seluruh pelapornya. */
export type OnceTaskStatus = {
  taskId: number; title: string; targets: string[]; dueDate: IsoDate; stopped: boolean; done: boolean; overdue: boolean; label: string;
  canStop: boolean;
};

export async function onceTaskStatuses(actor: Actor | null, taskIds: number[], now: Date = new Date()): Promise<OnceTaskStatus[]> {
  const list = await loadTasks(taskIds);
  if (!list.length) return [];
  const today = todayWib(now);
  const [placed, org, changes, rows] = await Promise.all([
    placementsOn(today), getOrgLookup(), dueChangesOf(taskIds),
    db.select().from(taskReports).where(and(inArray(taskReports.taskId, taskIds), isNotNull(taskReports.stage))).orderBy(asc(taskReports.id)),
  ]);
  const [reviews, names] = await Promise.all([reviewsOf(rows.map((r) => r.id)), employeeNames(list.flatMap((t) => t.people.map((p) => p.employeeId)))]);
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const positionName = new Map(org.positions.map((p) => [p.id, p.name]));
  return list.map((task): OnceTaskStatus => {
    const own = rows.filter((r) => r.taskId === task.id);
    const matched = placed.filter((p) => task.targets.some((t) => t.branchId === p.branchId && t.positionId === p.positionId));
    // Pelapor: orang (individu) atau cabang (tim). Yang sudah lapor tetap dihitung walau pindah.
    const units = task.mode === 'TEAM'
      ? [...new Set(task.targets.map((t) => t.branchId))].map((id) => own.filter((r) => r.team && r.branchId === id))
      : [...new Set([...task.people.map((p) => p.employeeId), ...matched.map((p) => p.employeeId), ...own.map((r) => r.reporterId)])]
        .map((id) => own.filter((r) => !r.team && r.reporterId === id));
    const sums = units.map((reports) => onceSummary(facts(reports, reviews), task.dueDate!, today, changes.get(task.id) ?? []));
    const approved = sums.filter((s) => s.state === 'APPROVED').length;
    const stopped = task.stoppedFrom != null;
    return {
      taskId: task.id, title: currentVersion(task, today).name, dueDate: task.dueDate!, stopped,
      targets: [
        ...task.targets.map((t) => `${positionName.get(t.positionId) ?? '?'} · ${branchName.get(t.branchId) ?? '?'}`),
        ...task.people.map((p) => `${names.get(p.employeeId) ?? '?'} · ${branchName.get(p.branchId) ?? '?'}`),
      ],
      done: sums.length > 0 && approved === sums.length, overdue: !stopped && sums.some((s) => s.overdue),
      label: stopped ? 'Dihentikan' : !sums.length ? 'Belum ada orangnya'
        : sums.length === 1 ? (sums[0].state === 'OPEN' && sums[0].progressCount ? `${sums[0].progressCount} progres` : ONCE_STATE_LABELS[sums[0].state])
          : `${approved} dari ${sums.length} disetujui`,
      canStop: !stopped && !!actor && coversAllTargets(actor, 'task.manage', task),
    };
  });
}

/** Ubah tenggat berjejak (spec F4-1 §6): lama, baru, oleh, alasan wajib. */
export async function changeDue(actor: Actor | null, taskId: number, newDue: IsoDate, reason: string): Promise<ServiceResult<{ id: number }>> {
  const [task] = await loadTasks([taskId]);
  if (!task || task.kind !== 'ONCE') return fail(404, 'Tugas sekali jalan tidak ditemukan.');
  if (!actor || !coversAllTargets(actor, 'task.manage', task)) return fail(403, 'Anda tidak berhak mengubah tugas ini.');
  if (task.stoppedFrom) return fail(409, 'Tugas yang sudah dihentikan tidak bisa diubah tenggatnya.');
  const problem = dueChangeProblem({ oldDue: task.dueDate!, newDue, startsOn: task.startsOn, reason }, todayWib());
  if (problem) return fail(400, problem);
  const clean = reason.trim();
  return db.transaction(async (tx) => {
    await tx.insert(taskDueChanges).values({ taskId, oldDue: task.dueDate!, newDue, reason: clean, createdByAccountId: actor.accountId });
    await tx.update(tasks).set({ dueDate: newDue }).where(eq(tasks.id, taskId));
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: TASK_ENTITY, entityId: taskId, action: 'task.due', before: { dueDate: task.dueDate }, after: { dueDate: newDue }, reason: clean });
    return { ok: true, data: { id: taskId } };
  });
}

// ---- Periksa Laporan Akhir (KIN-L25) ----

/** Pembuat tugas, atau pemegang `task.final.review` untuk cabang laporan itu — bukan pelapornya sendiri (KIN-49). */
function mayReview(actor: Actor, task: Pick<LoadedTask, 'createdByAccountId'>, report: Pick<ReportRow, 'branchId' | 'reporterId'>): boolean {
  if (report.reporterId === actor.personId) return false;
  return task.createdByAccountId === actor.accountId || can(actor, 'task.final.review', { branchId: report.branchId, personId: report.reporterId });
}

export type ReviewRow = {
  reportId: number; taskId: number; title: string; reporter: string; team: boolean; branch: string; dueDate: IsoDate; late: boolean;
  submittedAt: string; waitingWorkdays: number; flagged: boolean; item: ReportItem; history: ReportItem[];
};

export type ReviewScreen = { waiting: ReviewRow[]; decided: (ReviewRow & { decision: string; reviewNote: string | null })[]; flagDays: number };

async function finalRows(waiting: boolean, since: Date | null): Promise<ReportRow[]> {
  const rows = await db.select({ r: taskReports, reviewId: taskFinalReviews.id, reviewedAt: taskFinalReviews.createdAt }).from(taskReports)
    .leftJoin(taskFinalReviews, eq(taskFinalReviews.reportId, taskReports.id))
    .where(and(eq(taskReports.stage, 'FINAL'), eq(taskReports.status, 'DONE'), waiting ? isNull(taskFinalReviews.id) : isNotNull(taskFinalReviews.id),
      since ? gte(taskFinalReviews.createdAt, since) : undefined))
    .orderBy(waiting ? asc(taskReports.doneAt) : desc(taskFinalReviews.createdAt)).limit(200);
  return rows.map((row) => row.r);
}

export async function reviewScreen(actor: Actor | null, now: Date = new Date()): Promise<ReviewScreen | null> {
  if (!actor || (!hasAction(actor, 'task.final.review') && !hasAction(actor, 'task.manage'))) return null;
  const today = todayWib(now);
  const flagDays = await settingOn<number>('tasks.final_review_flag_workdays', today);
  const [waitingRows, decidedRows] = await Promise.all([finalRows(true, null), finalRows(false, new Date(now.getTime() - 30 * 86_400_000))]);
  const loaded = await loadTasks([...new Set([...waitingRows, ...decidedRows].map((r) => r.taskId))]);
  const byId = new Map(loaded.map((t) => [t.id, t]));
  const changes = await dueChangesOf(loaded.map((t) => t.id));
  const visible = (rows: ReportRow[]) => rows.filter((r) => {
    const task = byId.get(r.taskId);
    return task && mayReview(actor, task, r);
  });
  const org = await getOrgLookup();
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const build = async (row: ReportRow): Promise<ReviewRow> => {
    const task = byId.get(row.taskId)!;
    const history = await db.select().from(taskReports).where(and(
      eq(taskReports.taskId, row.taskId), isNotNull(taskReports.stage),
      row.team ? and(eq(taskReports.team, true), eq(taskReports.branchId, row.branchId)) : and(eq(taskReports.team, false), eq(taskReports.reporterId, row.reporterId)),
    )).orderBy(desc(taskReports.id));
    const reviews = await reviewsOf(history.map((h) => h.id));
    const sum = onceSummary(facts(history, reviews), task.dueDate!, today, changes.get(task.id) ?? []);
    const items = await reportItems(history);
    const submittedDate = todayWib(row.doneAt!);
    const waitingWorkdays = workdaysSince(submittedDate, today);
    return {
      reportId: row.id, taskId: task.id, title: currentVersion(task, today).name, reporter: items.find((i) => i.id === row.id)?.reporter ?? '-', team: row.team,
      branch: branchName.get(row.branchId) ?? '?', dueDate: task.dueDate!, late: sum.late, submittedAt: row.doneAt!.toISOString(),
      waitingWorkdays, flagged: waitingWorkdays > flagDays, item: items.find((i) => i.id === row.id)!, history: items.filter((i) => i.id !== row.id),
    };
  };
  const waiting = await Promise.all(visible(waitingRows).map(build));
  const decided = await Promise.all(visible(decidedRows).map(async (row) => {
    const base = await build(row);
    return { ...base, flagged: false, decision: base.item.review?.decision ?? '-', reviewNote: base.item.review?.note ?? null };
  }));
  return { waiting, decided, flagDays };
}

export async function reviewFinal(actor: Actor | null, reportId: number, decision: string, note: string | null): Promise<ServiceResult<{ reportId: number }>> {
  if (!actor) return fail(403, 'Anda tidak berhak memeriksa laporan akhir ini.');
  const [report] = await db.select().from(taskReports).where(eq(taskReports.id, reportId));
  if (!report || report.stage !== 'FINAL') return fail(404, 'Laporan akhir tidak ditemukan.');
  if (report.status !== 'DONE') return fail(409, 'Laporan akhir ini sudah dibatalkan atau belum selesai.');
  const [task] = await loadTasks([report.taskId]);
  if (!task) return fail(404, 'Tugas tidak ditemukan.');
  const allowed = mayReview(actor, task, report);
  const problem = reviewProblem({ reviewerPersonId: actor.personId, reporterId: report.reporterId, allowed, decision, note });
  if (problem) return fail(report.reporterId === actor.personId || !allowed ? 403 : 400, problem);
  const clean = note?.trim() || null;
  try {
    return await db.transaction(async (tx) => {
      await tx.insert(taskFinalReviews).values({ reportId, decision, note: clean, reviewerAccountId: actor.accountId });
      await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'task_report', entityId: reportId, action: decision === 'APPROVED' ? 'task.final.approve' : 'task.final.revise', reason: clean ?? undefined });
      const accounts = await accountsOfEmployees([report.reporterId]);
      const title = currentVersion(task, todayWib()).name;
      await notify(tx, [...accounts.values()], decision === 'APPROVED'
        ? { kind: 'task.final_approved', title: `Laporan akhir disetujui: ${title}`, body: clean, link: '/tasks/mine?tab=once', entity: 'task_report', entityId: reportId }
        : { kind: 'task.final_revision', title: `Laporan akhir diminta revisi: ${title}`, body: clean, link: '/tasks/mine?tab=once', entity: 'task_report', entityId: reportId },
      actor.accountId);
      return { ok: true as const, data: { reportId } };
    });
  } catch (error) {
    if (String((error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code) === '23505') {
      return fail(409, 'Laporan akhir ini sudah diperiksa orang lain. Muat ulang halaman.');
    }
    throw error;
  }
}

// ---- Perlu perhatian & pengingat (spec F4-1 §6, §7) ----

/** Laporan akhir menunggu diperiksa yang boleh diperiksa pelaku, dan berapa yang lewat batas hari kerja. */
export async function reviewAttention(actor: Actor | null, now: Date = new Date()): Promise<{ waiting: number; flagged: number; oldestAt: string | null } | null> {
  if (!actor || (!hasAction(actor, 'task.final.review') && !hasAction(actor, 'task.manage'))) return null;
  const rows = await finalRows(true, null);
  if (!rows.length) return null;
  const loaded = await loadTasks([...new Set(rows.map((r) => r.taskId))]);
  const byId = new Map(loaded.map((t) => [t.id, t]));
  const mine = rows.filter((r) => byId.get(r.taskId) && mayReview(actor, byId.get(r.taskId)!, r));
  if (!mine.length) return null;
  const today = todayWib(now);
  const flagDays = await settingOn<number>('tasks.final_review_flag_workdays', today);
  const flagged = mine.filter((r) => workdaysSince(todayWib(r.doneAt!), today) > flagDays);
  return { waiting: mine.length, flagged: flagged.length, oldestAt: flagged[0]?.doneAt?.toISOString() ?? null };
}

/** Tenggat tugas sekali jalan besok / hari ini untuk pelapor yang belum laporan akhir (atau diminta revisi). */
export async function myDueSoon(actor: Actor, now: Date = new Date()): Promise<{ title: string; dueDate: IsoDate; today: boolean; revision: boolean }[]> {
  if (!hasAction(actor, 'task.self.report')) return [];
  const cards = await myOnceCards(actor, now);
  const today = todayWib(now);
  return cards.filter((c) => (c.state === 'OPEN' || c.state === 'REVISION') && !c.blocked && c.dueDate >= today)
    .map((c) => ({ title: c.title, dueDate: c.dueDate, today: c.dueDate === today, revision: c.state === 'REVISION' }));
}
