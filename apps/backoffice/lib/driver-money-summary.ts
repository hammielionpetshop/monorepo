import Big from 'big.js'
import type { ReceivedReceipt } from '@/lib/services/driver-money'
import type { SettlementLine } from '@/lib/services/deposit-settlement-service'

// Ringkasan "Sudah diterima" di tab Uang Driver: ke mana uangnya dan berapa yang otomatis melunasi utang antar cabang.
// Murni di layar, dari penerimaan yang tampil (ikut Filter). Penerimaan yang dibatalkan tidak dihitung.

export type SettlementTotals = {
  /** Uang cabang penyetor (tingkat 1) yang melunasi tagihan internal. */
  settled: number
  /** Uang tingkat 1 yang tidak dipakai melunasi (tidak ada utang terbuka): tetap uang kantor. */
  free: number
  /** Uang yang diteruskan cabang pemasok untuk melunasi utangnya sendiri (tingkat 2 dst). */
  forwarded: number
  /** Jumlah baris tagihan yang dilunasi, semua tingkat. */
  bills: number
}

export type DriverMoneyTotals = SettlementTotals & {
  receipts: number
  received: number
  cashToFinance: number
  cashToBranch: number
  transfer: number
  shortfall: number
}

export type DriverMoneyGroupRow = DriverMoneyTotals & { name: string }

export type DriverMoneySummary = {
  total: DriverMoneyTotals
  byDriver: DriverMoneyGroupRow[]
  byBranch: DriverMoneyGroupRow[]
}

const zero = (): DriverMoneyTotals => ({
  receipts: 0, received: 0, cashToFinance: 0, cashToBranch: 0, transfer: 0, shortfall: 0, settled: 0, free: 0, forwarded: 0, bills: 0,
})

const add = (a: number, b: number) => Number(new Big(a).plus(b))

/** Pelunasan yang masih berlaku (yang sudah dibalik tidak dihitung). */
export function settlementTotals(lines: SettlementLine[]): SettlementTotals {
  const t: SettlementTotals = { settled: 0, free: 0, forwarded: 0, bills: 0 }
  for (const l of lines) {
    if (l.reversed) continue
    if (l.paid) t.bills += 1
    if (l.level > 1) { if (l.paid) t.forwarded = add(t.forwarded, l.amount); continue }
    if (l.paid) t.settled = add(t.settled, l.amount)
    else t.free = add(t.free, l.amount)
  }
  return t
}

function addSettlements(t: DriverMoneyTotals, s: SettlementTotals) {
  t.settled = add(t.settled, s.settled)
  t.free = add(t.free, s.free)
  t.forwarded = add(t.forwarded, s.forwarded)
  t.bills += s.bills
}

/** Uang satu penerimaan (atau sebagiannya) dimasukkan ke kelompok tujuannya. */
function addMoney(t: DriverMoneyTotals, r: ReceivedReceipt, amount: number) {
  t.received = add(t.received, amount)
  if (r.kind === 'TRANSFER') t.transfer = add(t.transfer, amount)
  else if (r.handover) t.cashToBranch = add(t.cashToBranch, amount)
  else t.cashToFinance = add(t.cashToFinance, amount)
}

const sorted = (m: Map<string, DriverMoneyGroupRow>) => [...m.values()].sort((a, b) => b.received - a.received || a.name.localeCompare(b.name, 'id'))

export function summarizeDriverMoney(receipts: ReceivedReceipt[]): DriverMoneySummary {
  const total = zero()
  const drivers = new Map<string, DriverMoneyGroupRow>()
  const branches = new Map<string, DriverMoneyGroupRow>()
  const group = (m: Map<string, DriverMoneyGroupRow>, name: string) => {
    let row = m.get(name)
    if (!row) { row = { ...zero(), name }; m.set(name, row) }
    return row
  }

  for (const r of receipts) {
    if (r.status !== 'ACTIVE') continue
    const s = settlementTotals(r.settlements)
    for (const t of [total, group(drivers, r.carrierName ?? '-')]) {
      t.receipts += 1
      addMoney(t, r, r.received)
      t.shortfall = add(t.shortfall, r.shortfall)
      addSettlements(t, s)
    }
    // Per cabang: uang per nota menurut cabang pemilik nota; pelunasan menurut cabang yang utangnya dibayar.
    const seen = new Set<string>()
    for (const l of r.lines) {
      const b = group(branches, l.branchName)
      if (!seen.has(l.branchName)) { b.receipts += 1; seen.add(l.branchName) }
      addMoney(b, r, l.cash)
      if (r.kind === 'CASH' && l.paid > l.cash) b.shortfall = add(b.shortfall, Number(new Big(l.paid).minus(l.cash)))
    }
    for (const l of r.settlements) {
      if (l.reversed) continue
      const b = group(branches, l.payerBranchName)
      addSettlements(b, settlementTotals([l]))
    }
  }
  return { total, byDriver: sorted(drivers), byBranch: sorted(branches) }
}
