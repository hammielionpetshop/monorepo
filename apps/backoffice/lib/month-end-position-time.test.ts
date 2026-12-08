import { describe, expect, it } from 'vitest'
import { dueAutoPositionDate, isLateAutoCapture, lastDayOfPreviousMonth, wibDate } from './month-end-position-time'

/** Waktu WIB → Date nyata. */
const wib = (iso: string) => new Date(`${iso}+07:00`)

describe('jam Posisi Akhir Bulan', () => {
  it('tanggal WIB berganti pukul 00.00 WIB, bukan UTC', () => {
    expect(wibDate(wib('2027-01-01T00:01:00'))).toBe('2027-01-01')
    expect(wibDate(wib('2026-12-31T23:59:00'))).toBe('2026-12-31')
  })

  it('tanggal terakhir bulan lalu, termasuk Februari dan pergantian tahun', () => {
    expect(lastDayOfPreviousMonth('2027-01-01')).toBe('2026-12-31')
    expect(lastDayOfPreviousMonth('2027-03-15')).toBe('2027-02-28')
    expect(lastDayOfPreviousMonth('2028-03-01')).toBe('2028-02-29')
    expect(lastDayOfPreviousMonth('2027-05-01')).toBe('2027-04-30')
  })

  it('belum ada catatan otomatis sebelum patokan 31 Desember 2026', () => {
    expect(dueAutoPositionDate(wib('2026-12-20T10:00:00'))).toBeNull()
    expect(dueAutoPositionDate(wib('2026-12-31T23:59:00'))).toBeNull()
  })

  it('catatan 31 Desember jatuh tempo mulai 1 Januari 00.05 WIB', () => {
    expect(dueAutoPositionDate(wib('2027-01-01T00:04:59'))).toBeNull()
    expect(dueAutoPositionDate(wib('2027-01-01T00:05:00'))).toBe('2026-12-31')
    expect(dueAutoPositionDate(wib('2027-01-20T12:00:00'))).toBe('2026-12-31')
  })

  it('pukul 00.00–00.04 tanggal 1 masih menunjuk bulan sebelumnya yang sudah tercatat', () => {
    expect(dueAutoPositionDate(wib('2027-02-01T00:03:00'))).toBe('2026-12-31')
    expect(dueAutoPositionDate(wib('2027-02-01T00:05:00'))).toBe('2027-01-31')
  })

  it('terlambat bila dicatat lewat 01.00 WIB tanggal 1', () => {
    expect(isLateAutoCapture('2026-12-31', wib('2027-01-01T00:05:00'))).toBe(false)
    expect(isLateAutoCapture('2026-12-31', wib('2027-01-01T01:00:00'))).toBe(false)
    expect(isLateAutoCapture('2026-12-31', wib('2027-01-01T01:00:01'))).toBe(true)
    expect(isLateAutoCapture('2026-12-31', wib('2027-01-03T08:00:00'))).toBe(true)
  })
})
