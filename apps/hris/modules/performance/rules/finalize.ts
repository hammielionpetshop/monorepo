import type { IsoDate } from './measures';

// Aturan Tetapkan & Catatan Koreksi (spec F4-3 §6–§7, KIN-09, 10, 49, 56, 57, 81). Murni, dites.

/** Saat tombol Tetapkan aktif: tanggal buka tutup slip (29) pukul 00.00 WIB sesudah periode berakhir (§9 no.9). */
export function finalizeOpensAt(periodStart: IsoDate, openDay: number): Date {
  const [y, m] = periodStart.split('-').map(Number);
  // Bulan akhir periode = bulan sesudah bulan awal; 00.00 WIB = 17.00 UTC hari sebelumnya.
  return new Date(Date.UTC(y, m, openDay, -7, 0, 0));
}

/**
 * Jendela Tetapkan. Mode uji staging membuka juga periode berjalan (angka sampai hari ini), supaya Tetapkan bisa
 * dicoba sebelum 29 Desember (spec F4-3 §8); produksi tidak pernah.
 */
export function finalizeWindowOpen(periodStart: IsoDate, currentPeriod: IsoDate, openDay: number, now: Date, testMode: boolean): boolean {
  if (periodStart > currentPeriod) return false;
  if (testMode) return true;
  return now.getTime() >= finalizeOpensAt(periodStart, openDay).getTime();
}

export type Pending = { reports: number; attendance: number; undetermined: number };

/** Sebab rapor bertanda (KIN-81): tidak ikut "Tetapkan semua yang siap", tetap bisa ditetapkan satu per satu. */
export function flagReasons(pending: Pending): string[] {
  const out: string[] = [];
  if (pending.reports > 0) out.push(`${pending.reports} laporan tugas/rak bertanda atau usulan Tidak sah belum diputuskan`);
  if (pending.attendance > 0) out.push(`${pending.attendance} tinjauan, penjelasan absen, atau klaim lembur menunggu`);
  if (pending.undetermined > 0) out.push(`${pending.undetermined} hari belum ditentukan`);
  return out;
}

export type FinalizeRights = {
  actorPersonId: number; actorFullAccess: boolean; canBranch: boolean;
  /** Orang yang rapornya ditetapkan sendiri memegang hak Tetapkan (HR): hanya Pemilik/GM (KIN-49). */
  targetIsFinalizer: boolean;
};

export function finalizeProblem(employeeId: number, rights: FinalizeRights): string | null {
  if (rights.actorPersonId === employeeId) return 'Rapor Anda sendiri ditetapkan orang lain.';
  if (!rights.canBranch) return 'Rapor ini di luar cabang yang boleh Anda tetapkan.';
  if (rights.targetIsFinalizer && !rights.actorFullAccess) return 'Rapor pemegang hak Tetapkan ditetapkan Pemilik/GM.';
  return null;
}

export const CORRECTION_CAUSES = ['ATTENDANCE', 'CASHIER', 'INVALID_REVOKED', 'OTHER'] as const;
export type CorrectionCause = (typeof CORRECTION_CAUSES)[number];
export const CORRECTION_CAUSE_LABELS: Record<CorrectionCause, string> = {
  ATTENDANCE: 'Absen dibetulkan',
  CASHIER: 'Keberatan kasir / minus kas Ditiadakan',
  INVALID_REVOKED: 'Tidak sah dicabut / diubah',
  OTHER: 'Lainnya',
};
export const CORRECTION_REASON_MIN = 15;
export const CORRECTION_REASON_MAX = 500;

export function correctionProblem(cause: string, reason: string): string | null {
  if (!(CORRECTION_CAUSES as readonly string[]).includes(cause)) return 'Pilih sebab koreksi.';
  const text = reason.trim();
  if (text.length < CORRECTION_REASON_MIN) return `Alasan koreksi paling sedikit ${CORRECTION_REASON_MIN} huruf.`;
  if (text.length > CORRECTION_REASON_MAX) return `Alasan koreksi paling banyak ${CORRECTION_REASON_MAX} huruf.`;
  return null;
}

type LineLike = { code: string; name: string; percent: number | null };

/** Sebelum → sesudah per ukuran (KIN-L05 langkah 2). */
export function compareLines(before: readonly LineLike[], after: readonly LineLike[]): { code: string; name: string; before: number | null; after: number | null; changed: boolean }[] {
  const codes = [...new Set([...before.map((l) => l.code), ...after.map((l) => l.code)])];
  return codes.map((code) => {
    const b = before.find((l) => l.code === code);
    const a = after.find((l) => l.code === code);
    const bv = b?.percent ?? null;
    const av = a?.percent ?? null;
    const changed = bv == null || av == null ? bv !== av : Math.abs(bv - av) >= 0.05;
    return { code, name: a?.name ?? b?.name ?? code, before: bv, after: av, changed };
  });
}
