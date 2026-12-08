import { describe, expect, it } from 'vitest'
import { groupSourcesByProduct, multiSourceBadge, sourceLabel, summarizeSources } from './month-end-position-sources'

const base = { supplierId: null, supplierName: null, sourceBranchId: null, sourceBranchName: null }

describe('asal stok Posisi Akhir Bulan', () => {
  it('label supplier, kiriman cabang, dan tanpa asal', () => {
    expect(sourceLabel({ ...base, sourceKind: 'SUPPLIER', supplierName: 'PT Satu' })).toBe('PT Satu')
    expect(sourceLabel({ ...base, sourceKind: 'BRANCH', sourceBranchName: 'Gudang' })).toBe('Kiriman dari Gudang')
    expect(sourceLabel({ ...base, sourceKind: 'UNKNOWN' })).toBe('Tanpa asal')
  })

  it('ringkasan per asal: supplier terbesar dulu, kiriman cabang, lalu tanpa asal; total utuh', () => {
    const rows = [
      { ...base, sourceKind: 'UNKNOWN' as const, value: 900 },
      { ...base, sourceKind: 'SUPPLIER' as const, supplierId: 1, supplierName: 'Kecil', value: 100 },
      { ...base, sourceKind: 'SUPPLIER' as const, supplierId: 2, supplierName: 'Besar', value: 300 },
      { ...base, sourceKind: 'SUPPLIER' as const, supplierId: 2, supplierName: 'Besar', value: 200 },
      { ...base, sourceKind: 'BRANCH' as const, sourceBranchId: 5, sourceBranchName: 'Gudang', value: 50 },
    ]
    const out = summarizeSources(rows)
    expect(out.map((o) => [o.label, o.value, o.lines])).toEqual([
      ['Besar', 500, 2], ['Kecil', 100, 1], ['Kiriman dari Gudang', 50, 1], ['Tanpa asal', 900, 1],
    ])
    expect(out.reduce((s, o) => s + o.value, 0)).toBe(1550)
  })

  it('tanda "N supplier" hanya bila ≥2 asal', () => {
    expect(multiSourceBadge([{ sourceKind: 'SUPPLIER' }])).toBeNull()
    expect(multiSourceBadge([{ sourceKind: 'SUPPLIER' }, { sourceKind: 'SUPPLIER' }])).toBe('2 supplier')
    expect(multiSourceBadge([{ sourceKind: 'SUPPLIER' }, { sourceKind: 'UNKNOWN' }])).toBe('2 asal')
  })

  it('pengelompokan per produk urut nilai terbesar', () => {
    const g = groupSourcesByProduct([
      { productId: 1, value: 10 }, { productId: 1, value: 30 }, { productId: 2, value: 5 },
    ])
    expect(g.get(1)?.map((r) => r.value)).toEqual([30, 10])
    expect(g.get(2)).toHaveLength(1)
  })
})
