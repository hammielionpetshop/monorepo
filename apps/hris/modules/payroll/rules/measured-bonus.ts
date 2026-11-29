// Aturan murni pintu tulis Bonus Terukur di Buku Bonus (spec F4-4 §6–§7, KIN-63, GAJ-90). Tanpa DB.

import type { BonusStatus } from './bonus';

/** Baris Buku Bonus Bonus Terukur yang masih hidup untuk satu aturan + orang + periode asal. */
export type MeasuredRow = { id: number; status: BonusStatus; amount: number };

/** Sudah keluar lewat slip tertutup / dibayar di luar slip / hangus: tidak bisa ditarik, dikoreksi dengan baris baru. */
const SETTLED: readonly BonusStatus[] = ['IN_SLIP', 'PAID_OUTSIDE', 'FORFEITED'];

export type MeasuredPlan = {
  /** Menunggu/Ditahan → Ditolak otomatis. */
  reject: number[];
  /** Disahkan, slip belum ditutup → Dibatalkan. */
  cancel: number[];
  /** Baris baru: `late` = bonus susulan (ke periode berjalan) karena periode asal sudah keluar lewat slip. */
  create: { amount: number; late: boolean } | null;
  /** Baris koreksi bonus minus (Disahkan, periode berjalan). */
  correction: number | null;
};

const NOTHING: MeasuredPlan = { reject: [], cancel: [], create: null, correction: null };

/**
 * Menyamakan Buku Bonus dengan nominal hasil penilaian terbaru (`desired`, 0 = tidak ada bonus). Baris yang belum
 * keluar diganti (Ditolak/Dibatalkan + baris baru); yang sudah keluar lewat slip disusul (plus) atau dikoreksi (minus).
 */
export function planMeasured(rows: readonly MeasuredRow[], desired: number): MeasuredPlan {
  const live = rows.filter((r) => r.status !== 'CANCELLED' && r.status !== 'REJECTED');
  const settled = live.filter((r) => SETTLED.includes(r.status));
  const open = live.filter((r) => !SETTLED.includes(r.status));
  const settledSum = settled.reduce((n, r) => n + r.amount, 0);
  const openSum = open.reduce((n, r) => n + r.amount, 0);
  // Tidak berubah: biarkan baris yang ada (Tetapkan ulang / koreksi tanpa perubahan bonus tidak membuat baris kedua).
  if (settledSum + openSum === desired) return NOTHING;
  const reject = open.filter((r) => r.status === 'PENDING' || r.status === 'HELD').map((r) => r.id);
  const cancel = open.filter((r) => r.status === 'APPROVED').map((r) => r.id);
  if (!settled.length) return { reject, cancel, create: desired > 0 ? { amount: desired, late: false } : null, correction: null };
  const diff = desired - settledSum;
  return {
    reject, cancel,
    create: diff > 0 ? { amount: diff, late: true } : null,
    correction: diff < 0 ? diff : null,
  };
}

/** Kunci asal: baris pertama `MEASURED:<aturan>:<orang>:<periode>`, baris pengganti diberi akhiran id hasilnya. */
export const measuredOriginPrefix = (ruleId: number, employeeId: number, periodStart: string) => `MEASURED:${ruleId}:${employeeId}:${periodStart}`;
