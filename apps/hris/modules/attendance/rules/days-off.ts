/** Aturan murni Libur dan Tukar (spec L3e §3). Tanggal = YYYY-MM-DD WIB. Server memeriksa; layar hanya menampilkan. */
import { payPeriodOf, shiftPeriod } from './review';
import { addDays, type IsoDate } from './schedule';

/**
 * Tanda tidak memilih libur (dan dendanya) baru berlaku mulai periode ini (keputusan owner spec L3e §9 butir 2):
 * jendela periode yang berjalan saat fitur tayang sudah tutup sebelum fiturnya ada. HRIS tayang produksi 2 Des 2026,
 * sesudah jendela periode 26 Nov (10–25 Nov) tutup, jadi periode pertama yang adil = 26 Des (owner 8 Des 2026).
 * Tanda periode sebelumnya yang telanjur tercatat diabaikan (tidak tampil, tidak didenda).
 */
export const DAY_OFF_MARKS_FROM: IsoDate = '2026-12-26';

/** Tanda tidak memilih libur hanya dihitung untuk periode sejak DAY_OFF_MARKS_FROM. */
export function marksCount(periodStart: IsoDate): boolean {
  return periodStart >= DAY_OFF_MARKS_FROM;
}

export type DayOffRules = {
  quota: number;
  maxPerBranch: number;
  weekendMax: number;
  minGapDays: number;
  windowOpenDay: number;
  windowCloseDay: number;
  lateMinDays: number;
};

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function periodRange(start: IsoDate): { start: IsoDate; end: IsoDate } {
  return { start, end: addDays(shiftPeriod(start, 1), -1) };
}

export function periodDates(start: IsoDate): IsoDate[] {
  const { end } = periodRange(start);
  const dates: IsoDate[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date);
  return dates;
}

export function periodStartOf(date: IsoDate): IsoDate {
  return payPeriodOf(date).start;
}

export function isWeekend(date: IsoDate): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

/** 'SAT' / 'SUN' untuk Sabtu / Minggu, selain itu null. */
export function weekendDayOf(date: IsoDate): 'SAT' | 'SUN' | null {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 6 ? 'SAT' : day === 0 ? 'SUN' : null;
}

/**
 * Jumlah libur di Sabtu dan di Minggu dalam satu daftar tanggal. Aturan akhir pekan (owner 8 Des 2026) dihitung per hari:
 * `weekendMax` = paling banyak sekian Sabtu DAN sekian Minggu per periode (isi 1 = maks 1 Sabtu + 1 Minggu).
 */
export function weekendCounts(dates: readonly IsoDate[]): { SAT: number; SUN: number } {
  const counts = { SAT: 0, SUN: 0 };
  for (const date of dates) {
    const day = weekendDayOf(date);
    if (day) counts[day] += 1;
  }
  return counts;
}

export const WEEKDAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

export type MonopolyKind = 'SAME_WEEKDAY' | 'SAME_WEEKEND';

export type MonopolyHit = { kind: MonopolyKind; date: IsoDate; with: IsoDate; text: string };

const dayLabel = (date: IsoDate) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * Pola "memonopoli libur" (owner 8 Des 2026) — hanya PERINGATAN, tidak menolak:
 * A `SAME_WEEKDAY` = hari yang sama dua minggu berturut-turut (ada libur 7 hari sebelum/sesudahnya, boleh lintas periode);
 * B `SAME_WEEKEND` = Sabtu (atau Minggu) di periode ini dan juga Sabtu (atau Minggu) di periode sebelum/sesudahnya.
 * `others` = libur biasa orang itu yang lain (tanpa libur pengganti).
 */
export function monopolyOf(date: IsoDate, others: readonly IsoDate[]): MonopolyHit[] {
  const hits: MonopolyHit[] = [];
  const name = WEEKDAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()];
  const rest = others.filter((other) => other !== date);
  for (const near of [addDays(date, -7), addDays(date, 7)]) {
    if (rest.includes(near)) {
      hits.push({ kind: 'SAME_WEEKDAY', date, with: near, text: `${name} dua minggu berturut-turut (juga libur ${name} ${dayLabel(near)})` });
    }
  }
  const day = weekendDayOf(date);
  if (day) {
    const own = periodStartOf(date);
    for (const neighbour of [shiftPeriod(own, -1), shiftPeriod(own, 1)]) {
      const { start, end } = periodRange(neighbour);
      const same = rest.find((other) => other >= start && other <= end && weekendDayOf(other) === day);
      if (same) hits.push({ kind: 'SAME_WEEKEND', date, with: same, text: `${name} dua periode berturut-turut (juga libur ${name} ${dayLabel(same)})` });
    }
  }
  return hits;
}

function dayOfMonth(month: IsoDate, day: number): IsoDate {
  return `${month.slice(0, 8)}${String(day).padStart(2, '0')}`;
}

/** Jendela periode yang mulai tanggal 26 bulan M: dibuka tanggal `open` dan ditutup tanggal `close` pukul 23.59 bulan M (KEH-132). */
export function windowOf(periodStart: IsoDate, rules: Pick<DayOffRules, 'windowOpenDay' | 'windowCloseDay'>) {
  return { opens: dayOfMonth(periodStart, rules.windowOpenDay), closes: dayOfMonth(periodStart, rules.windowCloseDay) };
}

export type WindowPhase = 'BEFORE' | 'OPEN' | 'LATE' | 'OVER';

/** BEFORE = belum dibuka; OPEN = jendela biasa; LATE = sesudah tutup, periode belum habis (KEH-135); OVER = periode lewat. */
export function windowPhase(periodStart: IsoDate, today: IsoDate, rules: Pick<DayOffRules, 'windowOpenDay' | 'windowCloseDay'>): WindowPhase {
  const { opens, closes } = windowOf(periodStart, rules);
  if (today < opens) return 'BEFORE';
  if (today <= closes) return 'OPEN';
  return today <= periodRange(periodStart).end ? 'LATE' : 'OVER';
}

/** Jatah sebanding orang yang masuk di tengah periode (GAJ-06): dibulatkan ke hari terdekat. */
export function proratedQuota(quota: number, periodStart: IsoDate, joinedOn: IsoDate | null): number {
  const { end } = periodRange(periodStart);
  if (!joinedOn || joinedOn <= periodStart) return quota;
  if (joinedOn > end) return 0;
  const total = daysBetween(periodStart, end) + 1;
  const worked = daysBetween(joinedOn, end) + 1;
  return Math.round((quota * worked) / total);
}

/** Batas orang libur bersamaan (KEH-34): cabang 2 orang = 1, cabang 1 orang tetap boleh libur. */
export function branchCap(maxPerBranch: number, headcount: number): number {
  return Math.min(maxPerBranch, Math.max(1, headcount - 1));
}

/** Libur berturut-turut paling banyak sekian hari (owner 15 Des 2026: boleh berdekatan dengan denda, tetapi tidak menumpuk). */
export const MAX_DAYS_OFF_IN_ROW = 2;

/** Denda libur berdekatan mulai berlaku untuk libur sejak tanggal ini (periode gaji berikutnya sesudah rilis). */
export const CLOSE_FINE_FROM: IsoDate = '2026-12-26';

export function tooManyInRow(date: IsoDate, others: readonly IsoDate[]): boolean {
  let run = 1;
  for (const step of [-1, 1]) for (let next = addDays(date, step); others.includes(next); next = addDays(next, step)) run += 1;
  return run > MAX_DAYS_OFF_IN_ROW;
}

/** Libur terdekat yang jaraknya kurang dari `gap` hari dari tanggal ini, atau null. */
export function closeTo(date: IsoDate, others: readonly IsoDate[], gap: number): IsoDate | null {
  return others.filter((other) => other !== date && Math.abs(daysBetween(other, date)) < gap)
    .sort((a, b) => Math.abs(daysBetween(a, date)) - Math.abs(daysBetween(b, date)) || (a < b ? -1 : 1))[0] ?? null;
}

/** Tanggal BARU yang berdekatan dengan libur lain: satu pasangan dihitung sekali (tanggal berikutnya yang kena). */
export function closeDates(added: readonly IsoDate[], kept: readonly IsoDate[], gap: number): { date: IsoDate; with: IsoDate }[] {
  const others = [...kept];
  const hits: { date: IsoDate; with: IsoDate }[] = [];
  for (const date of [...added].sort()) {
    const near = closeTo(date, others, gap);
    if (near) hits.push({ date, with: near });
    others.push(date);
  }
  return hits;
}

/**
 * Libur bertanda berdekatan yang benar-benar didenda: pasangannya masih berlaku, dan bila keduanya bertanda hanya yang
 * belakangan (satu kejadian = satu denda). Pasangan dicabut/dipindah = denda batal.
 */
export function closeFines(picks: readonly { date: IsoDate; flagged: boolean }[], gap: number): { date: IsoDate; with: IsoDate }[] {
  return picks.filter((pick) => pick.flagged && pick.date >= CLOSE_FINE_FROM).flatMap((pick) => {
    const partners = picks.filter((other) => other.date < pick.date || (other.date > pick.date && !other.flagged)).map((other) => other.date);
    const near = closeTo(pick.date, partners, gap);
    return near ? [{ date: pick.date, with: near }] : [];
  }).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Kantor masih boleh meng-ACC atau menolak libur dadakan sampai sekian hari sesudah tanggalnya; lewat itu otomatis ditolak. */
export const SUDDEN_APPROVAL_DAYS = 3;

export type DateBlock = 'PAST' | 'TOO_SOON' | 'CLOSED' | 'MINE' | 'FULL' | 'THREE_IN_ROW' | 'SICK_CLAIMED' | 'SATURDAY_USED' | 'SUNDAY_USED' | 'OUTSIDE';

export const DATE_BLOCK_LABELS: Record<DateBlock, string> = {
  PAST: 'Sudah lewat',
  TOO_SOON: 'Terlalu dekat dari hari ini',
  CLOSED: 'Hari tutup',
  MINE: 'Sudah libur',
  FULL: 'Penuh',
  THREE_IN_ROW: 'Libur paling banyak 2 hari berturut-turut',
  SICK_CLAIMED: 'Pernah diajukan sakit, tidak bisa jadi libur',
  SATURDAY_USED: 'Jatah Sabtu terpakai',
  SUNDAY_USED: 'Jatah Minggu terpakai',
  OUTSIDE: 'Di luar periode',
};

export type PickContext = {
  periodStart: IsoDate;
  today: IsoDate;
  /** Hari paling awal yang boleh dipilih (hari ini, atau hari ini + batas terlambat). */
  earliest: IsoDate;
  /** Libur berlaku orang itu yang bukan pengganti, termasuk di periode tetangga (KEH-134). */
  otherDates: readonly IsoDate[];
  /** Tanggal libur pengganti orang itu (tidak ikut jarak dan akhir pekan, tetapi tanggalnya sudah terpakai). */
  replacementDates?: readonly IsoDate[];
  closedDates: ReadonlySet<IsoDate>;
  /** Tanggal yang pernah diajukan sakit lalu dibatalkan/ditolak: tidak bisa dijadikan libur sendiri (owner 15 Des 2026). */
  sickDates?: ReadonlySet<IsoDate>;
  /** Orang lain di cabangnya yang libur per tanggal. */
  takenByOthers: ReadonlyMap<IsoDate, number>;
  /** Batas KEH-34 per tanggal (jumlah orang cabang bisa berbeda per tanggal); tanpa isi = 1. */
  caps: ReadonlyMap<IsoDate, number>;
  rules: Pick<DayOffRules, 'weekendMax'>;
};

/** Alasan satu tanggal tidak bisa ditambahkan ke libur biasa orang itu, atau null bila boleh (KEH-34, 35, 134). */
export function dateBlock(date: IsoDate, context: PickContext): DateBlock | null {
  const { start, end } = periodRange(context.periodStart);
  if (date < start || date > end) return 'OUTSIDE';
  if (context.otherDates.includes(date) || context.replacementDates?.includes(date)) return 'MINE';
  if (date < context.today) return 'PAST';
  if (date < context.earliest) return 'TOO_SOON';
  if (context.closedDates.has(date)) return 'CLOSED';
  if (context.sickDates?.has(date)) return 'SICK_CLAIMED';
  if ((context.takenByOthers.get(date) ?? 0) >= (context.caps.get(date) ?? 1)) return 'FULL';
  if (tooManyInRow(date, [...context.otherDates, ...(context.replacementDates ?? [])])) return 'THREE_IN_ROW';
  // Akhir pekan dihitung per hari (owner 8 Des 2026): maks `weekendMax` Sabtu dan maks `weekendMax` Minggu per periode.
  const weekendDay = weekendDayOf(date);
  if (weekendDay) {
    const used = weekendCounts(context.otherDates.filter((other) => other >= start && other <= end))[weekendDay];
    if (used >= context.rules.weekendMax) return weekendDay === 'SAT' ? 'SATURDAY_USED' : 'SUNDAY_USED';
  }
  return null;
}

/**
 * Menambahkan tanggal satu per satu sesuai urutan; tanggal yang tertolak dilewati dan disebut alasannya,
 * tanggal lain tetap diterima (spec L3e §3 "simpan sebagian").
 */
export function acceptDates(candidates: readonly IsoDate[], context: PickContext, room: number) {
  const accepted: IsoDate[] = [];
  const rejected: { date: IsoDate; block: DateBlock | 'QUOTA' }[] = [];
  let others = [...context.otherDates];
  for (const date of [...new Set(candidates)].sort()) {
    if (accepted.length >= room) {
      rejected.push({ date, block: 'QUOTA' });
      continue;
    }
    const block = dateBlock(date, { ...context, otherDates: others });
    if (block) rejected.push({ date, block });
    else {
      accepted.push(date);
      others = [...others, date];
    }
  }
  return { accepted, rejected };
}

/** Batas jawab ajakan tukar: H-n dari tanggal yang lebih dekat, sampai pukul 23.59 (KEH-44, W32). */
export function swapAnswerBy(fromDate: IsoDate, toDate: IsoDate, deadlineDays: number): IsoDate {
  return addDays(fromDate < toDate ? fromDate : toDate, -deadlineDays);
}

/** Batas pilih libur pengganti (KEH-138, W33). */
export function replacementChooseBy(workDate: IsoDate, days: number): IsoDate {
  return addDays(workDate, days);
}

/** Orang baru yang mulai sesudah jendela periodenya tutup: tanpa tanda selama masa awalnya (KEH-140). */
export function newcomerGraceEnds(periodStart: IsoDate, joinedOn: IsoDate | null, graceDays: number, closes: IsoDate): IsoDate | null {
  if (!joinedOn || joinedOn <= closes) return null;
  if (joinedOn > periodRange(periodStart).end) return null;
  return addDays(joinedOn, Math.max(graceDays, 1) - 1);
}

/**
 * Saat jatah dinilai untuk tanda tidak memilih (KEH-135): akhir tanggal tutup jendela,
 * atau akhir masa awal orang baru (KEH-140). Tanda hanya bila hari ini sudah melewatinya.
 */
export function markDueAfter(periodStart: IsoDate, joinedOn: IsoDate | null, graceDays: number, closes: IsoDate): IsoDate {
  return newcomerGraceEnds(periodStart, joinedOn, graceDays, closes) ?? closes;
}

export const SWAP_STATUS_LABELS = {
  PENDING: 'Menunggu', ACCEPTED: 'Diterima', REJECTED: 'Ditolak', EXPIRED: 'Batal otomatis', CANCELLED: 'Dibatalkan',
} as const;

export const WORK_REQUEST_STATUS_LABELS = { REQUESTED: 'Diminta', READY: 'Siap masuk', CANCELLED: 'Dibatalkan' } as const;

export const REPLACEMENT_STATUS_LABELS = { WAITING: 'Menunggu dipilih', CHOSEN: 'Dipilih', EXPIRED: 'Hangus' } as const;

export const ORIGIN_LABELS = {
  PICK: 'Dipilih sendiri', LATE: 'Dipilih terlambat', SWAP: 'Hasil tukar', DIRECT: 'Diubah kantor', REPLACEMENT: 'Libur pengganti', SUDDEN: 'Libur dadakan',
} as const;
