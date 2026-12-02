import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { taskFinalReviews, taskReportPhotos, taskReports } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { can, hasAction, type Actor, type ServiceResult } from '@/modules/access';
import { plannedShiftHours, taskDayStatuses } from '@/modules/attendance';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { settingOn } from '@/modules/settings';
import {
  NOTE_MAX, PHOTO_NEED_LABELS, TASK_KIND_LABELS, addDays, afterAllowedAt, dayCounts, mondayOf, periodOf, photoAgeProblem, photoCountProblem,
  readRangeFor, slotKeyOf, summarize, taskActiveOn, versionOn, type DayStatus, type IsoDate, type PhotoNeed, type QuotaSummary, type TaskKind,
} from '../rules/tasks';
import { dailyReminderDue, slotEndingSoon, wibMinutes, type OnceStage } from '../rules/once';
import { accountsOfEmployees, currentVersion, employeeNames, fail, loadTasks, ownerAccountIds, type LoadedTask } from './common';
import { myOnceCards, notifyFinalSubmitted, startOnceReport, type MyOnceCard } from './once';
import { reportItems, type ReportItem } from './office';
import { coverageRows, taskQuota } from './quota';
import { canOpenRackPhoto, fallRackReports, myRackCards, myRackHistory, rackReminders, rackWaitingAfterCount, type MyRackCard } from './racks';
import { attachGuard, canReviewBranch, flagReport } from './guard';
import { cleanNote, savePhotos, teamRule, type PhotoUpload } from './report-shared';

// Tugas Saya + Lapor Tugas (spec F4-1 §4, §5, KIN-34 s.d. 37, KIN-75, 77). Jam dari server; hanya hari ini.

const KIND_SLOT_WORD: Record<TaskKind, string> = { DAILY: 'hari ini', WEEKLY: 'minggu ini', PERIOD: 'periode ini' };

export type MyTaskCard = {
  taskId: number; title: string; howTo: string | null; kind: string; kindCode: TaskKind; photoNeed: PhotoNeed; photoNeedLabel: string;
  team: boolean; branchId: number; pic: string | null;
  /** Bisa melapor sekarang (bukan karena sudah selesai/menunggu). Bila tidak, `blocked` berisi alasannya. */
  canReport: boolean; blocked: string | null;
  slotDone: boolean; slotWord: string;
  waiting: { reportId: number; beforeAt: string; afterAllowedAt: string; beforeCount: number } | null;
  todayReports: ReportItem[];
  period: QuotaSummary;
};

export type MyTasksScreen = { today: IsoDate; cards: MyTaskCard[]; racks: MyRackCard[]; once: MyOnceCard[]; history: (ReportItem & { title: string })[]; periodLabel: string };

type TodayContext = { task: LoadedTask & { kind: TaskKind }; branchId: number };

/** Tugas yang mengenai orang ini hari ini (penempatan hari ini, KIN-73). */
async function myTodayTasks(employeeId: number, today: IsoDate): Promise<TodayContext[]> {
  const coverage = await coverageRows(today, today, { employeeIds: [employeeId] });
  const loaded = await loadTasks([...new Set(coverage.map((row) => row.taskId))]);
  return coverage.flatMap((row) => {
    const task = loaded.find((t) => t.id === row.taskId);
    return task && task.kind !== 'ONCE' && taskActiveOn(task, today) ? [{ task: task as TodayContext['task'], branchId: row.branchId }] : [];
  });
}

export async function myTasksScreen(actor: Actor | null, now: Date = new Date()): Promise<MyTasksScreen | null> {
  if (!actor || !hasAction(actor, 'task.self.report')) return null;
  const me = actor.personId;
  const today = todayWib(now);
  const period = periodOf(today);
  const contexts = await myTodayTasks(me, today);
  const gap = await settingOn<number>('tasks.photo_gap_minutes', today);
  const taskIds = contexts.map((c) => c.task.id);
  const range = readRangeFor(null, period.start);
  const [quota, todayRows] = await Promise.all([
    taskQuota(range.from, range.to, today, { taskIds, employeeIds: [me] }, now),
    taskIds.length ? db.select().from(taskReports).where(and(inArray(taskReports.taskId, taskIds), eq(taskReports.workDate, today))).orderBy(asc(taskReports.id)) : [],
  ]);
  const picNames = await employeeNames(contexts.flatMap((c) => c.task.pics.map((p) => p.employeeId)));
  const cards: MyTaskCard[] = [];
  for (const { task, branchId } of contexts) {
    const version = versionOn(task.versions, today) ?? currentVersion(task, today);
    const mineToday = todayRows.filter((r) => r.taskId === task.id && (task.mode === 'TEAM' ? r.team && r.branchId === branchId : !r.team && r.reporterId === me));
    const slots = quota.find((q) => q.taskId === task.id)?.slots ?? [];
    const slot = slots.find((s) => s.key === slotKeyOf(task.kind, today));
    const waitingRow = mineToday.find((r) => r.status === 'WAITING_AFTER');
    const beforeCount = waitingRow
      ? (await db.select({ n: sql<number>`count(*)::int` }).from(taskReportPhotos).where(and(eq(taskReportPhotos.reportId, waitingRow.id), eq(taskReportPhotos.stage, 'BEFORE'))))[0].n
      : 0;
    let blocked: string | null = null;
    let pic: number | null = null;
    if (task.mode === 'TEAM') {
      const rule = await teamRule(task, branchId, me, today, now);
      pic = rule.pic;
      blocked = rule.reason;
    }
    const slotDone = Boolean(slot?.done);
    if (!blocked && slotDone) blocked = `Sudah selesai ${KIND_SLOT_WORD[task.kind]}.`;
    if (!blocked && !slot) blocked = 'Hari ini bukan hari kerja Anda untuk tugas ini.';
    if (waitingRow && waitingRow.reporterId !== me) blocked = 'Rekan tim sedang mengerjakan laporan ini.';
    cards.push({
      taskId: task.id, title: version.name, howTo: version.howTo, kind: TASK_KIND_LABELS[task.kind], kindCode: task.kind,
      photoNeed: version.photoNeed, photoNeedLabel: PHOTO_NEED_LABELS[version.photoNeed], team: task.mode === 'TEAM', branchId,
      pic: pic != null ? picNames.get(pic) ?? null : null,
      canReport: !blocked && !waitingRow, blocked: waitingRow && waitingRow.reporterId === me ? null : blocked,
      slotDone, slotWord: KIND_SLOT_WORD[task.kind],
      waiting: waitingRow && waitingRow.reporterId === me && waitingRow.beforeAt ? {
        reportId: waitingRow.id, beforeAt: waitingRow.beforeAt.toISOString(), afterAllowedAt: afterAllowedAt(waitingRow.beforeAt, gap).toISOString(), beforeCount,
      } : null,
      todayReports: await reportItems(mineToday),
      period: summarize(slots, period.start),
    });
  }
  cards.sort((a, b) => Number(a.slotDone) - Number(b.slotDone) || a.title.localeCompare(b.title, 'id'));

  const historyRows = await db.select().from(taskReports)
    .where(and(eq(taskReports.reporterId, me), isNull(taskReports.stage), sql`${taskReports.workDate} between ${period.start} and ${period.end}`))
    .orderBy(desc(taskReports.workDate), desc(taskReports.id)).limit(100);
  const titleTasks = await loadTasks([...new Set(historyRows.map((r) => r.taskId))]);
  const items = await attachGuard(actor, 'TASK', await reportItems(historyRows), historyRows);
  const history = items.map((item, n) => {
    const task = titleTasks.find((t) => t.id === historyRows[n].taskId)!;
    const v = task.versions.find((x) => x.version === historyRows[n].taskVersion) ?? task.versions[0];
    return { ...item, title: v.name };
  });
  const rackHistory = await myRackHistory(actor, period.start, period.end);
  history.push(...rackHistory);
  history.sort((a, b) => (a.workDate === b.workDate ? 0 : a.workDate < b.workDate ? 1 : -1));
  const fmt = (d: IsoDate) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  return { today, cards, racks: await myRackCards(actor, now), once: await myOnceCards(actor, now), history, periodLabel: `${fmt(period.start)} – ${fmt(period.end)}` };
}

// ---- Lapor (KIN-L21) ----

export type ReportInput = {
  taskId: number; step: 'BEFORE' | 'ONE' | 'NONE' | 'AFTER'; reportId: number | null; note: string | null;
  photos: PhotoUpload[]; location: { latitude: number; longitude: number; accuracy: number | null } | null;
  /** Tugas sekali jalan: PROGRESS / FINAL (spec F4-1 §6). Kosong untuk tugas rutin. */
  stage?: OnceStage | null;
};

export async function submitReport(actor: Actor | null, input: ReportInput, now: Date = new Date()): Promise<ServiceResult<{ reportId: number; done: boolean }>> {
  if (!actor || !can(actor, 'task.self.report', { personId: actor.personId })) return fail(403, 'Anda tidak berhak melapor tugas.');
  const me = actor.personId;
  const today = todayWib(now);
  const note = cleanNote(input.note);
  if (note === false) return fail(400, `Catatan paling panjang ${NOTE_MAX} huruf.`);
  const [maxAge, gap] = await Promise.all([settingOn<number>('tasks.photo_max_age_minutes', today), settingOn<number>('tasks.photo_gap_minutes', today)]);
  const stamps = input.photos.map((p) => ({ takenAt: p.takenAt, receivedAt: now }));

  if (input.step === 'AFTER') {
    if (!input.reportId) return fail(400, 'Laporan tidak ditemukan.');
    const [report] = await db.select().from(taskReports).where(eq(taskReports.id, input.reportId));
    if (!report || report.reporterId !== me) return fail(404, 'Laporan tidak ditemukan.');
    if (report.status !== 'WAITING_AFTER') return fail(409, 'Laporan ini sudah tidak menunggu foto sesudah.');
    if (report.workDate !== today) return fail(409, 'Rangkaian ini sudah gugur pukul 23.59. Mulai laporan baru hari ini.');
    if (now < afterAllowedAt(report.beforeAt!, gap)) return fail(409, `Foto sesudah baru bisa dikirim ${gap} menit sesudah foto sebelum.`);
    const [{ n: beforeCount }] = await db.select({ n: sql<number>`count(*)::int` }).from(taskReportPhotos)
      .where(and(eq(taskReportPhotos.reportId, report.id), eq(taskReportPhotos.stage, 'BEFORE')));
    const problem = photoCountProblem(input.photos.length, beforeCount) ?? photoAgeProblem(stamps, maxAge);
    if (problem) return fail(400, problem);
    const saved = await savePhotos(actor, input.photos);
    if (!saved.ok) return saved;
    return db.transaction(async (tx) => {
      const [row] = await tx.update(taskReports).set({
        status: 'DONE', doneAt: now, note,
        latitude: input.location?.latitude ?? null, longitude: input.location?.longitude ?? null, accuracyM: input.location?.accuracy ?? null,
      }).where(and(eq(taskReports.id, report.id), eq(taskReports.status, 'WAITING_AFTER'))).returning({ id: taskReports.id });
      if (!row) return fail(409, 'Laporan ini sudah berubah. Muat ulang halaman.');
      await tx.insert(taskReportPhotos).values(saved.data.ids.map((fileId, seq) => ({
        reportId: report.id, stage: 'AFTER', seq, fileId, takenAt: input.photos[seq].takenAt, receivedAt: now, dhash: input.photos[seq].dhash ?? null,
      })));
      await flagReport(tx, 'TASK', report.id, now);
      if (report.stage === 'FINAL') await notifyFinalSubmitted(tx, report.id);
      return { ok: true, data: { reportId: report.id, done: true } };
    });
  }

  if (input.stage) return startOnceReport(actor, { ...input, stage: input.stage, note }, now);
  const context = (await myTodayTasks(me, today)).find((c) => c.task.id === input.taskId);
  if (!context) return fail(403, 'Tugas ini tidak ditujukan kepada Anda hari ini.');
  const { task, branchId } = context;
  const version = versionOn(task.versions, today);
  if (!version) return fail(409, 'Tugas ini belum berlaku.');
  const expected = version.photoNeed === 'BEFORE_AFTER' ? 'BEFORE' : version.photoNeed;
  if (input.step !== expected) return fail(409, 'Kebutuhan foto tugas ini berubah. Muat ulang halaman.');
  const team = task.mode === 'TEAM';
  if (team) {
    const rule = await teamRule(task, branchId, me, today, now);
    if (!rule.ok) return fail(403, rule.reason ?? 'Anda tidak bisa melapor tugas tim ini.');
  }
  const range = readRangeFor(task.kind, periodOf(today).start);
  const quota = await taskQuota(range.from, range.to, today, { taskIds: [task.id], employeeIds: [me] }, now);
  const slot = quota[0]?.slots.find((s) => s.key === slotKeyOf(task.kind, today));
  if (!slot) return fail(409, 'Hari ini bukan hari kerja Anda untuk tugas ini.');
  if (slot.done) return fail(409, `Tugas ini sudah selesai ${KIND_SLOT_WORD[task.kind]}.`);
  if (slot.waiting) return fail(409, 'Masih ada laporan yang menunggu foto sesudah.');
  if (input.step !== 'NONE') {
    const problem = photoCountProblem(input.photos.length, null) ?? photoAgeProblem(stamps, maxAge);
    if (problem) return fail(400, problem);
  } else if (input.photos.length) {
    return fail(400, 'Tugas ini tanpa foto.');
  }
  const saved = await savePhotos(actor, input.photos);
  if (!saved.ok) return saved;
  const done = input.step !== 'BEFORE';
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.insert(taskReports).values({
        taskId: task.id, taskVersion: version.version, branchId, workDate: today, reporterId: me, team,
        status: done ? 'DONE' : 'WAITING_AFTER', beforeAt: done ? null : now, doneAt: done ? now : null, note: done ? note : null,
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
      return { ok: true as const, data: { reportId: row.id, done } };
    });
  } catch (error) {
    // Indeks unik: rekan tim melapor lebih dulu, atau rangkaian lain masih menunggu.
    if (String((error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code) === '23505') {
      return fail(409, 'Laporan ini sudah dikirim (mungkin oleh rekan tim). Muat ulang halaman.');
    }
    throw error;
  }
}

/** Batalkan laporan sendiri sampai 23.59 hari itu (KIN-36, 77); foto tetap tersimpan, boleh lapor ulang. */
export async function cancelReport(actor: Actor | null, reportId: number, now: Date = new Date()): Promise<ServiceResult<{ reportId: number }>> {
  if (!actor || !can(actor, 'task.self.report', { personId: actor.personId })) return fail(403, 'Anda tidak berhak melapor tugas.');
  const today = todayWib(now);
  const [report] = await db.select().from(taskReports).where(eq(taskReports.id, reportId));
  if (!report || report.reporterId !== actor.personId) return fail(404, 'Laporan tidak ditemukan.');
  if (report.workDate !== today) return fail(409, 'Laporan hanya bisa dibatalkan pada hari yang sama, sampai pukul 23.59.');
  if (report.status !== 'WAITING_AFTER' && report.status !== 'DONE') return fail(409, 'Laporan ini sudah dibatalkan atau gugur.');
  const [reviewed] = await db.select({ id: taskFinalReviews.id }).from(taskFinalReviews).where(eq(taskFinalReviews.reportId, reportId));
  if (reviewed) return fail(409, 'Laporan akhir yang sudah diperiksa tidak bisa dibatalkan.');
  const [row] = await db.update(taskReports).set({ status: 'CANCELLED', cancelledAt: now })
    .where(and(eq(taskReports.id, reportId), inArray(taskReports.status, ['WAITING_AFTER', 'DONE']))).returning({ id: taskReports.id });
  if (!row) return fail(409, 'Laporan ini sudah berubah. Muat ulang halaman.');
  return { ok: true, data: { reportId } };
}

// ---- Mesin terjadwal ----

/**
 * 00.05 WIB (spec F4-1 §4, TG3): rangkaian yang belum punya foto sesudah sampai 23.59 menjadi Gugur; pelapor diberi tahu.
 * Aman diulang: hanya menyentuh WAITING_AFTER bertanggal sebelum hari ini.
 */
export async function runTaskChainFall(now: Date = new Date()): Promise<Record<string, unknown>> {
  const today = todayWib(now);
  return db.transaction(async (tx) => {
    const fallen = await tx.update(taskReports).set({ status: 'FALLEN', fallenAt: now })
      .where(and(eq(taskReports.status, 'WAITING_AFTER'), lt(taskReports.workDate, today)))
      .returning({ id: taskReports.id, reporterId: taskReports.reporterId, workDate: taskReports.workDate });
    const accounts = await accountsOfEmployees(fallen.map((row) => row.reporterId));
    for (const row of fallen) {
      const account = accounts.get(row.reporterId);
      if (!account) continue;
      await notify(tx, [account], {
        kind: 'task.chain_fallen', title: 'Laporan tugas gugur',
        body: `Foto sesudah untuk laporan ${row.workDate} tidak dikirim sampai pukul 23.59, jadi rangkaiannya gugur.`,
        link: '/tasks/mine', entity: 'task_report', entityId: row.id,
      }, null);
    }
    return { fallen: fallen.length, racksFallen: await fallRackReports(tx, now) };
  });
}

/** Kegagalan mesin Kinerja diberitahukan ke Pemilik/GM (spec F4-1 §7), lalu tetap dilempar supaya tercatat GAGAL. */
export async function runTaskChainFallGuarded(): Promise<Record<string, unknown>> {
  try {
    return await runTaskChainFall();
  } catch (error) {
    const owners = await ownerAccountIds().catch(() => []);
    await db.transaction((tx) => notify(tx, owners, {
      kind: 'task.job_failed', title: 'Mesin gugur tugas gagal jalan',
      body: `Rangkaian foto tugas kemarin belum digugurkan: ${error instanceof Error ? error.message : String(error)}`.slice(0, 900),
      link: '/tasks',
    }, null)).catch(() => undefined);
    throw error;
  }
}

// ---- Foto ----

/** Foto laporan: pelapor, atau pemegang Kemajuan Tim untuk cabang laporan itu (HR/Pemilik/GM semua). */
export async function canOpenTaskPhoto(actor: Actor | null, fileId: string): Promise<boolean> {
  const rack = await canOpenRackPhoto(actor, fileId);
  if (rack != null) return rack;
  if (!actor) return false;
  const [row] = await db.select({ reporterId: taskReports.reporterId, branchId: taskReports.branchId }).from(taskReportPhotos)
    .innerJoin(taskReports, eq(taskReports.id, taskReportPhotos.reportId)).where(eq(taskReportPhotos.fileId, fileId));
  if (!row) return false;
  return row.reporterId === actor.personId || can(actor, 'task.progress.view', { branchId: row.branchId, personId: row.reporterId }) || canReviewBranch(actor, row.branchId);
}

/** Kartu Beranda: rangkaian menunggu foto sesudah hari ini (spec F4-1 §5). */
export async function waitingAfterAttention(actor: Actor | null, now: Date = new Date()): Promise<number> {
  if (!actor || !hasAction(actor, 'task.self.report')) return 0;
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(taskReports)
    .where(and(eq(taskReports.reporterId, actor.personId), eq(taskReports.status, 'WAITING_AFTER'), eq(taskReports.workDate, todayWib(now))));
  return (row?.n ?? 0) + await rackWaitingAfterCount(actor.personId, todayWib(now));
}


// ---- Pengingat tugas rutin (spec F4-1 §7): kartu antrean yang dihitung saat Beranda dibuka ----

/**
 * Tugas rutin yang belum dilapor dan sudah waktunya diingatkan: harian mulai 2 jam sebelum jam pulang shift hari
 * itu; mingguan/per periode di hari terakhir jatahnya (dan sehari sebelumnya). Tim: hanya yang boleh melapor.
 */
export async function routineReminders(actor: Actor | null, now: Date = new Date()): Promise<{ title: string; daily: boolean }[]> {
  if (!actor || !hasAction(actor, 'task.self.report')) return [];
  const me = actor.personId;
  const today = todayWib(now);
  const contexts = await myTodayTasks(me, today);
  const racks = await rackReminders(actor, now);
  if (!contexts.length) return racks;
  const status = (await taskDayStatuses([me], today, today, now)).get(`${me}|${today}`) ?? null;
  if (dayCounts(status as DayStatus | null) === 'NO') return racks;
  const nowMinutes = wibMinutes(now);
  const shift = contexts.some((c) => c.task.kind === 'DAILY') ? (await plannedShiftHours([me], today)).get(me) ?? null : null;
  const out: { title: string; daily: boolean }[] = [];
  for (const { task, branchId } of contexts) {
    const daily = task.kind === 'DAILY';
    if (daily && !dailyReminderDue(nowMinutes, shift)) continue;
    if (!daily && !slotEndingSoon(today, task.kind === 'WEEKLY' ? addDays(mondayOf(today), 6) : periodOf(today).end)) continue;
    const rows = await db.select({ status: taskReports.status, team: taskReports.team, branchId: taskReports.branchId, reporterId: taskReports.reporterId })
      .from(taskReports).where(and(eq(taskReports.taskId, task.id), gte(taskReports.workDate, slotKeyOf(task.kind, today)), lte(taskReports.workDate, today)));
    const mine = rows.filter((r) => (task.mode === 'TEAM' ? r.team && r.branchId === branchId : !r.team && r.reporterId === me));
    if (mine.some((r) => r.status === 'DONE' || r.status === 'WAITING_AFTER')) continue;
    if (task.mode === 'TEAM' && !(await teamRule(task, branchId, me, today, now)).ok) continue;
    out.push({ title: currentVersion(task, today).name, daily });
  }
  return [...out, ...racks];
}
