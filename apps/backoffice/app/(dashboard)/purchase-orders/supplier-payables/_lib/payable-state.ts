import { dueState } from '@/lib/supplier-due-date'
import type { SupplierPayable } from '../_components/types'

export const isOpen = (p: SupplierPayable) => p.status === 'UNPAID' || p.status === 'PARTIAL'
// Harga faktur belum lengkap: nominalnya masih perkiraan, jadi dipisah dari hutang pasti dan
// belum bisa dibayar (DP ditulis saat faktur diisi — keputusan owner).
export const isWaiting = (p: SupplierPayable) => isOpen(p) && p.pricePendingItems > 0
export const isPayable = (p: SupplierPayable) => isOpen(p) && p.pricePendingItems === 0
// Bebaskan hutang hanya untuk tagihan final yang belum dibayar sama sekali (sama dengan server).
export const isWaivable = (p: SupplierPayable) => p.status === 'UNPAID' && p.paidAmount === 0 && p.pricePendingItems === 0
export const remainingOf = (p: SupplierPayable) => Math.max(p.totalAmount - p.paidAmount, 0)
export const isOverdue = (p: SupplierPayable, today: string) => isPayable(p) && dueState(p.dueDate, today) === 'OVERDUE'

/** Satu supplier di satu cabang — satu baris di bawah nama supplier (keputusan owner 8 Des). */
export interface SupplierBranchGroup {
  /** `supplierId:branchId` */
  key: string
  supplierId: number
  branchId: number
  branchName: string
  /** Tagihan yang sudah bisa dibayar (harga faktur lengkap) dan belum lunas. */
  billCount: number
  /** Waktu terima (ISO) tagihan belum lunas paling lama; null = hanya ada tagihan menunggu faktur. */
  oldestAt: string | null
  overdueCount: number
  overdueAmount: number
  remaining: number
  /** Tagihan menunggu faktur: belum bisa dibayar, nominal masih perkiraan. */
  waitingCount: number
  waitingEstimate: number
}

export interface SupplierGroup {
  supplierId: number
  supplierName: string
  billCount: number
  overdueCount: number
  overdueAmount: number
  remaining: number
  waitingCount: number
  waitingEstimate: number
  branches: SupplierBranchGroup[]
}

/**
 * Hutang Supplier per supplier: tagihan belum lunas dikelompokkan per supplier, lalu per cabang.
 * Tagihan lunas/dihapus tidak dihitung. Urutan: sisa hutang terbesar dulu (supplier & cabang).
 */
export function groupPayablesBySupplier(payables: SupplierPayable[], today: string): SupplierGroup[] {
  const suppliers = new Map<number, SupplierGroup>()
  const branchMap = new Map<string, SupplierBranchGroup>()

  for (const p of payables) {
    if (!isOpen(p)) continue
    let s = suppliers.get(p.supplierId)
    if (!s) {
      s = {
        supplierId: p.supplierId,
        supplierName: p.supplierName ?? '-',
        billCount: 0, overdueCount: 0, overdueAmount: 0, remaining: 0, waitingCount: 0, waitingEstimate: 0,
        branches: [],
      }
      suppliers.set(p.supplierId, s)
    }
    const key = `${p.supplierId}:${p.branchId}`
    let b = branchMap.get(key)
    if (!b) {
      b = {
        key, supplierId: p.supplierId, branchId: p.branchId, branchName: p.branchName ?? `Cabang #${p.branchId}`,
        billCount: 0, oldestAt: null, overdueCount: 0, overdueAmount: 0, remaining: 0, waitingCount: 0, waitingEstimate: 0,
      }
      branchMap.set(key, b)
      s.branches.push(b)
    }

    if (isWaiting(p)) {
      const est = Math.max(p.estimatedTotal - p.paidAmount, 0)
      b.waitingCount += 1
      b.waitingEstimate += est
      s.waitingCount += 1
      s.waitingEstimate += est
      continue
    }
    const rest = remainingOf(p)
    b.billCount += 1
    b.remaining += rest
    s.billCount += 1
    s.remaining += rest
    if (!b.oldestAt || Date.parse(p.createdAt) < Date.parse(b.oldestAt)) b.oldestAt = p.createdAt
    if (isOverdue(p, today)) {
      b.overdueCount += 1
      b.overdueAmount += rest
      s.overdueCount += 1
      s.overdueAmount += rest
    }
  }

  const byRemaining = <T extends { remaining: number; waitingEstimate: number }>(a: T, b: T) =>
    b.remaining - a.remaining || b.waitingEstimate - a.waitingEstimate
  const list = [...suppliers.values()]
  for (const s of list) s.branches.sort((a, b) => byRemaining(a, b) || a.branchName.localeCompare(b.branchName, 'id'))
  return list.sort((a, b) => byRemaining(a, b) || a.supplierName.localeCompare(b.supplierName, 'id'))
}
