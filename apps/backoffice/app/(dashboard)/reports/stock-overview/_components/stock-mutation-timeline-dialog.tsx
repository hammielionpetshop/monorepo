'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ExternalLink, Loader2, X } from 'lucide-react'
import { formatWIB } from '@petshop/shared'
import type { StockMutationTimeline, StockMutationTimelineEntry, StockUnit } from './types'
import {
  balanceTone, closingLabel, eventNote, eventPeople, eventTitle, formatBase, formatPack, formatShortDay, mutationSteps,
  qtyTone, todayWIB, unitLegend,
} from './mutation-format'

type Direction = 'all' | 'in' | 'out'
type TransactionTimeline = Extract<StockMutationTimeline, { mode: 'transaction' }>

const LINK_HREF: Record<NonNullable<StockMutationTimelineEntry['link']>['kind'], (id: string, number: string) => string> = {
  TRANSACTION: (_id, number) => `/transactions?q=${encodeURIComponent(number)}`,
  PURCHASE_ORDER: (id) => `/purchase-orders/${id}`,
  INTERNAL_TRANSFER: (id) => `/purchase-orders/internal/${id}`,
  STOCK_OPNAME: (id) => `/reports/stock-opname/${id}`,
}

const DIRECTIONS: [Direction, string][] = [
  ['all', 'Semua'],
  ['in', 'Barang masuk'],
  ['out', 'Barang keluar'],
]

/** createdAt sudah berakhiran +07:00, jadi 10 huruf pertamanya adalah tanggal WIB. */
function groupByDay(entries: StockMutationTimelineEntry[]) {
  const groups: { day: string; entries: StockMutationTimelineEntry[] }[] = []
  for (const entry of entries) {
    const day = entry.createdAt.slice(0, 10)
    const last = groups[groups.length - 1]
    if (last?.day === day) last.entries.push(entry)
    else groups.push({ day, entries: [entry] })
  }
  return groups
}

function dayTitle(day: string): string {
  const text = formatWIB(`${day}T00:00:00+07:00`, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return day === todayWIB() ? `Hari ini, ${text}` : text
}

export interface TimelineTarget {
  branchId: number
  branchName: string
}

export default function StockMutationTimelineDialog({
  productId,
  productName,
  startDate,
  endDate,
  target,
  onClose,
}: {
  productId: number
  productName: string
  startDate: string
  endDate: string
  target: TimelineTarget
  onClose: () => void
}) {
  const [range, setRange] = useState({ startDate, endDate })
  const [direction, setDirection] = useState<Direction>('all')
  const [data, setData] = useState<TransactionTimeline | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const validRange = range.startDate !== '' && range.endDate !== '' && range.startDate <= range.endDate

  const buildQuery = useCallback(
    (cursor?: number) => {
      const qs = new URLSearchParams({
        startDate: range.startDate,
        endDate: range.endDate,
        branchId: String(target.branchId),
        mode: 'transaction',
      })
      if (direction !== 'all') qs.set('direction', direction)
      if (cursor) qs.set('cursor', String(cursor))
      return `/api/bo/reports/stock-overview/${productId}/mutations/timeline?${qs}`
    },
    [direction, productId, range.endDate, range.startDate, target.branchId],
  )

  useEffect(() => {
    if (!validRange) return
    let cancelled = false
    setLoading(true)
    setError(null)
    fetch(buildQuery())
      .then(async (res) => {
        const json = await res.json()
        if (!res.ok) throw new Error(json.error ?? 'Gagal memuat riwayat stok')
        if (!cancelled) setData(json)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError((e as Error).message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [buildQuery, validRange])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  async function loadMore() {
    if (!data || data.nextCursor == null) return
    setLoadingMore(true)
    try {
      const res = await fetch(buildQuery(data.nextCursor))
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Gagal memuat riwayat stok')
      const next = json as TransactionTimeline
      setData((current) => (current ? { ...next, entries: [...current.entries, ...next.entries] } : next))
    } catch (e: unknown) {
      setError((e as Error).message)
    } finally {
      setLoadingMore(false)
    }
  }

  const today = todayWIB()
  const presets = [
    { label: 'Hari ini saja', startDate: today, endDate: today },
    { label: 'Bulan ini', startDate: `${today.slice(0, 8)}01`, endDate: today },
  ]
  const groups = useMemo(() => groupByDay(data?.entries ?? []), [data])
  const units = data?.units ?? []
  const legend = unitLegend(units)
  const busy = loading || loadingMore

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 sm:p-4" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Riwayat stok ${productName} di ${target.branchName}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-border bg-background shadow-lg"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
          <div>
            <h2 className="text-xl font-bold text-foreground">Riwayat stok {target.branchName}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {productName}
              {legend && <>, {legend}</>}
            </p>
          </div>
          <div className="flex items-start gap-4">
            {data && (
              <div className="text-right">
                <p className="text-sm text-muted-foreground">{closingLabel(data.endDate)}</p>
                <p className={`text-xl font-bold tabular-nums ${balanceTone(data.closingQty)}`}>{formatPack(data.closingQty, units)}</p>
                {data.closingQty !== 0 && formatBase(data.closingQty, units) && (
                  <p className="text-xs text-muted-foreground">{formatBase(data.closingQty, units)}</p>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-end gap-2 text-sm">
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Dari tanggal</span>
              <input
                type="date"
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
                value={range.endDate}
                min={range.startDate}
                onChange={(e) => setRange((r) => ({ ...r, endDate: e.target.value }))}
                className="rounded border border-border bg-background px-2 py-1.5"
              />
            </label>
            {presets.map((p) => (
              <ChoiceButton
                key={p.label}
                label={p.label}
                active={range.startDate === p.startDate && range.endDate === p.endDate}
                onClick={() => setRange({ startDate: p.startDate, endDate: p.endDate })}
              />
            ))}
            {loading && <Loader2 className="mb-2 h-4 w-4 animate-spin text-muted-foreground" />}
          </div>

          {!validRange && <p className="text-sm text-destructive">Isi kedua tanggal; tanggal awal tidak boleh melewati tanggal akhir.</p>}
          {error && <p className="text-sm text-destructive">{error}</p>}

          {data && validRange && (
            <>
              <WhyBox data={data} />
              <div className="flex flex-wrap gap-2 text-sm">
                {DIRECTIONS.map(([value, label]) => (
                  <ChoiceButton key={value} label={label} active={direction === value} onClick={() => setDirection(value)} />
                ))}
              </div>
              {groups.length === 0 && !loading && (
                <p className="py-6 text-center text-sm text-muted-foreground">Tidak ada kejadian pada tanggal ini.</p>
              )}
              {groups.map((g) => (
                <section key={g.day} className="flex flex-col gap-2">
                  <h3 className="font-semibold text-foreground">{dayTitle(g.day)}</h3>
                  <EventTable entries={g.entries} units={units} />
                </section>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>{data.entries.length} dari {data.total} kejadian</span>
                {data.nextCursor != null && (
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={busy}
                    className="rounded-md border border-border px-3 py-1.5 font-medium text-foreground hover:bg-muted/40 disabled:opacity-50"
                  >
                    {loadingMore ? 'Memuat...' : 'Lihat yang lebih lama'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function ChoiceButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
        active ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground hover:bg-muted/40'
      }`}
    >
      {label}
    </button>
  )
}

/** Stok awal + tiap langkah = sisa, dibaca dari kiri ke kanan. */
function WhyBox({ data }: { data: TransactionTimeline }) {
  const { units, closingQty } = data
  const steps = mutationSteps(data.movements)
  const alert = closingQty <= 0
  const hasOpname = steps.some((s) => s.label === 'Stok opname')
  return (
    <div
      className={`flex flex-col gap-3 rounded-lg border p-4 ${
        alert ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40' : 'border-border bg-muted/20'
      }`}
    >
      <h3 className="text-lg font-bold text-foreground">Kenapa sisanya {formatPack(closingQty, units)}?</h3>
      <div className="flex flex-wrap gap-2">
        <Step label="Stok awal" value={formatPack(data.openingQty, units)} hint={`sebelum ${formatShortDay(data.startDate)}`} tone={balanceTone(data.openingQty)} />
        {steps.map((s) => (
          <Step
            key={s.label}
            label={s.label === 'Retur' ? (s.qty > 0 ? 'Kembali dari retur' : 'Diretur') : s.label}
            value={formatPack(s.qty, units, true)}
            hint={s.hint}
            tone={qtyTone(s.qty)}
          />
        ))}
        <Step label={closingLabel(data.endDate)} value={formatPack(closingQty, units)} hint={formatShortDay(data.endDate)} tone={balanceTone(closingQty)} />
      </div>
      {closingQty < 0 && (
        <p className="text-sm text-foreground">
          Yang perlu dicek: hitung barang di {data.branchName}, lalu pastikan semua pelanggan dan cabang sudah menerima
          barangnya.
        </p>
      )}
      {closingQty >= 0 && hasOpname && (
        <p className="text-sm text-foreground">Stok opname menyamakan sisa dengan hasil hitung barang.</p>
      )}
    </div>
  )
}

function Step({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: string }) {
  return (
    <div className="min-w-0 flex-[1_1_7.5rem] rounded-md bg-card px-3 py-2">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`text-lg font-bold leading-tight tabular-nums ${tone}`}>{value}</p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}

function EventTable({ entries, units }: { entries: StockMutationTimelineEntry[]; units: StockUnit[] }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border bg-card">
      <table className="w-full table-fixed text-sm">
        <thead>
          <tr className="border-b border-border text-muted-foreground">
            <th scope="col" className="w-14 px-3 py-2 text-left font-semibold">Jam</th>
            <th scope="col" className="px-3 py-2 text-left font-semibold">Kejadian</th>
            <th scope="col" className="w-24 px-2 py-2 text-right font-semibold sm:w-32">Jumlah</th>
            <th scope="col" className="w-24 px-3 py-2 text-right font-semibold sm:w-32">Sisa</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {entries.map((e) => {
            const note = eventNote(e, units)
            const people = eventPeople(e)
            const opname = e.movementType === 'OPNAME'
            return (
              <tr key={e.id} className={opname ? 'bg-sky-50 dark:bg-sky-950/40' : undefined}>
                <td className="px-3 py-3 align-top tabular-nums text-muted-foreground">{e.createdAt.slice(11, 16).replace(':', '.')}</td>
                <td className="break-words px-3 py-3 align-top">
                  <p className="font-semibold text-foreground">{eventTitle(e)}</p>
                  {note && <p className="text-foreground/80">{note}</p>}
                  <p className="text-xs text-muted-foreground">
                    {people && <>{people}. </>}
                    {e.link ? (
                      <a
                        href={LINK_HREF[e.link.kind](e.link.id, e.link.number)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground"
                      >
                        {e.referenceNumber}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      e.referenceNumber
                    )}
                  </p>
                </td>
                <td className="px-2 py-3 text-right align-top tabular-nums">
                  <span className={`font-bold ${opname ? 'text-sky-700 dark:text-sky-300' : qtyTone(e.qtyBase)}`}>{formatPack(e.qtyBase, units, true)}</span>
                  {formatBase(e.qtyBase, units) && (
                    <span className="block text-xs text-muted-foreground">{formatBase(Math.abs(e.qtyBase), units)}</span>
                  )}
                </td>
                <td className={`px-3 py-3 text-right align-top font-bold tabular-nums ${balanceTone(e.balance)}`}>{formatPack(e.balance, units)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
