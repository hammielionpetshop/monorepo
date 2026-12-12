/**
 * Kunci absen 7 hari tidak masuk (keputusan owner 12 Des 2026, spec 2026-12-12-hris-kunci-absen-7-hari-design).
 *
 * - Kunci lahir bersama tanda tidak masuk berturut-turut di job harian (clarification.ts langkah 5); tanda lama tidak mengunci.
 * - Selama terkunci: tidak bisa absen Masuk (juga Pulang tanpa Masuk) dan tidak bisa mengajukan tidak masuk.
 *   Hari yang sudah Masuk tetap bisa Pulang.
 * - Dibuka Pemilik/GM dari Data Karyawan, catatan wajib. Surat dokter menyusul tidak membuka kunci.
 */
import { and, desc, eq, notExists, sql } from 'drizzle-orm';
import { absenceStreakFlags, attendanceLockOpenings, attendanceLocks } from '@petshop/hris-db/schema/attendance';
import { db } from '@/lib/db';
import type { Actor } from '@/modules/access';
import { checkReason, settingOn } from '@/modules/settings';
import { wibDate } from '../rules/attendance';
import { draftStreakDays, streakHits } from '../rules/clarification';
import { addDays, type IsoDate } from '../rules/schedule';
import { longDate, shortDate } from './absence';
import { alphaMarks } from './clarification';
import { activeAbsenceDays, type Executor } from './read';
import { loadDayInfos } from './review';

export type ActiveLock = { id: number; startDate: IsoDate; days: number; createdAt: Date };

/** Kunci yang masih berlaku (belum dibuka) untuk satu orang; terbaru bila ada lebih dari satu. */
export async function activeLock(employeeId: number, executor: Executor = db): Promise<ActiveLock | null> {
  const [row] = await executor.select({
    id: attendanceLocks.id, startDate: attendanceLocks.startDate, createdAt: attendanceLocks.createdAt,
    days: sql<number>`coalesce(array_length(${absenceStreakFlags.causes}, 1), 0)`,
  }).from(attendanceLocks)
    .innerJoin(absenceStreakFlags, eq(absenceStreakFlags.id, attendanceLocks.flagId))
    .where(and(
      eq(attendanceLocks.employeeId, employeeId),
      notExists(executor.select({ one: sql`1` }).from(attendanceLockOpenings).where(eq(attendanceLockOpenings.lockId, attendanceLocks.id))),
    ))
    .orderBy(desc(attendanceLocks.id)).limit(1);
  return row ? { ...row, days: Number(row.days) } : null;
}

/** Tulisan kunci di layar HRIS (kata-kata owner 12 Des 2026). */
export function lockText(lock: ActiveLock): string {
  return `Absen Anda dikunci sementara. Anda tercatat tidak masuk kerja ${lock.days} hari kerja berturut-turut (sejak ${longDate(lock.startDate)}). `
    + 'Untuk sementara Anda belum bisa bekerja. Silakan hubungi Pemilik untuk memperjelas status kepegawaian Anda. '
    + 'Setelah dibuka oleh Pemilik, Anda bisa absen lagi seperti biasa.';
}

/** Untuk pintu absen: tulisan kunci bila terkunci dan hari ini belum Masuk. Sesudah Masuk (mis. Pulang) tidak dikunci. */
export async function attendanceLockProblem(employeeId: number, hasDay: boolean): Promise<string | null> {
  if (hasDay) return null;
  const lock = await activeLock(employeeId);
  return lock ? lockText(lock) : null;
}

/** Tulisan bila pengajuan diisikan untuk orang yang terkunci. */
export function lockedOnBehalfText(name: string): string {
  return `Absen ${name} sedang dikunci karena tidak masuk 7 hari kerja berturut-turut. Pengajuan baru bisa dibuat sesudah Pemilik atau GM membuka kunci di Data Karyawan.`;
}

/**
 * Hari kerja ke-n tidak masuk (n = `attendance.absence_streak_days`): pengajuan izin/sakit yang mencakup hari itu ditolak.
 * Hari lampau dihitung sama dengan job tanda (hadir/cuti/sakit surat/duka memutus; alpha, izin, sakit tanpa surat menghitung);
 * pengajuan yang masih menunggu ikut dihitung; hari ini dan sesudahnya yang belum ada isinya dianggap hadir.
 */
export async function seventhDayProblem(
  employeeId: number, draftWorkdays: IsoDate[], isOff: (date: IsoDate) => boolean, today: IsoDate, executor: Executor = db, now: Date = new Date(),
): Promise<string | null> {
  if (!draftWorkdays.length) return null;
  const sorted = [...draftWorkdays].sort();
  const threshold = Number(await settingOn('attendance.absence_streak_days', today, {}, executor));
  const from = addDays(sorted[0], -threshold * 3);
  const to = sorted[sorted.length - 1];
  const pastEnd = addDays(today, -1);
  const [infos, absences, alphas] = await Promise.all([
    loadDayInfos([employeeId], from, to, executor, now),
    activeAbsenceDays([employeeId], from, to, executor),
    from <= pastEnd ? alphaMarks([employeeId], from, pastEnd, executor) : Promise.resolve(new Map()),
  ]);
  const draft = new Set(sorted);
  const days = draftStreakDays({
    from, to, today, draft, isOff,
    present: new Set([...infos].filter(([, info]) => info.effective.state.inAt).map(([key]) => key.split('|')[1])),
    absences: new Map(absences.map((row) => [row.workDate, row.countKind])),
    alphas: new Set([...alphas.keys()].map((key) => key.split('|')[1])),
  });
  const hit = streakHits(days, threshold).find((row) => draft.has(row.flaggedDate));
  if (!hit) return null;
  return `${shortDate(hit.flaggedDate)} adalah hari kerja ke-${threshold} tidak masuk berturut-turut (sejak ${shortDate(hit.startDate)}). `
    + 'Izin dan sakit untuk hari itu tidak bisa diajukan. Bila tetap tidak masuk, absen dikunci sementara sampai dibuka Pemilik. '
    + 'Kalau datang dan absen Masuk, hitungan tidak masuk berhenti.';
}

/** Kunci yang lahir bersama tanda baru (dipanggil job harian di transaksi yang sama). */
export async function createLock(tx: Executor, input: { employeeId: number; flagId: number; startDate: IsoDate }) {
  await tx.insert(attendanceLocks).values(input).onConflictDoNothing();
}

/** Keadaan kunci untuk halaman Data Karyawan. */
export async function lockView(actor: Actor | null, employeeId: number) {
  const lock = await activeLock(employeeId);
  if (!lock) return null;
  return {
    id: lock.id, startDate: lock.startDate, startText: longDate(lock.startDate), days: lock.days,
    lockedOnText: longDate(wibDate(lock.createdAt)), canOpen: mayOpen(actor, employeeId),
  };
}

/** Pemilik & GM = jabatan full_access (owner 12 Des 2026); tidak untuk kunci diri sendiri. */
function mayOpen(actor: Actor | null, employeeId: number): actor is Actor {
  return Boolean(actor && actor.positionId != null && actor.fullAccess && actor.personId !== employeeId);
}

/** Buka kunci: Pemilik & GM saja, catatan wajib. */
export async function openLock(actor: Actor | null, input: { employeeId: number; lockId: number; note: unknown })
  : Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!mayOpen(actor, input.employeeId)) {
    return { ok: false, status: 403, error: 'Hanya Pemilik atau GM yang bisa membuka kunci absen.' };
  }
  const note = await checkReason(input.note, 'Catatan buka kunci');
  if (!note.ok) return { ok: false, status: 400, error: note.error };
  const lock = await activeLock(input.employeeId);
  if (!lock || lock.id !== input.lockId) return { ok: false, status: 409, error: 'Kunci ini sudah dibuka. Muat ulang halaman.' };
  const inserted = await db.insert(attendanceLockOpenings).values({ lockId: lock.id, note: note.reason, byAccountId: actor.accountId })
    .onConflictDoNothing().returning({ id: attendanceLockOpenings.id });
  if (!inserted.length) return { ok: false, status: 409, error: 'Kunci ini sudah dibuka. Muat ulang halaman.' };
  return { ok: true };
}
