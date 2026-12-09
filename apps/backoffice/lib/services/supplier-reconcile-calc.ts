// Hitungan Cocokkan Hutang Supplier (tanpa DB) — spec docs/work/specs/2026-12-09-cocokkan-hutang-design.md.

export const SUPPLIER_RECONCILE_SETTING = 'supplier_reconcile_enabled'

export interface PayableHistory {
  id: number
  poNumber: string
  invoiceNumber: string | null
  createdAt: Date
  totalAmount: number
  status: string
  /** Waktu Bebaskan Hutang (audit log); null = tidak dibebaskan / waktunya tidak tercatat. */
  waivedAt: Date | null
  payments: { amount: number; paidAt: Date }[]
  pricePendingItems: number
}

export interface OutstandingLine {
  payableId: number
  poNumber: string
  invoiceNumber: string | null
  createdAt: Date
  outstanding: number
  pricePending: boolean
}

/** Batas akhir hari `asOfDate` (YYYY-MM-DD) dalam WIB = pukul 00.00 WIB hari berikutnya. */
export function endOfWibDay(asOfDate: string): Date {
  const start = new Date(`${asOfDate}T00:00:00+07:00`)
  return new Date(start.getTime() + 24 * 60 * 60 * 1000)
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T12:00:00+07:00`)
  return !Number.isNaN(d.getTime()) && new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10) === value
}

/**
 * Sisa tiap tagihan pada akhir hari `asOfDate` (WIB): tagihan yang sudah dibuat sampai hari itu,
 * dikurangi pembayaran sampai hari itu; tagihan yang dibebaskan sampai hari itu = 0.
 * Nominal tagihan memakai nilai sekarang (Ubah Isi PO sesudahnya ikut terhitung — tidak bisa diputar ulang).
 */
export function outstandingAsOf(payables: PayableHistory[], asOfDate: string): OutstandingLine[] {
  const cutoff = endOfWibDay(asOfDate).getTime()
  const lines: OutstandingLine[] = []
  for (const p of payables) {
    if (p.createdAt.getTime() >= cutoff) continue
    if (p.status === 'WAIVED' && (p.waivedAt === null || p.waivedAt.getTime() < cutoff)) continue
    const paid = p.payments.filter(x => x.paidAt.getTime() < cutoff).reduce((s, x) => s + x.amount, 0)
    const outstanding = p.totalAmount - paid
    if (outstanding === 0) continue
    lines.push({
      payableId: p.id,
      poNumber: p.poNumber,
      invoiceNumber: p.invoiceNumber,
      createdAt: p.createdAt,
      outstanding,
      pricePending: p.pricePendingItems > 0,
    })
  }
  return lines.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.payableId - b.payableId)
}

export function reconcileStatus(systemBalance: number, supplierBalance: number): { difference: number; status: 'MATCHED' | 'DIFFERENT' } {
  const difference = systemBalance - supplierBalance
  return { difference, status: difference === 0 ? 'MATCHED' : 'DIFFERENT' }
}
