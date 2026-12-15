import { and, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import {
  attendanceDays, attendanceRecords, attendanceReviews, clarificationEventLinks, clarificationEvents, clarifications, dayOffMissingMarks, dayOffPicks, dayOffWorkRequests,
  overtimeClaims, overtimeDays,
} from '@petshop/hris-db/schema/attendance';
import { requests } from '@petshop/hris-db/schema/requests';
import { db } from '@/lib/db';
import { wibDate } from '../rules/attendance';
import type { ForgotKind } from '../rules/clarification';
import { closeFines, marksCount, monopolyOf } from '../rules/days-off';
import { payPeriodOf, shiftPeriod } from '../rules/review';
import { settingOn } from '@/modules/settings';
import { addDays, type IsoDate } from '../rules/schedule';
import { shortDate } from './absence';
import { payClarificationFacts, type PayEarlyLeave, type PayForgot } from './clarification';
import { overtimeByDay } from './overtime';
import { effectiveDayOff } from './read';
import { DAY_OFF_WORK_TAG, payDayCards, type PayDayCard } from './review';

/**
 * Semua yang terjadi di Kehadiran untuk satu orang dalam satu periode gaji (spec L4b §3.2). Kehadiran hanya
 * menyerahkan fakta (menit, status, jam, kejadian ke-n); rupiahnya dihitung modul Gaji.
 */
export type PayFacts = {
  /** false = jabatannya tidak diabsen QR: tidak ada potongan/tambahan kehadiran. */
  tracked: boolean;
  days: PayDayCard[];
  lateExplained: IsoDate[];
  /** Pulang cepat yang wajib dijelaskan, dengan jam kerja yang kurang dan keputusan HR (owner 4 Des 2026). */
  earlyLeave: PayEarlyLeave[];
  overtime: { workDate: IsoDate; hours: number }[];
  forgot: PayForgot[];
  dayOffMissing: boolean;
  /** Libur dadakan berlaku yang tanggalnya sudah tiba (owner 8 Des 2026). */
  dayOffSudden: IsoDate[];
  /** Libur berlaku yang tanggalnya sudah tiba dan mengulang pola monopoli dari libur sebelumnya (owner 8 Des 2026). */
  dayOffMonopoly: { workDate: IsoDate; text: string }[];
  /** Diminta masuk di hari libur (tidak dibatalkan) dan apakah benar-benar masuk. */
  workRequests: { workDate: IsoDate; present: boolean }[];
  /** Libur berdekatan pilihan sendiri yang sudah terjadi (owner 15 Des 2026): satu denda per kejadian. */
  dayOffClose: { workDate: IsoDate; text: string }[];
  /** Hadir di hari libur yang dipilih (dengan atau tanpa diminta masuk). */
  dayOffWorked: IsoDate[];
};

export type { ForgotKind, PayEarlyLeave, PayForgot, PayDayCard };

export async function payFacts(employeeId: number, periodStart: IsoDate, now: Date = new Date()): Promise<PayFacts> {
  const period = payPeriodOf(periodStart);
  const today = wibDate(now);
  const until = period.end < today ? period.end : today;
  const days = await payDayCards(employeeId, period, now);
  if (!days) return { tracked: false, days: [], lateExplained: [], earlyLeave: [], overtime: [], forgot: [], dayOffMissing: false, dayOffSudden: [], dayOffMonopoly: [], dayOffClose: [], workRequests: [], dayOffWorked: [] };
  const gap = await settingOn<number>('attendance.day_off_min_gap_days', period.start);
  const [clarification, overtime, missing, requests, allPicks] = await Promise.all([
    payClarificationFacts(employeeId, period.start, period.end),
    overtimeByDay([employeeId], period.start, period.end),
    db.select({ id: dayOffMissingMarks.id }).from(dayOffMissingMarks)
      .where(and(eq(dayOffMissingMarks.employeeId, employeeId), eq(dayOffMissingMarks.periodStart, period.start))),
    db.select({ workDate: dayOffWorkRequests.workDate }).from(dayOffWorkRequests).where(and(
      eq(dayOffWorkRequests.employeeId, employeeId), ne(dayOffWorkRequests.status, 'CANCELLED'),
      gte(dayOffWorkRequests.workDate, period.start), lte(dayOffWorkRequests.workDate, until),
    )),
    // Libur berlaku dari periode sebelumnya (pola monopoli melihat ke belakang) sampai hari ini.
    db.select({ offDate: dayOffPicks.offDate, origin: dayOffPicks.origin, closeFine: dayOffPicks.closeFine }).from(dayOffPicks).where(and(
      eq(dayOffPicks.employeeId, employeeId), eq(dayOffPicks.status, 'ACTIVE'), effectiveDayOff,
      gte(dayOffPicks.offDate, shiftPeriod(period.start, -1)), lte(dayOffPicks.offDate, addDays(period.end, gap)),
    )),
  ]);
  // Libur sesudah hari ini hanya dipakai mencari pasangan libur berdekatan.
  const picks = allPicks.filter((pick) => pick.offDate <= until);
  const regularDates = picks.filter((pick) => pick.origin !== 'REPLACEMENT').map((pick) => pick.offDate);
  const happened = (date: IsoDate) => date >= period.start && date <= until;
  const present = new Set(days.filter((day) => day.status === 'PRESENT').map((day) => day.workDate));
  return {
    tracked: true,
    days,
    lateExplained: [...clarification.lateExplained].sort(),
    earlyLeave: clarification.earlyLeave,
    overtime: [...overtime.entries()]
      .map(([key, totals]) => ({ workDate: key.split('|')[1], hours: totals.approved }))
      .filter((row) => row.hours > 0)
      .sort((a, b) => (a.workDate < b.workDate ? -1 : 1)),
    forgot: clarification.forgot,
    dayOffMissing: missing.length > 0 && marksCount(period.start),
    dayOffSudden: picks.filter((pick) => pick.origin === 'SUDDEN' && happened(pick.offDate)).map((pick) => pick.offDate).sort(),
    dayOffMonopoly: regularDates.filter(happened).sort().flatMap((date) => {
      // Hanya libur yang MENGULANG pola (pasangannya lebih awal), supaya satu pola dihitung sekali.
      const hit = monopolyOf(date, regularDates).find((row) => row.with < date);
      return hit ? [{ workDate: date, text: hit.text }] : [];
    }),
    dayOffClose: closeFines(allPicks.filter((pick) => pick.origin !== 'REPLACEMENT').map((pick) => ({ date: pick.offDate, flagged: pick.closeFine })), gap)
      .filter((row) => happened(row.date) && !present.has(row.date))
      .map((row) => ({ workDate: row.date, text: `dekat dengan libur ${shortDate(row.with)}` })),
    workRequests: requests.map((row) => ({ workDate: row.workDate, present: present.has(row.workDate) })).sort((a, b) => (a.workDate < b.workDate ? -1 : 1)),
    dayOffWorked: days.filter((day) => day.status === 'PRESENT' && day.tags.includes(DAY_OFF_WORK_TAG)).map((day) => day.workDate).sort(),
  };
}

/**
 * Urusan Kehadiran yang menahan slip (spec L4e §3.3, GAJ-93 penahan 1–3) untuk beberapa orang dalam satu rentang tanggal:
 * absen di luar titik belum diputus, penjelasan Menunggu, klaim lembur Menunggu. Hanya jumlah dan tanggal tertua.
 */
export type SlipHoldFacts = { outsideReviews: IsoDate[]; clarifications: IsoDate[]; overtimeClaims: IsoDate[] };

export async function slipHoldFacts(employeeIds: number[], from: IsoDate, to: IsoDate): Promise<Map<number, SlipHoldFacts>> {
  const result = new Map<number, SlipHoldFacts>();
  if (!employeeIds.length) return result;
  const of = (id: number) => {
    if (!result.has(id)) result.set(id, { outsideReviews: [], clarifications: [], overtimeClaims: [] });
    return result.get(id)!;
  };
  const [outside, clar, overtime] = await Promise.all([
    db.select({ employeeId: attendanceDays.employeeId, workDate: attendanceDays.workDate }).from(attendanceRecords)
      .innerJoin(attendanceDays, eq(attendanceDays.id, attendanceRecords.dayId))
      .where(and(eq(attendanceRecords.needsReview, true), gte(attendanceDays.workDate, from), lte(attendanceDays.workDate, to),
        inArray(attendanceDays.employeeId, employeeIds),
        sql`not exists (select 1 from ${attendanceReviews} r where r.record_id = ${attendanceRecords.id})`)),
    db.select({ employeeId: clarificationEvents.employeeId, workDate: clarificationEvents.workDate }).from(clarificationEventLinks)
      .innerJoin(clarificationEvents, eq(clarificationEvents.id, clarificationEventLinks.eventId))
      .innerJoin(clarifications, eq(clarifications.id, clarificationEventLinks.clarificationId))
      .innerJoin(requests, eq(requests.id, clarifications.requestId))
      .where(and(eq(clarificationEventLinks.active, true), inArray(requests.status, ['PENDING', 'REVIEWED']),
        gte(clarificationEvents.workDate, from), lte(clarificationEvents.workDate, to), inArray(clarificationEvents.employeeId, employeeIds))),
    db.select({ employeeId: overtimeDays.employeeId, workDate: overtimeDays.workDate }).from(overtimeClaims)
      .innerJoin(overtimeDays, eq(overtimeDays.id, overtimeClaims.overtimeDayId))
      .innerJoin(requests, eq(requests.id, overtimeClaims.requestId))
      .where(and(eq(overtimeClaims.active, true), inArray(requests.status, ['PENDING', 'REVIEWED']),
        gte(overtimeDays.workDate, from), lte(overtimeDays.workDate, to), inArray(overtimeDays.employeeId, employeeIds))),
  ]);
  for (const row of outside) of(row.employeeId).outsideReviews.push(row.workDate);
  for (const row of clar) of(row.employeeId).clarifications.push(row.workDate);
  for (const row of overtime) of(row.employeeId).overtimeClaims.push(row.workDate);
  return result;
}

/**
 * Status hari satu orang pada tanggal-tanggal tertentu (KEH-81), untuk upah ritase orang bergaji bulanan (spec L7 §3.2,
 * DRV-16). null = jabatannya tidak diabsen QR (mis. GM) atau tanggal belum punya kartu hari.
 */
export async function dayStatusesOf(employeeId: number, dates: readonly IsoDate[], now: Date = new Date()): Promise<Map<IsoDate, PayDayCard['status'] | null>> {
  const out = new Map<IsoDate, PayDayCard['status'] | null>();
  const byPeriod = new Map<IsoDate, { start: IsoDate; end: IsoDate }>();
  for (const date of dates) {
    const period = payPeriodOf(date);
    byPeriod.set(period.start, period);
  }
  for (const period of byPeriod.values()) {
    const cards = await payDayCards(employeeId, period, now);
    const status = new Map((cards ?? []).map((card) => [card.workDate, card.status]));
    for (const date of dates) if (date >= period.start && date <= period.end) out.set(date, status.get(date) ?? null);
  }
  return out;
}
