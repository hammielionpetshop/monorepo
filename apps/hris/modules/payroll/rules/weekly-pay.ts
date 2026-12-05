import Big from 'big.js';
import { addDays, periodStartOf, type IsoDate } from './salary';

// Uang mingguan staf (gaji 2 jenis tahap 2, keputusan owner 5 Des 2026; spec docs/work/specs/2026-12-05-hris-gaji-mingguan-design.md).
// Minggu Selasa–Senin, dibayar Selasa sesudahnya (tidak digantung). Uang = tarif harian × hari Hadir.
// Terpisah dari slip mingguan driver/kenek (`wage-week.ts`, minggu Jumat–Kamis).

/** Hari pertama yang dibayar mingguan (awal periode Desember 2026). */
export const STAFF_WEEKLY_FROM: IsoDate = '2026-11-26';
/** Minggu biasa pertama. Hari sebelum ini (26 Nov–7 Des) digabung satu kali bayar 8 Des (keputusan owner). */
export const STAFF_FIRST_REGULAR_WEEK: IsoDate = '2026-12-08';

export type StaffWeek = { start: IsoDate; end: IsoDate; payDay: IsoDate };

const dayOfWeek = (date: IsoDate) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Selasa terakhir pada atau sebelum `date`. */
export function tuesdayOn(date: IsoDate): IsoDate {
  return addDays(date, -((dayOfWeek(date) - 2 + 7) % 7));
}

/** Minggu uang mingguan yang memuat `date`. Tanggal sebelum minggu biasa pertama masuk minggu gabungan pertama. */
export function staffWeekOf(date: IsoDate): StaffWeek {
  const tuesday = tuesdayOn(date);
  if (tuesday < STAFF_FIRST_REGULAR_WEEK) {
    const end = addDays(STAFF_FIRST_REGULAR_WEEK, -1);
    return { start: STAFF_WEEKLY_FROM, end, payDay: STAFF_FIRST_REGULAR_WEEK };
  }
  const end = addDays(tuesday, 6);
  return { start: tuesday, end, payDay: addDays(end, 1) };
}

/** Minggu terakhir yang sudah selesai pada `today` (yang dibayar Selasa ini); sebelum itu: minggu pertama. */
export function lastEndedWeek(today: IsoDate): StaffWeek {
  const yesterdayOfTuesday = addDays(tuesdayOn(today), -1);
  return staffWeekOf(yesterdayOfTuesday < STAFF_WEEKLY_FROM ? STAFF_WEEKLY_FROM : yesterdayOfTuesday);
}

/** Minggu sebelumnya (untuk pilihan minggu), atau null bila sudah minggu pertama. */
export function previousWeek(week: StaffWeek): StaffWeek | null {
  return week.start <= STAFF_WEEKLY_FROM ? null : staffWeekOf(addDays(week.start, -1));
}

export const isStaffWeekStart = (date: unknown): date is IsoDate =>
  typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
  && date >= STAFF_WEEKLY_FROM && staffWeekOf(date).start === date;

/** Bagian minggu per periode gaji (minggu yang melewati tanggal 25/26 terbelah dua). */
export function weekSegments(week: Pick<StaffWeek, 'start' | 'end'>): { periodStart: IsoDate; from: IsoDate; to: IsoDate }[] {
  const segments: { periodStart: IsoDate; from: IsoDate; to: IsoDate }[] = [];
  for (let d = week.start; d <= week.end; d = addDays(d, 1)) {
    const periodStart = periodStartOf(d);
    const last = segments[segments.length - 1];
    if (last && last.periodStart === periodStart) last.to = d;
    else segments.push({ periodStart, from: d, to: d });
  }
  return segments;
}

export type WeeklyPayLine = { periodStart: IsoDate; from: IsoDate; to: IsoDate; dates: IsoDate[]; dailyRate: number; amount: number };

/**
 * Rincian uang satu orang satu minggu: hari Hadir per bagian periode × tarif periode itu (tarif berlaku mulai tanggal 26).
 * `stopBefore` = hari nonaktif (berhenti dengan pemberitahuan): hari itu dan sesudahnya tidak dihitung.
 */
export function weeklyPayLines(
  week: Pick<StaffWeek, 'start' | 'end'>, presentDates: readonly IsoDate[], rateOf: (periodStart: IsoDate) => number, stopBefore: IsoDate | null = null,
): { lines: WeeklyPayLine[]; days: number; amount: number } {
  const present = new Set(presentDates);
  const lines = weekSegments(week).map((segment) => {
    const dates: IsoDate[] = [];
    for (let d = segment.from; d <= segment.to; d = addDays(d, 1)) if (present.has(d) && (!stopBefore || d < stopBefore)) dates.push(d);
    const dailyRate = Math.max(0, rateOf(segment.periodStart));
    return { ...segment, dates, dailyRate, amount: Number(new Big(dailyRate).times(dates.length)) };
  });
  return { lines, days: lines.reduce((s, l) => s + l.dates.length, 0), amount: lines.reduce((s, l) => s + l.amount, 0) };
}

/**
 * Orang yang berhenti tanpa pemberitahuan (kabur) tidak dibayar apa pun lagi: semua uang mingguan yang belum dibayar hangus
 * (keputusan owner 5 Des 2026). Berhenti dengan pemberitahuan: tetap dibayar sampai sehari sebelum hari nonaktif.
 */
export function forfeited(lastStatus: { kind: string; withoutNotice?: boolean | null } | null | undefined): boolean {
  return lastStatus?.kind === 'DEACTIVATE' && Boolean(lastStatus.withoutNotice);
}

/** Tombol Bayar aktif mulai hari bayar (Selasa sesudah minggu selesai). */
export const payOpen = (week: Pick<StaffWeek, 'payDay'>, today: IsoDate): boolean => today >= week.payDay;

/** "26 Nov–7 Des 2026" */
export function weekLabel(week: Pick<StaffWeek, 'start' | 'end'>): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const [ys, ms, ds] = week.start.split('-').map(Number);
  const [ye, me, de] = week.end.split('-').map(Number);
  const left = ys === ye ? `${ds} ${months[ms - 1]}` : `${ds} ${months[ms - 1]} ${ys}`;
  return `${left}–${de} ${months[me - 1]} ${ye}`;
}

/** Daftar tanggal ringkas untuk kalimat slip: "22–25 Des 2026" atau "1, 3–4 Des 2026" (tanggal berurutan digabung). */
export function datesText(dates: readonly IsoDate[]): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const sorted = [...new Set(dates)].sort();
  const runs: { from: IsoDate; to: IsoDate }[] = [];
  for (const d of sorted) {
    const last = runs[runs.length - 1];
    if (last && addDays(last.to, 1) === d) last.to = d;
    else runs.push({ from: d, to: d });
  }
  const groups: { ym: string; parts: string[] }[] = [];
  for (const r of runs) {
    const ym = r.from.slice(0, 7);
    const day = (x: IsoDate) => String(Number(x.slice(8)));
    const sameMonth = r.to.slice(0, 7) === ym;
    const part = r.from === r.to ? day(r.from) : sameMonth ? `${day(r.from)}–${day(r.to)}` : `${day(r.from)} ${months[Number(ym.slice(5)) - 1]}–${day(r.to)}`;
    const target = sameMonth ? ym : r.to.slice(0, 7);
    const g = groups[groups.length - 1];
    if (g && g.ym === target) g.parts.push(part);
    else groups.push({ ym: target, parts: [part] });
  }
  return groups.map((g) => `${g.parts.join(', ')} ${months[Number(g.ym.slice(5)) - 1]} ${g.ym.slice(0, 4)}`).join(', ');
}
