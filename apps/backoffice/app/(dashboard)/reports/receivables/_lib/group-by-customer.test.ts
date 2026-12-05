import { describe, it, expect } from 'vitest'
import { groupReceivablesByCustomer } from './group-by-customer'
import type { ReceivableRow } from '../_components/types'

function row(over: Partial<ReceivableRow> & { id: number }): ReceivableRow {
  return {
    customerId: 1,
    customerName: 'Pelanggan A',
    customerCode: null,
    trxNumber: null,
    trxCreatedAt: '2026-11-01T00:00:00Z',
    branchId: 10,
    branchName: 'Cabang X',
    totalAmount: 100,
    paidAmount: 0,
    remainingAmount: 100,
    dueAt: null,
    status: 'UNPAID',
    note: null,
    createdAt: '2026-11-01T00:00:00Z',
    isGrooming: false,
    ...over,
  }
}

describe('groupReceivablesByCustomer', () => {
  const now = new Date('2026-12-04T00:00:00Z').getTime()

  it('memisahkan pelanggan yang sama di cabang berbeda dan hutang tanpa cabang', () => {
    const groups = groupReceivablesByCustomer(
      [row({ id: 1 }), row({ id: 2, branchId: 20, branchName: 'Cabang Y' }), row({ id: 3, branchId: null, branchName: null })],
      now
    )
    expect(groups.map((g) => g.key).sort()).toEqual(['1:10', '1:20', '1:NONE'])
  })

  it('menjumlah sisa, menghitung nota lewat jatuh tempo, dan mencari nota tertua', () => {
    const [g] = groupReceivablesByCustomer(
      [
        row({ id: 1, remainingAmount: 70, trxCreatedAt: '2026-11-10T00:00:00Z', dueAt: '2026-11-20T00:00:00Z' }),
        row({ id: 2, remainingAmount: 30, trxCreatedAt: '2026-10-05T00:00:00Z', dueAt: '2026-12-31T00:00:00Z' }),
        row({ id: 3, remainingAmount: 5, trxCreatedAt: null, createdAt: '2026-09-01T00:00:00Z' }),
      ],
      now
    )
    expect(g.noteCount).toBe(3)
    expect(g.totalRemaining).toBe(105)
    expect(g.overdueCount).toBe(1)
    expect(g.overdueAmount).toBe(70)
    expect(g.oldestAt).toBe('2026-09-01T00:00:00Z')
  })

  it('mengurutkan piutang terbesar lebih dulu', () => {
    const groups = groupReceivablesByCustomer(
      [row({ id: 1, customerId: 1, remainingAmount: 10 }), row({ id: 2, customerId: 2, customerName: 'B', remainingAmount: 50 })],
      now
    )
    expect(groups.map((g) => g.customerId)).toEqual([2, 1])
  })
})
