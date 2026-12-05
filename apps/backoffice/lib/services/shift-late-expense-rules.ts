/**
 * Aturan murni Pengeluaran Susulan (multi laci Tahap 0, spec docs/work/specs/2026-12-04-multi-laci-design.md).
 * Dipisah dari service agar hitungan kas bisa dites tanpa database.
 */

export const LATE_EXPENSE_DECIDER_ROLES: readonly string[] = ['OWNER', 'GM']
export const LATE_EXPENSE_MAX_AMOUNT = 2147483647

export type LateExpenseStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export interface ShiftCashFigures {
  origin: string
  status: string
  totalClosingCashReal: number | null
  totalClosingCashExpected: number | null
  totalVariance: number | null
  settledCashExpected: number | null
}

/** Alasan shift tidak bisa menerima Pengeluaran Susulan, atau null bila boleh. */
export function lateExpenseShiftProblem(shift: Pick<ShiftCashFigures, 'origin' | 'status' | 'totalClosingCashExpected'>): string | null {
  if (shift.origin !== 'POS') return 'Pengeluaran Susulan hanya untuk shift kasir (POS), bukan shift Backoffice'
  if (shift.status === 'OPEN') return 'Shift masih berjalan; catat lewat Pengeluaran Kasir biasa di POS'
  if (shift.status !== 'CLOSED' && shift.status !== 'FORCE_CLOSED') return 'Status shift tidak dikenal'
  if (shift.totalClosingCashExpected == null) return 'Shift ini belum punya angka kas sistem'
  return null
}

/**
 * Angka kas baru sesudah pengeluaran `delta` ditambahkan (delta positif = disetujui) atau ditarik
 * (delta negatif = persetujuan dibatalkan). Kas sistem turun sebesar pengeluaran; selisih tutup shift
 * (hitungan − sistem) naik sebesar yang sama. Angka saat settle disimpan sekali, tidak pernah ditimpa.
 */
export function applyLateExpense(shift: ShiftCashFigures, delta: number) {
  if (shift.totalClosingCashExpected == null) throw new Error('Shift belum punya kas sistem')
  const expected = shift.totalClosingCashExpected - delta
  const variance = shift.totalClosingCashReal != null ? shift.totalClosingCashReal - expected : shift.totalVariance
  return {
    totalClosingCashExpected: expected,
    totalVariance: variance,
    settledCashExpected: shift.settledCashExpected ?? shift.totalClosingCashExpected,
  }
}

/** Rincian kasir (`shift_cashier_breakdown`) ikut menyesuaikan: pengeluaran naik, kas bersih turun. */
export function applyLateExpenseToBreakdown(row: { totalExpenses: number; expectedCash: number | null }, delta: number) {
  return {
    totalExpenses: row.totalExpenses + delta,
    expectedCash: (row.expectedCash ?? 0) - delta,
  }
}

/** Tanggal WIB (YYYY-MM-DD) dari waktu tutup shift; dipakai untuk mencari periode slip gaji. */
export function wibDateOf(date: Date): string {
  return new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10)
}
