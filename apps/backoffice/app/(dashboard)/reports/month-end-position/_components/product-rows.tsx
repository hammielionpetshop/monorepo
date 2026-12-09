'use client'

import { Fragment, useState } from 'react'
import { SOURCE_COLOR, sourceLabel, type StockSourceKind } from '@/lib/services/month-end-position-sources'
import type { PositionViewLine, PositionViewSource } from './position-view'
import { formatNumber, formatRp } from './format'

const KIND_TEXT: Record<StockSourceKind, string> = {
  SUPPLIER: 'Supplier',
  BRANCH: 'Kiriman antar cabang',
  UNKNOWN: 'SO, penyesuaian, atau stok lama',
}

function ShareBar({ sources, total }: { sources: PositionViewSource[]; total: number }) {
  return (
    <span className="flex h-1 max-w-[180px] overflow-hidden rounded-full bg-muted" aria-hidden="true">
      {sources.map((src, i) => (
        <span
          key={i}
          className={sources.length > 1 && i < sources.length - 1 ? 'border-r-2 border-card' : ''}
          style={{ width: `${total > 0 ? (src.value / total) * 100 : 100 / sources.length}%`, background: SOURCE_COLOR[src.sourceKind] }}
        />
      ))}
    </span>
  )
}

function percent(value: number, total: number) {
  if (total <= 0) return '-'
  return `${((value / total) * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
}

/**
 * Baris produk Rincian Posisi (ide 1 owner 2026-12-09). Kolom Asal: asal bernilai terbesar + "+N lainnya" redup dan
 * garis warna tipis. Produk ≥2 asal: seluruh baris bisa diklik (panah ▶); rincian tampil di panel lebih gelap
 * di bawahnya, tiap asal dengan warna, keterangan, persen, jumlah & nilai sejajar kolom Jumlah dan Nilai modal.
 */
export function ProductRows({
  products,
  sources,
}: {
  products: PositionViewLine[]
  /** [productId, asal urut nilai terbesar][]; null = catatan sebelum asal stok dicatat (kolom Asal disembunyikan). */
  sources: [number, PositionViewSource[]][] | null
}) {
  const [open, setOpen] = useState<Set<number>>(() => new Set())
  const byProduct = new Map(sources ?? [])
  const td = 'px-3 py-2.5'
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
        const multi = sources != null && list.length > 1
        const isOpen = multi && open.has(p.productId)
        const total = list.reduce((a, s) => a + s.value, 0)
        return (
          <Fragment key={p.productId}>
            <tr
              className={`border-b border-border ${multi ? 'cursor-pointer hover:bg-muted/40' : ''} ${isOpen ? 'bg-muted/40' : ''}`}
              onClick={multi ? () => toggle(p.productId) : undefined}
            >
              <td className={td}>
                <div className="flex items-start gap-2.5">
                  {multi ? (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggle(p.productId) }}
                      aria-expanded={isOpen}
                      aria-label={isOpen ? 'Tutup rincian asal' : 'Buka rincian asal'}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <svg
                        width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"
                        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                        className={`transition-transform ${isOpen ? 'rotate-90' : ''}`}
                      >
                        <path d="M6 3.5 10.5 8 6 12.5" />
                      </svg>
                    </button>
                  ) : (
                    sources && <span className="w-6 shrink-0" />
                  )}
                  <div className="pt-0.5">
                    <span className="font-medium">{p.productName}</span>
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
                  {list[0] ? (
                    <div className="space-y-1.5">
                      <div className="truncate">
                        <span className={list[0].sourceKind === 'SUPPLIER' ? '' : 'text-muted-foreground'}>{sourceLabel(list[0])}</span>
                        {list.length > 1 && <span className="ml-1.5 text-muted-foreground">+{list.length - 1} lainnya</span>}
                      </div>
                      <ShareBar sources={list} total={total} />
                    </div>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </td>
              )}
              <td className={`${td} text-right tabular-nums`}>
                <span className="font-medium">{p.qtyDisplay}</span>
                {p.qtyDisplay !== `${formatNumber(p.qtyBase)} ${p.baseUomCode ?? ''}`.trim() && (
                  <span className="block text-xs text-muted-foreground">= {formatNumber(p.qtyBase)} {p.baseUomCode}</span>
                )}
              </td>
              <td className={`${td} text-right font-medium tabular-nums`}>{formatRp(p.value)}</td>
            </tr>
            {isOpen && list.map((src, i) => (
              <tr
                key={i}
                className={`bg-muted/20 text-sm ${i === 0 ? 'border-t border-dashed border-border' : ''} ${i === list.length - 1 ? 'border-b border-border' : ''}`}
              >
                <td className="px-3 py-2 pl-[3.25rem]">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: SOURCE_COLOR[src.sourceKind] }} aria-hidden="true" />
                    <div>
                      <div className="font-medium">{sourceLabel(src)}</div>
                      <div className="text-xs text-muted-foreground">{KIND_TEXT[src.sourceKind]}</div>
                    </div>
                  </div>
                </td>
                <td />
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <span className="h-1.5 max-w-[180px] flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <span
                        className="block h-full"
                        style={{ width: `${total > 0 ? (src.value / total) * 100 : 0}%`, background: SOURCE_COLOR[src.sourceKind] }}
                      />
                    </span>
                    <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">{percent(src.value, total)}</span>
                  </div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{src.qtyDisplay}</td>
                <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{formatRp(src.value)}</td>
              </tr>
            ))}
          </Fragment>
        )
      })}
    </>
  )
}
