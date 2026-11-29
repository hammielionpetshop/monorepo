import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { rackReportPhotos, rackReports, racks } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { can, hasAction, type Actor, type ServiceResult } from '@/modules/access';
import { plannedShiftHours, taskDayStatuses } from '@/modules/attendance';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { settingOn } from '@/modules/settings';
import {
  NOTE_MAX, REPORT_STATUS_LABELS, addDays, afterAllowedAt, dayCounts, mondayOf, periodOf, photoAgeProblem, photoCountProblem, readRangeFor,
  type DayStatus, type IsoDate, type ReportStatus,
} from '../rules/tasks';
import { perWeekReminderDue, rackSlotKey, scheduleLabel, summarizeRack, type RackSchedule, type RackSummary } from '../rules/rack';
import { dailyReminderDue, wibMinutes } from '../rules/once';
import { accountsOfEmployees, employeeNames, fail } from './common';
import { taskPhotoUrl, type ReportItem } from './office';
import { rackDayRows, rackQuota } from './rack-quota';
import { attachGuard, canReviewBranch, flagReport } from './guard';
import { cleanNote, savePhotos, type PhotoUpload } from './report-shared';

// Rak saya + Lapor Rak (spec F4-2 §4, KIN-83). Penjaga foto sama dengan Lapor Tugas; hanya penanggung jawab, hari ini.

type RackReportRow = typeof rackReports.$inferSelect;

export type MyRackCard = {
  rackId: number; name: string; schedule: RackSchedule; scheduleLabel: string;
  canReport: boolean; blocked: string | null; note: string | null;
  waiting: { reportId: number; beforeAt: string; afterAllowedAt: string; beforeCount: number } | null;
  todayReports: ReportItem[];
  /** "N kali seminggu": jatah & dirapikan minggu ini. */
  week: { quota: number; done: number } | null;
  period: RackSummary;
};

export async function rackReportItems(rows: RackReportRow[]): Promise<ReportItem[]> {
  if (!rows.length) return [];
  const [photos, names] = await Promise.all([
    db.select().from(rackReportPhotos).where(inArray(rackReportPhotos.reportId, rows.map((r) => r.id))).orderBy(desc(rackReportPhotos.stage), asc(rackReportPhotos.seq)),
    employeeNames(rows.map((r) => r.reporterId)),
  ]);
  const stageLabel: Record<string, string> = { BEFORE: 'Sebelum', AFTER: 'Sesudah' };
  return rows.map((row) => ({
    id: row.id, workDate: row.workDate, statusCode: row.status as ReportStatus, status: REPORT_STATUS_LABELS[row.status as ReportStatus],
    reporter: names.get(row.reporterId) ?? '-', team: false, doneAt: row.doneAt?.toISOString() ?? null, beforeAt: row.beforeAt.toISOString(),
    note: row.note,
    photos: photos.filter((p) => p.reportId === row.id).map((p) => ({ stage: stageLabel[p.stage] ?? p.stage, url: taskPhotoUrl(p.fileId) })),
    location: row.latitude != null ? `${row.latitude.toFixed(5)}, ${row.longitude!.toFixed(5)}${row.accuracyM != null ? ` (±${Math.round(row.accuracyM)} m)` : ''}` : null,
    stage: null, stageCode: null, review: null,
  }));
}

/** Rak yang dipegang orang ini hari ini dan ia ditempatkan di cabang rak itu. */
async function myTodayRacks(employeeId: number, today: IsoDate) {
  const rows = (await rackDayRows(today, today, { employeeIds: [employeeId] })).filter((row) => row.picPlaced);
  if (!rows.length) return [];
  const names = await db.select({ id: racks.id, name: racks.name }).from(racks).where(inArray(racks.id, rows.map((r) => r.rackId)));
  const nameOf = new Map(names.map((r) => [r.id, r.name]));
  return rows.map((row) => ({ ...row, name: nameOf.get(row.rackId) ?? '-' }));
}

export async function myRackCards(actor: Actor | null, now: Date = new Date()): Promise<MyRackCard[]> {
  if (!actor || !hasAction(actor, 'task.self.report')) return [];
  const me = actor.personId;
  const today = todayWib(now);
  const held = await myTodayRacks(me, today);
  if (!held.length) return [];
  const period = periodOf(today);
  const range = readRangeFor(null, period.start);
  const rackIds = held.map((r) => r.rackId);
  const [quota, todayRows, gap] = await Promise.all([
    rackQuota(range.from, range.to, today, { rackIds, employeeIds: [me] }, now),
    db.select().from(rackReports).where(and(inArray(rackReports.rackId, rackIds), eq(rackReports.workDate, today), eq(rackReports.reporterId, me))).orderBy(asc(rackReports.id)),
    settingOn<number>('tasks.photo_gap_minutes', today),
  ]);
  const cards: MyRackCard[] = [];
  for (const rack of held) {
    const slots = quota.find((q) => q.rackId === rack.rackId)?.slots ?? [];
    const slot = slots.find((s) => s.key === rackSlotKey(rack.schedule, today));
    const mine = todayRows.filter((r) => r.rackId === rack.rackId);
    const waitingRow = mine.find((r) => r.status === 'WAITING_AFTER');
    const doneToday = mine.some((r) => r.status === 'DONE');
    const beforeCount = waitingRow
      ? (await db.select({ n: sql<number>`count(*)::int` }).from(rackReportPhotos).where(and(eq(rackReportPhotos.reportId, waitingRow.id), eq(rackReportPhotos.stage, 'BEFORE'))))[0].n
      : 0;
    let blocked: string | null = null;
    if (!slot) blocked = 'Hari ini bukan hari kerja Anda.';
    else if (doneToday) blocked = 'Sudah dirapikan hari ini.';
    const week = rack.schedule === 'PER_WEEK' && slot ? { quota: slot.quota, done: slot.done } : null;
    cards.push({
      rackId: rack.rackId, name: rack.name, schedule: rack.schedule, scheduleLabel: scheduleLabel(rack.schedule, rack.perWeek),
      canReport: !blocked && !waitingRow, blocked: waitingRow ? null : blocked,
      note: week && week.done >= week.quota && !doneToday ? `Jatah minggu ini sudah terpenuhi (${week.done} dari ${week.quota}). Laporan tambahan tetap tercatat, tidak menambah hitungan.` : null,
      waiting: waitingRow ? {
        reportId: waitingRow.id, beforeAt: waitingRow.beforeAt.toISOString(), afterAllowedAt: afterAllowedAt(waitingRow.beforeAt, gap).toISOString(), beforeCount,
      } : null,
      todayReports: await rackReportItems(mine),
      week,
      period: summarizeRack(slots, period.start),
    });
  }
  return cards.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export type RackReportInput = {
  rackId: number; step: 'BEFORE' | 'AFTER'; reportId: number | null; note: string | null;
  photos: PhotoUpload[]; location: { latitude: number; longitude: number; accuracy: number | null } | null;
};

/** Lapor Rak (KIN-L30): foto sebelum → jarak minimal → foto sesudah. Hanya penanggung jawab rak itu, hari ini. */
export async function submitRackReport(actor: Actor | null, input: RackReportInput, now: Date = new Date()): Promise<ServiceResult<{ reportId: number; done: boolean }>> {
  if (!actor || !can(actor, 'task.self.report', { personId: actor.personId })) return fail(403, 'Anda tidak berhak melapor.');
  const me = actor.personId;
  const today = todayWib(now);
  const note = cleanNote(input.note);
  if (note === false) return fail(400, `Catatan paling panjang ${NOTE_MAX} huruf.`);
  const [maxAge, gap] = await Promise.all([settingOn<number>('tasks.photo_max_age_minutes', today), settingOn<number>('tasks.photo_gap_minutes', today)]);
  const stamps = input.photos.map((p) => ({ takenAt: p.takenAt, receivedAt: now }));

  if (input.step === 'AFTER') {
    if (!input.reportId) return fail(400, 'Laporan tidak ditemukan.');
    const [report] = await db.select().from(rackReports).where(eq(rackReports.id, input.reportId));
    if (!report || report.reporterId !== me) return fail(404, 'Laporan tidak ditemukan.');
    if (report.status !== 'WAITING_AFTER') return fail(409, 'Laporan ini sudah tidak menunggu foto sesudah.');
    if (report.workDate !== today) return fail(409, 'Rangkaian ini sudah gugur pukul 23.59. Mulai laporan baru hari ini.');
    if (now < afterAllowedAt(report.beforeAt, gap)) return fail(409, `Foto sesudah baru bisa dikirim ${gap} menit sesudah foto sebelum.`);
    const [{ n: beforeCount }] = await db.select({ n: sql<number>`count(*)::int` }).from(rackReportPhotos)
      .where(and(eq(rackReportPhotos.reportId, report.id), eq(rackReportPhotos.stage, 'BEFORE')));
    const problem = photoCountProblem(input.photos.length, beforeCount) ?? photoAgeProblem(stamps, maxAge);
    if (problem) return fail(400, problem);
    const saved = await savePhotos(actor, input.photos);
    if (!saved.ok) return saved;
    return db.transaction(async (tx) => {
      const [row] = await tx.update(rackReports).set({
        status: 'DONE', doneAt: now, note,
        latitude: input.location?.latitude ?? null, longitude: input.location?.longitude ?? null, accuracyM: input.location?.accuracy ?? null,
      }).where(and(eq(rackReports.id, report.id), eq(rackReports.status, 'WAITING_AFTER'))).returning({ id: rackReports.id });
      if (!row) return fail(409, 'Laporan ini sudah berubah. Muat ulang halaman.');
      await tx.insert(rackReportPhotos).values(saved.data.ids.map((fileId, seq) => ({
        reportId: report.id, stage: 'AFTER', seq, fileId, takenAt: input.photos[seq].takenAt, receivedAt: now, dhash: input.photos[seq].dhash ?? null,
      })));
      await flagReport(tx, 'RACK', report.id, now);
      return { ok: true, data: { reportId: report.id, done: true } };
    });
  }

  const rack = (await myTodayRacks(me, today)).find((r) => r.rackId === input.rackId);
  if (!rack) return fail(403, 'Anda bukan penanggung jawab rak ini hari ini.');
  const status = (await taskDayStatuses([me], today, today, now)).get(`${me}|${today}`) ?? null;
  if (dayCounts(status as DayStatus | null) === 'NO') return fail(409, 'Hari ini bukan hari kerja Anda.');
  const todayRows = await db.select({ status: rackReports.status }).from(rackReports)
    .where(and(eq(rackReports.rackId, rack.rackId), eq(rackReports.reporterId, me), eq(rackReports.workDate, today)));
  if (todayRows.some((r) => r.status === 'DONE')) return fail(409, 'Rak ini sudah dirapikan hari ini.');
  if (todayRows.some((r) => r.status === 'WAITING_AFTER')) return fail(409, 'Masih ada laporan yang menunggu foto sesudah.');
  const problem = photoCountProblem(input.photos.length, null) ?? photoAgeProblem(stamps, maxAge);
  if (problem) return fail(400, problem);
  const saved = await savePhotos(actor, input.photos);
  if (!saved.ok) return saved;
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.insert(rackReports).values({
        rackId: rack.rackId, rackVersion: rack.version, branchId: rack.branchId, workDate: today, reporterId: me, status: 'WAITING_AFTER', beforeAt: now,
      }).returning({ id: rackReports.id });
      await tx.insert(rackReportPhotos).values(saved.data.ids.map((fileId, seq) => ({
        reportId: row.id, stage: 'BEFORE', seq, fileId, takenAt: input.photos[seq].takenAt, receivedAt: now, dhash: input.photos[seq].dhash ?? null,
      })));
      return { ok: true as const, data: { reportId: row.id, done: false } };
    });
  } catch (error) {
    if (String((error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code) === '23505') {
      return fail(409, 'Masih ada laporan yang menunggu foto sesudah. Muat ulang halaman.');
    }
    throw error;
  }
}

/** Batalkan laporan rak sendiri sampai 23.59 hari itu (KIN-36, 77); foto tetap tersimpan, boleh lapor ulang. */
export async function cancelRackReport(actor: Actor | null, reportId: number, now: Date = new Date()): Promise<ServiceResult<{ reportId: number }>> {
  if (!actor || !can(actor, 'task.self.report', { personId: actor.personId })) return fail(403, 'Anda tidak berhak melapor.');
  const [report] = await db.select().from(rackReports).where(eq(rackReports.id, reportId));
  if (!report || report.reporterId !== actor.personId) return fail(404, 'Laporan tidak ditemukan.');
  if (report.workDate !== todayWib(now)) return fail(409, 'Laporan hanya bisa dibatalkan pada hari yang sama, sampai pukul 23.59.');
  const [row] = await db.update(rackReports).set({ status: 'CANCELLED', cancelledAt: now })
    .where(and(eq(rackReports.id, reportId), inArray(rackReports.status, ['WAITING_AFTER', 'DONE']))).returning({ id: rackReports.id });
  if (!row) return fail(409, 'Laporan ini sudah dibatalkan atau gugur.');
  return { ok: true, data: { reportId } };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Bagian rak dari mesin `task-chain-fall` (00.06 WIB): rangkaian rak kemarin tanpa foto sesudah → Gugur + kabar. */
export async function fallRackReports(tx: Tx, now: Date): Promise<number> {
  const fallen = await tx.update(rackReports).set({ status: 'FALLEN', fallenAt: now })
    .where(and(eq(rackReports.status, 'WAITING_AFTER'), lt(rackReports.workDate, todayWib(now))))
    .returning({ id: rackReports.id, reporterId: rackReports.reporterId, workDate: rackReports.workDate });
  const accounts = await accountsOfEmployees(fallen.map((row) => row.reporterId));
  for (const row of fallen) {
    const account = accounts.get(row.reporterId);
    if (!account) continue;
    await notify(tx, [account], {
      kind: 'task.chain_fallen', title: 'Laporan rak gugur',
      body: `Foto sesudah untuk laporan rak ${row.workDate} tidak dikirim sampai pukul 23.59, jadi rangkaiannya gugur.`,
      link: '/tasks/mine', entity: 'rack_report', entityId: row.id,
    }, null);
  }
  return fallen.length;
}

export async function rackWaitingAfterCount(employeeId: number, today: IsoDate): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(rackReports)
    .where(and(eq(rackReports.reporterId, employeeId), eq(rackReports.status, 'WAITING_AFTER'), eq(rackReports.workDate, today)));
  return row?.n ?? 0;
}

/**
 * Pengingat rak (spec F4-2 §4): "tiap hari kerja" belum dirapikan → 2 jam sebelum jam pulang; "N kali seminggu" → bila
 * sisa hari kerja minggu ini tidak lebih dari sisa jatah.
 */
export async function rackReminders(actor: Actor | null, now: Date = new Date()): Promise<{ title: string; daily: boolean }[]> {
  if (!actor || !hasAction(actor, 'task.self.report')) return [];
  const cards = (await myRackCards(actor, now)).filter((card) => card.canReport);
  if (!cards.length) return [];
  const me = actor.personId;
  const today = todayWib(now);
  const out: { title: string; daily: boolean }[] = [];
  if (cards.some((c) => c.schedule === 'EVERY_WORKDAY')) {
    const shift = (await plannedShiftHours([me], today)).get(me) ?? null;
    if (dailyReminderDue(wibMinutes(now), shift)) {
      for (const card of cards.filter((c) => c.schedule === 'EVERY_WORKDAY')) out.push({ title: `Rak ${card.name}`, daily: true });
    }
  }
  const weekly = cards.filter((c) => c.week && c.week.done < c.week.quota);
  if (weekly.length) {
    // Hari ini dihitung (bisa melapor); hari sesudahnya dihitung bila ia punya shift terjadwal.
    let remaining = 1;
    for (let day = addDays(today, 1); day <= addDays(mondayOf(today), 6); day = addDays(day, 1)) {
      if ((await plannedShiftHours([me], day)).has(me)) remaining += 1;
    }
    for (const card of weekly) {
      if (perWeekReminderDue({ quota: card.week!.quota, done: card.week!.done, remainingWorkDays: remaining })) out.push({ title: `Rak ${card.name}`, daily: false });
    }
  }
  return out;
}

/** Foto laporan rak: pelapor, atau pemegang Kerapian Display untuk cabang rak itu (HR/Pemilik/GM semua). */
export async function canOpenRackPhoto(actor: Actor | null, fileId: string): Promise<boolean | null> {
  const [row] = await db.select({ reporterId: rackReports.reporterId, branchId: rackReports.branchId }).from(rackReportPhotos)
    .innerJoin(rackReports, eq(rackReports.id, rackReportPhotos.reportId)).where(eq(rackReportPhotos.fileId, fileId));
  if (!row) return null;
  if (!actor) return false;
  return row.reporterId === actor.personId || can(actor, 'rack.view', { branchId: row.branchId, personId: row.reporterId }) || canReviewBranch(actor, row.branchId);
}

/** Riwayat laporan rak saya dalam rentang (Tugas Saya › Riwayat). */
export async function myRackHistory(actor: Actor, from: IsoDate, to: IsoDate): Promise<(ReportItem & { title: string })[]> {
  const employeeId = actor.personId;
  const rows = await db.select().from(rackReports)
    .where(and(eq(rackReports.reporterId, employeeId), sql`${rackReports.workDate} between ${from} and ${to}`))
    .orderBy(desc(rackReports.workDate), desc(rackReports.id)).limit(100);
  if (!rows.length) return [];
  const names = await db.select({ id: racks.id, name: racks.name }).from(racks).where(inArray(racks.id, [...new Set(rows.map((r) => r.rackId))]));
  const nameOf = new Map(names.map((r) => [r.id, r.name]));
  const items = await attachGuard(actor, 'RACK', await rackReportItems(rows), rows);
  return items.map((item, n) => ({ ...item, title: `Rak ${nameOf.get(rows[n].rackId) ?? '-'}` }));
}
