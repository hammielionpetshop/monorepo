import { describe, expect, it } from 'vitest'
import { endOfWibDay, isValidDate, outstandingAsOf, reconcileStatus, type PayableHistory } from './supplier-reconcile-calc'

const base: Omit<PayableHistory, 'id' | 'poNumber' | 'createdAt' | 'totalAmount'> = {
  invoiceNumber: null, status: 'UNPAID', waivedAt: null, payments: [], pricePendingItems: 0,
}

describe('Cocokkan Hutang — sisa per tanggal', () => {
  it('akhir hari dihitung dalam WIB', () => {
    expect(endOfWibDay('2026-12-09').toISOString()).toBe('2026-12-09T17:00:00.000Z')
  })

  it('tagihan sesudah tanggal rekap tidak ikut; bayar sesudah tanggal rekap belum mengurangi', () => {
    const rows: PayableHistory[] = [
      { ...base, id: 1, poNumber: 'A', createdAt: new Date('2026-12-01T03:00:00Z'), totalAmount: 1000,
        payments: [{ amount: 300, paidAt: new Date('2026-12-05T05:00:00Z') }, { amount: 700, paidAt: new Date('2026-12-10T05:00:00Z') }] },
      // 9 Des 23.30 WIB = masih tanggal 9
      { ...base, id: 2, poNumber: 'B', createdAt: new Date('2026-12-09T16:30:00Z'), totalAmount: 500 },
      // 10 Des 00.10 WIB = sudah tanggal 10
      { ...base, id: 3, poNumber: 'C', createdAt: new Date('2026-12-09T17:10:00Z'), totalAmount: 800 },
    ]
    const lines = outstandingAsOf(rows, '2026-12-09')
    expect(lines.map(l => [l.poNumber, l.outstanding])).toEqual([['A', 700], ['B', 500]])
  })

  it('tagihan lunas sampai tanggal rekap tidak tampil; dibebaskan sebelum tanggal rekap = 0', () => {
    const rows: PayableHistory[] = [
      { ...base, id: 1, poNumber: 'L', createdAt: new Date('2026-11-01T03:00:00Z'), totalAmount: 100, status: 'PAID',
        payments: [{ amount: 100, paidAt: new Date('2026-11-02T03:00:00Z') }] },
      { ...base, id: 2, poNumber: 'W', createdAt: new Date('2026-11-01T03:00:00Z'), totalAmount: 400, status: 'WAIVED',
        waivedAt: new Date('2026-11-03T03:00:00Z') },
      { ...base, id: 3, poNumber: 'W2', createdAt: new Date('2026-11-01T03:00:00Z'), totalAmount: 900, status: 'WAIVED',
        waivedAt: new Date('2026-12-20T03:00:00Z'), pricePendingItems: 1 },
    ]
    const lines = outstandingAsOf(rows, '2026-12-09')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ poNumber: 'W2', outstanding: 900, pricePending: true })
  })

  it('status cocok hanya bila selisih 0', () => {
    expect(reconcileStatus(1000, 1000)).toEqual({ difference: 0, status: 'MATCHED' })
    expect(reconcileStatus(1000, 700)).toEqual({ difference: 300, status: 'DIFFERENT' })
    expect(reconcileStatus(700, 1000)).toEqual({ difference: -300, status: 'DIFFERENT' })
  })

  it('tanggal tidak valid ditolak', () => {
    expect(isValidDate('2026-12-09')).toBe(true)
    expect(isValidDate('2026-02-31')).toBe(false)
    expect(isValidDate('9-12-2026')).toBe(false)
  })
})
