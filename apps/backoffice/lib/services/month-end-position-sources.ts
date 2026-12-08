/**
 * Asal stok di Posisi Akhir Bulan (migrasi 0088, keputusan owner 2026-12-09): fungsi murni untuk label,
 * ringkasan "Nilai stok per supplier", dan pengelompokan asal per produk. Dipakai catatan tersimpan dan
 * Lihat Posisi Saat Ini supaya keduanya sama.
 */
export type StockSourceKind = 'SUPPLIER' | 'BRANCH' | 'UNKNOWN'

/** Warna asal di layar: biru supplier, oranye kiriman cabang, abu-abu tanpa asal (contoh disetujui owner 2026-12-09). */
export const SOURCE_COLOR: Record<StockSourceKind, string> = { SUPPLIER: '#38bdf8', BRANCH: '#fb923c', UNKNOWN: '#64748b' }

export type StockSourceLine = {
  branchId: number
  productId: number
  sourceKind: StockSourceKind
  supplierId: number | null
  supplierName: string | null
  sourceBranchId: number | null
  sourceBranchName: string | null
  qtyBase: number
  value: number
  qtyDisplay: string | null
}

export type SourceLabelInput = Pick<StockSourceLine, 'sourceKind' | 'supplierName' | 'sourceBranchName'>

export function sourceLabel(s: SourceLabelInput): string {
  if (s.sourceKind === 'SUPPLIER') return s.supplierName || 'Supplier tanpa nama'
  if (s.sourceKind === 'BRANCH') return `Kiriman dari ${s.sourceBranchName || 'cabang lain'}`
  return 'Tanpa asal'
}

export type SupplierTotal = {
  key: string
  kind: StockSourceKind
  label: string
  value: number
  /** Banyaknya baris cabang × produk yang memuat asal ini. */
  lines: number
}

/**
 * Ringkasan nilai stok per asal (semua cabang & produk). Supplier diurut nilai terbesar; kiriman cabang
 * sesudahnya; "Tanpa asal" paling bawah — totalnya sama dengan Nilai stok semua cabang.
 */
export function summarizeSources(
  rows: (SourceLabelInput & Pick<StockSourceLine, 'supplierId' | 'sourceBranchId' | 'value'> & { lines?: number })[],
): SupplierTotal[] {
  const map = new Map<string, SupplierTotal>()
  for (const r of rows) {
    const key = r.sourceKind === 'SUPPLIER' ? `S${r.supplierId}` : r.sourceKind === 'BRANCH' ? `B${r.sourceBranchId}` : 'U'
    const cur = map.get(key) ?? { key, kind: r.sourceKind, label: sourceLabel(r), value: 0, lines: 0 }
    cur.value += r.value
    cur.lines += r.lines ?? 1
    map.set(key, cur)
  }
  const order: Record<StockSourceKind, number> = { SUPPLIER: 0, BRANCH: 1, UNKNOWN: 2 }
  return [...map.values()].sort((a, b) => order[a.kind] - order[b.kind] || b.value - a.value || a.label.localeCompare(b.label))
}

/** Asal per produk (satu cabang), urut nilai terbesar. */
export function groupSourcesByProduct<T extends Pick<StockSourceLine, 'productId' | 'value'>>(rows: T[]): Map<number, T[]> {
  const map = new Map<number, T[]>()
  for (const r of rows) {
    const list = map.get(r.productId) ?? []
    list.push(r)
    map.set(r.productId, list)
  }
  for (const list of map.values()) list.sort((a, b) => b.value - a.value)
  return map
}

/** Tanda di Rincian: "2 supplier" bila semua asalnya supplier, selain itu "2 asal". */
export function multiSourceBadge(sources: Pick<StockSourceLine, 'sourceKind'>[]): string | null {
  if (sources.length < 2) return null
  return sources.every((s) => s.sourceKind === 'SUPPLIER') ? `${sources.length} supplier` : `${sources.length} asal`
}
