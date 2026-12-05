import Big from 'big.js';
import type { SalaryLine } from './salary';

// Gaji 2 jenis (owner 5 Des 2026, spec docs/work/specs/2026-12-05-hris-gaji-mingguan-design.md):
// uang mingguan = tarif harian × hari masuk (tiap Selasa), gaji bulanan = sisanya (tgl 1). Tahap 1 hanya menyimpan isian.

/** Tarif harian tertinggi yang boleh = gaji harian penuh (gaji total ÷ pembagi), dibulatkan ke bawah ke rupiah. */
export function maxDailyRate(total: number, divisor: number): number {
  if (divisor <= 0 || total <= 0) return 0;
  return Number(new Big(total).div(divisor).round(0, Big.roundDown));
}

/**
 * Sebab tarif ditolak, atau null bila boleh. 0 = tidak menerima uang mingguan.
 * Pagar: tarif tidak boleh melebihi gaji harian, supaya uang mingguan sebulan tidak melampaui gaji total.
 */
export function weeklyRateProblem(rate: unknown, total: number | null, divisor: number): string | null {
  if (typeof rate !== 'number' || !Number.isInteger(rate)) return 'Tarif harian harus rupiah bulat.';
  if (rate < 0) return 'Tarif harian tidak boleh minus.';
  if (rate === 0) return null;
  if (total == null || total <= 0) return 'Isi gaji total dulu sebelum tarif harian.';
  const max = maxDailyRate(total, divisor);
  if (rate > max) return `Tarif harian paling besar ${new Intl.NumberFormat('id-ID').format(max)} (gaji total ÷ ${divisor}).`;
  return null;
}

/** Sebab gaji total ditolak, atau null bila boleh. */
export function totalProblem(total: unknown): string | null {
  if (typeof total !== 'number' || !Number.isInteger(total)) return 'Gaji total harus rupiah bulat.';
  if (total <= 0) return 'Gaji total harus lebih dari 0.';
  if (total > 1_000_000_000) return 'Gaji total terlalu besar.';
  return null;
}

/**
 * Isi paket gaji dari gaji total: gaji yang hanya satu komponen diganti nominalnya (komponennya tetap);
 * belum punya gaji → komponen pertama yang aktif. Gaji berisi beberapa komponen tidak diubah di sini (null):
 * harus lewat Ubah Gaji supaya rinciannya tidak hilang.
 */
export function linesFromTotal(current: readonly SalaryLine[] | null, total: number, firstActiveTypeId: number | null): SalaryLine[] | null {
  if (current && current.length > 1) return null;
  const componentTypeId = current?.[0]?.componentTypeId ?? firstActiveTypeId;
  if (componentTypeId == null) return null;
  return [{ componentTypeId, amount: total }];
}

/** Tarif yang berlaku pada tanggal X: tidak dibatalkan, `effectiveFrom` terbesar ≤ X. */
export function rateOn<T extends { effectiveFrom: string; cancelled: boolean }>(rows: readonly T[], date: string): T | null {
  let found: T | null = null;
  for (const row of rows) {
    if (row.cancelled || row.effectiveFrom > date) continue;
    if (!found || row.effectiveFrom > found.effectiveFrom) found = row;
  }
  return found;
}
