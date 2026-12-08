/**
 * Hutang Supplier Tahap 2 — bagi satu pembayaran ke banyak tagihan supplier, mulai dari tagihan
 * paling lama. Murni (tanpa DB) supaya bisa diuji sendiri; dipakai layar (pratinjau) dan server.
 *
 * Keputusan owner 8 Des 2026:
 * - Saldo Supplier (bila dicentang) dipakai DULU ke tagihan paling lama, lalu uang (tunai/transfer)
 *   melanjutkan dari tagihan yang belum tertutup saldo. Satu tagihan bisa mendapat dua bagian.
 * - Uang lebih dari sisa tagihan yang dicentang DITOLAK (tidak ada lebih bayar ke supplier).
 */

export interface SupplierBillToPay {
  id: number
  /** Waktu tagihan dibuat (ISO/Date) — urutan lama → baru. */
  createdAt: string | Date
  /** Sisa tagihan (total − sudah bayar), rupiah bulat. */
  remaining: number
}

export interface SupplierBillAllocation {
  payableId: number
  /** Bagian dari Saldo Supplier. */
  credit: number
  /** Bagian dari uang (tunai/transfer). */
  cash: number
  /** Sisa tagihan sesudah pembayaran ini. */
  remainingAfter: number
}

export interface SupplierBulkPlan {
  allocations: SupplierBillAllocation[]
  totalRemaining: number
  /** Saldo yang benar-benar terpakai (≤ saldo tersedia, ≤ total sisa). */
  creditUsed: number
  cashUsed: number
  /** Uang yang melebihi sisa tagihan sesudah dipotong saldo — harus 0 agar boleh disimpan. */
  cashOver: number
  /** Sisa tagihan dicentang yang belum terbayar (tetap hutang). */
  shortBy: number
}

const time = (v: string | Date) => {
  const t = new Date(v).getTime()
  return Number.isNaN(t) ? 0 : t
}

export function planSupplierBulkPayment(
  bills: SupplierBillToPay[],
  cashAmount: number,
  creditAvailable: number,
): SupplierBulkPlan {
  const ordered = bills
    .filter(b => b.remaining > 0)
    .sort((a, b) => time(a.createdAt) - time(b.createdAt) || a.id - b.id)
  const totalRemaining = ordered.reduce((s, b) => s + b.remaining, 0)

  let credit = Math.min(Math.max(0, Math.round(creditAvailable)), totalRemaining)
  const creditUsed = credit
  const cashWanted = Math.max(0, Math.round(cashAmount))
  let cash = Math.min(cashWanted, totalRemaining - creditUsed)
  const cashUsed = cash

  const allocations: SupplierBillAllocation[] = []
  for (const bill of ordered) {
    let rest = bill.remaining
    const fromCredit = Math.min(credit, rest)
    credit -= fromCredit
    rest -= fromCredit
    const fromCash = Math.min(cash, rest)
    cash -= fromCash
    rest -= fromCash
    if (fromCredit === 0 && fromCash === 0) continue
    allocations.push({ payableId: bill.id, credit: fromCredit, cash: fromCash, remainingAfter: rest })
  }

  return {
    allocations,
    totalRemaining,
    creditUsed,
    cashUsed,
    cashOver: cashWanted - cashUsed,
    shortBy: totalRemaining - creditUsed - cashUsed,
  }
}
