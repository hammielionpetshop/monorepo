// Aturan murni "Grooming belum selesai saat tutup shift" (keputusan owner 12 Des 2026).
// Lihat docs/work/specs/2026-12-12-blokir-settle-grooming-design.md.
//
// Shift tidak bisa ditutup selama di cabang itu masih ada grooming yang belum beres, kecuali tiap
// grooming itu diberi penjelasan oleh kasir:
//   - "Diteruskan ke shift berikutnya" — hanya boleh SEBELUM (jam tutup toko − 1 jam). Mulai satu jam
//     sebelum tutup tidak ada shift berikutnya lagi di hari itu.
//   - "Alasan lain" — selalu boleh, tetapi alasannya wajib ditulis.
// Jam tutup toko = jam pulang shift terakhir cabang di HRIS (tidak disimpan). Cabang tanpa jadwal
// shift di HRIS dianggap tanpa estafet.

/** Satu hal grooming yang belum beres di cabang. Nota dengan beberapa kucing = satu hal. */
export interface UnfinishedGroomingItem {
  /** Kunci unik: ORDER:<transactionId> | HOLD:<holdId> | DELIVERY:<deliveryId>. */
  key: string
  kind: 'ORDER' | 'HOLD' | 'DELIVERY'
  /** Nomor yang dikenali kasir: nomor nota atau TAHAN-<id>. */
  reference: string
  customerName: string | null
  /** Nama kucing, dipisah koma (kosong untuk antar-jemput tanpa kucing yang masih dikerjakan). */
  pets: string
  since: string
}

export type ExplanationChoice = 'DITERUSKAN' | 'LAINNYA'

export interface GroomingExplanation {
  key: string
  choice: ExplanationChoice
  note?: string | null
}

export const EXPLANATION_NOTE_MIN = 5
export const EXPLANATION_NOTE_MAX = 200
/** Estafet berhenti satu jam sebelum toko tutup. */
export const ESTAFET_STOP_MINUTES = 60

export const KIND_LABEL: Record<UnfinishedGroomingItem['kind'], string> = {
  ORDER: 'Grooming dikerjakan',
  HOLD: 'Grooming ditahan (nota belum dibuat)',
  DELIVERY: 'Antar-jemput belum selesai',
}

function minutesOf(clock: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(clock)
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

/**
 * Jam tutup dari jam pulang shift. `shifts` = satu baris per shift aktif dengan jam pulang versi
 * yang berlaku hari ini. Sama dengan `closingTime` HRIS: jam pulang shift dengan urutan terbesar.
 * Beberapa cabang HRIS bisa menunjuk cabang kasir yang sama — diambil yang paling malam.
 */
export function closingFromShifts(shifts: readonly { hrisBranchId: number; position: number; endTime: string }[]): string | null {
  const lastPerBranch = new Map<number, { position: number; endTime: string }>()
  for (const s of shifts) {
    const cur = lastPerBranch.get(s.hrisBranchId)
    if (!cur || s.position > cur.position) lastPerBranch.set(s.hrisBranchId, { position: s.position, endTime: s.endTime })
  }
  let best: string | null = null
  for (const { endTime } of lastPerBranch.values()) {
    const clock = endTime.slice(0, 5)
    if (minutesOf(clock) == null) continue
    if (best == null || minutesOf(clock)! > minutesOf(best)!) best = clock
  }
  return best
}

/** Estafet (diteruskan ke shift berikutnya) masih boleh pada jam `nowClock` (HH:MM WIB)? */
export function estafetAllowed(closing: string | null, nowClock: string): boolean {
  if (!closing) return false
  const close = minutesOf(closing)
  const now = minutesOf(nowClock)
  if (close == null || now == null) return false
  return now < close - ESTAFET_STOP_MINUTES
}

/** Jam batas estafet untuk ditampilkan (jam tutup − 1 jam), mis. "20:00" untuk tutup 21:00. */
export function estafetDeadline(closing: string | null): string | null {
  const close = closing ? minutesOf(closing) : null
  if (close == null) return null
  const m = Math.max(0, close - ESTAFET_STOP_MINUTES)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export type ExplanationProblem =
  | { code: 'MISSING'; items: UnfinishedGroomingItem[] }
  | { code: 'ESTAFET_CLOSED'; items: UnfinishedGroomingItem[] }
  | { code: 'NOTE_REQUIRED'; items: UnfinishedGroomingItem[] }

/**
 * Periksa penjelasan kasir terhadap daftar grooming yang belum beres SAAT INI. Penjelasan untuk
 * hal yang sudah beres diabaikan. Mengembalikan masalah pertama yang ditemukan, atau null.
 */
export function checkExplanations(
  items: readonly UnfinishedGroomingItem[],
  explanations: readonly GroomingExplanation[],
  canForward: boolean,
): ExplanationProblem | null {
  const byKey = new Map(explanations.map((e) => [e.key, e]))
  const missing = items.filter((i) => !byKey.has(i.key))
  if (missing.length) return { code: 'MISSING', items: missing }
  const forwardedLate = items.filter((i) => byKey.get(i.key)!.choice === 'DITERUSKAN' && !canForward)
  if (forwardedLate.length) return { code: 'ESTAFET_CLOSED', items: forwardedLate }
  const noNote = items.filter((i) => {
    const e = byKey.get(i.key)!
    if (e.choice !== 'LAINNYA') return false
    const len = (e.note ?? '').trim().length
    return len < EXPLANATION_NOTE_MIN || len > EXPLANATION_NOTE_MAX
  })
  if (noNote.length) return { code: 'NOTE_REQUIRED', items: noNote }
  return null
}

export function describeItem(item: UnfinishedGroomingItem): string {
  const who = [item.pets || null, item.customerName ? `pelanggan ${item.customerName}` : null].filter(Boolean).join(' — ')
  return `${item.reference}${who ? ` (${who})` : ''}`
}

/** Pesan penolakan settle yang menyebut nota/karcis mana dan apa yang harus dilakukan. */
export function problemMessage(problem: ExplanationProblem, closing: string | null): string {
  const daftar = problem.items.map(describeItem).join('; ')
  switch (problem.code) {
    case 'MISSING':
      return (
        `Shift belum bisa ditutup: masih ada ${problem.items.length} grooming yang belum selesai di toko ini: ${daftar}. ` +
        'Selesaikan dulu di menu Grooming (tandai kucing sudah diambil, buatkan nota, atau batalkan), ' +
        'atau beri penjelasan untuk tiap grooming di layar Settlement.'
      )
    case 'ESTAFET_CLOSED':
      return (
        `Pilihan "Diteruskan ke shift berikutnya" sudah tidak bisa dipakai — mulai jam ${estafetDeadline(closing) ?? '-'} ` +
        `(1 jam sebelum toko tutup${closing ? ` jam ${closing}` : ''}) tidak ada shift berikutnya hari ini. ` +
        `Selesaikan di menu Grooming atau tulis alasan lain untuk: ${daftar}.`
      )
    case 'NOTE_REQUIRED':
      return `Tulis alasan (${EXPLANATION_NOTE_MIN}–${EXPLANATION_NOTE_MAX} huruf) untuk grooming: ${daftar}.`
  }
}

/** Baris catatan yang ditambahkan ke catatan settlement — jejak siapa menjelaskan apa. */
export function explanationNotes(items: readonly UnfinishedGroomingItem[], explanations: readonly GroomingExplanation[]): string | null {
  if (!items.length) return null
  const byKey = new Map(explanations.map((e) => [e.key, e]))
  const lines = items.map((i) => {
    const e = byKey.get(i.key)
    const why = e?.choice === 'DITERUSKAN' ? 'Diteruskan ke shift berikutnya' : `Alasan: ${(e?.note ?? '').trim()}`
    return `- ${KIND_LABEL[i.kind]} ${describeItem(i)}: ${why}`
  })
  return ['[Grooming belum selesai saat tutup shift]', ...lines].join('\n')
}
