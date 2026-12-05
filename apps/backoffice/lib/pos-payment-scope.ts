/**
 * Metode bayar & rekening Setor Tunai per toko (spec docs/work/specs/2026-12-05-metode-bayar-per-toko-design.md).
 * Fungsi murni: datanya dibaca pemanggil (pos-master-data, route Setor Tunai POS).
 */

/** Tunai & Piutang tidak masuk rekening mana pun, jadi selalu tampil di semua toko. */
const ALWAYS_SHOWN_TYPES = new Set(['CASH', 'DEBT'])

export interface PaymentLink {
  paymentMethodId: number
  branchId: number
}

/**
 * Metode bayar yang boleh dipilih kasir di cabang ini: Tunai, Piutang, dan metode yang DITAUTKAN
 * ke Tempat Uang di cabang itu (BO › Pengaturan › Tempat Uang). Cabang yang belum punya tautan sama
 * sekali (mis. Toko PLASTIK) tetap melihat semua metode seperti dulu. Hanya untuk layar bayar —
 * riwayat & laporan tetap membaca nama metode dari tabel lengkap.
 */
export function paymentMethodsForBranch<T extends { id: number; type: string }>(
  methods: T[],
  links: PaymentLink[],
  branchId: number,
): T[] {
  const linked = new Set(links.filter((l) => l.branchId === branchId).map((l) => l.paymentMethodId))
  if (linked.size === 0) return methods
  return methods.filter((m) => ALWAYS_SHOWN_TYPES.has(m.type) || linked.has(m.id))
}

/**
 * Rekening yang boleh dipilih kasir di POS › Setor Tunai.
 * - Tujuan setoran bawaan cabang ini berupa rekening (mis. Raja/Markas → BRI saepulloh): terkunci ke rekening itu.
 * - Selain itu: semua rekening aktif KECUALI rekening yang menjadi tujuan bawaan cabang lain
 *   (rekening khusus toko lain tidak boleh dipakai di sini).
 */
export function cashDepositBanksForBranch<T extends { id: number }>(
  banks: T[],
  defaults: { branchId: number; moneyPlaceId: number }[],
  branchId: number,
): { banks: T[]; locked: boolean } {
  const ownDefaultId = defaults.find((d) => d.branchId === branchId)?.moneyPlaceId
  const own = banks.find((b) => b.id === ownDefaultId)
  if (own) return { banks: [own], locked: true }
  const reserved = new Set(defaults.filter((d) => d.branchId !== branchId).map((d) => d.moneyPlaceId))
  return { banks: banks.filter((b) => !reserved.has(b.id)), locked: false }
}
