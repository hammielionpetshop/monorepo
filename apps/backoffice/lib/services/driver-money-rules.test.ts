import { describe, expect, it } from 'vitest'
import { buildDriverMoneyTrips, type DriverMoneyRow } from './driver-money-rules'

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
