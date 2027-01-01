import { and, desc, eq, inArray, isNull, lte, gte, or, sql } from 'drizzle-orm';
import { attendanceLockProblem } from './attendance-lock';
import {
  attendanceAttempts, attendanceDays, attendancePhotoPurges, attendancePhotoViews, attendanceRecords, branchAssists, branchClosures, branchQrCodes,
  dayOffPicks, dayOffWorkRequests, replacementDaysOff,
} from '@petshop/hris-db/schema/attendance';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult, type Tx } from '@/modules/access';
import { activeHrisAccounts } from '@/modules/accounts';
import { removeStoredBytes, saveUpload } from '@/modules/files';
import { selfTripAtClockOut, selfTripReminderAtClockIn } from '@/modules/logistics';
import { notify } from '@/modules/notifications';
import { checkReason, settingOn } from '@/modules/settings';
import {
  KIND_LABELS, breakOverMinutes, distanceMeters, earliestIn, earliestOut, earlyLeaveMinutes, guardDecision, lateMinutes, locationFresh,
  matchAssistShift, screenState, validPoint, wibClock, wibDate, wibInstant, withinOutCutoff, type AttendanceKind, type DayHours,
} from '../rules/attendance';
import { earlyLeaveShortfall } from '../rules/clarification';
import { addDays, mondayOf, versionOn, type AttendanceMode, type IsoDate } from '../rules/schedule';
import { absenceToday } from './absence';
import { earlyLeaveNeedsReason, unansweredAbsences } from './clarification';
import { buildBranchWeek, effectiveDayOff, loadShifts, rosterOn, type Executor, type RosterPerson } from './read';

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });
const FORBIDDEN = 'Anda tidak berhak melakukan tindakan ini.';
const QR_DEAD = 'QR ini sudah tidak berlaku, minta yang baru ke kepala cabang.';
const QR_UNKNOWN = 'QR tidak dikenal. Pindai QR yang ditempel di cabang.';
const NO_LOCATION = 'Nyalakan lokasi lalu coba lagi. Handphone bermasalah? Hubungi HR.';
const NO_POINT = 'Absen di cabang ini belum bisa dipakai. Hubungi HR.';

type Point = { latitude?: number | null; longitude?: number | null; accuracy?: number | null };
type AttemptResult = (typeof attendanceAttempts.$inferInsert)['result'];
type Day = typeof attendanceDays.$inferSelect;

type Hours = DayHours & { id: number };

const yes = (value: unknown) => value === 'YES';

function clockOf(value: string | null) {
  return value ? value.slice(0, 5) : null;
}

/** Orang yang absen QR pada satu tanggal; selain itu menu dan layanan menolak (KEH-10, 96, KAR-67). */
async function qrPerson(actor: Actor, on: IsoDate, executor: Executor = db): Promise<RosterPerson | null> {
  if (!can(actor, 'attendance.self.check', { personId: actor.personId })) return null;
  const me = (await rosterOn(on, executor)).find((person) => person.employeeId === actor.personId);
  return me?.mode === 'QR' ? me : null;
}

/** Untuk menu: tombol Absen hanya bagi jabatan yang absen QR. Jabatan berhak penuh (tanpa baris hak) ikut lewat `hasAction`. */
export async function tracksAttendance(actor: Actor, on: IsoDate): Promise<boolean> {
  if (actor.positionId == null || !hasAction(actor, 'attendance.self.check')) return false;
  return (await settingOn<AttendanceMode>('position.attendance_mode', on, { positionId: actor.positionId })) === 'QR';
}

async function latestDays(employeeId: number, executor: Executor = db): Promise<Day[]> {
  return executor.select().from(attendanceDays).where(eq(attendanceDays.employeeId, employeeId)).orderBy(desc(attendanceDays.workDate)).limit(2);
}

async function dayTimes(dayId: number, executor: Executor = db) {
  const rows = await executor.select().from(attendanceRecords).where(eq(attendanceRecords.dayId, dayId));
  return Object.fromEntries(rows.map((row) => [row.kind, row])) as Partial<Record<AttendanceKind, typeof rows[number]>>;
}

/**
 * Hari kerja aktif pada `now`: hari kemarin yang belum pulang tetap aktif sampai batas absen pulang (KEH-18);
 * selain itu hari ini, ada atau belum ada catatannya.
 */
async function activeWorkDay(employeeId: number, now: Date, executor: Executor = db): Promise<{ workDate: IsoDate; day: Day | null }> {
  const today = wibDate(now);
  const days = await latestDays(employeeId, executor);
  const todayRow = days.find((day) => day.workDate === today);
  const previous = days.find((day) => day.workDate === addDays(today, -1));
  if (previous && !todayRow) {
    const cutoff = await settingOn<number>('attendance.out_cutoff_hour', previous.workDate, {}, executor);
    if (withinOutCutoff(previous.workDate, now, cutoff) && !(await dayTimes(previous.id, executor)).OUT) {
      return { workDate: previous.workDate, day: previous };
    }
  }
  return { workDate: today, day: todayRow ?? null };
}

async function branchClosedOn(branchId: number, on: IsoDate, executor: Executor = db): Promise<boolean> {
  const rows = await executor.select({ id: branchClosures.id }).from(branchClosures).where(and(
    isNull(branchClosures.cancelledAt), lte(branchClosures.startDate, on), gte(branchClosures.endDate, on),
    or(isNull(branchClosures.branchId), eq(branchClosures.branchId, branchId)),
  )).limit(1);
  return rows.length > 0;
}

/**
 * Libur terjadwal hari itu dan permintaan masuk yang berlaku (KEH-113, 137). Tombol Masuk tertutup di hari libur
 * kecuali diminta masuk; permintaan Diminta atau Siap masuk sama-sama membuka.
 */
async function dayOffGate(employeeId: number, on: IsoDate, executor: Executor = db) {
  const [pick] = await executor.select({ id: dayOffPicks.id }).from(dayOffPicks)
    .where(and(eq(dayOffPicks.employeeId, employeeId), eq(dayOffPicks.offDate, on), eq(dayOffPicks.status, 'ACTIVE'), effectiveDayOff)).limit(1);
  if (!pick) return { dayOff: false, requestId: null as number | null };
  const [request] = await executor.select({ id: dayOffWorkRequests.id }).from(dayOffWorkRequests).where(and(
    eq(dayOffWorkRequests.employeeId, employeeId), eq(dayOffWorkRequests.workDate, on), inArray(dayOffWorkRequests.status, ['REQUESTED', 'READY']),
  )).limit(1);
  return { dayOff: true, requestId: request?.id ?? null };
}

/**
 * Masuk di hari libur sendiri tanpa diminta atasan (owner 12 Des 2026): boleh asal karyawan menyatakan tetap masuk
 * (`dayOffWork`) dan memberi alasan saat foto. Libur hari itu hangus; Kompensasi libur dihitung slip (DAY_OFF_WORK_TAG).
 */
const selfDayOff = (gate: { dayOff: boolean; requestId: number | null }) => gate.dayOff && gate.requestId == null;

const DAY_OFF_TEXT = 'Hari ini jadwal libur Anda.';
/** Kata peringatan pilihan owner (2 Des 2026) untuk lupa absen dan istirahat lewat batas. */
const TEGURAN = 'Anda berpotensi terkena teguran.';
const NO_IN_TEXT = 'Anda belum absen masuk hari ini.';
/** Pulang tanpa Masuk (owner 4 Des 2026) dicatat di cabang asal; perbantuan wajib absen Masuk. */
const noInHome = (home: string) => `Pulang tanpa absen Masuk dicatat di cabang Anda (${home}).`;

async function branchPoint(branchId: number, executor: Executor = db): Promise<{ latitude: number; longitude: number } | null> {
  const rows = await executor.execute<{ latitude: number | null; longitude: number | null }>(
    sql`select latitude, longitude from hris.branches where id = ${branchId}`,
  );
  const row = rows[0];
  return row && row.latitude != null && row.longitude != null ? { latitude: Number(row.latitude), longitude: Number(row.longitude) } : null;
}

async function branchName(branchId: number): Promise<string> {
  return (await getOrgLookup()).branches.find((branch) => branch.id === branchId)?.name ?? '-';
}

/** Sakelar per cabang (owner 2 Des 2026): bawaan Tidak, absen cukup GPS + foto. */
async function qrRequired(branchId: number, on: IsoDate, executor: Executor = db): Promise<boolean> {
  return yes(await settingOn<string>('attendance.qr_required', on, { branchId }, executor));
}

/** Cabang aktif yang titiknya dalam radius dari `here`, terdekat dulu. */
async function branchesAround(here: { latitude: number; longitude: number }, on: IsoDate) {
  const org = await getOrgLookup();
  const active = new Set(org.branches.filter((branch) => branch.active).map((branch) => branch.id));
  const rows = await db.execute<{ id: number; latitude: number | null; longitude: number | null }>(
    sql`select id, latitude, longitude from hris.branches where latitude is not null and longitude is not null`,
  );
  const found: { branchId: number; distanceM: number }[] = [];
  for (const row of rows) {
    const id = Number(row.id);
    if (!active.has(id)) continue;
    const distanceM = distanceMeters(here, { latitude: Number(row.latitude), longitude: Number(row.longitude) });
    if (distanceM <= Number(await settingOn('attendance.radius_m', on, { branchId: id }))) found.push({ branchId: id, distanceM });
  }
  return found.sort((a, b) => a.distanceM - b.distanceM);
}

function hoursOf(version: { id: number; startTime: string; endTime: string; breakMinutes: number | null; breakStartFrom: string | null; breakStartUntil: string | null } | null | undefined): Hours | null {
  return version ? {
    id: version.id, startTime: version.startTime, endTime: version.endTime, breakMinutes: version.breakMinutes,
    breakStartFrom: version.breakStartFrom, breakStartUntil: version.breakStartUntil,
  } : null;
}

/** Shift orang itu di cabang penempatannya (KEH-07). */
async function ownShift(person: RosterPerson, on: IsoDate, executor: Executor = db) {
  const week = await buildBranchWeek(person.branchId, mondayOf(on), [{ employeeId: person.employeeId, name: person.name }], executor);
  const cell = week.rows[0]?.cells.find((row) => row.date === on);
  if (!cell?.shiftId) return { shiftId: null, shiftName: null, source: 'NONE', hours: null as Hours | null };
  const shift = (await loadShifts([person.branchId], executor)).find((row) => row.id === cell.shiftId);
  return { shiftId: cell.shiftId, shiftName: cell.shiftName, source: cell.source as string, hours: hoursOf(shift && versionOn(shift.versions, on)) };
}

/** Jam shift terjadwal beberapa orang pada satu tanggal (pengingat Tugas, spec F4-1 §7). Orang tanpa shift tidak punya kunci. */
export async function plannedShiftHours(employeeIds: number[], on: IsoDate): Promise<Map<number, { start: string; end: string }>> {
  const out = new Map<number, { start: string; end: string }>();
  const wanted = new Set(employeeIds);
  if (!wanted.size) return out;
  for (const person of (await rosterOn(on)).filter((row) => wanted.has(row.employeeId) && row.mode === 'QR')) {
    const own = await ownShift(person, on);
    if (own.hours) out.set(person.employeeId, { start: own.hours.startTime, end: own.hours.endTime });
  }
  return out;
}

/** Shift aktif cabang tujuan yang punya jam pada tanggal itu. */
async function branchShiftOptions(branchId: number, on: IsoDate, executor: Executor = db) {
  return (await loadShifts([branchId], executor)).filter((shift) => shift.active).map((shift) => ({
    id: shift.id, name: shift.name, hours: hoursOf(versionOn(shift.versions, on)),
  })).filter((shift) => shift.hours);
}

/**
 * Tukar shift (owner 4 Des 2026): di cabang yang punya lebih dari satu shift, orang boleh masuk shift lain dari jadwalnya
 * asal menjelaskan alasannya. Daftar ini = shift aktif lain di cabang asal; kosong bila orang itu tidak punya shift terjadwal.
 */
async function swapShifts(person: RosterPerson, ownShiftId: number | null, on: IsoDate, executor: Executor = db) {
  if (ownShiftId == null) return [];
  return (await branchShiftOptions(person.branchId, on, executor)).filter((shift) => shift.id !== ownShiftId) as { id: number; name: string; hours: Hours }[];
}

const SWAP_HINT = 'Bila hari ini Anda masuk shift lain, pilih shift itu dan jelaskan alasannya.';

async function logAttempt(values: typeof attendanceAttempts.$inferInsert, executor: Executor = db) {
  const [row] = await executor.insert(attendanceAttempts).values(values).returning({ id: attendanceAttempts.id });
  return row.id;
}

async function findQr(code: string) {
  const [row] = await db.select().from(branchQrCodes).where(eq(branchQrCodes.code, code)).limit(1);
  return row ?? null;
}

// ---- Layar Absen (KEH-L06) ----

export async function attendanceScreen(actor: Actor, now: Date = new Date()) {
  const { workDate, day } = await activeWorkDay(actor.personId, now);
  const person = await qrPerson(actor, workDate);
  if (!person) return { tracked: false as const };
  const records = day ? await dayTimes(day.id) : {};
  const times = Object.fromEntries(Object.entries(records).map(([kind, row]) => [kind, row.recordedAt])) as Partial<Record<AttendanceKind, Date>>;
  const branchId = day?.branchId ?? person.branchId;
  let hours: Hours | null;
  let shiftName: string | null;
  let ownShiftId: number | null = null;
  if (day) {
    const shift = day.shiftId ? (await loadShifts([branchId])).find((row) => row.id === day.shiftId) : null;
    shiftName = shift?.name ?? null;
    hours = hoursOf(shift?.versions.find((version) => version.id === day.shiftVersionId));
  } else {
    const own = await ownShift(person, workDate);
    shiftName = own.shiftName;
    hours = own.hours;
    ownShiftId = own.shiftId;
  }
  const [breakRequired, closed, point, earliestInMinutes, minOutMinutes, gate, absenceNote, lockNote] = await Promise.all([
    settingOn<string>('position.break_required', workDate, { positionId: day?.positionId ?? person.positionId }),
    branchClosedOn(branchId, workDate),
    branchPoint(branchId),
    settingOn<number>('attendance.earliest_in_minutes', workDate),
    settingOn<number>('attendance.min_out_minutes', workDate),
    dayOffGate(person.employeeId, workDate),
    absenceToday(person.employeeId, workDate),
    attendanceLockProblem(person.employeeId, Boolean(day)),
  ]);
  let state = screenState({
    now, workDate, times, hours, breakRequired: yes(breakRequired), closed, hasPoint: Boolean(point), earliestInMinutes, minOutMinutes,
    dayOff: gate.dayOff && gate.requestId == null,
  });
  // Tukar shift: pilihan shift muncul sebelum Masuk; jadwal sendiri belum dibuka tidak menutup tombol bila shift lain sudah buka.
  let swap: SwapChoice | null = null;
  if (!day && hours && ownShiftId != null) {
    const others = await swapShifts(person, ownShiftId, workDate);
    if (others.length) {
      const option = (id: number, name: string, h: Hours) => {
        const opens = earliestIn(workDate, h.startTime, earliestInMinutes);
        return { id, name, hours: `${clockOf(h.startTime)}–${clockOf(h.endTime)}`, opensAt: now < opens ? wibClock(opens) : null };
      };
      swap = { scheduledId: ownShiftId, options: [option(ownShiftId, shiftName ?? '-', hours), ...others.map((row) => option(row.id, row.name, row.hours))] };
      if (state.status === 'TOO_EARLY' && swap.options.some((row) => row.id !== ownShiftId && !row.opensAt)) {
        state = { status: 'NOT_IN', buttons: ['IN', 'OUT'], opensAt: null, outLocked: false };
      }
    }
  }
  const breakApplies = yes(breakRequired) && hours?.breakMinutes != null;
  const breakEndsAt = times.BREAK && hours?.breakMinutes != null ? new Date(times.BREAK.getTime() + hours.breakMinutes * 60_000) : null;
  const mustExplain = !day && state.status !== 'DAY_OFF' ? await unansweredAbsences(person.employeeId, now) : [];
  return {
    tracked: true as const,
    mustExplain,
    workDate,
    branchName: await branchName(branchId),
    breakApplies,
    breakWindow: breakApplies && hours?.breakStartFrom && hours.breakStartUntil
      ? { from: clockOf(hours.breakStartFrom)!, until: clockOf(hours.breakStartUntil)! } : null,
    breakEndsAt: breakEndsAt?.toISOString() ?? null,
    breakOverMinutes: day?.breakOverMinutes ?? null,
    missedOutDate: await missedOutBefore(person.employeeId, workDate),
    shiftName,
    hours: hours ? `${clockOf(hours.startTime)}–${clockOf(hours.endTime)}` : null,
    state,
    times: Object.fromEntries(Object.entries(times).map(([kind, at]) => [kind, wibClock(at)])) as Partial<Record<AttendanceKind, string>>,
    breakUntil: times.BREAK && hours?.breakMinutes != null ? wibClock(new Date(times.BREAK.getTime() + hours.breakMinutes * 60_000)) : null,
    aloneNoBreak: day?.aloneNoBreak ?? false,
    requestedToWork: gate.dayOff && gate.requestId != null,
    absenceNote,
    lockNote,
    swap: lockNote ? null : swap,
  };
}

export type SwapChoice = { scheduledId: number; options: { id: number; name: string; hours: string; opensAt: string | null }[] };

/** Hari kerja kemarin yang punya Masuk tetapi belum Pulang, untuk pita peringatan di layar Absen (owner 2 Des 2026). */
async function missedOutBefore(employeeId: number, workDate: IsoDate): Promise<IsoDate | null> {
  const previous = (await latestDays(employeeId)).find((row) => row.workDate === addDays(workDate, -1));
  if (!previous) return null;
  const records = await dayTimes(previous.id);
  return records.IN && !records.OUT ? previous.workDate : null;
}

/** Yang menahan absen sebelum Masuk: kunci 7 hari, lalu hari tidak masuk yang belum dijawab (hanya tombol Masuk). */
async function entryProblem(employeeId: number, kind: AttendanceKind, hasDay: boolean, now: Date): Promise<string | null> {
  const locked = await attendanceLockProblem(employeeId, hasDay);
  if (locked || hasDay || kind !== 'IN') return locked;
  const open = await unansweredAbsences(employeeId, now);
  return open.length ? `Jawab dulu kenapa Anda tidak masuk ${open.map((row) => row.dateLabel).join(', ')}. Buka menu Absen, lalu tekan Jawab.` : null;
}

// ---- Langkah 1: pindai QR ----

export type ScanResult = {
  branchId: number; branchName: string; needsAssist: boolean; matchedShift: string | null; shiftOptions: { id: number; name: string; hours: string }[];
};

/** Memeriksa QR dan aturan yang tidak butuh lokasi. Pertanyaan perbantuan muncul sebelum lokasi dan foto (KEH-109). */
export async function scanQr(actor: Actor, input: { code: string; kind: AttendanceKind; dayOffWork?: boolean }, now: Date = new Date()): Promise<ServiceResult<ScanResult>> {
  if (input.kind === 'BREAK') return fail(400, 'Istirahat tidak memakai QR.');
  const { workDate, day } = await activeWorkDay(actor.personId, now);
  const person = await qrPerson(actor, workDate);
  if (!person) return fail(403, FORBIDDEN);
  const locked = await entryProblem(person.employeeId, input.kind, Boolean(day), now);
  if (locked) return fail(409, locked);
  const base = { employeeId: person.employeeId, kind: input.kind };
  const qr = await findQr(input.code);
  if (!qr) {
    await logAttempt({ ...base, result: 'BAD_QR' });
    return fail(400, QR_UNKNOWN);
  }
  const attempt = { ...base, qrCodeId: qr.id, branchId: qr.branchId };
  if (qr.deadAt) {
    await logAttempt({ ...attempt, result: 'BAD_QR' });
    return fail(400, QR_DEAD);
  }
  const name = await branchName(qr.branchId);

  if (input.kind !== 'IN') {
    if (!day) {
      if (input.kind !== 'OUT') return fail(409, NO_IN_TEXT);
      if (qr.branchId !== person.branchId) {
        await logAttempt({ ...attempt, result: 'WRONG_BRANCH' });
        const home = await branchName(person.branchId);
        return fail(409, `${noInHome(home)} Pindai QR ${home}.`);
      }
      return { ok: true, data: { branchId: qr.branchId, branchName: name, needsAssist: false, matchedShift: null, shiftOptions: [] } };
    }
    if (day.branchId !== qr.branchId) {
      await logAttempt({ ...attempt, result: 'WRONG_BRANCH' });
      const home = await branchName(day.branchId);
      return fail(409, `QR ini milik ${name}, tetapi Anda masuk tadi di ${home}. Pindai QR ${home}.`);
    }
    return { ok: true, data: { branchId: qr.branchId, branchName: name, needsAssist: false, matchedShift: null, shiftOptions: [] } };
  }

  const blocked = await inBlocked(person, qr.branchId, workDate, now, attempt, input.dayOffWork);
  if (blocked) return blocked;
  if (qr.branchId === person.branchId) {
    return { ok: true, data: { branchId: qr.branchId, branchName: name, needsAssist: false, matchedShift: null, shiftOptions: [] } };
  }
  return { ok: true, data: { branchId: qr.branchId, branchName: name, needsAssist: true, ...(await assistShifts(person, qr.branchId, workDate)) } };
}

type AttemptBase = Omit<typeof attendanceAttempts.$inferInsert, 'result'>;

/** Aturan Masuk di satu cabang yang tidak butuh lokasi: tutup, libur, titik, dan (cabang asal) terlalu awal. */
async function inBlocked(person: RosterPerson, branchId: number, workDate: IsoDate, now: Date, attempt: AttemptBase, dayOffWork = false) {
  if (await branchClosedOn(branchId, workDate)) {
    await logAttempt({ ...attempt, result: 'CLOSED' });
    return fail(409, 'Hari ini cabang tutup.');
  }
  const gate = await dayOffGate(person.employeeId, workDate);
  if (selfDayOff(gate) && !dayOffWork) return fail(409, DAY_OFF_TEXT);
  if (!(await branchPoint(branchId))) return fail(409, NO_POINT);
  if (branchId === person.branchId) {
    const own = await ownShift(person, workDate);
    const problem = await tooEarly(own.hours, workDate, now);
    if (problem) {
      // Tukar shift: lolos bila ada shift lain di cabang asal yang sudah buka; shiftnya dipilih & dijelaskan di layar.
      const others = await swapShifts(person, own.shiftId, workDate);
      let otherOpen = false;
      for (const other of others) if (!(await tooEarly(other.hours, workDate, now))) otherOpen = true;
      if (!otherOpen) {
        await logAttempt({ ...attempt, result: 'TOO_EARLY' });
        return fail(409, problem);
      }
    }
  }
  return null;
}

/** Shift perbantuan: sama nama dengan shift asal dipakai otomatis, selain itu pilih (KEH-109). */
async function assistShifts(person: RosterPerson, branchId: number, workDate: IsoDate) {
  const own = await ownShift(person, workDate);
  const options = await branchShiftOptions(branchId, workDate);
  return {
    matchedShift: matchAssistShift(own.shiftName, options)?.name ?? null,
    shiftOptions: options.map((shift) => ({ id: shift.id, name: shift.name, hours: `${clockOf(shift.hours!.startTime)}–${clockOf(shift.hours!.endTime)}` })),
  };
}

async function tooEarly(hours: Hours | null, workDate: IsoDate, now: Date): Promise<string | null> {
  if (!hours) return null;
  const opens = earliestIn(workDate, hours.startTime, await settingOn<number>('attendance.earliest_in_minutes', workDate));
  return now < opens ? `Absen baru bisa dibuka mulai ${wibClock(opens)}.` : null;
}

/** Jawaban "Salah scan" tercatat lalu batal, sebelum lokasi dan foto (KEH-109). */
export async function reportWrongScan(actor: Actor, code: string, now: Date = new Date()): Promise<ServiceResult<Record<string, never>>> {
  const { workDate } = await activeWorkDay(actor.personId, now);
  const person = await qrPerson(actor, workDate);
  if (!person) return fail(403, FORBIDDEN);
  const qr = await findQr(code);
  if (!qr) return fail(400, QR_UNKNOWN);
  await db.insert(branchAssists).values({
    employeeId: person.employeeId, workDate, homeBranchId: person.branchId, targetBranchId: qr.branchId, answer: 'WRONG_SCAN',
  });
  return { ok: true, data: {} };
}

// ---- Langkah 2: lokasi ----

export type LocateInput = Point & { code: string; kind: AttendanceKind; assist?: boolean; shiftId?: number | null };

/** Server yang menghitung jarak. Tanpa titik GPS ditolak (syarat owner); di luar radius tetap lanjut bertanda (KEH-14). */
export async function checkLocation(actor: Actor, input: LocateInput, now: Date = new Date()): Promise<ServiceResult<Located>> {
  if (input.kind === 'BREAK') return fail(400, 'Istirahat tidak memakai QR.');
  const { workDate, day } = await activeWorkDay(actor.personId, now);
  const person = await qrPerson(actor, workDate);
  if (!person) return fail(403, FORBIDDEN);
  const locked = await entryProblem(person.employeeId, input.kind, Boolean(day), now);
  if (locked) return fail(409, locked);
  const qr = await findQr(input.code);
  if (!qr || qr.deadAt) return fail(400, qr ? QR_DEAD : QR_UNKNOWN);
  const targetBranch = input.kind === 'IN' ? qr.branchId : day?.branchId ?? (input.kind === 'OUT' ? person.branchId : undefined);
  if (targetBranch !== qr.branchId) return fail(409, 'QR ini bukan QR cabang tempat Anda masuk.');
  const isAssist = input.kind === 'IN' && qr.branchId !== person.branchId;
  if (isAssist && !input.assist) return fail(409, 'Pilih dulu: sedang perbantuan atau salah scan.');

  return recordLocation(person, workDate, { ...input, branchId: qr.branchId, qrCodeId: qr.id, isAssist }, false);
}

type Located = { attemptId: number; distanceM: number; inside: boolean; branchName: string };

/**
 * Lokasi dihitung server lalu dicatat sebagai percobaan yang dibawa ke Kirim. `mustBeInside`: perbantuan tanpa QR
 * hanya sah bila benar di radius cabang tujuan; bila tidak, percobaannya dicatat salah cabang sehingga tidak bisa dikirim.
 */
async function recordLocation(
  person: RosterPerson, workDate: IsoDate,
  input: Point & { kind: AttendanceKind; branchId: number; qrCodeId: number | null; isAssist: boolean; shiftId?: number | null },
  mustBeInside: boolean,
): Promise<ServiceResult<Located>> {
  const base = {
    employeeId: person.employeeId, kind: input.kind, qrCodeId: input.qrCodeId, branchId: input.branchId, isAssist: input.isAssist,
    chosenShiftId: input.shiftId ?? null,
  };
  const point = await branchPoint(input.branchId);
  if (!point) return fail(409, NO_POINT);
  if (!validPoint(input.latitude, input.longitude)) {
    await logAttempt({ ...base, chosenShiftId: null, result: 'NO_LOCATION' });
    return fail(400, NO_LOCATION);
  }
  if (input.isAssist && input.shiftId != null) {
    const options = await branchShiftOptions(input.branchId, workDate);
    if (!options.some((shift) => shift.id === input.shiftId)) return fail(400, 'Shift tidak ada di cabang ini.');
  }
  const here = { latitude: input.latitude as number, longitude: input.longitude as number };
  const distanceM = distanceMeters(here, point);
  const radius = Number(await settingOn('attendance.radius_m', workDate, { branchId: input.branchId }));
  const inside = distanceM <= radius;
  const name = await branchName(input.branchId);
  if (mustBeInside && !inside) {
    await logAttempt({ ...base, ...here, accuracyM: accuracyOf(input.accuracy), distanceM, result: 'WRONG_BRANCH' });
    return fail(409, `Lokasi Anda tidak di ${name} (${distanceM} m dari titiknya). Ulangi dari awal.`);
  }
  const result: AttemptResult = inside ? 'OK' : 'OUTSIDE';
  const attemptId = await logAttempt({ ...base, ...here, accuracyM: accuracyOf(input.accuracy), distanceM, result });
  return { ok: true, data: { attemptId, distanceM, inside, branchName: name } };
}

// ---- Absen tanpa QR (owner 2 Des 2026): cabang dikenali dari GPS ----

export type AssistChoice = {
  branchId: number; branchName: string; distanceM: number; qrRequired: boolean;
  matchedShift: string | null; shiftOptions: { id: number; name: string; hours: string }[];
};

export type FindResult =
  | { mode: 'QR'; branchName: string }
  | { mode: 'GO'; branchId: number; branchName: string }
  | { mode: 'ASK'; homeBranchId: number; homeName: string; choices: AssistChoice[] };

/**
 * Langkah 1 tanpa QR. Masuk: dalam radius cabang asal, atau di luar semua cabang = cabang asal tanpa pertanyaan;
 * hanya dalam radius cabang lain = tanya perbantuan. Selesai Istirahat dan Pulang selalu di cabang tempat masuk.
 * Cabang yang wajib QR menjawab mode QR: layar beralih ke pindai.
 */
export async function findBranch(actor: Actor, input: Point & { kind: AttendanceKind; dayOffWork?: boolean }, now: Date = new Date()): Promise<ServiceResult<FindResult>> {
  if (input.kind === 'BREAK') return fail(400, 'Istirahat tidak lewat langkah ini.');
  const { workDate, day } = await activeWorkDay(actor.personId, now);
  const person = await qrPerson(actor, workDate);
  if (!person) return fail(403, FORBIDDEN);
  const locked = await entryProblem(person.employeeId, input.kind, Boolean(day), now);
  if (locked) return fail(409, locked);
  if (input.kind !== 'IN') {
    if (!day && input.kind !== 'OUT') return fail(409, NO_IN_TEXT);
    const branchId = day?.branchId ?? person.branchId;
    const name = await branchName(branchId);
    if (await qrRequired(branchId, workDate)) return { ok: true, data: { mode: 'QR', branchName: name } };
    return { ok: true, data: { mode: 'GO', branchId, branchName: name } };
  }
  const gate = await dayOffGate(person.employeeId, workDate);
  if (selfDayOff(gate) && !input.dayOffWork) return fail(409, DAY_OFF_TEXT);
  if (!validPoint(input.latitude, input.longitude)) {
    await logAttempt({ employeeId: person.employeeId, kind: 'IN', branchId: person.branchId, result: 'NO_LOCATION' });
    return fail(400, NO_LOCATION);
  }
  const around = await branchesAround({ latitude: input.latitude as number, longitude: input.longitude as number }, workDate);
  const others = around.filter((row) => row.branchId !== person.branchId);
  const homeName = await branchName(person.branchId);
  if (others.length === 0 || around.some((row) => row.branchId === person.branchId)) {
    if (await qrRequired(person.branchId, workDate)) return { ok: true, data: { mode: 'QR', branchName: homeName } };
    const blocked = await inBlocked(person, person.branchId, workDate, now, { employeeId: person.employeeId, kind: 'IN', branchId: person.branchId }, input.dayOffWork);
    if (blocked) return blocked;
    return { ok: true, data: { mode: 'GO', branchId: person.branchId, branchName: homeName } };
  }
  const choices = await Promise.all(others.map(async (row) => ({
    branchId: row.branchId, branchName: await branchName(row.branchId), distanceM: row.distanceM,
    qrRequired: await qrRequired(row.branchId, workDate), ...(await assistShifts(person, row.branchId, workDate)),
  })));
  return { ok: true, data: { mode: 'ASK', homeBranchId: person.branchId, homeName, choices } };
}

export type LocateBranchInput = Point & { kind: AttendanceKind; branchId: number; assist: boolean; shiftId?: number | null; dayOffWork?: boolean };

/**
 * Langkah 2 tanpa QR. Perbantuan harus benar di radius cabang tujuan. Menjawab "bukan perbantuan" di cabang lain =
 * dicatat di cabang asal dengan jarak sebenarnya, jadi otomatis bertanda diperiksa (di luar radius).
 */
export async function checkLocationAtBranch(actor: Actor, input: LocateBranchInput, now: Date = new Date()): Promise<ServiceResult<Located>> {
  if (input.kind === 'BREAK') return fail(400, 'Istirahat tidak lewat langkah ini.');
  const { workDate, day } = await activeWorkDay(actor.personId, now);
  const person = await qrPerson(actor, workDate);
  if (!person) return fail(403, FORBIDDEN);
  const locked = await entryProblem(person.employeeId, input.kind, Boolean(day), now);
  if (locked) return fail(409, locked);
  if (await qrRequired(input.branchId, workDate)) return fail(409, 'Cabang ini wajib pindai QR. Ulangi dari awal.');
  if (input.kind !== 'IN') {
    if (!day && input.kind !== 'OUT') return fail(409, NO_IN_TEXT);
    if (!day && input.branchId !== person.branchId) return fail(409, `${noInHome(await branchName(person.branchId))} Ulangi dari awal.`);
    if (day && day.branchId !== input.branchId) return fail(409, `Anda masuk tadi di ${await branchName(day.branchId)}. Ulangi dari awal.`);
    return recordLocation(person, workDate, { ...input, qrCodeId: null, isAssist: false }, false);
  }
  const isAssist = input.branchId !== person.branchId;
  if (isAssist && !input.assist) return fail(409, 'Pilih dulu: sedang perbantuan atau tidak.');
  const blocked = await inBlocked(person, input.branchId, workDate, now, { employeeId: person.employeeId, kind: 'IN', branchId: input.branchId, isAssist }, input.dayOffWork);
  if (blocked) return blocked;
  return recordLocation(person, workDate, { ...input, qrCodeId: null, isAssist, shiftId: isAssist ? input.shiftId : null }, isAssist);
}

function accuracyOf(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), 1_000_000) : null;
}

// ---- Langkah 4: Kirim ----

async function lockPerson(tx: Tx, employeeId: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('attendance.person'), ${employeeId})`);
}

async function lockBranch(tx: Tx, branchId: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('attendance.branch'), ${branchId})`);
}

const successText = (kind: AttendanceKind, clock: string, name: string) => `Absen ${KIND_LABELS[kind].toLowerCase()} Anda tercatat pukul ${clock} di ${name}.`;

export type SubmitInput = {
  attemptId: number; kind: AttendanceKind; photo: File | null; swapShiftId?: number | null; swapReason?: string | null;
  /** Alasan pulang cepat (Tahap 2): wajib bila Pulang sebelum shift selesai melewati ambang Perlu Dijelaskan. */
  earlyReason?: string | null;
  /** Alasan masuk di hari libur sendiri tanpa diminta atasan (owner 12 Des 2026); wajib bila hari ini jadwal libur. */
  dayOffReason?: string | null;
};

export type EarlyLeavePreview = {
  workDate: IsoDate; minutes: number; endTime: string; workMinutes: number; shortHours: number; breakTaken: boolean; reasonMin: number;
};

/** Untuk layar Absen: jendela peringatan sebelum Pulang (Tahap 2). */
export async function earlyLeaveCheck(actor: Actor, now: Date = new Date()): Promise<ServiceResult<{ early: EarlyLeavePreview | null }>> {
  const { workDate } = await activeWorkDay(actor.personId, now);
  if (!(await qrPerson(actor, workDate))) return fail(403, FORBIDDEN);
  return { ok: true, data: { early: await earlyLeavePreview(actor.personId, now) } };
}

export const EARLY_REASON_REQUIRED = 'Pulang sebelum shift selesai wajib diberi alasan. Tekan Pulang lagi dan isi alasannya.';

/**
 * Pulang cepat bila tombol Pulang ditekan sekarang (owner 4 Des 2026, Tahap 2). Null bila tidak pulang cepat,
 * di bawah ambang, belum Masuk, sudah Pulang, atau jam shift tidak diketahui. Jam kurang dihitung dengan rumus potongan yang sama.
 */
export async function earlyLeavePreview(employeeId: number, now: Date = new Date(), executor: Executor = db): Promise<EarlyLeavePreview | null> {
  const { day } = await activeWorkDay(employeeId, now, executor);
  if (!day) return null;
  const records = await dayTimes(day.id, executor);
  if (!records.IN || records.OUT) return null;
  // Masuk sukarela di hari libur sendiri: tidak ada jam wajib, jadi tidak ada pulang cepat (owner 12 Des 2026).
  if (selfDayOff(await dayOffGate(employeeId, day.workDate, executor))) return null;
  const hours = await versionOfDay(day, executor);
  if (!hours) return null;
  const minutes = earlyLeaveMinutes(day.workDate, hours.startTime, hours.endTime, now);
  if (!(await earlyLeaveNeedsReason(employeeId, day.workDate, minutes, executor))) return null;
  const breakTaken = Boolean(records.BREAK);
  const shortfall = earlyLeaveShortfall({
    startTime: hours.startTime, endTime: hours.endTime, breakMinutes: hours.breakMinutes, breakTaken, earlyMinutes: minutes,
  });
  const reasonMin = Number(await settingOn('shared.reason_min_length', day.workDate, {}, executor));
  return { workDate: day.workDate, minutes, endTime: hours.endTime.slice(0, 5), breakTaken, reasonMin, ...shortfall };
}

/**
 * Mencatat Masuk, Selesai Istirahat, atau Pulang. Semua diperiksa ulang di server; jam = jam server saat foto diterima (KEH-16).
 * Tekan dua kali tercatat sekali (no 32).
 */
export async function submitAttendance(actor: Actor, input: SubmitInput, now: Date = new Date())
  : Promise<ServiceResult<{ message: string; recordId: number; warning?: string; earlyLeave?: { workDate: IsoDate; reason: string } }>> {
  if (input.kind === 'BREAK') return fail(400, 'Istirahat tidak memakai foto.');
  const { workDate, day } = await activeWorkDay(actor.personId, now);
  const person = await qrPerson(actor, workDate);
  if (!person) return fail(403, FORBIDDEN);
  const [attempt] = await db.select().from(attendanceAttempts).where(and(
    eq(attendanceAttempts.id, input.attemptId), eq(attendanceAttempts.employeeId, person.employeeId), eq(attendanceAttempts.kind, input.kind),
    inArray(attendanceAttempts.result, ['OK', 'OUTSIDE']),
  )).limit(1);
  if (!attempt || attempt.branchId == null || attempt.distanceM == null) return fail(400, 'Lokasi belum diperiksa. Ulangi dari awal.');

  // Sudah tercatat: jawab sukses tanpa menyimpan foto baru.
  if (day) {
    const existing = (await dayTimes(day.id))[input.kind];
    if (existing) return { ok: true, data: { message: successText(input.kind, wibClock(existing.recordedAt), await branchName(existing.branchId)), recordId: existing.id } };
  }
  const locked = await entryProblem(person.employeeId, input.kind, Boolean(day), now);
  if (locked) return fail(409, locked);
  if (!locationFresh(attempt.createdAt, now)) return fail(409, 'Pemeriksaan lokasi sudah lama. Ulangi dari awal.');
  if (attempt.qrCodeId != null) {
    const [qr] = await db.select().from(branchQrCodes).where(eq(branchQrCodes.id, attempt.qrCodeId)).limit(1);
    if (!qr || qr.deadAt) return fail(400, QR_DEAD);
  } else if (await qrRequired(attempt.branchId, workDate)) {
    return fail(409, 'Cabang ini wajib pindai QR. Ulangi dari awal.');
  }

  // Tukar shift wajib beralasan; diperiksa sebelum foto disimpan.
  const swapShiftId = input.kind === 'IN' && input.swapShiftId != null ? input.swapShiftId : null;
  let swapReason: string | null = null;
  if (swapShiftId != null) {
    const reason = await checkReason(input.swapReason ?? '', 'Alasan masuk shift lain');
    if (!reason.ok) return fail(400, reason.error);
    swapReason = reason.reason;
  }

  // Pulang sebelum shift selesai wajib beralasan (Tahap 2); diperiksa sebelum foto disimpan, diulang di dalam transaksi.
  let earlyReason: string | null = null;
  if (input.kind === 'OUT' && (input.earlyReason ?? '').trim()) {
    const reason = await checkReason(input.earlyReason, 'Alasan pulang cepat');
    if (!reason.ok) return fail(400, reason.error);
    earlyReason = reason.reason;
  }
  if (input.kind === 'OUT' && !earlyReason && await earlyLeavePreview(person.employeeId, now)) return fail(409, EARLY_REASON_REQUIRED);

  // Masuk di hari libur sendiri wajib beralasan; diperiksa sebelum foto disimpan, diulang di dalam transaksi.
  let dayOffReason: string | null = null;
  if (input.kind === 'IN' && !day && selfDayOff(await dayOffGate(person.employeeId, workDate))) {
    if (!(input.dayOffReason ?? '').trim()) return fail(409, DAY_OFF_TEXT);
    const reason = await checkReason(input.dayOffReason ?? '', 'Alasan masuk di hari libur');
    if (!reason.ok) return fail(400, reason.error);
    dayOffReason = reason.reason;
  }

  const upload = await saveUpload(actor, input.photo);
  if (!upload.ok) return upload;

  const branchId = attempt.branchId;
  const needsReview = attempt.result === 'OUTSIDE';
  const point = {
    latitude: attempt.latitude, longitude: attempt.longitude, accuracyM: attempt.accuracyM, distanceM: attempt.distanceM,
    needsReview, photoFileId: upload.data.id, attemptId: attempt.id,
  };
  const name = await branchName(branchId);
  let notifyChosen: { shift: string } | null = null;
  let notifySwap: { from: string; to: string; reason: string } | null = null;
  let notifyDayOffWork: { reason: string } | null = null;
  let warning: string | null = null;
  let selfTripNote: string | null = null;
  let earlyLeave: { workDate: IsoDate; reason: string } | null = null;
  const outcome = await db.transaction(async (tx): Promise<ServiceResult<{ recordId: number; at: Date }>> => {
    await lockPerson(tx, person.employeeId);
    const fresh = await activeWorkDay(person.employeeId, now, tx);
    const records = fresh.day ? await dayTimes(fresh.day.id, tx) : {};
    const repeated = records[input.kind];
    if (repeated) return { ok: true, data: { recordId: repeated.id, at: repeated.recordedAt } };

    if (input.kind === 'IN') {
      if (fresh.day) return fail(409, 'Anda sudah absen masuk.');
      if (await branchClosedOn(branchId, fresh.workDate, tx)) return fail(409, 'Hari ini cabang tutup.');
      const gate = await dayOffGate(person.employeeId, fresh.workDate, tx);
      const voluntary = selfDayOff(gate);
      if (voluntary && !dayOffReason) return fail(409, DAY_OFF_TEXT);
      const shift = await shiftForIn(person, attempt, fresh.workDate, tx, swapShiftId);
      if (!shift.ok) return shift;
      const problem = await tooEarly(shift.data.hours, fresh.workDate, now);
      if (problem) {
        await logAttempt({ employeeId: person.employeeId, kind: 'IN', qrCodeId: attempt.qrCodeId, branchId, result: 'TOO_EARLY' }, tx);
        const canSwap = !attempt.isAssist && shift.data.source !== 'SWAP_CHOSEN'
          && (await swapShifts(person, shift.data.shiftId, fresh.workDate, tx)).length > 0;
        return fail(409, canSwap ? `${problem} ${SWAP_HINT}` : problem);
      }
      const applies = yes(await settingOn<string>('position.late_applies', fresh.workDate, { positionId: person.positionId }, tx));
      const [created] = await tx.insert(attendanceDays).values({
        employeeId: person.employeeId, workDate: fresh.workDate, branchId, positionId: person.positionId,
        shiftId: shift.data.shiftId, shiftVersionId: shift.data.hours?.id ?? null, shiftSource: shift.data.source,
        // Masuk sukarela di hari libur tidak dihitung telat (owner 12 Des 2026).
        lateMinutes: applies && shift.data.hours && !voluntary ? lateMinutes(fresh.workDate, shift.data.hours.startTime, now) : null,
      }).returning({ id: attendanceDays.id });
      // Diulang saat Masuk: lupa Foto 3 sejak Masuk sebelumnya / perjalanan yang masih berjalan (dibaca sebelum Masuk ini dicatat).
      selfTripNote = await selfTripReminderAtClockIn(person.employeeId, tx);
      const [record] = await tx.insert(attendanceRecords).values({ dayId: created.id, kind: 'IN', branchId, recordedAt: now, ...point }).returning({ id: attendanceRecords.id });
      if (shift.data.source === 'SWAP_CHOSEN') {
        const from = shift.data.scheduled ?? '-';
        const to = shift.data.name ?? '-';
        await recordAudit(tx, {
          actorAccountId: actor.accountId, entity: 'attendance_day', entityId: created.id, action: 'shift_swap',
          before: { shift: from }, after: { shiftId: shift.data.shiftId, shift: to }, reason: swapReason,
        });
        notifySwap = { from, to, reason: swapReason ?? '' };
      }
      if (voluntary) {
        await recordAudit(tx, {
          actorAccountId: actor.accountId, entity: 'attendance_day', entityId: created.id, action: 'day_off.self_work',
          after: { workDate: fresh.workDate }, reason: dayOffReason,
        });
        notifyDayOffWork = { reason: dayOffReason ?? '' };
      }
      if (gate.requestId != null) {
        // Libur pengganti lahir hanya bila benar-benar absen Masuk di tanggal yang diminta (KEH-138).
        const days = await settingOn<number>('attendance.replacement_days', fresh.workDate, {}, tx);
        await tx.insert(replacementDaysOff).values({
          workRequestId: gate.requestId, employeeId: person.employeeId, workDate: fresh.workDate, chooseBy: addDays(fresh.workDate, days),
        }).onConflictDoNothing();
      }
      if (attempt.isAssist) {
        await tx.insert(branchAssists).values({
          employeeId: person.employeeId, workDate: fresh.workDate, homeBranchId: person.branchId, targetBranchId: branchId, answer: 'ASSIST',
          shiftId: shift.data.shiftId, shiftChosen: shift.data.source === 'ASSIST_CHOSEN',
        });
        if (shift.data.source === 'ASSIST_CHOSEN') notifyChosen = { shift: shift.data.name ?? '-' };
      }
      return { ok: true, data: { recordId: record.id, at: now } };
    }

    const current = fresh.day;
    if (!current) {
      if (input.kind !== 'OUT') return fail(409, NO_IN_TEXT);
      // Lupa Masuk (owner 4 Des 2026): jam Pulang dicatat apa adanya tanpa jam Masuk. Hari itu tetap lahir sebagai alpha
      // di Perlu Dijelaskan; sebab "Lupa absen" + jam masuk sebenarnya menjadikannya hadir (denda lupa absen masuk berlaku).
      if (branchId !== person.branchId) return fail(409, `${noInHome(await branchName(person.branchId))} Ulangi dari awal.`);
      if (await branchClosedOn(branchId, fresh.workDate, tx)) return fail(409, 'Hari ini cabang tutup.');
      const gate = await dayOffGate(person.employeeId, fresh.workDate, tx);
      if (gate.dayOff && gate.requestId == null) return fail(409, DAY_OFF_TEXT);
      const shift = await shiftForIn(person, attempt, fresh.workDate, tx);
      if (!shift.ok) return shift;
      const hours = shift.data.hours;
      const [created] = await tx.insert(attendanceDays).values({
        employeeId: person.employeeId, workDate: fresh.workDate, branchId, positionId: person.positionId,
        shiftId: shift.data.shiftId, shiftVersionId: hours?.id ?? null, shiftSource: shift.data.source, lateMinutes: null,
        earlyLeaveMinutes: hours ? earlyLeaveMinutes(fresh.workDate, hours.startTime, hours.endTime, now) : null,
      }).returning({ id: attendanceDays.id });
      const [record] = await tx.insert(attendanceRecords).values({ dayId: created.id, kind: 'OUT', branchId, recordedAt: now, ...point }).returning({ id: attendanceRecords.id });
      selfTripNote = await selfTripAtClockOut(person.employeeId, actor.accountId, tx);
      warning = `Anda pulang tanpa absen Masuk. ${TEGURAN} Jelaskan di menu Perlu Dijelaskan dan isi jam masuk Anda yang sebenarnya; tanpa penjelasan hari ini dihitung alpha.`;
      return { ok: true, data: { recordId: record.id, at: now } };
    }
    if (!records.IN) return fail(409, 'Anda sudah pulang.');
    if (current.branchId !== branchId) return fail(409, `Anda masuk tadi di ${await branchName(current.branchId)}. Ulangi dari awal.`);
    if (records.OUT) return fail(409, 'Anda sudah pulang.');
    if (input.kind === 'RETURN') {
      if (!records.BREAK) return fail(409, 'Anda tidak sedang istirahat.');
      const hours = await versionOfDay(current, tx);
      const [record] = await tx.insert(attendanceRecords).values({ dayId: current.id, kind: 'RETURN', branchId, recordedAt: now, ...point }).returning({ id: attendanceRecords.id });
      if (hours?.breakMinutes != null) {
        const over = breakOverMinutes(records.BREAK.recordedAt, now, hours.breakMinutes);
        await tx.update(attendanceDays).set({ breakOverMinutes: over }).where(eq(attendanceDays.id, current.id));
        if (over > 0) warning = `Istirahat Anda lewat batas ${over} menit. ${TEGURAN}`;
      }
      return { ok: true, data: { recordId: record.id, at: now } };
    }
    // Pulang
    // Lupa Selesai Istirahat: Pulang tetap dicatat; besoknya muncul di Perlu Dijelaskan (lupa Selesai Istirahat).
    const missedReturn = Boolean(records.BREAK && !records.RETURN);
    const minOut = await settingOn<number>('attendance.min_out_minutes', current.workDate, {}, tx);
    const opens = earliestOut(records.IN.recordedAt, minOut);
    if (now < opens) {
      await logAttempt({ employeeId: person.employeeId, kind: 'OUT', qrCodeId: attempt.qrCodeId, branchId, result: 'TOO_SOON' }, tx);
      return fail(409, `Absen pulang bisa mulai ${wibClock(opens)}.`);
    }
    const hours = await versionOfDay(current, tx);
    const early = await earlyLeavePreview(person.employeeId, now, tx);
    if (early && !earlyReason) return fail(409, EARLY_REASON_REQUIRED);
    const [record] = await tx.insert(attendanceRecords).values({ dayId: current.id, kind: 'OUT', branchId, recordedAt: now, ...point }).returning({ id: attendanceRecords.id });
    if (hours && !selfDayOff(await dayOffGate(person.employeeId, current.workDate, tx))) {
      await tx.update(attendanceDays).set({ earlyLeaveMinutes: earlyLeaveMinutes(current.workDate, hours.startTime, hours.endTime, now) }).where(eq(attendanceDays.id, current.id));
    }
    if (early && earlyReason) earlyLeave = { workDate: current.workDate, reason: earlyReason };
    if (missedReturn) warning = `Anda pulang tanpa absen Selesai Istirahat. ${TEGURAN} Jelaskan di menu Perlu Dijelaskan.`;
    // Antar sendiri belum Foto 3 tidak lagi menahan Pulang (owner 9 Des 2026): ditutup otomatis atau tetap berjalan + peringatan.
    selfTripNote = await selfTripAtClockOut(person.employeeId, actor.accountId, tx);
    return { ok: true, data: { recordId: record.id, at: now } };
  });
  if (!outcome.ok) return outcome;
  if (notifyChosen) await notifyTargetHeads(person, branchId, name, (notifyChosen as { shift: string }).shift);
  if (notifySwap) await notifySwapHeads(person, branchId, notifySwap);
  if (notifyDayOffWork) await notifyDayOffWorkHeads(person, branchId, name, (notifyDayOffWork as { reason: string }).reason);
  const message = successText(input.kind, wibClock(outcome.data.at), name);
  if (notifyDayOffWork && !warning) {
    warning = 'Hari ini jadwal libur Anda, jadi libur hari ini hangus. Masuk hari ini dihitung Kompensasi libur di slip gaji. Alasan Anda dikirim ke kepala cabang & HR.';
  }
  if (notifySwap && !warning) {
    const swap = notifySwap as { from: string; to: string };
    warning = `Anda masuk shift ${swap.to}, bukan jadwal ${swap.from}. Alasan Anda dikirim ke kepala cabang & HR.`;
  }
  if (selfTripNote) warning = [warning, selfTripNote].filter(Boolean).join(' ');
  const filed = earlyLeave as { workDate: IsoDate; reason: string } | null;
  return { ok: true, data: { recordId: outcome.data.recordId, message, ...(warning ? { warning } : {}), ...(filed ? { earlyLeave: filed } : {}) } };
}

async function versionOfDay(day: Day, executor: Executor) {
  if (!day.shiftId || !day.shiftVersionId) return null;
  const shift = (await loadShifts([day.branchId], executor)).find((row) => row.id === day.shiftId);
  return shift?.versions.find((version) => version.id === day.shiftVersionId) ?? null;
}

async function shiftForIn(
  person: RosterPerson, attempt: typeof attendanceAttempts.$inferSelect, workDate: IsoDate, executor: Executor, swapShiftId: number | null = null,
): Promise<ServiceResult<{ shiftId: number | null; name: string | null; hours: Hours | null; source: string; scheduled?: string | null }>> {
  const own = await ownShift(person, workDate, executor);
  if (!attempt.isAssist) {
    if (swapShiftId != null && swapShiftId !== own.shiftId) {
      const other = (await swapShifts(person, own.shiftId, workDate, executor)).find((shift) => shift.id === swapShiftId);
      if (!other) return fail(400, 'Shift yang dipilih tidak ada di cabang Anda. Ulangi dari awal.');
      return { ok: true, data: { shiftId: other.id, name: other.name, hours: other.hours, source: 'SWAP_CHOSEN', scheduled: own.shiftName } };
    }
    return { ok: true, data: { shiftId: own.shiftId, name: own.shiftName, hours: own.hours, source: own.source } };
  }
  const options = await branchShiftOptions(attempt.branchId!, workDate, executor);
  const matched = matchAssistShift(own.shiftName, options);
  if (matched) return { ok: true, data: { shiftId: matched.id, name: matched.name, hours: matched.hours, source: 'ASSIST_SAME' } };
  if (!options.length) return { ok: true, data: { shiftId: null, name: null, hours: null, source: 'NONE' } };
  const chosen = options.find((shift) => shift.id === attempt.chosenShiftId);
  if (!chosen) return fail(400, 'Pilih shift di cabang ini. Ulangi dari awal.');
  return { ok: true, data: { shiftId: chosen.id, name: chosen.name, hours: chosen.hours, source: 'ASSIST_CHOSEN' } };
}

/** Kepala cabang tujuan diberi tahu bila shift dipilih sendiri (KEH-109). Gagal memberi tahu tidak membatalkan absen. */
async function notifyTargetHeads(person: RosterPerson, branchId: number, name: string, shift: string) {
  const heads = await db.execute<{ employee_id: number }>(sql`
    select cp.employee_id from hris.current_placements cp
    join hris.positions p on p.id = cp.position_id and p.active
    join hris.position_grants g on g.position_id = p.id and g.action = 'attendance.assist.view'
    where cp.active and cp.branch_id = ${branchId} and g.scope in ('BRANCH', 'DEPARTMENT')`);
  const accounts = await activeHrisAccounts(heads.map((row) => Number(row.employee_id)));
  if (!accounts.size) return;
  await db.transaction(async (tx) => notify(tx, [...accounts.values()], {
    kind: 'attendance.assist_chosen',
    title: `${person.name} perbantuan di ${name}`,
    body: `Shift dipilih sendiri: ${shift}. Mohon dicek.`,
    link: '/attendance/assistance',
  }, null));
}

/** Tukar shift (owner 4 Des 2026): kepala cabang dan pemegang semua cabang diberi tahu beserta alasannya. Gagal memberi tahu tidak membatalkan absen. */
async function notifySwapHeads(person: RosterPerson, branchId: number, swap: { from: string; to: string; reason: string }) {
  try {
    const heads = await db.execute<{ employee_id: number }>(sql`
      select distinct cp.employee_id from hris.current_placements cp
      join hris.positions p on p.id = cp.position_id and p.active
      join hris.position_grants g on g.position_id = p.id and g.action = 'attendance.assist.view'
      where cp.active and cp.employee_id <> ${person.employeeId}
        and (g.scope = 'ALL' or (cp.branch_id = ${branchId} and g.scope in ('BRANCH', 'DEPARTMENT')))`);
    const accounts = await activeHrisAccounts(heads.map((row) => Number(row.employee_id)));
    if (!accounts.size) return;
    await db.transaction(async (tx) => notify(tx, [...accounts.values()], {
      kind: 'attendance.shift_swap',
      title: `${person.name} masuk shift ${swap.to} (jadwal ${swap.from})`,
      body: `Alasan: ${swap.reason}`,
      link: '/attendance/recap',
    }, null));
  } catch (error) {
    console.error('notifySwapHeads', error);
  }
}

/** Masuk di hari libur sendiri (owner 12 Des 2026): kepala cabang dan pemegang semua cabang diberi tahu. Gagal memberi tahu tidak membatalkan absen. */
async function notifyDayOffWorkHeads(person: RosterPerson, branchId: number, name: string, reason: string) {
  try {
    const heads = await db.execute<{ employee_id: number }>(sql`
      select distinct cp.employee_id from hris.current_placements cp
      join hris.positions p on p.id = cp.position_id and p.active
      join hris.position_grants g on g.position_id = p.id and g.action = 'attendance.assist.view'
      where cp.active and cp.employee_id <> ${person.employeeId}
        and (g.scope = 'ALL' or (cp.branch_id = ${branchId} and g.scope in ('BRANCH', 'DEPARTMENT')))`);
    const accounts = await activeHrisAccounts(heads.map((row) => Number(row.employee_id)));
    if (!accounts.size) return;
    await db.transaction(async (tx) => notify(tx, [...accounts.values()], {
      kind: 'attendance.day_off_work',
      title: `${person.name} masuk di hari liburnya (${name})`,
      body: `Alasan: ${reason}. Libur hari ini hangus; Kompensasi libur dihitung di slip.`,
      link: '/attendance/recap',
    }, null));
  } catch (error) {
    console.error('notifyDayOffWorkHeads', error);
  }
}

// ---- Istirahat (KEH-L09) ----

export async function startBreak(actor: Actor, input: Point, now: Date = new Date()): Promise<ServiceResult<{ message: string; alone?: boolean }>> {
  const { workDate, day } = await activeWorkDay(actor.personId, now);
  const person = await qrPerson(actor, workDate);
  if (!person) return fail(403, FORBIDDEN);
  if (!day) return fail(409, 'Anda belum absen masuk hari ini.');
  const branchId = day.branchId;
  const result = await db.transaction(async (tx): Promise<ServiceResult<{ at: Date; alone?: boolean }> > => {
    // Kunci cabang: dua kasir yang menekan bersamaan tidak lolos keduanya (no 26).
    await lockBranch(tx, branchId);
    const records = await dayTimes(day.id, tx);
    if (records.BREAK) return { ok: true, data: { at: records.BREAK.recordedAt } };
    if (records.OUT) return fail(409, 'Anda sudah pulang.');
    const hours = await versionOfDay(day, tx);
    const required = yes(await settingOn<string>('position.break_required', day.workDate, { positionId: day.positionId }, tx));
    const state = screenState({
      now, workDate: day.workDate, times: { IN: records.IN?.recordedAt }, hours: hours ?? null, breakRequired: required,
      closed: false, hasPoint: true, earliestInMinutes: 0, minOutMinutes: 0,
    });
    if (!state.buttons.includes('BREAK')) return fail(409, 'Istirahat tidak bisa dimulai sekarang.');
    if (yes(await settingOn<string>('position.is_guard', day.workDate, { positionId: day.positionId }, tx))) {
      const minimum = await settingOn<number>('attendance.guard_minimum', day.workDate, {}, tx);
      const decision = guardDecision(await otherGuards(day, now, tx), minimum);
      if (!decision.ok) {
        if (decision.reason === 'ALONE') {
          await tx.update(attendanceDays).set({ aloneNoBreak: true }).where(eq(attendanceDays.id, day.id));
          return { ok: true, data: { at: now, alone: true } };
        }
        return fail(409, `Teman Anda, ${decision.friend.name}, sedang istirahat sampai ${decision.friend.onBreakUntil}. Coba lagi nanti.`);
      }
    }
    const here = validPoint(input.latitude, input.longitude)
      ? { latitude: input.latitude as number, longitude: input.longitude as number } : null;
    const point = here ? await branchPoint(branchId, tx) : null;
    await tx.insert(attendanceRecords).values({
      dayId: day.id, kind: 'BREAK', branchId, recordedAt: now,
      latitude: here?.latitude ?? null, longitude: here?.longitude ?? null, accuracyM: here ? accuracyOf(input.accuracy) : null,
      distanceM: here && point ? distanceMeters(here, point) : null,
    });
    return { ok: true, data: { at: now } };
  });
  if (!result.ok) return result;
  if (result.data.alone) return { ok: true, data: { alone: true, message: 'Hari ini hanya Anda yang berjaga, jadi tidak bisa istirahat.' } };
  return { ok: true, data: { message: `Istirahat Anda tercatat mulai pukul ${wibClock(result.data.at)}.` } };
}

/** Penjaga lain di cabang itu: sudah masuk, belum pulang; sertakan jam kembali bagi yang sedang istirahat (KEH-85). */
async function otherGuards(day: Day, now: Date, tx: Tx) {
  const rows = await tx.execute<{
    day_id: number; employee_id: number; position_id: number; work_date: string; name: string; break_at: Date | string | null; returned: boolean; break_minutes: number | null;
  }>(sql`
    select d.id as day_id, d.employee_id, d.position_id, d.work_date, e.name,
      b.recorded_at as break_at, r.id is not null as returned, v.break_minutes
    from hris.attendance_days d
    join hris.employees e on e.id = d.employee_id
    left join hris.attendance_records b on b.day_id = d.id and b.kind = 'BREAK'
    left join hris.attendance_records r on r.day_id = d.id and r.kind = 'RETURN'
    left join hris.work_shift_versions v on v.id = d.shift_version_id
    where d.branch_id = ${day.branchId} and d.employee_id <> ${day.employeeId}
      and d.work_date in (${day.workDate}::date, ${addDays(day.workDate, -1)}::date)
      and not exists (select 1 from hris.attendance_records o where o.day_id = d.id and o.kind = 'OUT')`);
  const people = [];
  for (const row of rows) {
    const workDate = String(row.work_date).slice(0, 10);
    const cutoff = await settingOn<number>('attendance.out_cutoff_hour', workDate, {}, tx);
    if (!withinOutCutoff(workDate, now, cutoff)) continue;
    if (!yes(await settingOn<string>('position.is_guard', workDate, { positionId: Number(row.position_id) }, tx))) continue;
    const onBreak = row.break_at != null && !row.returned;
    people.push({
      employeeId: Number(row.employee_id),
      name: row.name,
      onBreakUntil: onBreak ? wibClock(new Date(new Date(row.break_at as string).getTime() + Number(row.break_minutes ?? 0) * 60_000)) : null,
    });
  }
  return people;
}

// ---- Daftar Perbantuan (KEH-L11) ----

export async function assistsScreen(actor: Actor, branchId: number | null, days: number, now: Date = new Date()) {
  const today = wibDate(now);
  const from = addDays(today, -days);
  const org = await getOrgLookup();
  const rows = await db.select().from(branchAssists).where(and(
    eq(branchAssists.answer, 'ASSIST'), gte(branchAssists.workDate, from), lte(branchAssists.workDate, today),
    branchId ? eq(branchAssists.targetBranchId, branchId) : undefined,
  )).orderBy(desc(branchAssists.workDate), desc(branchAssists.id)).limit(500);
  const roster = await rosterOn(today);
  const shifts = await loadShifts(null);
  const label = (id: number) => org.branches.find((branch) => branch.id === id)?.name ?? '-';
  const names = await peopleNames(rows.map((row) => row.employeeId));
  const allowed = rows.filter((row) => {
    const person = roster.find((item) => item.employeeId === row.employeeId);
    return can(actor, 'attendance.assist.view', { branchId: row.targetBranchId, departmentId: person?.departmentId ?? null });
  });
  return {
    days,
    branchId,
    branches: org.branches.filter((branch) => branch.active).map(({ id, name }) => ({ id, name })),
    rows: allowed.map((row) => ({
      id: row.id, name: names.get(row.employeeId) ?? '-', home: label(row.homeBranchId), target: label(row.targetBranchId), date: row.workDate,
      shift: shifts.find((shift) => shift.id === row.shiftId)?.name ?? 'Belum ditentukan', chosen: row.shiftChosen,
    })),
  };
}

async function peopleNames(ids: number[]) {
  if (!ids.length) return new Map<number, string>();
  const rows = await db.execute<{ id: number; name: string }>(sql`select id, name from hris.employees where id in (${sql.join([...new Set(ids)].map((id) => sql`${id}`), sql`, `)})`);
  return new Map(rows.map((row) => [Number(row.id), row.name]));
}

// ---- Foto Absen Hari Ini (KEH-L14) ----

async function purgedFiles(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const rows = await db.select({ id: attendancePhotoPurges.fileId }).from(attendancePhotoPurges).where(inArray(attendancePhotoPurges.fileId, ids));
  return new Set(rows.map((row) => row.id));
}

/** Pilih tanggal sampai sepanjang masa simpan foto ke belakang (KEH-15, spec L3c §4). */
export async function photosScreen(actor: Actor, branchId: number | null, now: Date = new Date(), dateInput: string | null = null) {
  const today = wibDate(now);
  const earliest = addDays(today, -(await settingOn<number>('attendance.photo_retention_days', today)));
  const date = dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput) && dateInput <= today && dateInput >= earliest ? dateInput : today;
  const org = await getOrgLookup();
  const roster = await rosterOn(date);
  const rows = await db.select({ record: attendanceRecords, day: attendanceDays }).from(attendanceRecords)
    .innerJoin(attendanceDays, eq(attendanceDays.id, attendanceRecords.dayId))
    .where(and(eq(attendanceDays.workDate, date), inArray(attendanceRecords.kind, ['IN', 'RETURN', 'OUT']), branchId ? eq(attendanceRecords.branchId, branchId) : undefined))
    .orderBy(desc(attendanceRecords.recordedAt));
  const names = await peopleNames(rows.map((row) => row.day.employeeId));
  const label = (id: number) => org.branches.find((branch) => branch.id === id)?.name ?? '-';
  const allowed = rows.filter((row) => photoAllowed(actor, row.record.branchId, roster.find((person) => person.employeeId === row.day.employeeId)?.departmentId ?? null));
  const purged = await purgedFiles(allowed.map((row) => row.record.photoFileId!).filter(Boolean));
  // Pulang tanpa absen Masuk ditandai (owner 4 Des 2026); Masuk dicari di semua cabang, bukan hanya cabang yang disaring.
  const outDays = [...new Set(allowed.filter((row) => row.record.kind === 'OUT').map((row) => row.day.id))];
  const withIn = new Set(outDays.length ? (await db.select({ dayId: attendanceRecords.dayId }).from(attendanceRecords)
    .where(and(inArray(attendanceRecords.dayId, outDays), eq(attendanceRecords.kind, 'IN')))).map((row) => row.dayId) : []);
  return {
    today,
    date,
    earliest,
    branchId,
    branches: org.branches.filter((branch) => branch.active).map(({ id, name }) => ({ id, name })),
    rows: allowed.map(({ record, day }) => ({
      id: record.id, name: names.get(day.employeeId) ?? '-', kind: record.kind as AttendanceKind, clock: wibClock(record.recordedAt), branch: label(record.branchId),
      latitude: record.latitude, longitude: record.longitude, accuracyM: record.accuracyM, distanceM: record.distanceM, needsReview: record.needsReview,
      available: Boolean(record.photoFileId) && !purged.has(record.photoFileId!),
      noIn: record.kind === 'OUT' && !withIn.has(day.id),
    })),
  };
}

function photoAllowed(actor: Actor, branchId: number, departmentId: number | null) {
  return can(actor, 'attendance.photo.view', { branchId, departmentId });
}

/** Satu foto absen untuk route yang memeriksa hak. Setiap pembukaan dicatat (KEH-119). Selain yang berhak: null. */
export async function openAttendancePhoto(actor: Actor, recordId: number): Promise<string | null> {
  const [row] = await db.select({ record: attendanceRecords, day: attendanceDays }).from(attendanceRecords)
    .innerJoin(attendanceDays, eq(attendanceDays.id, attendanceRecords.dayId))
    .where(eq(attendanceRecords.id, recordId)).limit(1);
  if (!row?.record.photoFileId) return null;
  const person = (await rosterOn(row.day.workDate)).find((item) => item.employeeId === row.day.employeeId);
  if (!photoAllowed(actor, row.record.branchId, person?.departmentId ?? null)) return null;
  if ((await purgedFiles([row.record.photoFileId])).size) return null;
  await db.insert(attendancePhotoViews).values({ recordId, viewedByAccountId: actor.accountId });
  return row.record.photoFileId;
}

// ---- Mesin (spec L3b §6) ----

/** Membuang isi foto lewat masa simpan; jam dan angka tetap (KEH-15). Aman diulang. */
export async function purgeAttendancePhotos(now: Date = new Date()) {
  const days = await settingOn<number>('attendance.photo_retention_days', wibDate(now));
  const before = wibInstant(addDays(wibDate(now), -days), '00:00');
  const rows = await db.execute<{ file_id: string }>(sql`
    select r.photo_file_id as file_id from hris.attendance_records r
    where r.photo_file_id is not null and r.recorded_at < ${before.toISOString()}::timestamptz
      and not exists (select 1 from hris.attendance_photo_purges p where p.file_id = r.photo_file_id)
    limit 2000`);
  for (const { file_id: fileId } of rows) {
    await removeStoredBytes(fileId);
    await db.insert(attendancePhotoPurges).values({ fileId }).onConflictDoNothing();
  }
  return { purged: rows.length, before: before.toISOString() };
}
