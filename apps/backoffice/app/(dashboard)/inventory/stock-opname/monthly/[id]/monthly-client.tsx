'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { formatWIB } from '@petshop/shared'
import { NewBadge } from '@/components/ui/new-badge'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import type { MonthlyReview, MonthlyReviewItem } from '@/lib/services/so-monthly'

type Filter = 'WAIT' | 'RECOUNT' | 'DONE' | 'ALL'

const FILTERS: [Filter, string][] = [
  ['WAIT', 'Perlu diputuskan'],
  ['RECOUNT', 'Menunggu hitung ulang'],
  ['DONE', 'Selesai'],
  ['ALL', 'Semua'],
]

const rupiah = (v: number | null) => (v == null ? '-' : `Rp ${v.toLocaleString('id-ID')}`)
const signed = (v: number) => (v > 0 ? `+${v}` : String(v))
const finalVariance = (i: MonthlyReviewItem) => (i.isRecounted ? i.recountVarianceQty ?? 0 : i.varianceQty)

function stage(i: MonthlyReviewItem): Filter {
  if (i.itemStatus !== 'PENDING') return 'DONE'
  if (i.recountRequestedAt && !i.isRecounted) return 'RECOUNT'
  return 'WAIT'
}

function statusText(i: MonthlyReviewItem) {
  if (i.itemStatus === 'MATCHED') return 'Cocok'
  if (i.itemStatus === 'APPROVED') return 'Disetujui'
  if (i.itemStatus === 'REJECTED') return 'Ditolak'
  if (i.recountRequestedAt && !i.isRecounted) return `Menunggu hitung ulang (batas ${i.recountDueOn})`
  if (i.isRecounted) return 'Hitung ulang masuk — putuskan'
  return 'Menunggu keputusan'
}

export default function MonthlyClient({ data }: { data: MonthlyReview }) {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>('WAIT')
  const [busy, setBusy] = useState(false)
  const [approving, setApproving] = useState<MonthlyReviewItem | null>(null)
  const [recounting, setRecounting] = useState<MonthlyReviewItem | null>(null)
  const [note, setNote] = useState('')
  const open = data.header.status === 'DRAFT' || data.header.status === 'PENDING'

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { WAIT: 0, RECOUNT: 0, DONE: 0, ALL: data.items.length }
    for (const i of data.items) c[stage(i)]++
    return c
  }, [data.items])
  const shown = data.items.filter((i) => filter === 'ALL' || stage(i) === filter)

  async function approve(item: MonthlyReviewItem) {
    setBusy(true)
    const res = await fetch(`/api/bo/stock-opnames/${data.header.id}/items/decide`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decisions: [{ itemId: item.id, action: 'APPROVE' }] }),
    })
    setBusy(false)
    setApproving(null)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(body.error ?? 'Gagal menyetujui.')
      return
    }
    toast.success(`${item.productName} disetujui, stok dikoreksi.`)
    router.refresh()
  }

  async function requestRecount(item: MonthlyReviewItem) {
    if (note.trim().length < 5) return
    setBusy(true)
    const res = await fetch(`/api/bo/stock-opnames/${data.header.id}/monthly`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: item.id, note }),
    })
    setBusy(false)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(body.error ?? 'Gagal meminta hitung ulang.')
      return
    }
    toast.success(`Hitung ulang diminta, batas ${body.dueOn}. Penjaga melihatnya di HRIS › Hitung SO.`)
    setRecounting(null)
    setNote('')
    router.refresh()
  }

  return (
    <div className="space-y-4 p-6">
      <div>
        <Link href="/inventory/stock-opname" className="text-xs text-muted-foreground hover:underline">
          ← Stock Opname
        </Link>
        <h1 className="mt-1 flex items-center gap-2 text-xl font-semibold text-foreground">
          SO Bulanan {data.header.soNumber} <NewBadge feature="fitur/so-bulanan" />
        </h1>
        <p className="text-sm text-muted-foreground">
          {data.header.branchName} · periode {data.header.periodStart} s/d {data.header.periodEnd}. Hitungan dari penjaga produk
          lewat HRIS (hitung buta). Per barang pilih <b>Setujui</b> (stok dikoreksi ke hitungan) atau <b>Hitung Ulang</b> (sekali
          saja; hitungan ke-2 adalah yang terakhir).
        </p>
      </div>
      {!open && (
        <div className="rounded-md border border-border bg-muted px-4 py-3 text-sm">SO ini sudah ditutup ({data.header.status}).</div>
      )}

      <div className="flex flex-wrap gap-2 text-xs">
        {FILTERS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`rounded-full border px-3 py-1 ${filter === k ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-accent'}`}
          >
            {label} ({counts[k]})
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Barang</th>
              <th className="px-3 py-2">Penghitung</th>
              <th className="px-3 py-2 text-right">Sistem</th>
              <th className="px-3 py-2 text-right">Hitungan 1</th>
              <th className="px-3 py-2 text-right">Hitungan 2</th>
              <th className="px-3 py-2 text-right">Selisih akhir</th>
              <th className="px-3 py-2 text-right">Nilai</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-muted-foreground">
                  Tidak ada barang di daftar ini.
                </td>
              </tr>
            )}
            {shown.map((i) => {
              const v = finalVariance(i)
              const decidable = open && stage(i) === 'WAIT'
              return (
                <tr key={i.id} className="align-top">
                  <td className="px-3 py-2">
                    {i.productName} <span className="text-xs text-muted-foreground">({i.uomCode})</span>
                    {i.warnings.map((w) => (
                      <span key={w.kind} className="mt-1 block text-xs text-amber-700">
                        ⚠ {w.text}
                      </span>
                    ))}
                    {i.recountRequestNote && (
                      <span className="mt-1 block text-xs text-muted-foreground">Alasan hitung ulang: {i.recountRequestNote}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {i.countedByName ?? '-'}
                    {i.countedAt && <span className="block text-muted-foreground">{formatWIB(i.countedAt)}</span>}
                    {i.recountedByName && <span className="mt-1 block">Ke-2: {i.recountedByName}</span>}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{i.isRecounted ? i.recountSystemQty : i.systemQty}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{i.physicalQty}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{i.isRecounted ? i.recountPhysicalQty : '-'}</td>
                  <td className={`px-3 py-2 text-right font-medium tabular-nums ${v < 0 ? 'text-destructive' : v > 0 ? 'text-green-700' : ''}`}>
                    {signed(v)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupiah(i.varianceCostValue)}</td>
                  <td className="px-3 py-2 text-xs">{statusText(i)}</td>
                  <td className="px-3 py-2">
                    {decidable && (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={busy || i.warnings.some((w) => w.kind === 'DAMAGED_PENDING')}
                          title={i.warnings.some((w) => w.kind === 'DAMAGED_PENDING') ? 'Ditahan: putuskan dulu Laporan Barang Rusak barang ini' : undefined}
                          onClick={() => setApproving(i)}
                          className="rounded-md bg-green-600 px-2 py-1 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          Setujui
                        </button>
                        {!i.isRecounted && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRecounting(i)
                              setNote('')
                            }}
                            className="rounded-md border border-border px-2 py-1 text-xs font-medium hover:bg-accent disabled:opacity-50"
                          >
                            Hitung Ulang
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {approving && (
        <RequiredChoiceDialog
          title={`Setujui ${approving.productName}?`}
          tone={approving.warnings.length ? 'warning' : 'default'}
          actions={[
            { label: busy ? 'Memproses...' : 'Ya, setujui', onClick: () => approve(approving), disabled: busy },
            { label: 'Batal', variant: 'secondary', onClick: () => setApproving(null), disabled: busy },
          ]}
        >
          <p className="text-sm">
            Stok sistem dikoreksi sebesar{' '}
            <b>
              {signed(finalVariance(approving))} {approving.uomCode}
            </b>{' '}
            ({rupiah(approving.varianceCostValue)}). Keputusan ini tidak bisa dibatalkan.
          </p>
          {approving.warnings.map((w) => (
            <p key={w.kind} className="mt-2 text-sm text-amber-700">
              ⚠ {w.text}
            </p>
          ))}
        </RequiredChoiceDialog>
      )}
      {recounting && (
        <RequiredChoiceDialog
          title={`Minta hitung ulang ${recounting.productName}?`}
          actions={[
            {
              label: busy ? 'Memproses...' : 'Kirim permintaan',
              onClick: () => requestRecount(recounting),
              disabled: busy,
              checkRequired: true,
            },
            { label: 'Batal', variant: 'secondary', onClick: () => setRecounting(null), disabled: busy },
          ]}
        >
          <p className="text-sm">
            Penjaga menghitung sekali lagi tanpa melihat angka (batas 3 hari, tidak lewat tanggal {data.header.periodEnd}). Hitungan
            ke-2 adalah yang terakhir.
          </p>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Alasan (wajib, mis. selisih terlalu besar)"
            required
            minLength={5}
            data-required-message="Tulis alasan (minimal 5 huruf)."
            className="mt-2 w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
          />
        </RequiredChoiceDialog>
      )}
    </div>
  )
}
