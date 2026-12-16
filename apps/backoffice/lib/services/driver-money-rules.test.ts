import { describe, expect, it } from 'vitest'
import {
  applyClosures, buildDriverMoneyTrips, depositLeftoverProblem, driverMoneyStartProblem, oldestFirst, openCashPayment, parseDriverMoneySettings, planCashReceipt, planNoteReceipt,
  splitDriverAnswer, spreadCash, type DriverMoneyHit, type DriverMoneyRow,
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

describe('terima tunai per nota', () => {
  // Contoh nyata owner: Diva menitip 500.000 untuk nota 1.792.623 (Toko Pusat) dan 280.000 (Gudang).
  const note = (transactionId: number, bill: number, branchId: number) => ({ transactionId, number: `TRX-${transactionId}`, bill, branchId, branchName: null })
  const diva = { paymentId: 9, store: 'Diva', received: 500_000, notes: [note(1, 1_792_623, 1), note(2, 280_000, 2)] }
  const debts = (r1 = 1_792_623, r2 = 280_000) => new Map([
    [1, { debtId: 11, branchId: 1, remaining: r1, status: 'UNPAID' }], [2, { debtId: 12, branchId: 2, remaining: r2, status: 'UNPAID' }],
  ])
  const state = (received: { transactionId: number; paid: number }[] = [], d = debts()) => [{ paymentId: 9, store: 'Diva', open: openCashPayment(diva, received, d) }]
  const pick = (transactionId: number, paid: number, cash = paid) => ({ paymentId: 9, transactionId, paid, cash })

  it('bagian bawaan urut nota, dan boleh dipindah ke nota lain', () => {
    expect(state()[0].open.notes.map((n) => [n.suggested, n.max])).toEqual([[500_000, 500_000], [0, 280_000]])
    expect(planNoteReceipt(state(), [pick(2, 280_000)])).toMatchObject([{ debtId: 12, branchId: 2, paid: 280_000 }])
    // Sisanya menunggu di nota pertama.
    expect(state([{ transactionId: 2, paid: 280_000 }])[0].open).toMatchObject({ left: 220_000, notes: [{ transactionId: 1, suggested: 220_000 }] })
  })
  it('menolak bagian berlebih, uang lebih, nota dobel, dan sisa titipan yang menggantung', () => {
    expect(() => planNoteReceipt(state(), [pick(2, 280_001)])).toThrow(/paling banyak/)
    expect(() => planNoteReceipt(state(), [pick(1, 500_000), pick(2, 1)])).toThrow(/melebihi uang toko/)
    expect(() => planNoteReceipt(state(), [pick(1, 400_000, 400_001)])).toThrow(/melebihi uang yang dibawa/)
    expect(() => planNoteReceipt(state(), [pick(1, 1), pick(1, 1)])).toThrow(/dua kali/)
    expect(() => planNoteReceipt(state([{ transactionId: 2, paid: 1 }]), [pick(1, 100_000)])).toThrow(/tidak punya nota lagi/)
  })
  it('hanya menahan nota yang bermasalah, nota lain tetap bisa diterima', () => {
    const s = state([], debts(1_792_623, 0))
    expect(s[0].open.notes[0].hold).toBeNull()
    expect(s[0].open.notes[1].hold).toMatch(/sudah dilunasi di kasir/)
    expect(() => planNoteReceipt(s, [pick(2, 1)])).toThrow(/sudah dilunasi di kasir/)
    expect(planNoteReceipt(s, [pick(1, 500_000)])).toHaveLength(1)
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

describe('tanya + tandai', () => {
  const hit = (transactionId: number, open: number, paymentOpen: number): DriverMoneyHit => ({
    key: `TRUCK-9-${transactionId}-${open}`, source: 'TRUCK', paymentId: 9, transactionId, debtId: transactionId * 10, trxNumber: `TRX-${transactionId}`, branchId: 1,
    store: 'Toko A', tripNumber: 'TR-1', carrierName: 'Driver', methodLabel: 'Lunas cash', recordedAt: '', open, paymentOpen, paying: open,
  })
  it('jawaban dari driver tidak menutup lebih dari bagian nota maupun uang toko', () => {
    // Titipan 500.000 untuk dua nota: yang dibayar di kasir 700.000, yang ditutup tetap paling banyak 500.000.
    const out = splitDriverAnswer([hit(1, 400_000, 500_000), hit(2, 300_000, 500_000)], [{ debtId: 10, id: 1, amount: 450_000 }, { debtId: 20, id: 2, amount: 250_000 }])
    expect(out.map((x) => [x.debtPaymentId, x.amount])).toEqual([[1, 400_000], [2, 100_000]])
  })
  it('penutupan mengurangi uang toko dan tagihan notanya; habis = hilang dari daftar', () => {
    const row = { ...base, notes: [...base.notes as [], { transactionId: 6, number: 'TRX-6', bill: 50_000, branchId: 1 }], bill_amount: 150_000, received_amount: 150_000 }
    const [left] = applyClosures([row], [{ source: 'TRUCK', paymentId: 1, transactionId: 5, amount: 100_000 }])
    expect(left).toMatchObject({ received_amount: 50_000, closed_amount: 100_000, notes: [{ transactionId: 6, bill: 50_000 }] })
    expect(applyClosures([base], [{ source: 'TRUCK', paymentId: 1, transactionId: 5, amount: 100_000 }])).toEqual([])
    expect(applyClosures([base], [{ source: 'SELF', paymentId: 1, transactionId: 5, amount: 100_000 }])).toEqual([base])
  })
  it('nota tertua dulu, sisanya deposit; kurang serah dipotong dari baris terakhir', () => {
    expect(oldestFirst(100, [{ debtId: 1, remaining: 60 }, { debtId: 2, remaining: 30 }])).toEqual({ lines: [{ debtId: 1, amount: 60 }, { debtId: 2, amount: 30 }], deposit: 10 })
    expect(spreadCash([{ paid: 60 }, { paid: 30 }], 50).map((l) => l.cash)).toEqual([50, 0])
  })
})

describe('depositLeftoverProblem', () => {
  const note = { trxNumber: 'TRX-1', branchId: 1, remaining: 5_000, carried: false }
  it('sisa titipan boleh jadi deposit hanya bila cabang itu tidak punya nota terbuka', () => {
    expect(depositLeftoverProblem(1, [])).toBeNull()
    expect(depositLeftoverProblem(1, [{ ...note, remaining: 0 }, { ...note, branchId: 2 }])).toBeNull()
    expect(depositLeftoverProblem(1, [note])).toMatch(/masih terbuka Rp5.000/)
    expect(depositLeftoverProblem(1, [{ ...note, carried: true }])).toMatch(/Terima nota itu dulu/)
  })
})
