import { todayWibDate } from '@/lib/payment-date'
import type { DriverMoneyPayment, DriverMoneyTrip, StoreDeposit } from '@/lib/services/driver-money-rules'
import type { ReceivedReceipt } from '@/lib/services/driver-money'
import type { DriverMoneyMarkRow } from '@/lib/services/driver-money-marks'

// Saringan tab Uang Driver (spec 2026-12-16-filter-uang-driver-tier). Murni di layar; hanya rentang tanggal yang juga dikirim ke
// server, karena Sudah diterima dan Catatan driver yang ditutup tanpa tanggal hanya memuat 30 hari terakhir.

export type DriverMoneyFilter = {
  /** Nama toko, nomor nota, nomor trip, atau nomor penerimaan. */
  search: string
  driver: string
  from: string
  to: string
  kind: '' | 'CASH' | 'TRANSFER'
  source: '' | 'TRUCK' | 'SELF'
  redOnly: boolean
}

export const EMPTY_DRIVER_MONEY_FILTER: DriverMoneyFilter = { search: '', driver: '', from: '', to: '', kind: '', source: '', redOnly: false }

export const isDriverMoneyFilterActive = (f: DriverMoneyFilter) =>
  f.search.trim() !== '' || f.driver !== '' || f.from !== '' || f.to !== '' || f.kind !== '' || f.source !== '' || f.redOnly

const normalize = (v: string) => v.toLowerCase().replace(/\s+/g, ' ').trim()
const hasText = (f: DriverMoneyFilter, ...values: (string | null | undefined)[]) => {
  const term = normalize(f.search)
  return term === '' || values.some((v) => v != null && normalize(v).includes(term))
}
const inPeriod = (f: DriverMoneyFilter, day: string) => (!f.from || day >= f.from) && (!f.to || day <= f.to)
const isDriver = (f: DriverMoneyFilter, name: string | null) => f.driver === '' || name === f.driver
/** Titipan toko hanya dicatat driver truk, jadi semua yang bukan antar sendiri dihitung truk. */
const isSource = (f: DriverMoneyFilter, source: string) => f.source === '' || (f.source === 'SELF') === (source === 'SELF')

/** Trip sesudah disaring: `trip` hanya berisi toko yang cocok (jumlahnya ikut), `full` trip aslinya. */
export type FilteredTrip<T> = { trip: T; full: T }

/** Tanggal = hari driver mencatat uang. `leftOf` = uang toko yang masih dihitung di kartu. */
export function filterTrips<T extends DriverMoneyTrip>(
  trips: T[], f: DriverMoneyFilter, leftOf: (trip: T, payment: DriverMoneyPayment) => number = (_, p) => p.received,
): FilteredTrip<T>[] {
  return trips.flatMap((full) => {
    if (!isDriver(f, full.carrierName) || !isSource(f, full.source)) return []
    const tripMatches = hasText(f, full.tripNumber)
    const payments = full.payments.filter((p) =>
      (tripMatches || hasText(f, p.store, ...p.notes.map((n) => n.number)))
      && inPeriod(f, p.recordedOn) && (f.kind === '' || p.kind === f.kind) && (!f.redOnly || p.red))
    if (payments.length === 0) return []
    if (payments.length === full.payments.length) return [{ trip: full, full }]
    const sum = (kind: 'CASH' | 'TRANSFER') => payments.filter((p) => p.kind === kind).reduce((a, p) => a + leftOf(full, p), 0)
    return [{ trip: { ...full, payments, cashTotal: sum('CASH'), transferTotal: sum('TRANSFER') }, full }]
  })
}

export const filterStoreDeposits = (deposits: StoreDeposit[], f: DriverMoneyFilter) => deposits.filter((d) =>
  isDriver(f, d.carrierName) && isSource(f, 'TRUCK') && f.kind !== 'TRANSFER' && (!f.redOnly || d.red)
  && inPeriod(f, todayWibDate(new Date(d.recordedAt))) && hasText(f, d.store, d.tripNumber))

/** Tanggal = hari uang diterima. Satu penerimaan tampil utuh walau hanya satu notanya yang cocok. */
export const filterReceipts = (receipts: ReceivedReceipt[], f: DriverMoneyFilter) => f.redOnly ? [] : receipts.filter((r) =>
  isDriver(f, r.carrierName) && isSource(f, r.source) && (f.kind === '' || r.kind === f.kind) && inPeriod(f, r.receivedOn)
  && hasText(f, r.receiptNumber, r.tripNumber, ...r.lines.flatMap((l) => [l.store, l.trxNumber])))

/** Tanggal = hari catatan ditutup. Cara bayarnya tidak tersimpan di catatan, jadi saringan itu tidak berlaku di sini. */
export const filterMarks = (marks: DriverMoneyMarkRow[], f: DriverMoneyFilter) => f.redOnly ? [] : marks.filter((m) =>
  isDriver(f, m.carrierName) && isSource(f, m.source) && inPeriod(f, todayWibDate(new Date(m.at)))
  && hasText(f, m.store, m.trxNumber, m.tripNumber, m.receiptNumber))

/** Nama pembawa uang yang ada di daftar, urut abjad; pilihan yang sedang dipakai tetap ada walau datanya kosong. */
export function driverNames(lists: { carrierName: string | null }[][], selected: string): string[] {
  const names = new Set(lists.flat().map((x) => x.carrierName).filter((n): n is string => !!n))
  if (selected) names.add(selected)
  return [...names].sort((a, b) => a.localeCompare(b, 'id'))
}
