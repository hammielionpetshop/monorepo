'use client'

import { priceTierName } from '@petshop/shared'
import { Fragment, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { ProductCopyPreview } from '@/lib/services/price-copy-service'

interface Props {
  productId: number
  productName: string
  sourceBranchId: number
  sourceBranchName: string
  displayTiers: readonly string[]
  /** Harga produk ini sedang diketik di tabel dan belum disimpan. */
  hasUnsavedPrices: boolean
  onClose: () => void
  onSuccess: (summary: string) => void
}

interface BranchRow {
  uomId: number
  uomCode: string
  cells: { tier: string; oldPrice: number | null; newPrice: number | null }[]
  changed: boolean
  belowCost: boolean
}

const rowKey = (branchId: number, uomId: number) => `${branchId}:${uomId}`
const fmt = (n: number | null) => (n === null ? '—' : n.toLocaleString('id-ID'))

function buildRows(preview: ProductCopyPreview, branch: ProductCopyPreview['branches'][number], tiers: string[]): BranchRow[] {
  return preview.uoms.map(({ uomId, uomCode }) => {
    const find = (list: ProductCopyPreview['source'], tier: string) =>
      list.find((p) => p.uomId === uomId && p.tierType === tier)?.price ?? null
    const cells = tiers.map((tier) => ({ tier, oldPrice: find(branch.prices, tier), newPrice: find(preview.source, tier) }))
    const cost = branch.costs.find((c) => c.uomId === uomId)?.costPrice ?? 0
    return {
      uomId,
      uomCode,
      cells,
      changed: cells.some((c) => c.newPrice !== null && c.newPrice !== c.oldPrice),
      belowCost: cells.some((c) => c.newPrice !== null && c.newPrice < cost),
    }
  })
}

export default function CopyToBranchesModal({
  productId, productName, sourceBranchId, sourceBranchName, displayTiers, hasUnsavedPrices, onClose, onSuccess,
}: Props) {
  const [preview, setPreview] = useState<ProductCopyPreview | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [isCopying, setIsCopying] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (hasUnsavedPrices) return
    let cancelled = false
    fetch(`/api/bo/master-data/prices/copy-to-branches?productId=${productId}&sourceBranchId=${sourceBranchId}`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Gagal memuat harga cabang lain')
        if (!cancelled) setPreview(data as ProductCopyPreview)
      })
      .catch((e: Error) => { if (!cancelled) setErrorMsg(e.message) })
    return () => { cancelled = true }
  }, [productId, sourceBranchId, hasUnsavedPrices])

  // Jenis harga di luar kolom tabel (bila ada) tetap ditampilkan karena ikut tersalin
  const tiers = preview
    ? [...displayTiers, ...new Set(preview.source.map((p) => p.tierType).filter((t) => !displayTiers.includes(t)))]
    : []
  const branchList = preview
    ? preview.branches.map((branch) => {
        const rows = buildRows(preview, branch, tiers)
        return { id: branch.id, name: branch.name, rows, keys: rows.filter((r) => r.changed).map((r) => rowKey(branch.id, r.uomId)) }
      })
    : []
  const allKeys = branchList.flatMap((b) => b.keys)
  const selectedBranchCount = branchList.filter((b) => b.keys.some((k) => selected.has(k))).length

  function toggle(keys: string[]) {
    setSelected((prev) => {
      const next = new Set(prev)
      const isAllOn = keys.every((k) => next.has(k))
      for (const k of keys) {
        if (isAllOn) next.delete(k)
        else next.add(k)
      }
      return next
    })
  }

  async function handleCopy() {
    if (!preview || selected.size === 0 || isCopying) return
    setIsCopying(true)
    setErrorMsg(null)
    try {
      const res = await fetch('/api/bo/master-data/prices/copy-to-branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          sourceBranchId,
          targets: branchList
            .map((b) => ({
              branchId: b.id,
              uomIds: b.rows.filter((r) => selected.has(rowKey(b.id, r.uomId))).map((r) => r.uomId),
            }))
            .filter((t) => t.uomIds.length > 0),
          expectedPrices: preview.source,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Gagal menyalin harga')
      onSuccess(
        data.changedPrices > 0
          ? `${productName}: ${data.changedPrices} harga disalin ke ${data.changedBranches} cabang`
          : 'Harga di cabang tujuan sudah sama',
      )
    } catch (e: unknown) {
      setErrorMsg((e as Error).message)
    } finally {
      setIsCopying(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" data-required-scope>
      <div className="bg-background border border-border rounded-lg shadow-xl w-full max-w-4xl mx-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h2 className="text-base font-semibold text-foreground">Salin Harga Jual ke Cabang Lain</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              <span className="font-medium text-foreground">{productName}</span> · dari cabang{' '}
              <span className="font-medium text-foreground">{sourceBranchName}</span> · hanya produk ini, modal tidak ikut
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={isCopying} aria-label="Tutup" className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto">
          {hasUnsavedPrices && (
            <p className="text-sm text-amber-700">
              Harga produk ini di cabang {sourceBranchName} belum disimpan. Tutup jendela ini, klik Simpan, lalu buka lagi.
            </p>
          )}
          {!hasUnsavedPrices && !preview && !errorMsg && (
            <p className="text-sm text-muted-foreground">Memuat harga cabang lain...</p>
          )}
          {preview && preview.source.length === 0 && (
            <p className="text-sm text-muted-foreground">Produk ini belum punya harga jual di cabang {sourceBranchName}.</p>
          )}
          {preview && preview.source.length > 0 && allKeys.length === 0 && (
            <p className="text-sm text-muted-foreground">Harga jual produk ini sudah sama di semua cabang.</p>
          )}
          {allKeys.length > 0 && (
            <>
              <p className="text-sm text-foreground">
                Centang cabang yang harganya ingin disamakan. Harga yang berubah ditulis: harga lama → <b>harga baru</b>.
              </p>
              <div
                data-required
                data-filled={selected.size > 0 ? 'true' : 'false'}
                data-required-message="Centang minimal satu cabang tujuan."
                className="rounded-md border border-border overflow-x-auto"
              >
                <table className="w-full text-sm border-collapse">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="text-left px-3 py-2 border-b border-border" colSpan={2}>
                        <label className="flex items-center gap-2 font-medium text-foreground">
                          <input
                            type="checkbox"
                            checked={allKeys.every((k) => selected.has(k))}
                            disabled={isCopying}
                            onChange={() => toggle(allKeys)}
                          />
                          Semua cabang
                        </label>
                      </th>
                      {tiers.map((tier) => (
                        <th key={tier} className="text-right px-3 py-2 font-medium text-muted-foreground border-b border-border">{priceTierName(tier)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {branchList.map((branch) => (
                      <Fragment key={branch.id}>
                        <tr className="bg-muted/30">
                          <td colSpan={2 + tiers.length} className="px-3 py-2 border-b border-border/50">
                            <label className="flex items-center gap-2 font-medium text-foreground">
                              <input
                                type="checkbox"
                                checked={branch.keys.length > 0 && branch.keys.every((k) => selected.has(k))}
                                disabled={branch.keys.length === 0 || isCopying}
                                onChange={() => toggle(branch.keys)}
                              />
                              {branch.name}
                              {branch.keys.length === 0 && (
                                <span className="text-xs font-normal text-muted-foreground">harga sudah sama</span>
                              )}
                            </label>
                          </td>
                        </tr>
                        {branch.rows.filter((r) => r.changed).map((row) => {
                          const key = rowKey(branch.id, row.uomId)
                          return (
                            <tr key={key}>
                              <td className="pl-8 pr-2 py-1.5 border-b border-border/50 w-[52px]">
                                <input
                                  type="checkbox"
                                  aria-label={`${branch.name} ${row.uomCode}`}
                                  checked={selected.has(key)}
                                  disabled={isCopying}
                                  onChange={() => toggle([key])}
                                />
                              </td>
                              <td className="px-3 py-1.5 border-b border-border/50 text-xs">
                                <span className="font-mono">{row.uomCode}</span>
                                {row.belowCost && (
                                  <span className="block text-[11px] text-destructive">di bawah modal cabang ini</span>
                                )}
                              </td>
                              {row.cells.map((c) => (
                                <td key={c.tier} className="px-3 py-1.5 border-b border-border/50 text-right text-xs whitespace-nowrap">
                                  {c.newPrice === null || c.newPrice === c.oldPrice ? (
                                    <span className="text-muted-foreground">{fmt(c.oldPrice)}</span>
                                  ) : (
                                    <>
                                      <span className="text-muted-foreground">{fmt(c.oldPrice)} → </span>
                                      <b className="text-primary">{fmt(c.newPrice)}</b>
                                    </>
                                  )}
                                </td>
                              ))}
                            </tr>
                          )
                        })}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {errorMsg && <p className="text-sm text-destructive">{errorMsg}</p>}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            disabled={isCopying}
            className="px-4 py-2 text-sm border border-border rounded-md hover:bg-muted/50 transition-colors disabled:opacity-50"
          >
            {allKeys.length > 0 ? 'Batal' : 'Tutup'}
          </button>
          {allKeys.length > 0 && (
            <button
              type="button"
              onClick={handleCopy}
              data-check-required
              disabled={isCopying}
              className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCopying ? 'Menyalin...' : selectedBranchCount > 0 ? `Salin ke ${selectedBranchCount} cabang` : 'Salin'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
