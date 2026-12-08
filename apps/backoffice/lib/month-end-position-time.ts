/**
 * Jam Posisi Akhir Bulan (spec 2026-12-08-posisi-akhir-bulan-design.md §2). WIB = UTC+7 tanpa musim panas,
 * jadi cukup digeser 7 jam — tidak bergantung zona waktu server.
 */
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

/** Catatan otomatis pertama: posisi 31 Desember 2026 (sama dengan CHECK migrasi 0086). */
export const FIRST_AUTO_POSITION_DATE = '2026-12-31'

/** Catatan otomatis dibuat mulai tanggal 1 pukul 00.05 WIB. */
export const AUTO_CAPTURE_DELAY_MINUTES = 5

/** Lewat pukul 01.00 WIB tanggal 1 = ditandai "terlambat" (server mati/baru menyala). */
export const LATE_AFTER_MINUTES = 60

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** Tanggal WIB (YYYY-MM-DD) dari sebuah waktu. */
export function wibDate(at: Date): string {
  const d = new Date(at.getTime() + WIB_OFFSET_MS)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** Tanggal terakhir bulan sebelum bulan `isoDate`. */
export function lastDayOfPreviousMonth(isoDate: string): string {
  const [y, m] = isoDate.split('-').map(Number)
  // Hari ke-0 bulan m (1-based) = hari terakhir bulan sebelumnya.
  const d = new Date(Date.UTC(y, m - 1, 0))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** Awal tanggal 1 (00.00 WIB) sesudah tanggal posisi, sebagai waktu nyata. */
function startOfDayAfter(positionDate: string): Date {
  const [y, m, d] = positionDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1) - WIB_OFFSET_MS)
}

/**
 * Tanggal posisi otomatis yang seharusnya sudah tercatat pada `now`: tanggal terakhir bulan lalu, dihitung dari
 * `now` mundur 5 menit (00.00–00.04 tanggal 1 masih menunggu). Null sebelum patokan pertama.
 */
export function dueAutoPositionDate(now: Date): string | null {
  const effective = new Date(now.getTime() - AUTO_CAPTURE_DELAY_MINUTES * 60_000)
  const date = lastDayOfPreviousMonth(wibDate(effective))
  return date >= FIRST_AUTO_POSITION_DATE ? date : null
}

/** Catatan otomatis dibuat lewat dari 01.00 WIB tanggal 1 → terlambat (angkanya bisa sudah memuat transaksi pagi). */
export function isLateAutoCapture(positionDate: string, takenAt: Date): boolean {
  return takenAt.getTime() > startOfDayAfter(positionDate).getTime() + LATE_AFTER_MINUTES * 60_000
}

/** Yang boleh melihat & mencatat Posisi Akhir Bulan (sama dengan Laporan Promo/Tutup Bulan: Owner dan GM). */
export const MONTH_END_POSITION_ROLES = ['OWNER', 'GM']
