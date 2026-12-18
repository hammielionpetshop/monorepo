import Big from 'big.js'
import type { ReceivedReceipt } from '@/lib/services/driver-money'
import type { SettlementLine } from '@/lib/services/deposit-settlement-service'

// Laporan uang driver di tab Uang Driver (usulan owner 2026-12-18): ke mana uangnya, dan utang toko mana yang
// otomatis dibayar. Murni di layar, dari penerimaan yang tampil (ikut Filter). Penerimaan yang dibatalkan tidak dihitung.

export type SettlementTotals = {
  /** Uang toko pemilik nota (tingkat 1) yang membayar utang antar cabang. */
  settled: number
  /** Uang tingkat 1 yang tidak dipakai (toko tidak punya utang): tetap di Tempat Uang Finance. */
  free: number
  /** Jumlah utang yang dibayar tingkat 1. */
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

/** Isi dropdown per driver: satu baris = uang satu toko dalam satu penerimaan. */
export type DriverMoneyItem = {
  key: string
  store: string
  branchName: string
  /** Hari driver mencatat uang di toko; kosong untuk titipan toko. */
  deliveredOn: string | null
  receivedOn: string
  notes: string[]
  amount: number
  receiptNumber: string
  tripNumber: string
  /** Ke mana uangnya: nama Tempat Uang Finance, laci kasir toko, atau transfer ke rekening (nama metode bayar). */
  destination: string
}

export type DriverMoneyDriverRow = DriverMoneyTotals & { name: string; items: DriverMoneyItem[] }

/** Satu utang yang dibayar. `forwarded` = toko penerima meneruskan uang yang sama untuk utangnya sendiri (tidak dijumlah). */
export type PaidDebtRow = {
  key: string
  date: string
  payer: string
  creditor: string
  ibtNumber: string | null
  ibtDate: string | null
  driver: string
  receiptNumber: string
  amount: number
  forwarded: boolean
}

export type DriverMoneyReport = {
  total: DriverMoneyTotals
  drivers: DriverMoneyDriverRow[]
  debts: PaidDebtRow[]
  /** Nama Tempat Uang Finance yang menerima tunai (mis. Brankas Tunai Kantor). */
  financePlaces: string[]
}

const zero = (): DriverMoneyTotals => ({
  receipts: 0, received: 0, cashToFinance: 0, cashToBranch: 0, transfer: 0, shortfall: 0, settled: 0, free: 0, bills: 0,
})

const add = (a: number, b: number) => Number(new Big(a).plus(b))

/** Pembayaran tingkat 1 yang masih berlaku (yang sudah dibalik tidak dihitung). */
export function settlementTotals(lines: SettlementLine[]): SettlementTotals {
  const t: SettlementTotals = { settled: 0, free: 0, bills: 0 }
  for (const l of lines) {
    if (l.reversed || l.level > 1) continue
    if (l.paid) { t.settled = add(t.settled, l.amount); t.bills += 1 } else t.free = add(t.free, l.amount)
  }
  return t
}

/** Untuk kalimat per nomor UD: "Rp … dipakai membayar 2 utang Toko Raja ke Gudang". */
export function paidGroups(lines: SettlementLine[]): { payer: string; creditor: string; count: number; amount: number }[] {
  const groups = new Map<string, { payer: string; creditor: string; count: number; amount: number }>()
  for (const l of lines) {
    if (l.reversed || l.level > 1 || !l.paid) continue
    const creditor = l.creditorBranchName ?? '-'
    const key = `${l.payerBranchName}|${creditor}`
    const g = groups.get(key) ?? { payer: l.payerBranchName, creditor, count: 0, amount: 0 }
    g.count += 1
    g.amount = add(g.amount, l.amount)
    groups.set(key, g)
  }
  return [...groups.values()]
}

export function buildDriverMoneyReport(receipts: ReceivedReceipt[]): DriverMoneyReport {
  const total = zero()
  const drivers = new Map<string, DriverMoneyDriverRow>()
  const debts: PaidDebtRow[] = []
  const places = new Set<string>()

  for (const r of receipts) {
    if (r.status !== 'ACTIVE') continue
    const name = r.carrierName ?? '-'
    let d = drivers.get(name)
    if (!d) { d = { ...zero(), name, items: [] }; drivers.set(name, d) }
    const destination = r.kind === 'TRANSFER' ? `Transfer ke ${r.placeName}` : r.handover ? `Laci kasir ${r.handover.branchName}` : r.placeName
    const byStore = new Map<string, DriverMoneyItem>()
    for (const l of r.lines) {
      const key = `${r.id}|${l.store}|${l.branchName}`
      const item = byStore.get(key) ?? {
        key, store: l.store, branchName: l.branchName, deliveredOn: l.deliveredOn, receivedOn: r.receivedOn, notes: [], amount: 0,
        receiptNumber: r.receiptNumber, tripNumber: r.tripNumber, destination,
      }
      item.notes.push(l.trxNumber)
      item.amount = add(item.amount, l.cash)
      if (l.deliveredOn && (!item.deliveredOn || l.deliveredOn < item.deliveredOn)) item.deliveredOn = l.deliveredOn
      byStore.set(key, item)
    }
    d.items.push(...byStore.values())
    const s = settlementTotals(r.settlements)
    if (r.kind === 'CASH' && !r.handover) places.add(r.placeName)
    for (const t of [total, d]) {
      t.receipts += 1
      t.received = add(t.received, r.received)
      if (r.kind === 'TRANSFER') t.transfer = add(t.transfer, r.received)
      else if (r.handover) t.cashToBranch = add(t.cashToBranch, r.received)
      else t.cashToFinance = add(t.cashToFinance, r.received)
      t.shortfall = add(t.shortfall, r.shortfall)
      t.settled = add(t.settled, s.settled)
      t.free = add(t.free, s.free)
      t.bills += s.bills
    }
    for (const l of r.settlements) {
      if (l.reversed || !l.paid) continue
      debts.push({
        key: `${r.id}:${l.id}`, date: r.receivedOn, payer: l.payerBranchName, creditor: l.creditorBranchName ?? '-',
        ibtNumber: l.ibtNumber, ibtDate: l.ibtDate, driver: name, receiptNumber: r.receiptNumber, amount: l.amount, forwarded: l.level > 1,
      })
    }
  }
  debts.sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key, undefined, { numeric: true }))
  for (const d of drivers.values()) {
    d.items.sort((a, b) => (b.deliveredOn ?? b.receivedOn).localeCompare(a.deliveredOn ?? a.receivedOn) || a.store.localeCompare(b.store, 'id'))
  }
  return {
    total,
    drivers: [...drivers.values()].sort((a, b) => b.received - a.received || a.name.localeCompare(b.name, 'id')),
    debts,
    financePlaces: [...places].sort((a, b) => a.localeCompare(b, 'id')),
  }
}
