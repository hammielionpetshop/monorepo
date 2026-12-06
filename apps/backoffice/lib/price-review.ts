import Big from 'big.js'

/**
 * Pemeriksaan Harga Jual (spec 2026-11-10 periksa harga jual, Tahap 2): usulan harga jual saat
 * modal naik. Fungsi murni — dipakai layar dan server.
 */

/** Usulan dibulatkan ke atas ke kelipatan ini (keputusan owner: tanpa ekor 5 perak). */
export const PRICE_ROUNDING = 100

/**
 * Harga RETAIL dibayar tunai di kasir → usulan dibulatkan ke atas ke Rp500 supaya kembalian mudah
 * (keputusan owner 2026-12-06: 10.100 → 10.500, 10.600 → 11.000). Jenis harga lain tetap Rp100.
 */
export const RETAIL_PRICE_ROUNDING = 500

export function priceRoundingFor(tierType: string | null | undefined): number {
  return tierType === 'RETAIL' ? RETAIL_PRICE_ROUNDING : PRICE_ROUNDING
}

export function roundUpPrice(value: Big.BigSource, step: number = PRICE_ROUNDING): number {
  return new Big(value).div(step).round(0, Big.roundUp).times(step).toNumber()
}

/**
 * Usulan harga jual satu baris harga (satuan × jenis harga): persentase untung lama dipertahankan
 * (harga × modal baru ÷ modal lama), dibulatkan ke atas (RETAIL ke 500, lainnya ke 100), dan tidak
 * pernah di bawah modal satuan itu. Tanpa modal lama (tidak ada pembanding): harga lama, dinaikkan
 * ke modal bila kurang.
 */
export function suggestSellPrice(input: {
  price: number
  oldCostPerBase: number | null
  newCostPerBase: number
  unitCost: number
  tierType?: string | null
}): number {
  const { price, oldCostPerBase, newCostPerBase, unitCost } = input
  const step = priceRoundingFor(input.tierType)
  const floor = unitCost > 0 ? roundUpPrice(unitCost, step) : 0
  if (!oldCostPerBase || oldCostPerBase <= 0) return Math.max(price, floor)
  const kept = roundUpPrice(new Big(price).times(newCostPerBase).div(oldCostPerBase), step)
  return Math.max(kept, floor)
}

/** Kenaikan modal dalam persen (1 desimal); null bila tidak ada modal lama. */
export function costChangePercent(oldCostPerBase: number | null, newCostPerBase: number): number | null {
  if (!oldCostPerBase || oldCostPerBase <= 0) return null
  return new Big(newCostPerBase).minus(oldCostPerBase).div(oldCostPerBase).times(100).round(1, Big.roundHalfUp).toNumber()
}
