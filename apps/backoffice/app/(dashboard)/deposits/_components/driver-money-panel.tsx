'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatRupiah, formatWIB } from '@petshop/shared'
import { DRIVER_MONEY_RED_DAYS, type DriverMoneyTrip } from '@/lib/services/driver-money-rules'

// Tab Uang Driver (tahap 1 baca-saja). Tombol Terima menyusul di tahap 2 (tunai) dan 3 (transfer).
// Bila susunan tampilan diubah, ubah juga contoh di driver-money-guide.tsx.

type Data = { ready: DriverMoneyTrip[]; running: DriverMoneyTrip[] }

function TripCard({ trip, locked }: { trip: DriverMoneyTrip; locked: boolean }) {
  return (
    <div className={`rounded-lg border bg-card ${locked ? 'border-dashed border-border opacity-80' : 'border-border'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <p className="font-semibold">
            {trip.tripUrl ? <a href={trip.tripUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">{trip.tripNumber}</a> : trip.tripNumber}
            <span className={`ml-2 inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${trip.source === 'TRUCK'
              ? 'border-blue-500/20 bg-blue-500/10 text-blue-700' : 'border-purple-500/20 bg-purple-500/10 text-purple-700'}`}>
              {trip.source === 'TRUCK' ? 'Truk' : `Antar sendiri${trip.branchName ? ` · ${trip.branchName}` : ''}`}
            </span>
          </p>
          <p className="text-xs text-muted-foreground">
            Pembawa uang: <span className="font-medium text-foreground">{trip.carrierName ?? '-'}</span>
            {trip.source === 'TRUCK' && trip.crewNames && <> · Awak: {trip.crewNames}</>}
            {trip.finishedAt && <> · Selesai {formatWIB(trip.finishedAt)}</>}
          </p>
        </div>
        <div className="text-right text-sm">
          {trip.cashTotal > 0 && <p>Tunai <span className="font-semibold tabular-nums">{formatRupiah(trip.cashTotal)}</span></p>}
          {trip.transferTotal > 0 && <p>Transfer <span className="font-semibold tabular-nums">{formatRupiah(trip.transferTotal)}</span></p>}
        </div>
      </div>
      {locked && (
        <p className="border-b border-border bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300">
          🔒 Trip belum Selesai — uang belum bisa diterima. Minta driver menyelesaikan trip (Sampai Garasi) dulu.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-3 py-2 text-left font-medium">Toko / tujuan</th>
              <th className="px-3 py-2 text-left font-medium">Cara bayar</th>
              <th className="px-3 py-2 text-left font-medium">Nota (cabang · tagihan)</th>
              <th className="px-3 py-2 text-right font-medium">Dibawa / ditransfer</th>
              <th className="px-3 py-2 text-left font-medium">Dicatat</th>
            </tr>
          </thead>
          <tbody>
            {trip.payments.map((p) => (
              <tr key={p.key} className={`border-b border-border last:border-0 align-top ${p.red ? 'bg-red-500/10' : ''}`}>
                <td className="px-3 py-2 font-medium">{p.store}</td>
                <td className="px-3 py-2">
                  {p.methodLabel}
                  {p.proofUrl && <a href={p.proofUrl} target="_blank" rel="noreferrer" className="ml-1 text-xs text-primary hover:underline">foto bukti</a>}
                  {p.kind === 'TRANSFER' && !p.proofUrl && <span className="ml-1 text-xs text-muted-foreground">(foto di Logistik)</span>}
                  {p.branchCash && (
                    <p className="text-xs text-muted-foreground">Tunai sudah diserahkan di cabang{p.branchCash.by ? ` ke ${p.branchCash.by}` : ''} · {formatWIB(p.branchCash.at)}</p>
                  )}
                </td>
                <td className="px-3 py-2 text-xs">
                  {p.notes.length === 0 ? <span className="text-muted-foreground">Nota tidak tercatat</span> : p.notes.map((n) => (
                    <div key={n.transactionId}>
                      <span className="font-medium">{n.number}</span>
                      {n.branchName && <span className="text-muted-foreground"> · {n.branchName}</span>}
                      <span className="tabular-nums"> · {formatRupiah(n.bill)}</span>
                    </div>
                  ))}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  <span className="font-semibold">{formatRupiah(p.received)}</span>
                  {p.method === 'PARTIAL' && <p className="text-xs text-muted-foreground">dari {formatRupiah(p.bill)}</p>}
                </td>
                <td className={`px-3 py-2 text-xs ${p.red ? 'font-semibold text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                  {formatWIB(p.recordedAt)} ({p.days} hari)
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function DriverMoneyPanel({ branchFilter, onError }: { branchFilter: number | ''; onError: (text: string) => void }) {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const q = branchFilter === '' ? '' : `?branchId=${branchFilter}`
      const res = await fetch(`/api/bo/deposits/driver-money${q}`)
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? `Gagal memuat (${res.status})`)
      setData(body as Data)
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Gagal memuat Uang Driver')
    } finally {
      setLoading(false)
    }
  }, [branchFilter, onError])

  useEffect(() => { load() }, [load])

  if (!data) return loading ? <p className="text-sm text-muted-foreground">Memuat…</p> : null

  const sum = (trips: DriverMoneyTrip[], k: 'cashTotal' | 'transferTotal') => trips.reduce((a, t) => a + t[k], 0)

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-sm font-semibold">Belum diterima — trip Selesai ({data.ready.length})</h2>
          {data.ready.length > 0 && (
            <span className="text-xs text-muted-foreground">
              Tunai {formatRupiah(sum(data.ready, 'cashTotal'))} · Transfer {formatRupiah(sum(data.ready, 'transferTotal'))}
            </span>
          )}
        </div>
        {data.ready.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada uang driver yang menunggu diterima.</p>
        ) : (
          <div className="space-y-3">{data.ready.map((t) => <TripCard key={t.key} trip={t} locked={false} />)}</div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Merah = sudah lebih dari {DRIVER_MONEY_RED_DAYS} hari sejak dicatat driver. Tombol Terima belum tersedia: tab ini masih untuk dibaca.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">Trip belum selesai — terkunci ({data.running.length})</h2>
        {data.running.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada trip berjalan yang membawa uang.</p>
        ) : (
          <div className="space-y-3">{data.running.map((t) => <TripCard key={t.key} trip={t} locked />)}</div>
        )}
      </section>
    </div>
  )
}
