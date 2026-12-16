import { describe, expect, it } from 'vitest'
import { EMPTY_DRIVER_MONEY_FILTER as NONE, filterMarks, filterReceipts, filterTrips } from './driver-money-filter'
import type { DriverMoneyPayment, DriverMoneyTrip } from '@/lib/services/driver-money-rules'
import type { ReceivedReceipt } from '@/lib/services/driver-money'
import type { DriverMoneyMarkRow } from '@/lib/services/driver-money-marks'
import { parseTransactionTiers } from './transaction-tier-filter'

const pay = (key: string, store: string, kind: 'CASH' | 'TRANSFER', received: number, recordedOn: string, red = false) =>
  ({ key, store, kind, received, recordedOn, red, notes: [{ number: `TRX-${key}` }] }) as unknown as DriverMoneyPayment
const trip = {
  key: 't1', source: 'TRUCK', tripNumber: 'TR-1', carrierName: 'Budi', cashTotal: 300, transferTotal: 50,
  payments: [pay('1', 'Toko Maju', 'CASH', 100, '2026-12-10', true), pay('2', 'Toko Jaya', 'CASH', 200, '2026-12-12'), pay('3', 'Maju Pet', 'TRANSFER', 50, '2026-12-12')],
} as unknown as DriverMoneyTrip

describe('filterTrips', () => {
  it('tanpa saringan mengembalikan trip apa adanya', () => {
    expect(filterTrips([trip], NONE)[0].trip).toBe(trip)
  })
  it('hanya toko yang cocok; jumlah memakai sisa uang, trip asli tetap utuh', () => {
    const [r] = filterTrips([trip], { ...NONE, search: ' maju ' }, (_, p) => p.received - 10)
    expect(r.trip.payments.map((p) => p.key)).toEqual(['1', '3'])
    expect([r.trip.cashTotal, r.trip.transferTotal, r.full.payments.length]).toEqual([90, 40, 3])
  })
  it('nomor trip menampilkan semua tokonya, nomor nota hanya tokonya', () => {
    expect(filterTrips([trip], { ...NONE, search: 'tr-1' })[0].trip.payments).toHaveLength(3)
    expect(filterTrips([trip], { ...NONE, search: 'trx-2' })[0].trip.payments.map((p) => p.key)).toEqual(['2'])
  })
  it('tanggal termasuk kedua ujung, digabung dengan cara bayar dan merah', () => {
    expect(filterTrips([trip], { ...NONE, from: '2026-12-12', to: '2026-12-12', kind: 'CASH' })[0].trip.payments.map((p) => p.key)).toEqual(['2'])
    expect(filterTrips([trip], { ...NONE, redOnly: true })[0].trip.payments.map((p) => p.key)).toEqual(['1'])
  })
  it('driver atau pengantar lain tidak tampil', () => {
    expect(filterTrips([trip], { ...NONE, driver: 'Andi' })).toEqual([])
    expect(filterTrips([trip], { ...NONE, source: 'SELF' })).toEqual([])
  })
})

describe('riwayat', () => {
  const receipt = { source: 'DEPOSIT', kind: 'CASH', carrierName: 'Budi', receivedOn: '2026-12-12', receiptNumber: 'UD-1', tripNumber: 'TR-1', lines: [{ store: 'Toko Maju', trxNumber: 'TRX-9' }] } as unknown as ReceivedReceipt
  // 18.00 UTC = 01.00 WIB hari berikutnya.
  const mark = { source: 'TRUCK', carrierName: 'Budi', at: '2026-12-11T18:00:00.000Z', store: 'Toko Maju', trxNumber: 'TRX-9', tripNumber: 'TR-1', receiptNumber: null } as unknown as DriverMoneyMarkRow
  it('titipan dihitung truk dan bisa dicari dari nomor UD', () => {
    expect(filterReceipts([receipt], { ...NONE, source: 'TRUCK', search: 'ud-1' })).toHaveLength(1)
    expect(filterReceipts([receipt], { ...NONE, source: 'SELF' })).toHaveLength(0)
  })
  it('tanggal catatan memakai WIB; hanya merah menyembunyikan riwayat', () => {
    expect(filterMarks([mark], { ...NONE, from: '2026-12-12' })).toHaveLength(1)
    expect(filterMarks([mark], { ...NONE, redOnly: true })).toHaveLength(0)
  })
})

describe('parseTransactionTiers', () => {
  it('urut tetap, kosong = semua, nilai asing ditolak', () => {
    expect(parseTransactionTiers('GROSIR,RETAIL')).toEqual(['RETAIL', 'GROSIR'])
    expect(parseTransactionTiers('')).toEqual([])
    expect(parseTransactionTiers('RETAIL,XYZ')).toBeNull()
  })
})
