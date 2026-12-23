'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronRight, Loader2, Pencil } from 'lucide-react'
import { digitsOnly, formatRupiahInput } from '@/lib/number-input'
import type { StockBranchBatch, StockBranchOverview, StockBranchRow, StockUnit } from './types'
import {
  balanceTone, batchOrigin, formatBase, formatPack, formatRupiah, monthToDateRange, packCost, stockGapNote, unitLegend,
} from './mutation-format'
import NegativeStockBanner from './negative-stock-banner'
import StockMutationTimelineDialog, { type TimelineTarget } from './stock-mutation-timeline-dialog'

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
}

function Qty({ qty, units, tone }: { qty: number; units: StockUnit[]; tone: string }) {
  const base = qty === 0 ? null : formatBase(qty, units)
  return (
    <>
      <span className={tone}>{formatPack(qty, units)}</span>
      {base && <span className="block text-xs font-normal text-muted-foreground">{base}</span>}
    </>
  )
}

function Cost({ cost, units }: { cost: string; units: StockUnit[] }) {
  const pack = packCost(cost, units)
  if (!pack) return <>{formatRupiah(cost)}</>
  return (
    <>
      <span className="font-semibold">{formatRupiah(pack.value)} / {pack.code}</span>
      <span className="block text-xs text-muted-foreground">{formatRupiah(cost)} / {units[units.length - 1].code.toLowerCase()}</span>
    </>
  )
}

export default function StockBranchPanel({ productId, productName, canCorrectBatch }: {
  productId: number
  productName: string
  canCorrectBatch: boolean
}) {
  const [data, setData] = useState<StockBranchOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openBranchId, setOpenBranchId] = useState<number | null>(null)
  const [timeline, setTimeline] = useState<TimelineTarget | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch(`/api/bo/reports/stock-overview/${productId}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Gagal memuat stok per cabang')
      setData(json)
    } catch (e: unknown) {
      setError((e as Error).message)
    }
  }, [productId])

  useEffect(() => {
    load()
  }, [load])

  if (error) return <div className="py-4 text-sm text-destructive">{error}</div>
  if (!data) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat stok per cabang...
      </div>
    )
  }

  const { units, branches } = data
  const legend = unitLegend(units)
  const totalQty = branches.reduce((sum, b) => sum + b.systemQty, 0)
  const totalValue = branches.reduce((sum, b) => sum + Number(b.totalValue), 0)

  return (
    <div className="flex flex-col gap-3">
      {legend && <p className="text-sm text-muted-foreground">{legend}</p>}
      {branches.filter((b) => b.systemQty < 0).map((b) => (
        <NegativeStockBanner key={b.branchId} branchName={b.branchName} qty={b.systemQty} units={units} onOpen={() => setTimeline(b)} />
      ))}
      <div className="overflow-x-auto rounded-md border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/20 text-foreground">
              <th scope="col" className="px-3 py-2 text-left align-bottom font-semibold">
                Cabang
                <span className="block text-xs font-normal text-muted-foreground">klik untuk rincian barang masuk</span>
              </th>
              <th scope="col" className="px-3 py-2 text-right align-bottom font-semibold">
                Sisa sekarang
                <span className="block text-xs font-normal text-muted-foreground">menurut catatan sistem</span>
              </th>
              <th scope="col" className="px-3 py-2 text-right align-bottom font-semibold">
                Nilai modal
                <span className="block text-xs font-normal text-muted-foreground">harga beli barang yang tersisa</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {branches.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-4 text-center text-muted-foreground">Belum ada stok untuk produk ini.</td>
              </tr>
            )}
            {branches.map((b) => {
              const open = openBranchId === b.branchId
              const note = stockGapNote(b, units)
              return (
                <Fragment key={b.branchId}>
                  <tr className="hover:bg-muted/10">
                    <td className="px-3 py-2 align-top">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenBranchId(open ? null : b.branchId)}
                        className="flex items-start gap-2 py-1 text-left"
                      >
                        {open ? <ChevronDown className="mt-0.5 h-4 w-4 text-primary" /> : <ChevronRight className="mt-0.5 h-4 w-4 text-primary" />}
                        <span>
                          <span className="block font-semibold text-primary">{b.branchName}</span>
                          <span className="block text-xs text-muted-foreground">
                            {b.batches.length > 0 ? `${b.batches.length} kali barang masuk` : 'Tidak ada barang tersisa'}
                          </span>
                        </span>
                      </button>
                      {note && <p className="ml-6 text-xs text-foreground/80">{note}</p>}
                    </td>
                    <td className="px-3 py-3 text-right align-top tabular-nums">
                      <Qty qty={b.systemQty} units={units} tone={`text-base font-bold ${balanceTone(b.systemQty)}`} />
                    </td>
                    <td className="px-3 py-3 text-right align-top font-semibold tabular-nums text-foreground">{formatRupiah(b.totalValue)}</td>
                  </tr>
                  {open && (
                    <tr>
                      <td colSpan={3} className="bg-muted/10 px-3 py-3 sm:pl-10">
                        <BatchList branch={b} units={units} canCorrectBatch={canCorrectBatch} onSaved={load} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
          {branches.length > 1 && (
            <tfoot>
              <tr className="border-t-2 border-border bg-muted/20 font-bold text-foreground">
                <td className="px-3 py-3 align-top">Semua cabang</td>
                <td className="px-3 py-3 text-right align-top tabular-nums"><Qty qty={totalQty} units={units} tone={balanceTone(totalQty)} /></td>
                <td className="px-3 py-3 text-right align-top tabular-nums">{formatRupiah(totalValue)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {timeline && (
        <StockMutationTimelineDialog productId={productId} productName={productName} {...monthToDateRange()} target={timeline} onClose={() => setTimeline(null)} />
      )}
    </div>
  )
}

function BatchList({ branch, units, canCorrectBatch, onSaved }: {
  branch: StockBranchRow
  units: StockUnit[]
  canCorrectBatch: boolean
  onSaved: () => Promise<void>
}) {
  const [editing, setEditing] = useState<{ batchId: number; costPrice: string; reason: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  if (branch.batches.length === 0) {
    return <p className="text-sm text-foreground/80">Semua barang yang pernah masuk sudah habis.</p>
  }

  const hasExpiry = branch.batches.some((b) => b.expiryDate)
  const baseCode = units[units.length - 1].code.toLowerCase()
  const editedPack = editing?.costPrice ? packCost(editing.costPrice, units) : null
  const columnCount = 6 + (hasExpiry ? 1 : 0) + (canCorrectBatch ? 1 : 0)
  const batchQty = Number(branch.totalQty)
  const gap = batchQty - branch.systemQty

  function startEdit(batch: StockBranchBatch) {
    setError(null)
    setEditing({ batchId: batch.id, costPrice: String(Math.round(Number(batch.costPrice))), reason: '' })
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    setError(null)
    setSaving(true)
    try {
      const res = await fetch(`/api/bo/reports/stock-overview/batch/${editing.batchId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ costPrice: Number(editing.costPrice), reason: editing.reason.trim() }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Gagal menyimpan koreksi modal')
      setEditing(null)
      await onSaved()
      router.refresh()
    } catch (err: unknown) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="px-2 py-2 text-left font-semibold">Tanggal masuk</th>
            <th scope="col" className="px-2 py-2 text-left font-semibold">Asal barang</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Jumlah datang</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Masih sisa</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">{units.length > 1 ? 'Modal' : `Modal per ${baseCode}`}</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Nilai modal</th>
            {hasExpiry && <th scope="col" className="px-2 py-2 text-left font-semibold">Kedaluwarsa</th>}
            {canCorrectBatch && <th scope="col" className="px-2 py-2"><span className="sr-only">Koreksi modal</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {branch.batches.map((batch) => (
            <Fragment key={batch.id}>
              <tr>
                <td className="whitespace-nowrap px-2 py-2 align-top">{formatDate(batch.receivedAt)}</td>
                <td className="px-2 py-2 align-top">
                  <span className="font-semibold">{batchOrigin(batch)}</span>
                  {batch.poNumber && <span className="block text-xs text-muted-foreground">{batch.poNumber}</span>}
                  <span className="block text-xs text-muted-foreground">{batch.displayCode}</span>
                </td>
                <td className="px-2 py-2 text-right align-top tabular-nums">{formatPack(Number(batch.qtyReceived), units)}</td>
                <td className="px-2 py-2 text-right align-top tabular-nums"><Qty qty={Number(batch.qtyRemaining)} units={units} tone="font-semibold" /></td>
                <td className="whitespace-nowrap px-2 py-2 text-right align-top tabular-nums"><Cost cost={batch.costPrice} units={units} /></td>
                <td className="px-2 py-2 text-right align-top tabular-nums">{formatRupiah(Number(batch.qtyRemaining) * Number(batch.costPrice))}</td>
                {hasExpiry && <td className="whitespace-nowrap px-2 py-2 align-top">{batch.expiryDate ? formatDate(batch.expiryDate) : '-'}</td>}
                {canCorrectBatch && (
                  <td className="px-2 py-2 text-right align-top">
                    <button
                      type="button"
                      onClick={() => startEdit(batch)}
                      disabled={saving}
                      className="rounded p-1 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                      title="Koreksi modal"
                      aria-label={`Koreksi modal ${batch.displayCode}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </td>
                )}
              </tr>
              {editing?.batchId === batch.id && (
                <tr>
                  <td colSpan={columnCount} className="px-2 py-3">
                    <form onSubmit={save} className="flex flex-wrap items-start gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-muted-foreground">Modal baru per {baseCode} <span className="text-destructive">*</span></span>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          data-required-message="Isi modal baru (boleh 0)."
                          autoFocus
                          value={formatRupiahInput(editing.costPrice)}
                          onChange={(e) => setEditing({ ...editing, costPrice: digitsOnly(e.target.value) })}
                          className="w-40 rounded border border-border bg-background px-2 py-1.5 text-right"
                        />
                        {editedPack && (
                          <span aria-live="polite" className="text-right font-semibold text-primary">
                            = {formatRupiah(editedPack.value)} per {editedPack.code}
                          </span>
                        )}
                      </label>
                      <label className="flex min-w-48 flex-1 flex-col gap-1">
                        <span className="text-muted-foreground">Alasan koreksi <span className="text-destructive">*</span></span>
                        <input
                          type="text"
                          required
                          data-required-message="Tulis alasan koreksi modal."
                          value={editing.reason}
                          onChange={(e) => setEditing({ ...editing, reason: e.target.value })}
                          className="rounded border border-border bg-background px-2 py-1.5"
                        />
                      </label>
                      <button type="submit" disabled={saving} className="mt-6 rounded-md bg-primary px-3 py-1.5 text-primary-foreground disabled:opacity-50">
                        {saving ? 'Menyimpan...' : 'Simpan'}
                      </button>
                      <button type="button" disabled={saving} onClick={() => setEditing(null)} className="mt-6 rounded-md border border-border px-3 py-1.5 disabled:opacity-50">
                        Batal
                      </button>
                    </form>
                    {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      {gap > 0 && (
        <p className="text-sm text-foreground/80">
          {formatPack(batchQty, units)} dari barang masuk, dikurangi selisih {formatPack(gap, units)}, jadi sisa{' '}
          {formatPack(branch.systemQty, units)}.
        </p>
      )}
    </div>
  )
}
