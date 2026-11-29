// Aturan murni tugas sekali jalan (spec F4-1 §6, §7, KIN-38, KIN-49). Tanpa DB; dites di once.test.ts.

import { PHOTO_NEEDS, TASK_MODES, addDays, type IsoDate, type PhotoNeed, type ReportStatus } from './tasks';

export const ONCE_KIND = 'ONCE' as const;
export const ONCE_KIND_LABEL = 'Sekali jalan (bertenggat)';
export const REVIEW_NOTE_MAX = 500;
export const DUE_REASON_MAX = 300;

export type OnceStage = 'PROGRESS' | 'FINAL';
export const STAGE_LABELS: Record<OnceStage, string> = { PROGRESS: 'Progres', FINAL: 'Laporan akhir' };

export type ReviewDecision = 'APPROVED' | 'REVISION';
export const DECISION_LABELS: Record<ReviewDecision, string> = { APPROVED: 'Disetujui', REVISION: 'Minta revisi' };

/** Keadaan satu pelapor (orang, atau cabang untuk tugas tim) pada satu tugas sekali jalan. */
export type OnceState = 'OPEN' | 'WAITING_REVIEW' | 'REVISION' | 'APPROVED';
export const ONCE_STATE_LABELS: Record<OnceState, string> = {
  OPEN: 'Belum laporan akhir', WAITING_REVIEW: 'Menunggu diperiksa', REVISION: 'Diminta revisi', APPROVED: 'Disetujui',
};

/** Laporan akhir/progres satu pelapor: status laporan + keputusan periksanya (bila ada). */
export type OnceReportFact = {
  id: number; stage: OnceStage; status: ReportStatus; workDate: IsoDate; doneAt: Date | null;
  review: { decision: ReviewDecision; note: string | null; at: Date } | null;
};

export type OnceSummary = {
  state: OnceState;
  /** Laporan akhir terbaru yang Selesai (bukan dibatalkan / gugur). */
  latestFinalId: number | null;
  /** Tanggal laporan akhir pertama yang Selesai (dasar Terlambat; revisi tidak menghapusnya). */
  firstFinalDate: IsoDate | null;
  late: boolean;
  revisionNote: string | null;
  progressCount: number;
  /** Ada rangkaian foto yang menunggu foto sesudah. */
  waiting: boolean;
};

export type DueChange = { oldDue: IsoDate; newDue: IsoDate; at: Date };

/** Tenggat yang berlaku pada saat itu: perubahan sesudahnya dikembalikan ke nilai lamanya. */
export function dueAt(currentDue: IsoDate, changes: readonly DueChange[], at: Date): IsoDate {
  const later = changes.filter((c) => c.at.getTime() > at.getTime()).sort((a, b) => a.at.getTime() - b.at.getTime());
  return later[0]?.oldDue ?? currentDue;
}

/**
 * Keadaan tugas sekali jalan untuk satu pelapor. Hanya laporan Selesai yang dihitung; laporan akhir yang dibatalkan
 * atau gugur tidak ada artinya. Terlambat = laporan akhir pertama sesudah tenggat yang berlaku saat itu (spec F4-1
 * §6): revisi dan tenggat yang dimundurkan sesudahnya tidak menghapus catatan telat.
 */
export function onceSummary(
  reports: readonly OnceReportFact[], dueDate: IsoDate, today: IsoDate, changes: readonly DueChange[] = [],
): OnceSummary & { overdue: boolean } {
  const done = reports.filter((r) => r.status === 'DONE');
  const finals = done.filter((r) => r.stage === 'FINAL').sort((a, b) => (a.doneAt?.getTime() ?? 0) - (b.doneAt?.getTime() ?? 0) || a.id - b.id);
  const latest = finals.at(-1) ?? null;
  const first = finals[0] ?? null;
  let state: OnceState = 'OPEN';
  if (latest) state = latest.review == null ? 'WAITING_REVIEW' : latest.review.decision === 'APPROVED' ? 'APPROVED' : 'REVISION';
  return {
    state, latestFinalId: latest?.id ?? null, firstFinalDate: first?.workDate ?? null,
    late: first != null && first.workDate > (first.doneAt ? dueAt(dueDate, changes, first.doneAt) : dueDate),
    revisionNote: state === 'REVISION' ? latest!.review!.note : null,
    progressCount: done.filter((r) => r.stage === 'PROGRESS').length,
    waiting: reports.some((r) => r.status === 'WAITING_AFTER'),
    overdue: first == null && today > dueDate,
  };
}

/** Tahap yang boleh dilapor sekarang: progres selama belum disetujui; laporan akhir bila belum ada / diminta revisi. */
export function stageProblem(state: OnceState, stage: OnceStage): string | null {
  if (state === 'APPROVED') return 'Laporan akhir tugas ini sudah disetujui.';
  if (stage === 'FINAL' && state === 'WAITING_REVIEW') return 'Laporan akhir sebelumnya masih menunggu diperiksa.';
  return null;
}

/** Pemeriksa bukan pelapornya sendiri (KIN-49). */
export function reviewProblem(input: { reviewerPersonId: number; reporterId: number; allowed: boolean; decision: string; note: string | null }): string | null {
  if (input.reviewerPersonId === input.reporterId) return 'Laporan sendiri tidak bisa Anda periksa.';
  if (!input.allowed) return 'Anda tidak berhak memeriksa laporan akhir ini.';
  if (input.decision !== 'APPROVED' && input.decision !== 'REVISION') return 'Keputusan tidak dikenal.';
  const note = input.note?.trim() ?? '';
  if (input.decision === 'REVISION' && note.length < 3) return 'Tulis catatan revisi (paling sedikit 3 huruf).';
  if (note.length > REVIEW_NOTE_MAX) return `Catatan paling panjang ${REVIEW_NOTE_MAX} huruf.`;
  return null;
}

/** Hari kerja Senin–Sabtu yang sudah lewat sejak `from` sampai `today` (tanpa menghitung hari `from`). */
export function workdaysSince(from: IsoDate, today: IsoDate): number {
  let n = 0;
  for (let d = addDays(from, 1); d <= today; d = addDays(d, 1)) {
    if (new Date(`${d}T00:00:00Z`).getUTCDay() !== 0) n += 1;
  }
  return n;
}

export type OnceTaskInput = {
  titleId: number; mode: string; photoNeed: string; startsOn: IsoDate; dueDate: IsoDate;
  targets: { branchId: number; positionId: number }[];
  people: { employeeId: number; branchId: number }[];
  pics: { branchId: number; employeeId: number }[];
};

export function onceTaskProblem(input: OnceTaskInput, today: IsoDate): string | null {
  if (!TASK_MODES.includes(input.mode as never)) return 'Mode tugas tidak dikenal.';
  if (!PHOTO_NEEDS.includes(input.photoNeed as PhotoNeed)) return 'Kebutuhan foto tidak dikenal.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn) || !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) return 'Tanggal tidak valid.';
  if (input.startsOn < today) return 'Tugas paling cepat mulai hari ini.';
  if (input.dueDate < input.startsOn) return 'Tenggat tidak boleh sebelum tanggal mulai.';
  if (input.targets.length && input.people.length) return 'Pilih salah satu: sasaran jabatan per cabang, atau orang tertentu.';
  if (!input.targets.length && !input.people.length) return 'Pilih sasaran: jabatan per cabang atau orang tertentu.';
  if (new Set(input.people.map((p) => p.employeeId)).size !== input.people.length) return 'Ada orang yang dobel.';
  if (new Set(input.targets.map((t) => `${t.branchId}|${t.positionId}`)).size !== input.targets.length) return 'Ada sasaran yang dobel.';
  if (input.mode === 'TEAM') {
    if (input.people.length) return 'Tugas tim memakai sasaran jabatan per cabang, bukan orang tertentu.';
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

export function dueChangeProblem(input: { oldDue: IsoDate; newDue: IsoDate; startsOn: IsoDate; reason: string }, today: IsoDate): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.newDue)) return 'Tenggat tidak valid.';
  if (input.newDue === input.oldDue) return 'Tenggat baru sama dengan yang lama.';
  if (input.newDue < today) return 'Tenggat baru paling cepat hari ini.';
  if (input.newDue < input.startsOn) return 'Tenggat tidak boleh sebelum tanggal mulai.';
  const reason = input.reason.trim();
  if (reason.length < 3 || reason.length > DUE_REASON_MAX) return `Tulis alasan ubah tenggat (3–${DUE_REASON_MAX} huruf).`;
  return null;
}

// ---- Pengingat (spec F4-1 §7) ----

/** Jam WIB (menit sejak 00.00) dari sebuah waktu. */
export function wibMinutes(now: Date): number {
  const wib = new Date(now.getTime() + 7 * 3600_000);
  return wib.getUTCHours() * 60 + wib.getUTCMinutes();
}

/** "HH:MM[:SS]" → menit sejak 00.00. */
export function clockMinutes(clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** Pengingat tugas harian: mulai 2 jam sebelum jam pulang shift hari itu. Shift lewat tengah malam = jam pulang dianggap 23.59. */
export function dailyReminderDue(nowMinutes: number, shift: { start: string; end: string } | null): boolean {
  if (!shift) return false;
  const start = clockMinutes(shift.start);
  let end = clockMinutes(shift.end);
  if (end <= start) end = 24 * 60 - 1;
  return nowMinutes >= end - 120;
}

/**
 * Pengingat tugas mingguan/per periode: hari terakhir jatahnya. Jadwal libur ke depan tidak dibaca, jadi dipakai
 * hari terakhir kalender jatah itu (Minggu, atau tanggal 25) dan sehari sebelumnya.
 */
export function slotEndingSoon(today: IsoDate, slotLastDay: IsoDate): boolean {
  return today === slotLastDay || addDays(today, 1) === slotLastDay;
}

/** Pengingat foto sesudah mulai pukul 21.00 WIB. */
export const AFTER_REMINDER_MINUTES = 21 * 60;
/** Pengingat tenggat (H-1 dan hari H) mulai pukul 07.00 WIB. */
export const DUE_REMINDER_MINUTES = 7 * 60;

export function dueReminder(today: IsoDate, dueDate: IsoDate, nowMinutes: number): 'TOMORROW' | 'TODAY' | null {
  if (nowMinutes < DUE_REMINDER_MINUTES) return null;
  if (today === dueDate) return 'TODAY';
  if (addDays(today, 1) === dueDate) return 'TOMORROW';
  return null;
}
