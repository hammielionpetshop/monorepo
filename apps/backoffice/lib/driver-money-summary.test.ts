import { describe, expect, it } from 'vitest'
import { allocateUses, buildDriverMoneyReport, paidGroups, settlementTotals, type DriverMoneyItem } from './driver-money-summary'
import type { ReceivedReceipt } from '@/lib/services/driver-money'
import type { SettlementLine } from '@/lib/services/deposit-settlement-service'

const line = (id: number, level: number, payer: string, amount: number, paid: boolean, reversed = false, creditor = 'Gudang'): SettlementLine => ({
  id, level, parentId: null, payerBranchName: payer, creditorBranchName: paid ? creditor : null, ibtNumber: paid ? `IBT-${id}` : null,
  ibtDate: paid ? '2026-12-05' : null, amount, paid, reversed,
})

const receipt = (over: Partial<ReceivedReceipt>): ReceivedReceipt => ({
  id: 1, receiptNumber: 'UD-1', kind: 'CASH', source: 'TRUCK', paymentId: null, tripId: 1, tripNumber: 'TR-1', carrierName: 'Budi',
  placeName: 'Brankas', receivedOn: '2026-12-18', expected: 0, received: 0, shortfall: 0, note: null, createdByName: null,
  createdAt: '2026-12-18T03:00:00.000Z', status: 'ACTIVE', cancelReason: null, cancelledAt: null, replacedBy: null, replaces: null,
  lines: [], handover: null, correction: null, settlements: [], ...over,
})

describe('settlementTotals dan paidGroups', () => {
  const lines = [
    line(1, 1, 'Toko Raja', 4_500_000, true),
    line(2, 1, 'Toko Raja', 2_250_000, true),
    line(3, 2, 'Gudang', 1_000_000, true, false, 'Pusat'),
    line(4, 1, 'Toko Raja', 3_250_000, false),
    line(5, 1, 'Toko Raja', 99_000, true, true),
  ]
  it('hanya tingkat 1 yang berlaku; yang diteruskan dan yang dibalik tidak dijumlah', () => {
    expect(settlementTotals(lines)).toEqual({ settled: 6_750_000, free: 3_250_000, bills: 2 })
  })
  it('dikelompokkan per toko pembayar dan toko penerima', () => {
    expect(paidGroups(lines)).toEqual([{ payer: 'Toko Raja', creditor: 'Gudang', count: 2, amount: 6_750_000 }])
  })
})

describe('buildDriverMoneyReport', () => {
  const finance = receipt({
    id: 1, receivedOn: '2026-12-13', received: 10_000_000, shortfall: 0, carrierName: 'Edi',
    lines: [
      { paymentId: 1, trxNumber: 'TRX-1', store: 'Sri Ps Ciamis', branchName: 'Toko Raja', paid: 6_000_000, cash: 6_000_000, deliveredOn: '2026-12-12' },
      { paymentId: 1, trxNumber: 'TRX-2', store: 'Sri Ps Ciamis', branchName: 'Toko Raja', paid: 1_000_000, cash: 1_000_000, deliveredOn: '2026-12-11' },
      { paymentId: 2, trxNumber: 'TRX-3', store: 'Maju Pet', branchName: 'Toko Raja', paid: 3_000_000, cash: 3_000_000, deliveredOn: '2026-12-12' },
    ],
    settlements: [line(1, 1, 'Toko Raja', 6_750_000, true), line(2, 2, 'Gudang', 1_000_000, true, false, 'Pusat'), line(3, 1, 'Toko Raja', 3_250_000, false)],
  })
  const handover = receipt({
    id: 2, receivedOn: '2026-12-15', carrierName: 'Yana', received: 1_553_000, shortfall: 50_000,
    handover: { branchName: 'Toko Markas', acceptedAt: null, acceptedByName: null, shiftNumber: null, report: null },
  })
  const transfer = receipt({ id: 3, kind: 'TRANSFER', carrierName: 'Yana', received: 3_005_000 })
  const cancelled = receipt({ id: 4, status: 'CANCELLED', received: 999_000, settlements: [line(9, 1, 'Toko A', 999_000, true, true)] })

  const r = buildDriverMoneyReport([finance, handover, transfer, cancelled])

  it('total dibagi tiga tempat; Tempat Uang Finance = bayar utang + tetap di sana', () => {
    expect(r.total).toMatchObject({
      receipts: 3, received: 14_558_000, cashToFinance: 10_000_000, cashToBranch: 1_553_000, transfer: 3_005_000,
      shortfall: 50_000, settled: 6_750_000, free: 3_250_000, bills: 1,
    })
    expect(r.total.settled + r.total.free).toBe(r.total.cashToFinance)
    expect(r.financePlaces).toEqual(['Brankas'])
  })

  it('per driver', () => {
    expect(r.drivers.map((d) => [d.name, d.received, d.cashToFinance, d.settled, d.cashToBranch, d.transfer, d.shortfall])).toEqual([
      ['Edi', 10_000_000, 10_000_000, 6_750_000, 0, 0, 0],
      ['Yana', 4_558_000, 0, 0, 1_553_000, 3_005_000, 50_000],
    ])
  })

  it('dropdown per driver: per toko, nota digabung, tanggal kirim paling awal, tujuan uang', () => {
    const edi = r.drivers.find((d) => d.name === 'Edi')!
    expect(edi.items.map((i) => [i.store, i.notes, i.deliveredOn, i.amount, i.destination])).toEqual([
      ['Maju Pet', ['TRX-3'], '2026-12-12', 3_000_000, 'Brankas'],
      ['Sri Ps Ciamis', ['TRX-1', 'TRX-2'], '2026-12-11', 7_000_000, 'Brankas'],
    ])
    expect(r.drivers.find((d) => d.name === 'Yana')!.items).toEqual([])
  })

  it('dipakai untuk: uang toko diambil berurutan dari pelunasan cabangnya; sisanya tetap di Tempat Uang', () => {
    const edi = r.drivers.find((d) => d.name === 'Edi')!
    // Urutan nota: Sri Ps Ciamis (TRX-1 + TRX-2 = 7 jt) lalu Maju Pet (3 jt); pelunasan Toko Raja: utang 6,75 jt lalu bebas 3,25 jt.
    const sri = edi.items.find((i) => i.store === 'Sri Ps Ciamis')!
    const maju = edi.items.find((i) => i.store === 'Maju Pet')!
    expect(sri.uses).toEqual([
      { kind: 'DEBT', creditor: 'Gudang', ibtNumber: 'IBT-1', ibtDate: '2026-12-05', amount: 6_750_000 },
      { kind: 'KEEP', amount: 250_000 },
    ])
    expect(maju.uses).toEqual([{ kind: 'KEEP', amount: 3_000_000 }])
    expect(r.drivers.find((d) => d.name === 'Yana')!.items).toEqual([])
  })
})

describe('allocateUses', () => {
  const item = (store: string, branchName: string, amount: number): DriverMoneyItem => ({
    key: store, store, branchName, deliveredOn: null, receivedOn: '2026-12-15', notes: [], amount, receiptNumber: 'UD-1', tripNumber: 'TR-1',
    destination: 'Brankas', kind: 'FINANCE', uses: [],
  })
  it('nota Gudang tanpa pelunasan: tetap di Tempat Uang; satu utang bisa terbagi ke dua toko cabang yang sama', () => {
    const items = [item('Faiz Ps', 'Toko Pusat', 959_000), item('Berkah Ps', 'Gudang', 6_500_000), item('Sejati Ps', 'Toko Pusat', 342_400)]
    allocateUses(items, [
      line(10, 1, 'Toko Pusat', 1_000_000, true),
      line(11, 1, 'Toko Pusat', 301_400, false),
      line(12, 1, 'Gudang', 6_500_000, false),
    ])
    expect(items.map((i) => i.uses)).toEqual([
      [{ kind: 'DEBT', creditor: 'Gudang', ibtNumber: 'IBT-10', ibtDate: '2026-12-05', amount: 959_000 }],
      [{ kind: 'KEEP', amount: 6_500_000 }],
      [{ kind: 'DEBT', creditor: 'Gudang', ibtNumber: 'IBT-10', ibtDate: '2026-12-05', amount: 41_000 }, { kind: 'KEEP', amount: 301_400 }],
    ])
  })
})
