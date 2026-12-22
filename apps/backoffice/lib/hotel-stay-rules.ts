import { todayWibDate } from './payment-date'

// Aturan murni Hotel Kucing, dipakai layar dan server (docs/work/specs/2026-12-22-hotel-kucing-design.md).

export type HotelStayStatus = 'MENGINAP' | 'PERLU_NOTA' | 'SELESAI' | 'DIRETUR' | 'DIBATALKAN'
export type HotelFoodSource = 'PEMILIK' | 'TOKO'

export const HOTEL_BACKDATE_MAX_DAYS = 30
export const HOTEL_TEXT_MAX = 500
export const HOTEL_REASON_MIN = 3
export const HOTEL_REASON_MAX = 300

const DAY_MS = 24 * 60 * 60 * 1000

/** Selisih hari kalender antara dua tanggal YYYY-MM-DD. */
export function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Hari yang dibayar: jumlah malam menurut tanggal WIB, minimal 1. Jam tidak berpengaruh. */
export function hotelDays(checkedInAt: Date, outAt: Date): number {
  return Math.max(1, dayDiff(todayWibDate(checkedInAt), todayWibDate(outAt)))
}

/** Berapa hari lewat dari rencana keluar; 0 = belum lewat. */
export function overdueDays(plannedOutOn: string, now: Date): number {
  return Math.max(0, dayDiff(plannedOutOn, todayWibDate(now)))
}

export function hotelTicketNumber(stayId: number): string {
  return `HOTEL-${stayId}`
}
