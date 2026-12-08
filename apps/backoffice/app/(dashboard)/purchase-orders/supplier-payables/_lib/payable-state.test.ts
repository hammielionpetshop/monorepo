import { describe, expect, it } from 'vitest'
import { groupPayablesBySupplier } from './payable-state'
import type { SupplierPayable } from '../_components/types'

function bill(over: Partial<SupplierPayable>): SupplierPayable {
  return {
    id: 1, poId: 1, poNumber: 'PO-1', invoiceNumber: null,
    supplierId: 1, supplierName: 'Supplier A', branchId: 10, branchName: 'Toko A',
    totalAmount: 100_000, paidAmount: 0, status: 'UNPAID', createdAt: '2026-11-01T03:00:00.000Z',
    paymentTermDays: 30, dueDate: '2026-12-01', pricePendingItems: 0, estimatedTotal: 100_000,
    payments: [], waiveReason: null, waivedByName: null,
    ...over,
  }
}

describe('groupPayablesBySupplier', () => {
  it('mengelompokkan per supplier lalu per cabang, tanpa tagihan lunas/dihapus', () => {
    const groups = groupPayablesBySupplier([
      bill({ id: 1, totalAmount: 100_000, paidAmount: 40_000, status: 'PARTIAL' }),
      bill({ id: 2, totalAmount: 50_000, dueDate: '2026-12-20', createdAt: '2026-10-01T03:00:00.000Z' }),
      bill({ id: 3, branchId: 11, branchName: 'Toko B', totalAmount: 300_000 }),
      bill({ id: 4, status: 'PAID', paidAmount: 100_000 }),
      bill({ id: 5, status: 'WAIVED' }),
      bill({ id: 6, supplierId: 2, supplierName: 'Supplier B', totalAmount: 10_000 }),
    ], '2026-12-08')

    expect(groups.map(g => g.supplierName)).toEqual(['Supplier A', 'Supplier B'])
    const a = groups[0]
    expect(a.remaining).toBe(410_000)
    expect(a.billCount).toBe(3)
    expect(a.overdueAmount).toBe(360_000)
    expect(a.branches.map(b => b.branchName)).toEqual(['Toko B', 'Toko A'])
    const tokoA = a.branches[1]
    expect(tokoA).toMatchObject({ billCount: 2, remaining: 110_000, overdueCount: 1, overdueAmount: 60_000 })
    expect(tokoA.oldestAt).toBe('2026-10-01T03:00:00.000Z')
  })

  it('tagihan menunggu faktur dihitung terpisah sebagai perkiraan', () => {
    const [g] = groupPayablesBySupplier([
      bill({ id: 1, pricePendingItems: 2, totalAmount: 80_000, estimatedTotal: 120_000 }),
    ], '2026-12-08')
    expect(g).toMatchObject({ billCount: 0, remaining: 0, overdueAmount: 0, waitingCount: 1, waitingEstimate: 120_000 })
    expect(g.branches[0].oldestAt).toBeNull()
  })
})
