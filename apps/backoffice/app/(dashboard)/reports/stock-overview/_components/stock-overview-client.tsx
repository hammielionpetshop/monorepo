'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  clampPageIndex,
  getPaginationSummary,
  readPersistedPageIndex,
  writePersistedPageIndex,
} from '@/components/ui/data-table-pagination'
import type { StockOverviewItem } from './types'
import StockBranchPanel from './stock-branch-panel'
import StockMutationPanel from './stock-mutation-panel'

const PAGE_SIZE = 20

function formatRupiah(value: string): string {
  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(value))
  } catch {
    return 'Rp 0'
  }
}

export default function StockOverviewClient({
  items,
  canCorrectBatch = false,
}: {
  items: StockOverviewItem[]
  canCorrectBatch?: boolean
}) {
  const [expandedProductId, setExpandedProductId] = useState<number | null>(null)
  const [detailTab, setDetailTab] = useState<'stock' | 'mutation'>('stock')
  const [pageIndex, setPageIndex] = useState(() => readPersistedPageIndex('stock-overview'))

  useEffect(() => {
    setPageIndex((current) => clampPageIndex(current, PAGE_SIZE, items.length))
  }, [items.length])

  useEffect(() => {
    writePersistedPageIndex('stock-overview', pageIndex)
  }, [pageIndex])

  const pageItems = items.slice(pageIndex * PAGE_SIZE, pageIndex * PAGE_SIZE + PAGE_SIZE)
  const canPreviousPage = pageIndex > 0
  const canNextPage = (pageIndex + 1) * PAGE_SIZE < items.length

  function toggleProduct(productId: number) {
    setExpandedProductId((current) => (current === productId ? null : productId))
  }

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card px-6 py-12 text-center text-muted-foreground text-sm">
        Tidak ada produk dengan stok tersedia saat ini
      </div>
    )
  }

  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/30 text-muted-foreground border-b border-border">
              <th className="w-10 px-4 py-4"></th>
              <th className="text-left px-4 py-4 font-bold uppercase tracking-widest text-[10px]">Nama Produk</th>
              <th className="text-left px-4 py-4 font-bold uppercase tracking-widest text-[10px]">SKU</th>
              <th className="text-left px-4 py-4 font-bold uppercase tracking-widest text-[10px]">Kategori</th>
              <th className="text-right px-4 py-4 font-bold uppercase tracking-widest text-[10px]">Total Stok</th>
              <th className="text-right px-4 py-4 font-bold uppercase tracking-widest text-[10px]">Nilai Stok (FIFO)</th>
              <th className="text-right px-4 py-4 font-bold uppercase tracking-widest text-[10px]">Utang Stok</th>
              <th className="text-center px-4 py-4 font-bold uppercase tracking-widest text-[10px]">Cabang</th>
              <th className="text-center px-4 py-4 font-bold uppercase tracking-widest text-[10px]">Batch</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {pageItems.map((item) => {
              const isExpanded = expandedProductId === item.productId
              const hasShortfall = Number(item.shortfallQty) > 0

              return (
                <>
                  <tr
                    key={item.productId}
                    onClick={() => toggleProduct(item.productId)}
                    className="hover:bg-muted/20 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-4 text-muted-foreground">
                      {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </td>
                    <td className="px-4 py-4 font-semibold text-card-foreground">{item.productName}</td>
                    <td className="px-4 py-4 text-muted-foreground font-mono text-xs">{item.sku ?? '-'}</td>
                    <td className="px-4 py-4 text-muted-foreground">{item.categoryName ?? '-'}</td>
                    <td className="px-4 py-4 text-right font-medium text-card-foreground">
                      {item.stockDisplay}
                      <span className="block text-[11px] text-muted-foreground font-normal">({item.totalQty})</span>
                    </td>
                    <td className="px-4 py-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {formatRupiah(item.totalValue)}
                    </td>
                    <td className="px-4 py-4 text-right">
                      {hasShortfall ? (
                        <div>
                          <span className="font-bold text-destructive">{formatRupiah(item.shortfallValue)}</span>
                          <span className="block text-[11px] text-muted-foreground">Aktif: {item.activeShortfallQty}; write-off: {item.writtenOffQty} satuan dasar</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-center text-card-foreground">{item.branchCount}</td>
                    <td className="px-4 py-4 text-center text-card-foreground">{item.batchCount}</td>
                  </tr>

                  {isExpanded && (
                    <tr key={`${item.productId}-detail`}>
                      <td colSpan={9} className="bg-muted/10 px-4 py-4">
                        <div className="mb-3 inline-flex rounded-md border border-border bg-card p-0.5 text-xs">
                          {([
                            ['stock', 'Stok per Cabang'],
                            ['mutation', 'Ringkasan Mutasi'],
                          ] as const).map(([tab, label]) => (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => setDetailTab(tab)}
                              className={`rounded px-3 py-1 font-medium transition-colors ${
                                detailTab === tab
                                  ? 'bg-primary text-primary-foreground'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {detailTab === 'mutation' && <StockMutationPanel productId={item.productId} productName={item.productName} />}
                        {detailTab === 'stock' && (
                          <StockBranchPanel productId={item.productId} productName={item.productName} canCorrectBatch={canCorrectBatch} />
                        )}
                      </td>
                    </tr>
                  )}
                </>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm">
        <div className="text-muted-foreground">{getPaginationSummary(pageIndex, PAGE_SIZE, items.length)}</div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPageIndex((p) => p - 1)}
            disabled={!canPreviousPage}
            className="rounded-md border border-border px-3 py-1.5 text-muted-foreground disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() => setPageIndex((p) => p + 1)}
            disabled={!canNextPage}
            className="rounded-md border border-border px-3 py-1.5 text-muted-foreground disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  )
}
