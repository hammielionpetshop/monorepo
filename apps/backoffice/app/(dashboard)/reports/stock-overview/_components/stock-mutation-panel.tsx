'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { StockMutationBranchSummary, StockMutationSummary, StockUnit } from './types'
import { balanceTone, closingLabel, formatBase, formatPack, formatShortDay, inOutTotals, qtyTone, todayWIB, unitLegend } from './mutation-format'
import StockMutationTimelineDialog, { type TimelineTarget } from './stock-mutation-timeline-dialog'

function defaultRange(): { startDate: string; endDate: string } {
  const today = todayWIB()
  return { startDate: `${today.slice(0, 8)}01`, endDate: today }
}

function QtyCell({ qty, units, tone, signed = false }: { qty: number; units: StockUnit[]; tone: string; signed?: boolean }) {
  const base = qty === 0 ? null : formatBase(qty, units)
  return (
    <td className="px-3 py-3 text-right align-top tabular-nums">
      <span className={`font-semibold ${tone}`}>{formatPack(qty, units, signed)}</span>
      {base && <span className="block text-xs text-muted-foreground">{base}</span>}
    </td>
  )
}

function HeaderCell({ label, hint, left = false }: { label: string; hint: string; left?: boolean }) {
  return (
    <th scope="col" className={`px-3 py-2 align-bottom font-semibold text-foreground ${left ? 'text-left' : 'text-right'}`}>
      {label}
      <span className="block text-xs font-normal text-muted-foreground">{hint}</span>
    </th>
  )
}

export default function StockMutationPanel({ productId, productName }: { productId: number; productName: string }) {
  const [range, setRange] = useState(defaultRange)
  const [data, setData] = useState<StockMutationSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [timeline, setTimeline] = useState<TimelineTarget | null>(null)

  const load = useCallback(async (startDate: string, endDate: string) => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ startDate, endDate })
      const res = await fetch(`/api/bo/reports/stock-overview/${productId}/mutations?${qs}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Gagal memuat ringkasan stok')
      setData(json)
    } catch (e: unknown) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [productId])

  useEffect(() => {
    const initial = defaultRange()
    load(initial.startDate, initial.endDate)
  }, [load])

  function apply(e: React.FormEvent) {
    e.preventDefault()
    if (!range.startDate || !range.endDate) return
    load(range.startDate, range.endDate)
  }

  const units = data?.units ?? []
  const legend = unitLegend(units)
  const openTimeline = (b: StockMutationBranchSummary) => setTimeline({ branchId: b.branchId, branchName: b.branchName })
  const negatives = data?.branches.filter((b) => b.closingQty < 0) ?? []
  const totals = (data?.branches ?? []).reduce(
    (sum, b) => {
      const t = inOutTotals(b.movements)
      return { qtyIn: sum.qtyIn + t.qtyIn, qtyOut: sum.qtyOut + t.qtyOut }
    },
    { qtyIn: 0, qtyOut: 0 },
  )

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={apply} className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">Dari tanggal</span>
          <input
            type="date"
            required
            value={range.startDate}
            max={range.endDate}
            onChange={(e) => setRange((r) => ({ ...r, startDate: e.target.value }))}
            className="rounded border border-border bg-background px-2 py-1.5"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">Sampai tanggal</span>
          <input
            type="date"
            required
            value={range.endDate}
            min={range.startDate}
            onChange={(e) => setRange((r) => ({ ...r, endDate: e.target.value }))}
            className="rounded border border-border bg-background px-2 py-1.5"
          />
        </label>
        <button type="submit" disabled={loading} className="rounded-md bg-primary px-3 py-1.5 text-primary-foreground disabled:opacity-50">
          Terapkan
        </button>
        {loading && <Loader2 className="mb-2 h-4 w-4 animate-spin text-muted-foreground" />}
        {legend && <span className="mb-1.5 ml-auto text-muted-foreground">{legend}</span>}
      </form>

      {error && <div className="text-sm text-destructive">{error}</div>}

      {data && negatives.map((b) => (
        <div
          key={b.branchId}
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-100"
        >
          <span>
            <strong>Stok {b.branchName} {formatPack(b.closingQty, units)}.</strong> Barang yang keluar lebih banyak dari
            stok yang tercatat.
          </span>
          <button
            type="button"
            onClick={() => openTimeline(b)}
            className="rounded-md bg-red-700 px-3 py-1.5 font-medium text-white hover:bg-red-800"
          >
            Lihat penyebabnya
          </button>
        </div>
      ))}

      {data && (
        <div className="overflow-x-auto rounded-md border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/20">
                <HeaderCell label="Cabang" hint="klik untuk rincian" left />
                <HeaderCell label="Stok awal" hint={`sebelum ${formatShortDay(data.startDate)}`} />
                <HeaderCell label="Masuk" hint="barang datang" />
                <HeaderCell label="Keluar" hint="terjual, dikirim, dll." />
                <HeaderCell label={closingLabel(data.endDate)} hint={formatShortDay(data.endDate)} />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.branches.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-muted-foreground">
                    Belum ada stok maupun riwayat untuk produk ini.
                  </td>
                </tr>
              )}
              {data.branches.map((b) => {
                const { qtyIn, qtyOut } = inOutTotals(b.movements)
                return (
                  <tr key={b.branchId} className="hover:bg-muted/10">
                    <td className="px-3 py-2 align-top">
                      <button type="button" onClick={() => openTimeline(b)} className="py-1 text-left font-semibold text-primary">
                        {b.branchName}
                        <span className="block text-xs font-medium underline underline-offset-2">Lihat riwayat</span>
                      </button>
                    </td>
                    <QtyCell qty={b.openingQty} units={units} tone={balanceTone(b.openingQty)} />
                    <QtyCell qty={qtyIn} units={units} tone={qtyTone(qtyIn)} signed />
                    <QtyCell qty={qtyOut} units={units} tone={qtyTone(qtyOut)} signed />
                    <QtyCell qty={b.closingQty} units={units} tone={`text-base font-bold ${balanceTone(b.closingQty)}`} />
                  </tr>
                )
              })}
            </tbody>
            {data.branches.length > 1 && (
              <tfoot>
                <tr className="border-t-2 border-border bg-muted/20 font-bold">
                  <td className="px-3 py-3 align-top text-foreground">Semua cabang</td>
                  <QtyCell qty={data.total.openingQty} units={units} tone={balanceTone(data.total.openingQty)} />
                  <QtyCell qty={totals.qtyIn} units={units} tone={qtyTone(totals.qtyIn)} signed />
                  <QtyCell qty={totals.qtyOut} units={units} tone={qtyTone(totals.qtyOut)} signed />
                  <QtyCell qty={data.total.closingQty} units={units} tone={`text-base font-bold ${balanceTone(data.total.closingQty)}`} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {data && (
        <p className="text-xs text-muted-foreground">
          Cara membaca: stok awal + masuk − keluar = sisa. Semua angka menurut catatan sistem. Kiriman antar cabang ikut
          dihitung sebagai keluar di cabang pengirim dan masuk di cabang penerima.
        </p>
      )}
      {timeline && data && (
        <StockMutationTimelineDialog
          productId={productId}
          productName={productName}
          startDate={data.startDate}
          endDate={data.endDate}
          target={timeline}
          onClose={() => setTimeline(null)}
        />
      )}
    </div>
  )
}
