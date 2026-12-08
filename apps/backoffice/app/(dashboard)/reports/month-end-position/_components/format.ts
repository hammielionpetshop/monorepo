const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const number = new Intl.NumberFormat('id-ID')
const dateLong = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
const dateTime = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
})

export const formatRp = (n: number) => rupiah.format(n)
export const formatNumber = (n: number) => number.format(n)
/** Tanggal posisi (kolom date, YYYY-MM-DD) → "31 Desember 2026". */
export const formatPositionDate = (iso: string) => dateLong.format(new Date(`${iso}T00:00:00Z`))
/** Waktu dicatat dalam WIB. */
export const formatTakenAt = (at: Date | string) => `${dateTime.format(new Date(at))} WIB`
