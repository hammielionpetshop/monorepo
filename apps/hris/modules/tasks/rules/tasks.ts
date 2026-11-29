// Aturan murni Tugas rutin (spec F4-1 §2–§4, KIN-28 s.d. 37, KIN-74, 75). Tanpa DB; dites di tasks.test.ts.

export type IsoDate = string;

export const TASK_KINDS = ['DAILY', 'WEEKLY', 'PERIOD'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const TASK_KIND_LABELS: Record<TaskKind, string> = { DAILY: 'Harian', WEEKLY: 'Mingguan (Senin–Minggu)', PERIOD: 'Per periode (26–25)' };

export const TASK_MODES = ['INDIVIDUAL', 'TEAM'] as const;
export type TaskMode = (typeof TASK_MODES)[number];
export const TASK_MODE_LABELS: Record<TaskMode, string> = { INDIVIDUAL: 'Individu', TEAM: 'Tim (satu PIC per cabang)' };

export const PHOTO_NEEDS = ['NONE', 'ONE', 'BEFORE_AFTER'] as const;
export type PhotoNeed = (typeof PHOTO_NEEDS)[number];
export const PHOTO_NEED_LABELS: Record<PhotoNeed, string> = { NONE: 'Tanpa foto', ONE: 'Satu foto', BEFORE_AFTER: 'Sebelum dan sesudah' };

export type ReportStatus = 'WAITING_AFTER' | 'DONE' | 'FALLEN' | 'CANCELLED';
export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  WAITING_AFTER: 'Menunggu foto sesudah', DONE: 'Selesai', FALLEN: 'Gugur', CANCELLED: 'Dibatalkan',
};

/** Keputusan owner F4-1 §9 butir 7: 1 sampai 4 foto per tahap. */
export const PHOTOS_MAX = 4;
export const TITLE_NAME_MAX = 120;
export const HOW_TO_MAX = 1000;
export const NOTE_MAX = 500;
export const STOP_REASON_MAX = 300;

export function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Senin minggu itu (minggu Senin–Minggu). */
export function mondayOf(date: IsoDate): IsoDate {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

/** Periode 26–25 (sama dengan rekap & slip, KIN-07). */
export function periodOf(date: IsoDate): { start: IsoDate; end: IsoDate } {
  const [y, m, d] = date.split('-').map(Number);
  const startMonth = d >= 26 ? m - 1 : m - 2;
  return {
    start: new Date(Date.UTC(y, startMonth, 26)).toISOString().slice(0, 10),
    end: new Date(Date.UTC(y, startMonth + 1, 25)).toISOString().slice(0, 10),
  };
}

export function datesBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Kunci jatah tempat sebuah tanggal jatuh: harian = tanggal, mingguan = Senin, per periode = awal periode. */
export function slotKeyOf(kind: TaskKind, date: IsoDate): string {
  if (kind === 'DAILY') return date;
  if (kind === 'WEEKLY') return mondayOf(date);
  return periodOf(date).start;
}

/** Awal periode tempat sebuah jatah dihitung. Minggu yang terpotong pergantian periode ikut hari Minggunya (KIN-74). */
export function slotPeriodStart(kind: TaskKind, slotKey: string): IsoDate {
  if (kind === 'WEEKLY') return periodOf(addDays(slotKey, 6)).start;
  return periodOf(slotKey).start;
}

/** Rentang tanggal yang perlu dibaca untuk menghitung jatah satu periode (mingguan bisa mulai 6 hari sebelumnya). */
export function readRangeFor(kind: TaskKind | null, periodStart: IsoDate): { from: IsoDate; to: IsoDate } {
  const { end } = periodOf(periodStart);
  return { from: kind === 'DAILY' || kind === 'PERIOD' ? periodStart : addDays(periodStart, -6), to: end };
}

/**
 * Status hari dari Kehadiran (KEH-81). null = tidak terbaca (jabatan tidak diabsen QR, atau belum ada kartu hari).
 * Hari kerja = Hadir atau Alpha (KIN-33); "Belum ditentukan" dihitung sebagai perkiraan (keputusan owner F4-1 §9 butir 3).
 */
export type DayStatus = 'PRESENT' | 'CLOSED' | 'DAY_OFF' | 'PERMIT' | 'SICK' | 'LEAVE' | 'ALPHA' | 'UNDETERMINED';

export function dayCounts(status: DayStatus | null): 'WORK' | 'ESTIMATE' | 'NO' {
  if (status === 'PRESENT' || status === 'ALPHA') return 'WORK';
  if (status === 'UNDETERMINED') return 'ESTIMATE';
  return 'NO';
}

/** Satu hari satu orang untuk satu tugas: apakah ia terkena tugas itu hari itu, dan status harinya. */
export type DayFact = { date: IsoDate; covered: boolean; status: DayStatus | null };
/** Laporan yang dihitung untuk orang itu (miliknya sendiri atau laporan tim cabangnya hari itu). */
export type ReportFact = { workDate: IsoDate; status: ReportStatus };

export type Slot = {
  key: string; periodStart: IsoDate; workDays: number; estimate: boolean;
  done: boolean; fallen: number; cancelled: number; waiting: boolean;
};

/**
 * Fungsi jatah (KIN-74, WAJ-04): satu fungsi untuk Tugas Saya, Kemajuan Tim, dan rapor. Harian = satu jatah per hari
 * kerja; mingguan/per periode = satu jatah bila ada sedikitnya satu hari kerja sejak terkena. "Dikerjakan" = jatah
 * dengan sedikitnya satu laporan Selesai (dua laporan dalam satu jatah dihitung satu, KIN-42). Hari yang tidak
 * terkena tugas bukan jatah, termasuk laporan di hari itu.
 */
export function slotsFor(kind: TaskKind, days: readonly DayFact[], reports: readonly ReportFact[]): Slot[] {
  const slots = new Map<string, Slot>();
  const covered = new Set<IsoDate>();
  for (const day of days) {
    if (!day.covered) continue;
    covered.add(day.date);
    const counts = dayCounts(day.status);
    if (counts === 'NO') continue;
    const key = slotKeyOf(kind, day.date);
    const slot = slots.get(key) ?? { key, periodStart: slotPeriodStart(kind, key), workDays: 0, estimate: false, done: false, fallen: 0, cancelled: 0, waiting: false };
    // Jatah pasti bila ada sedikitnya satu hari kerja nyata; hanya hari "belum ditentukan" = perkiraan.
    if (slot.workDays === 0) slot.estimate = counts === 'ESTIMATE';
    else if (counts === 'WORK') slot.estimate = false;
    slot.workDays += 1;
    slots.set(key, slot);
  }
  for (const report of reports) {
    if (!covered.has(report.workDate)) continue;
    const slot = slots.get(slotKeyOf(kind, report.workDate));
    if (!slot) continue;
    if (report.status === 'DONE') slot.done = true;
    else if (report.status === 'FALLEN') slot.fallen += 1;
    else if (report.status === 'CANCELLED') slot.cancelled += 1;
    else slot.waiting = true;
  }
  return [...slots.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
}

export type QuotaSummary = { quota: number; done: number; fallen: number; cancelled: number; estimate: boolean };

/** Ringkasan jatah satu periode (jatah yang dihitung di periode itu). */
export function summarize(slots: readonly Slot[], periodStart: IsoDate): QuotaSummary {
  const mine = slots.filter((slot) => slot.periodStart === periodStart);
  return {
    quota: mine.length,
    done: mine.filter((slot) => slot.done).length,
    fallen: mine.reduce((n, slot) => n + slot.fallen, 0),
    cancelled: mine.reduce((n, slot) => n + slot.cancelled, 0),
    estimate: mine.some((slot) => slot.estimate),
  };
}

// ---- Penjaga foto (KIN-35, 75) ----

export type PhotoStamp = { takenAt: Date; receivedAt: Date };

/** Pesan tolak, atau null bila semua foto cukup baru. Foto dengan cap jam di masa depan (> 1 menit) juga ditolak. */
export function photoAgeProblem(photos: readonly PhotoStamp[], maxAgeMinutes: number): string | null {
  for (const photo of photos) {
    const age = photo.receivedAt.getTime() - photo.takenAt.getTime();
    if (age > maxAgeMinutes * 60_000) return `Foto diambil lebih dari ${maxAgeMinutes} menit sebelum dikirim. Ambil ulang dari kamera.`;
    if (age < -60_000) return 'Jam foto tidak cocok dengan jam server. Periksa jam HP, lalu ambil ulang.';
  }
  return null;
}

export function photoCountProblem(count: number, beforeCount: number | null): string | null {
  if (count < 1) return 'Ambil sedikitnya satu foto.';
  if (count > PHOTOS_MAX) return `Paling banyak ${PHOTOS_MAX} foto.`;
  if (beforeCount != null && count !== beforeCount) return `Jumlah foto sesudah harus sama dengan foto sebelum (${beforeCount}).`;
  return null;
}

/** Jam paling cepat foto sesudah boleh dikirim. */
export function afterAllowedAt(beforeAt: Date, gapMinutes: number): Date {
  return new Date(beforeAt.getTime() + gapMinutes * 60_000);
}

/** Laporan hanya untuk hari ini (KIN-34): rangkaian dari hari lain sudah gugur walau mesin gugur belum jalan. */
export function sameWorkDate(workDate: IsoDate, today: IsoDate): boolean {
  return workDate === today;
}

// ---- Isian ----

export type TitleInput = { name: string; photoNeed: string; howTo: string | null };

export function titleProblem(input: TitleInput): string | null {
  if (!input.name.trim()) return 'Judul wajib diisi.';
  if (input.name.trim().length > TITLE_NAME_MAX) return `Judul paling panjang ${TITLE_NAME_MAX} huruf.`;
  if (!PHOTO_NEEDS.includes(input.photoNeed as PhotoNeed)) return 'Kebutuhan foto tidak dikenal.';
  if ((input.howTo ?? '').length > HOW_TO_MAX) return `Keterangan paling panjang ${HOW_TO_MAX} huruf.`;
  return null;
}

export type TaskInput = {
  titleId: number; kind: string; mode: string; photoNeed: string; startsOn: IsoDate; inReport: boolean;
  targets: { branchId: number; positionId: number }[];
  pics: { branchId: number; employeeId: number }[];
};

export function taskProblem(input: TaskInput, today: IsoDate): string | null {
  if (!TASK_KINDS.includes(input.kind as TaskKind)) return 'Jenis tugas tidak dikenal.';
  if (!TASK_MODES.includes(input.mode as TaskMode)) return 'Mode tugas tidak dikenal.';
  if (!PHOTO_NEEDS.includes(input.photoNeed as PhotoNeed)) return 'Kebutuhan foto tidak dikenal.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn)) return 'Tanggal mulai tidak valid.';
  if (input.startsOn < today) return 'Tugas paling cepat mulai hari ini.';
  if (!input.targets.length) return 'Pilih sedikitnya satu jabatan di satu cabang.';
  const keys = new Set(input.targets.map((t) => `${t.branchId}|${t.positionId}`));
  if (keys.size !== input.targets.length) return 'Ada sasaran yang dobel.';
  if (input.mode === 'TEAM') {
    const branches = new Set(input.targets.map((t) => t.branchId));
    const picBranches = new Set(input.pics.map((p) => p.branchId));
    if (picBranches.size !== input.pics.length) return 'Satu cabang hanya satu PIC.';
    for (const branch of branches) if (!picBranches.has(branch)) return 'Tugas tim wajib punya PIC di tiap cabang sasaran.';
    for (const branch of picBranches) if (!branches.has(branch)) return 'PIC harus dari cabang sasaran.';
  } else if (input.pics.length) {
    return 'PIC hanya untuk tugas tim.';
  }
  return null;
}

/** Versi tugas yang berlaku pada tanggal itu (versi terbaru dengan berlaku ≤ tanggal). */
export function versionOn<T extends { version: number; effectiveFrom: IsoDate }>(versions: readonly T[], on: IsoDate): T | null {
  let best: T | null = null;
  for (const v of versions) {
    if (v.effectiveFrom > on) continue;
    if (!best || v.effectiveFrom > best.effectiveFrom || (v.effectiveFrom === best.effectiveFrom && v.version > best.version)) best = v;
  }
  return best;
}

/** PIC cabang pada tanggal itu (baris terbaru dengan berlaku ≤ tanggal). */
export function picOn<T extends { id: number; effectiveFrom: IsoDate }>(rows: readonly T[], on: IsoDate): T | null {
  let best: T | null = null;
  for (const row of rows) {
    if (row.effectiveFrom > on) continue;
    if (!best || row.effectiveFrom > best.effectiveFrom || (row.effectiveFrom === best.effectiveFrom && row.id > best.id)) best = row;
  }
  return best;
}

/** Tugas berjalan pada tanggal itu: sudah mulai dan belum dihentikan. */
export function taskActiveOn(task: { startsOn: IsoDate; stoppedFrom: IsoDate | null }, on: IsoDate): boolean {
  return task.startsOn <= on && (task.stoppedFrom == null || on < task.stoppedFrom);
}

/**
 * Siapa boleh melapor tugas tim hari ini (KIN-37, keputusan owner F4-1 §9 butir 5): PIC; bila PIC tidak hadir
 * (belum absen masuk), anggota yang sudah absen masuk.
 */
export function canReportTeam(input: { isPic: boolean; picPresent: boolean; selfPresent: boolean }): boolean {
  if (input.isPic) return true;
  return !input.picPresent && input.selfPresent;
}
