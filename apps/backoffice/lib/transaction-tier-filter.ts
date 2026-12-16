import { SALES_PRICE_TIER_LABELS, type SalesPriceTier } from '@/lib/services/sales-by-product-filter'

/** Pilihan filter Tier di Riwayat Transaksi, urut seperti kolom Tier. */
export const TRANSACTION_TIERS = ['RETAIL', 'RESELLER', 'GROSIR'] as const satisfies readonly SalesPriceTier[]
export const TRANSACTION_TIER_LABELS = SALES_PRICE_TIER_LABELS

/** "RETAIL,RESELLER" → ['RETAIL','RESELLER']; kosong = semua tier; null = ada nilai yang tidak dikenal. */
export function parseTransactionTiers(raw: string): SalesPriceTier[] | null {
  const values = raw.split(',').map((v) => v.trim()).filter(Boolean)
  if (values.some((v) => !(TRANSACTION_TIERS as readonly string[]).includes(v))) return null
  return TRANSACTION_TIERS.filter((t) => values.includes(t))
}
