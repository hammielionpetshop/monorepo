import { describe, expect, it } from 'vitest'
import { settlementTotals, summarizeDriverMoney } from './driver-money-summary'
import type { ReceivedReceipt } from '@/lib/services/driver-money'
import type { SettlementLine } from '@/lib/services/deposit-settlement-service'

const line = (id: number, level: number, payer: string, amount: number, paid: boolean, reversed = false): SettlementLine => ({
  id, level, parentId: null, payerBranchName: payer, creditorBranchName: paid ? 'Gudang' : null, ibtNumber: paid ? `IBT-${id}` : null,
  amount, paid, reversed,
})

const receipt = (over: Partial<ReceivedReceipt>): ReceivedReceipt => ({
  id: 1, receiptNumber: 'UD-1', kind: 'CASH', source: 'TRUCK', paymentId: null, tripId: 1, tripNumber: 'TR-1', carrierName: 'Budi',
  placeName: 'Brankas', receivedOn: '2026-12-18', expected: 0, received: 0, shortfall: 0, note: null, createdByName: null,
  createdAt: '2026-12-18T03:00:00.000Z', status: 'ACTIVE', cancelReason: null, cancelledAt: null, replacedBy: null, replaces: null,
  lines: [], handover: null, correction: null, settlements: [], ...over,
})

describe('settlementTotals', () => {
  it('memisahkan pelunasan, setoran bebas, dan yang diteruskan; yang dibalik tidak dihitung', () => {
    const t = settlementTotals([
      line(1, 1, 'Toko A', 700_000, true),
      line(2, 2, 'Gudang', 300_000, true),
      line(3, 1, 'Toko A', 250_000, false),
      line(4, 1, 'Toko A', 99_000, true, true),
    ])
    expect(t).toEqual({ settled: 700_000, free: 250_000, forwarded: 300_000, bills: 2 })
  })
})

describe('summarizeDriverMoney', () => {
  const finance = receipt({
    id: 1, received: 950_000, expected: 1_000_000, shortfall: 50_000,
    lines: [
      { paymentId: 1, trxNumber: 'TRX-1', store: 'Toko X', branchName: 'Toko A', paid: 600_000, cash: 600_000 },
      { paymentId: 2, trxNumber: 'TRX-2', store: 'Toko Y', branchName: 'Toko B', paid: 400_000, cash: 350_000 },
    ],
    settlements: [line(1, 1, 'Toko A', 600_000, true), line(2, 1, 'Toko B', 350_000, false)],
  })
  const handover = receipt({
    id: 2, carrierName: 'Andi', received: 200_000, expected: 200_000,
    handover: { branchName: 'Toko A', acceptedAt: null, acceptedByName: null, shiftNumber: null, report: null },
    lines: [{ paymentId: 3, trxNumber: 'TRX-3', store: 'Toko Z', branchName: 'Toko A', paid: 200_000, cash: 200_000 }],
  })
  const transfer = receipt({
    id: 3, kind: 'TRANSFER', received: 300_000, expected: 300_000,
    lines: [{ paymentId: 4, trxNumber: 'TRX-4', store: 'Toko W', branchName: 'Toko B', paid: 300_000, cash: 300_000 }],
  })
  const cancelled = receipt({ id: 4, status: 'CANCELLED', received: 999_000, settlements: [line(9, 1, 'Toko A', 999_000, true, true)] })

  const s = summarizeDriverMoney([finance, handover, transfer, cancelled])

  it('total hanya penerimaan yang berlaku, dipisah menurut tujuan uang', () => {
    expect(s.total).toMatchObject({
      receipts: 3, received: 1_450_000, cashToFinance: 950_000, cashToBranch: 200_000, transfer: 300_000,
      shortfall: 50_000, settled: 600_000, free: 350_000, forwarded: 0, bills: 1,
    })
  })

  it('per driver', () => {
    expect(s.byDriver.map((d) => [d.name, d.receipts, d.received, d.settled])).toEqual([
      ['Budi', 2, 1_250_000, 600_000],
      ['Andi', 1, 200_000, 0],
    ])
  })

  it('per cabang: uang menurut cabang nota, pelunasan menurut cabang yang utangnya dibayar', () => {
    const a = s.byBranch.find((b) => b.name === 'Toko A')!
    const b = s.byBranch.find((x) => x.name === 'Toko B')!
    expect([a.cashToFinance, a.cashToBranch, a.settled, a.free, a.shortfall]).toEqual([600_000, 200_000, 600_000, 0, 0])
    expect([b.cashToFinance, b.transfer, b.settled, b.free, b.shortfall]).toEqual([350_000, 300_000, 0, 350_000, 50_000])
  })
})
