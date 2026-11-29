// Aturan murni Kerapian rak (spec F4-2 §3, KIN-43, 82, 83). Tanpa DB; dites di rack.test.ts.
import { addDays, dayCounts, mondayOf, periodOf, type DayStatus, type IsoDate, type ReportStatus } from './tasks';

export const RACK_SCHEDULES = ['EVERY_WORKDAY', 'PER_WEEK'] as const;
export type RackSchedule = (typeof RACK_SCHEDULES)[number];
export const RACK_NAME_MAX = 80;
export const RACK_REASON_MAX = 300;
export const PER_WEEK_MAX = 6;

export function scheduleLabel(kind: RackSchedule, perWeek: number | null): string {
  return kind === 'EVERY_WORKDAY' ? 'Tiap hari kerja' : `${perWeek ?? '?'}× seminggu`;
}

/** Satu hari ia memegang rak itu: status harinya dari Kehadiran + jadwal versi yang berlaku hari itu. */
export type RackDay = { date: IsoDate; status: DayStatus | null; schedule: RackSchedule; perWeek: number | null };
export type RackReportFact = { workDate: IsoDate; status: ReportStatus };

export type RackSlot = {
  /** Harian = tanggal; mingguan = `W:<Senin>`. */
  key: string; schedule: RackSchedule; periodStart: IsoDate;
  quota: number; done: number; fallen: number; cancelled: number; waiting: boolean; estimate: boolean;
  /** Hari kerja (pasti + perkiraan) yang dihitung di jatah ini. */
  workDays: number;
};

/**
 * Fungsi jatah rak (KIN-82, 83, WAJ-04). "Tiap hari kerja": satu jatah per hari kerja. "N kali seminggu": per minggu
 * Senin–Minggu, jatah = min(N, hari kerja minggu itu); minggu terpotong pergantian periode ikut hari Minggunya (KIN-74).
 * Dirapikan = hari berlaporan Selesai (dua laporan di satu hari = satu); mingguan dibatasi jatahnya. Hari ia tidak
 * bekerja bukan jatah, dan laporannya tidak dihitung. Laporan tidak sah (F4-2b) tidak dihitung — pemanggil membuangnya.
 */
export function rackSlotsFor(days: readonly RackDay[], reports: readonly RackReportFact[]): RackSlot[] {
  const counted = new Map<IsoDate, { key: string; estimate: boolean }>();
  const slots = new Map<string, RackSlot & { perWeekN: number }>();
  for (const day of [...days].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const counts = dayCounts(day.status);
    if (counts === 'NO') continue;
    const daily = day.schedule === 'EVERY_WORKDAY';
    const key = daily ? day.date : `W:${mondayOf(day.date)}`;
    const periodStart = periodOf(daily ? day.date : addDays(mondayOf(day.date), 6)).start;
    const slot = slots.get(key) ?? {
      key, schedule: day.schedule, periodStart, quota: 0, done: 0, fallen: 0, cancelled: 0, waiting: false, estimate: false, workDays: 0,
      perWeekN: 0,
    };
    slot.workDays += 1;
    slot.estimate = slot.estimate || counts === 'ESTIMATE';
    // N mengikuti versi yang berlaku di hari kerja terakhirnya minggu itu.
    slot.perWeekN = day.perWeek ?? 0;
    slots.set(key, slot);
    counted.set(day.date, { key, estimate: counts === 'ESTIMATE' });
  }
  const doneDays = new Map<string, Set<IsoDate>>();
  for (const report of reports) {
    const day = counted.get(report.workDate);
    if (!day) continue;
    const slot = slots.get(day.key)!;
    if (report.status === 'DONE') doneDays.set(day.key, (doneDays.get(day.key) ?? new Set()).add(report.workDate));
    else if (report.status === 'FALLEN') slot.fallen += 1;
    else if (report.status === 'CANCELLED') slot.cancelled += 1;
    else slot.waiting = true;
  }
  return [...slots.values()].map(({ perWeekN, ...slot }) => {
    const quota = slot.schedule === 'EVERY_WORKDAY' ? 1 : Math.min(perWeekN, slot.workDays);
    return { ...slot, quota, done: Math.min(doneDays.get(slot.key)?.size ?? 0, quota) };
  }).filter((slot) => slot.quota > 0).sort((a, b) => (a.key.replace('W:', '') < b.key.replace('W:', '') ? -1 : 1));
}

export type RackSummary = { quota: number; done: number; fallen: number; cancelled: number; estimate: boolean };

/** Ringkasan jatah rak satu periode: "rak 40 dari 44 jatah". */
export function summarizeRack(slots: readonly RackSlot[], periodStart: IsoDate): RackSummary {
  const mine = slots.filter((slot) => slot.periodStart === periodStart);
  return {
    quota: mine.reduce((n, slot) => n + slot.quota, 0),
    done: mine.reduce((n, slot) => n + slot.done, 0),
    fallen: mine.reduce((n, slot) => n + slot.fallen, 0),
    cancelled: mine.reduce((n, slot) => n + slot.cancelled, 0),
    estimate: mine.some((slot) => slot.estimate),
  };
}

export function percent(done: number, quota: number): number | null {
  return quota ? Math.round((done / quota) * 100) : null;
}

/** Kunci jatah tempat hari ini jatuh. */
export function rackSlotKey(schedule: RackSchedule, date: IsoDate): string {
  return schedule === 'EVERY_WORKDAY' ? date : `W:${mondayOf(date)}`;
}

/**
 * Pengingat "N kali seminggu" (spec F4-2 §4): bila sisa hari kerja minggu ini (termasuk hari ini) tidak lebih dari
 * sisa jatah yang belum dirapikan.
 */
export function perWeekReminderDue(input: { quota: number; done: number; remainingWorkDays: number }): boolean {
  const left = input.quota - input.done;
  return left > 0 && input.remainingWorkDays <= left;
}

export type RackInput = { name: string; schedule: string; perWeek: number | null; picEmployeeId: number | null; effectiveFrom: IsoDate };

export function rackProblem(input: RackInput, today: IsoDate, withName: boolean): string | null {
  if (withName) {
    if (!input.name.trim()) return 'Nama rak wajib diisi.';
    if (input.name.trim().length > RACK_NAME_MAX) return `Nama rak paling panjang ${RACK_NAME_MAX} huruf.`;
  }
  if (!RACK_SCHEDULES.includes(input.schedule as RackSchedule)) return 'Jadwal tidak dikenal.';
  if (input.schedule === 'PER_WEEK' && (input.perWeek == null || !Number.isInteger(input.perWeek) || input.perWeek < 1 || input.perWeek > PER_WEEK_MAX)) {
    return `Jumlah per minggu 1 sampai ${PER_WEEK_MAX}.`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom)) return 'Tanggal berlaku tidak valid.';
  if (input.effectiveFrom < today) return 'Paling cepat berlaku hari ini.';
  return null;
}
