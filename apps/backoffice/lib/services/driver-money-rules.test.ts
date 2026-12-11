import { describe, expect, it } from 'vitest'
import {
  allocateReceived, buildDriverMoneyTrips, driverMoneyStartProblem, parseDriverMoneySettings, planCashReceipt, type DriverMoneyRow,
} from './driver-money-rules'

const base: DriverMoneyRow = {
  source: 'TRUCK', payment_id: 1, trip_id: 10, trip_number: 'TR-261211-1', trip_done: true, trip_finished_at: '2026-12-07T10:00:00Z',
  store: 'Toko A', kasir_branch_id: null, method: 'CASH', bill_amount: 100_000, received_amount: 100_000,
  proof_file_id: null, stop_id: null, recorded_at: '2026-12-07T03:00:00Z', carrier_name: 'Driver', crew_names: 'Driver, Kenek',
  notes: [{ transactionId: 5, number: 'TRX-5', bill: 100_000, branchId: 1 }], branch_cash_received_at: null, branch_cash_receiver_name: null,
}
const opts = { branchNames: new Map([[1, 'Gudang'], [2, 'Toko Raja']]), webBase: 'https://logistik.test', branchId: null, now: new Date('2026-12-11T05:00:00Z') }

describe('buildDriverMoneyTrips', () => {
  it('mengelompokkan per trip, memisah trip Selesai dan berjalan, menjumlah tunai & transfer', () => {
    const rows: DriverMoneyRow[] = [
      base,
      { ...base, payment_id: 2, method: 'TRANSFER', proof_file_id: 'abc', received_amount: 50_000, bill_amount: 50_000 },
      { ...base, payment_id: 3, method: 'PARTIAL', received_amount: 30_000, bill_amount: 80_000 },
      { ...base, source: 'SELF', payment_id: 1, trip_id: 10, trip_number: 'AS-1', trip_done: false, stop_id: 7, kasir_branch_id: 2, method: 'TRANSFER', proof_file_id: 'x' },
    ]
    const { ready, running } = buildDriverMoneyTrips(rows, opts)
    expect(ready).toHaveLength(1)
    expect(ready[0].cashTotal).toBe(130_000)
    expect(ready[0].transferTotal).toBe(50_000)
    expect(ready[0].tripUrl).toBe('https://logistik.test/logistics/trips/10')
    expect(ready[0].payments[1].proofUrl).toBe('https://logistik.test/api/logistics/photo?trip=10&file=abc')
    expect(ready[0].payments[0].notes[0].branchName).toBe('Gudang')
    expect(running).toHaveLength(1)
    expect(running[0].payments[0].proofUrl).toBe('https://logistik.test/api/logistics/self-photo?trip=10&kind=proof&stop=7')
    expect(running[0].tripUrl).toBeNull()
    expect(running[0].branchName).toBe('Toko Raja')
  })

  it('merah hanya untuk trip Selesai yang lebih dari 3 hari', () => {
    const { ready, running } = buildDriverMoneyTrips([base, { ...base, trip_id: 11, trip_done: false }], opts)
    expect(ready[0].payments[0].days).toBe(4)
    expect(ready[0].payments[0].red).toBe(true)
    expect(running[0].payments[0].red).toBe(false)
  })

  it('akses satu cabang hanya melihat uang yang notanya milik cabang itu; tanpa alamat web tanpa tautan', () => {
    const rows = [base, { ...base, payment_id: 9, trip_id: 12, notes: [{ transactionId: 6, number: 'TRX-6', bill: 1, branchId: 2 }] }]
    const { ready } = buildDriverMoneyTrips(rows, { ...opts, branchId: 2, webBase: null })
    expect(ready.map((t) => t.tripId)).toEqual([12])
    expect(ready[0].tripUrl).toBeNull()
  })
})

describe('planCashReceipt (tahap 2)', () => {
  const debt = (debtId: number, remaining: number, branchId = 1) => ({ debtId, branchId, remaining, status: remaining > 0 ? 'UNPAID' : 'PAID' })
  it('membagi tunai toko ke nota urut tagihan', () => {
    const plan = planCashReceipt(
      [{ paymentId: 5, store: 'Toko A', received: 150_000, notes: [
        { transactionId: 1, number: 'N1', bill: 100_000, branchId: 1 },
        { transactionId: 2, number: 'N2', bill: 80_000, branchId: 2 },
      ] }],
      new Map([[1, debt(11, 100_000)], [2, debt(12, 80_000, 2)]]),
    )
    expect(plan.holds).toEqual([])
    expect(plan.lines.map((l) => [l.debtId, l.branchId, l.paid])).toEqual([[11, 1, 100_000], [12, 2, 50_000]])
    expect(plan.expected).toBe(150_000)
  })
  it('menahan nota yang sisa piutangnya sudah turun (dilunasi di kasir)', () => {
    const plan = planCashReceipt(
      [{ paymentId: 5, store: 'Toko A', received: 100_000, notes: [{ transactionId: 1, number: 'N1', bill: 100_000, branchId: 1 }] }],
      new Map([[1, debt(11, 0)]]),
    )
    expect(plan.lines).toEqual([])
    expect(plan.holds[0]).toContain('kemungkinan sudah dilunasi di kasir')
  })
  it('menahan nota tanpa piutang dan uang melebihi tagihan', () => {
    const plan = planCashReceipt(
      [{ paymentId: 5, store: 'Toko A', received: 120_000, notes: [{ transactionId: 1, number: 'N1', bill: 100_000, branchId: 1 }] }],
      new Map([[1, null]]),
    )
    expect(plan.holds).toHaveLength(2)
  })
})

describe('allocateReceived (tahap 2)', () => {
  it('kurang serah dipotong dari baris terakhir', () => {
    expect(allocateReceived([100, 50, 30], 120)).toEqual([100, 20, 0])
  })
  it('utuh bila tidak kurang', () => {
    expect(allocateReceived([100, 50], 150)).toEqual([100, 50])
  })
  it('menolak uang lebih', () => {
    expect(() => allocateReceived([100], 101)).toThrow()
  })
})

describe('tanggal mulai Uang Driver', () => {
  it('membaca pengaturan; rusak / kosong = tanpa tanggal', () => {
    expect(parseDriverMoneySettings(null)).toEqual({ startDate: null })
    expect(parseDriverMoneySettings('{"startDate":"2026-12-14"}')).toEqual({ startDate: '2026-12-14' })
    expect(parseDriverMoneySettings('{"startDate":"2026-02-30"}')).toEqual({ startDate: null })
    expect(parseDriverMoneySettings('bukan json')).toEqual({ startDate: null })
  })
  it('tanggal harus nyata dan paling jauh 31 hari ke depan', () => {
    expect(driverMoneyStartProblem('2026-12-14', '2026-12-11')).toBeNull()
    expect(driverMoneyStartProblem('2026-12-01', '2026-12-11')).toBeNull()
    expect(driverMoneyStartProblem('2026-13-01', '2026-12-11')).toMatch(/tidak valid/)
    expect(driverMoneyStartProblem('2027-01-11', '2026-12-11')).toBeNull()
    expect(driverMoneyStartProblem('2027-01-12', '2026-12-11')).toMatch(/31 hari/)
  })
})
