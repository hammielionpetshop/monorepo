import { breakdownQty, type UomUnit } from '../uom-breakdown'

const number = new Intl.NumberFormat('id-ID')

/**
 * Jumlah Posisi Akhir Bulan dalam satuan besar (permintaan owner 2026-12-09): pecahan terbesar → terkecil memakai
 * rumus layar Nilai & Stok Produk (`breakdownQty`), tapi bagian 0 tidak ditulis supaya ringkas: 6.600 PCS dengan
 * BAL = 100 PCS → "66 BAL"; 6.650 → "66 BAL 50 PCS". Jumlah 0 → "0 <satuan dasar>".
 */
export function formatPositionQty(qtyBase: number, units: UomUnit[]): string {
  // Satuan yang sama bisa muncul dua kali (satuan dasar + baris konversi ratio 1) → ambil sekali.
  const unique = new Map<number, UomUnit>()
  for (const u of units) if (u.ratio > 0 && !unique.has(u.uomId)) unique.set(u.uomId, u)
  const list = [...unique.values()]
  if (!list.some((u) => u.ratio === 1)) return `${number.format(qtyBase)} ${units[0]?.code ?? ''}`.trim()

  const breakdown = breakdownQty(qtyBase, list)
  const parts = breakdown.parts.filter((p) => p.qty !== 0)
  if (parts.length === 0) return `0 ${list.find((u) => u.ratio === 1)?.code ?? ''}`.trim()
  const text = parts.map((p) => `${number.format(p.qty)} ${p.code}`).join(' ')
  return breakdown.negative ? `-${text}` : text
}
