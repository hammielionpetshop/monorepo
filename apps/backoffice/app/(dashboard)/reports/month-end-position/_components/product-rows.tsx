'use client'

import { Fragment, useState } from 'react'
import { multiSourceBadge, sourceLabel } from '@/lib/services/month-end-position-sources'
import type { PositionViewLine, PositionViewSource } from './position-view'
import { formatNumber, formatRp } from './format'

/**
 * Baris produk Rincian Posisi. Produk dengan ≥2 asal punya panah ▶/▼ di depan nama; saat dibuka, tiap asal tampil
 * sebagai baris "└ nama asal" di bawahnya dengan jumlah & nilai sejajar kolom Jumlah dan Nilai modal
 * (pilihan A owner 2026-12-09).
 */
export function ProductRows({
  products,
  sources,
}: {
  products: PositionViewLine[]
  /** [productId, asal][]; null = catatan sebelum asal stok dicatat (kolom Asal disembunyikan). */
  sources: [number, PositionViewSource[]][] | null
}) {
  const [open, setOpen] = useState<Set<number>>(() => new Set())
  const byProduct = new Map(sources ?? [])
  const td = 'px-3 py-1.5'
  const toggle = (id: number) => setOpen((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  if (products.length === 0) {
    return (
      <tr><td colSpan={sources ? 5 : 4} className={`${td} text-center text-muted-foreground`}>Tidak ada produk yang cocok.</td></tr>
    )
  }

  return (
    <>
      {products.map((p) => {
        const list = byProduct.get(p.productId) ?? []
        const badge = sources ? multiSourceBadge(list) : null
        const isOpen = badge != null && open.has(p.productId)
        return (
          <Fragment key={p.productId}>
            <tr className={`border-b border-border last:border-0 ${isOpen ? 'border-b-0' : ''}`}>
              <td className={td}>
                <div className="flex items-start gap-1.5">
                  {badge ? (
                    <button
                      type="button"
                      onClick={() => toggle(p.productId)}
                      aria-expanded={isOpen}
                      aria-label={isOpen ? 'Tutup rincian asal' : 'Buka rincian asal'}
                      className="mt-0.5 w-4 shrink-0 text-xs text-muted-foreground hover:text-foreground"
                    >
                      {isOpen ? '▼' : '▶'}
                    </button>
                  ) : (
                    sources && <span className="w-4 shrink-0" />
                  )}
                  <div>
                    {p.productName}
                    {!p.productActive && <span className="ml-1 text-xs text-muted-foreground">(nonaktif)</span>}
                    {p.qtyZeroCost > 0 && (
                      <span className="block text-xs text-amber-700">{formatNumber(p.qtyZeroCost)} {p.baseUomCode} bermodal 0</span>
                    )}
                  </div>
                </div>
              </td>
              <td className={`${td} text-muted-foreground`}>{p.sku ?? '-'}</td>
              {sources && (
                <td className={td}>
                  {badge ? (
                    <button
                      type="button"
                      onClick={() => toggle(p.productId)}
                      className="rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-medium text-amber-800 hover:bg-amber-500/25 dark:text-amber-300"
                    >
                      {badge}
                    </button>
                  ) : list[0] ? (
                    <span className={list[0].sourceKind === 'SUPPLIER' ? '' : 'text-muted-foreground'}>{sourceLabel(list[0])}</span>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </td>
              )}
              <td className={`${td} text-right tabular-nums`}>
                {p.qtyDisplay}
                {p.qtyDisplay !== `${formatNumber(p.qtyBase)} ${p.baseUomCode ?? ''}`.trim() && (
                  <span className="block text-xs text-muted-foreground">= {formatNumber(p.qtyBase)} {p.baseUomCode}</span>
                )}
              </td>
              <td className={`${td} text-right tabular-nums`}>{formatRp(p.value)}</td>
            </tr>
            {isOpen && list.map((src, i) => (
              <tr
                key={i}
                className={`bg-muted/30 text-xs text-muted-foreground ${i === list.length - 1 ? 'border-b border-border' : ''}`}
              >
                <td className="px-3 py-1 pl-9">
                  <span className="mr-1.5 text-muted-foreground/70">└</span>
                  <span className={src.sourceKind === 'SUPPLIER' ? 'text-foreground' : ''}>{sourceLabel(src)}</span>
                </td>
                <td />
                <td />
                <td className="px-3 py-1 text-right tabular-nums">{src.qtyDisplay}</td>
                <td className="px-3 py-1 text-right tabular-nums">{formatRp(src.value)}</td>
              </tr>
            ))}
          </Fragment>
        )
      })}
    </>
  )
}
