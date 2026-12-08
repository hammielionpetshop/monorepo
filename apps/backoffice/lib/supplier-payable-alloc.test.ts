import { describe, expect, it } from 'vitest'
import { planSupplierBulkPayment } from './supplier-payable-alloc'

const bills = [
  { id: 3, createdAt: '2026-11-25T03:00:00Z', remaining: 1_800_000 },
  { id: 1, createdAt: '2026-11-02T03:00:00Z', remaining: 1_500_000 },
  { id: 2, createdAt: '2026-11-10T03:00:00Z', remaining: 1_200_000 },
]

describe('planSupplierBulkPayment', () => {
  it('membagi uang mulai tagihan paling lama, sisa tetap hutang', () => {
    const p = planSupplierBulkPayment(bills, 2_000_000, 0)
    expect(p.allocations).toEqual([
      { payableId: 1, credit: 0, cash: 1_500_000, remainingAfter: 0 },
      { payableId: 2, credit: 0, cash: 500_000, remainingAfter: 700_000 },
    ])
    expect(p.shortBy).toBe(2_500_000)
    expect(p.cashOver).toBe(0)
  })

  it('memotong saldo supplier dulu, lalu uang melanjutkan di tagihan yang sama', () => {
    const p = planSupplierBulkPayment(bills, 2_000_000, 250_000)
    expect(p.allocations).toEqual([
      { payableId: 1, credit: 250_000, cash: 1_250_000, remainingAfter: 0 },
      { payableId: 2, credit: 0, cash: 750_000, remainingAfter: 450_000 },
    ])
    expect(p.creditUsed + p.cashUsed + p.shortBy).toBe(p.totalRemaining)
  })

  it('saldo lebih besar dari sisa tagihan hanya terpakai sebesar sisa', () => {
    const p = planSupplierBulkPayment([{ id: 9, createdAt: '2026-11-01', remaining: 100_000 }], 0, 500_000)
    expect(p.creditUsed).toBe(100_000)
    expect(p.allocations).toEqual([{ payableId: 9, credit: 100_000, cash: 0, remainingAfter: 0 }])
  })

  it('uang lebih dari sisa (sesudah saldo) dilaporkan sebagai cashOver', () => {
    const p = planSupplierBulkPayment(bills, 4_400_000, 200_000)
    expect(p.creditUsed).toBe(200_000)
    expect(p.cashUsed).toBe(4_300_000)
    expect(p.cashOver).toBe(100_000)
    expect(p.shortBy).toBe(0)
  })

  it('tagihan tanpa sisa dilewati dan urutan sama tanggal memakai id', () => {
    const p = planSupplierBulkPayment(
      [
        { id: 5, createdAt: '2026-11-01', remaining: 100 },
        { id: 4, createdAt: '2026-11-01', remaining: 100 },
        { id: 6, createdAt: '2026-10-01', remaining: 0 },
      ],
      150,
      0,
    )
    expect(p.allocations.map(a => [a.payableId, a.cash])).toEqual([[4, 100], [5, 50]])
  })
})
