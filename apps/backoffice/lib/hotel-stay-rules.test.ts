import { describe, expect, it } from 'vitest'
import { addDays, dayDiff, hotelDays, overdueDays } from './hotel-stay-rules'

const wib = (text: string) => new Date(`${text}:00+07:00`)

describe('aturan Hotel Kucing', () => {
  it('hari = jumlah malam menurut tanggal WIB, minimal 1', () => {
    expect(hotelDays(wib('2026-12-22T10:00'), wib('2026-12-24T09:00'))).toBe(2)
    expect(hotelDays(wib('2026-12-22T08:00'), wib('2026-12-22T20:00'))).toBe(1)
    expect(hotelDays(wib('2026-12-22T23:59'), wib('2026-12-23T00:01'))).toBe(1)
    expect(hotelDays(wib('2026-12-22T23:59'), wib('2026-12-24T00:01'))).toBe(2)
  })

  it('jam 00.00–07.00 WIB memakai tanggal WIB, bukan UTC', () => {
    // 24 Des 06:30 WIB masih 23 Des di UTC.
    expect(hotelDays(wib('2026-12-22T12:00'), wib('2026-12-24T06:30'))).toBe(2)
  })

  it('melewati pergantian bulan dan tahun', () => {
    expect(hotelDays(wib('2026-12-30T12:00'), wib('2027-01-02T12:00'))).toBe(3)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(dayDiff('2027-01-01', '2026-12-31')).toBe(-1)
  })

  it('lewat jadwal dihitung mulai sehari sesudah rencana keluar', () => {
    expect(overdueDays('2026-12-24', wib('2026-12-24T23:00'))).toBe(0)
    expect(overdueDays('2026-12-24', wib('2026-12-26T01:00'))).toBe(2)
  })
})
