// Tulisan & aturan kunci absen kasir tanpa akses DB, supaya bisa dipakai komponen klien (lihat lib/services/attendance-lock.ts).

/** "12 Desember 2026"; tanggal tak terbaca dikembalikan apa adanya. */
export function longDateId(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  if (isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(d)
}

/** Tulisan di layar login kasir/backoffice saat akun dikunci. */
export function cashierLockText(startDate: string | null): string {
  const since = startDate ? ` sejak ${longDateId(startDate)}` : ''
  return `Akun kasir Anda dikunci sementara karena absen Anda dikunci: Anda tercatat tidak masuk kerja 7 hari kerja berturut-turut${since}. `
    + 'Silakan hubungi Pemilik untuk memperjelas status kepegawaian Anda. '
    + 'Setelah kunci absen dibuka Pemilik di HRIS, Anda bisa masuk lagi seperti biasa.'
}

/** Pemilik tidak pernah dikunci dari kasir/backoffice: dialah yang membuka kunci. */
export function lockApplies(role: string): boolean {
  return role !== 'OWNER'
}
