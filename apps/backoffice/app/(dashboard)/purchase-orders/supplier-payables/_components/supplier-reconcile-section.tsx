'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatWIB } from '@petshop/shared'
import { ProofPhotoField } from '@/components/ui/proof-photo-field'
import { NewBadge } from '@/components/ui/new-badge'
import type { ReconcileRecord } from '@/lib/services/supplier-reconcile'

const rupiah = (n: number) => `${n < 0 ? '−' : ''}Rp ${Math.abs(n).toLocaleString('id-ID')}`
const tanggal = (d: string) => new Date(`${d}T12:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

interface Props {
  supplierId: number
  supplierName: string
  branchId: number
  branchName: string
  canReconcile: boolean
  today: string
  records: ReconcileRecord[]
}

/** Kotak Cocokkan dengan Rekap Supplier di layar kerja satu supplier × cabang (spec 2026-12-09-cocokkan-hutang). */
export function SupplierReconcileSection(props: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<ReconcileRecord | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const active = props.records.filter(r => !r.cancelled)
  const latest = active[0] ?? null
  const shown = showAll ? props.records : props.records.slice(0, 3)

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">Cocokkan dengan Rekap Supplier</h2>
            <NewBadge feature="/purchase-orders/supplier-payables/reconcile" />
          </div>
          {latest ? (
            <p className="text-sm">
              <ReconcileBadge status={latest.status} difference={latest.difference} />
              <span className="ml-2 text-muted-foreground">per {tanggal(latest.asOfDate)} · dicatat {latest.createdByName ?? '-'}</span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Belum pernah dicocokkan dengan rekap dari {props.supplierName}.</p>
          )}
        </div>
        {props.canReconcile && (
          <button
            type="button"
            onClick={() => { setMessage(null); setOpen(true) }}
            className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Cocokkan dengan Rekap Supplier
          </button>
        )}
      </div>

      {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}

      {props.records.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-2 py-1.5 text-left font-medium">Per tanggal</th>
                <th className="px-2 py-1.5 text-right font-medium">Menurut sistem</th>
                <th className="px-2 py-1.5 text-right font-medium">Menurut supplier</th>
                <th className="px-2 py-1.5 text-left font-medium">Hasil</th>
                <th className="px-2 py-1.5 text-left font-medium">Dicatat</th>
                <th className="px-2 py-1.5" />
              </tr>
            </thead>
            <tbody>
              {shown.map(r => (
                <tr key={r.id} className={`border-b border-border/60 align-top ${r.cancelled ? 'text-muted-foreground' : ''}`}>
                  <td className="px-2 py-1.5 whitespace-nowrap">{tanggal(r.asOfDate)}</td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap">{rupiah(r.systemBalance)}</td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap">{rupiah(r.supplierBalance)}</td>
                  <td className="px-2 py-1.5">
                    {r.cancelled ? (
                      <span className="line-through">Dibatalkan</span>
                    ) : (
                      <ReconcileBadge status={r.status} difference={r.difference} />
                    )}
                    {r.note && <p className="mt-0.5 text-xs text-muted-foreground">Catatan: {r.note}</p>}
                    {r.cancelled && <p className="mt-0.5 text-xs">Dibatalkan {r.cancelled.byName ?? '-'}: {r.cancelled.reason}</p>}
                    {r.proofPhotoUrl && (
                      <a href={r.proofPhotoUrl} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">Lihat foto rekap</a>
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-xs whitespace-nowrap">{r.createdByName ?? '-'}<br />{formatWIB(r.createdAt)}</td>
                  <td className="px-2 py-1.5 text-right">
                    {props.canReconcile && !r.cancelled && (
                      <button type="button" onClick={() => setCancelTarget(r)} className="text-xs text-destructive hover:underline">
                        Batalkan
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {props.records.length > 3 && (
            <button type="button" onClick={() => setShowAll(v => !v)} className="mt-1 text-xs font-medium text-primary hover:underline">
              {showAll ? 'Tampilkan 3 terakhir' : `Tampilkan semua (${props.records.length})`}
            </button>
          )}
        </div>
      )}

      {open && (
        <ReconcileDialog
          {...props}
          onClose={() => setOpen(false)}
          onSaved={msg => { setOpen(false); setMessage(msg); router.refresh() }}
        />
      )}
      {cancelTarget && (
        <CancelDialog
          record={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSaved={() => { setCancelTarget(null); setMessage('Catatan cocok dibatalkan'); router.refresh() }}
        />
      )}
    </div>
  )
}

export function ReconcileBadge({ status, difference }: { status: 'MATCHED' | 'DIFFERENT'; difference: number }) {
  return status === 'MATCHED' ? (
    <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">Cocok</span>
  ) : (
    <span className="inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
      Selisih {rupiah(difference)}
    </span>
  )
}

interface Line {
  payableId: number
  poNumber: string
  invoiceNumber: string | null
  createdAt: string
  outstanding: number
  pricePending: boolean
}

function ReconcileDialog({ supplierId, supplierName, branchId, branchName, today, onClose, onSaved }: Props & {
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [asOfDate, setAsOfDate] = useState(today)
  const [supplierDigits, setSupplierDigits] = useState('')
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [lines, setLines] = useState<Line[] | null>(null)
  const [systemBalance, setSystemBalance] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [inRecap, setInRecap] = useState<Set<number>>(() => new Set())
  const [invoices, setInvoices] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (date: string) => {
    setLines(null)
    setLoadError(null)
    try {
      const res = await fetch(`/api/bo/supplier-payables/reconcile?supplierId=${supplierId}&branchId=${branchId}&asOf=${date}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setLoadError(data.error ?? `Gagal memuat (${res.status})`)
        return
      }
      setLines(data.lines)
      setSystemBalance(data.systemBalance)
      setInRecap(new Set())
    } catch {
      setLoadError('Terjadi kesalahan jaringan, silakan coba lagi')
    }
  }, [supplierId, branchId])

  useEffect(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) void load(asOfDate)
  }, [asOfDate, load])

  const supplierBalance = supplierDigits === '' ? null : Number(supplierDigits)
  const difference = supplierBalance === null ? null : systemBalance - supplierBalance
  const anyPending = lines?.some(l => l.pricePending) ?? false
  const checkedTotal = (lines ?? []).filter(l => inRecap.has(l.payableId)).reduce((s, l) => s + l.outstanding, 0)

  function toggle(id: number) {
    setInRecap(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (supplierBalance === null || lines === null) return
    if (difference !== 0 && note.trim().length < 5) {
      setError('Masih ada selisih — catatan wajib diisi (minimal 5 huruf)')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/bo/supplier-payables/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId,
          branchId,
          asOfDate,
          supplierBalance,
          note: note.trim() || null,
          proofPhotoUrl: photo,
          inRecapPayableIds: [...inRecap],
          invoiceNumbers: Object.entries(invoices)
            .filter(([, v]) => v.trim() !== '')
            .map(([id, v]) => ({ payableId: Number(id), invoiceNumber: v.trim() })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? `Gagal menyimpan (${res.status})`)
        return
      }
      onSaved(data.status === 'MATCHED'
        ? `Tercatat: hutang ${supplierName} cocok per ${tanggal(asOfDate)}`
        : `Tercatat sebagai Selisih ${rupiah(data.difference)} per ${tanggal(asOfDate)}`)
    } catch {
      setError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50'

  // Jendela wajib pilih: tidak tertutup klik di luar (preferensi owner).
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 py-8">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="reconcile-title"
        onSubmit={submit}
        className="bg-background rounded-lg shadow-lg w-full max-w-3xl mx-4 p-6 space-y-4"
      >
        <div>
          <h3 id="reconcile-title" className="text-base font-semibold text-foreground">Cocokkan dengan Rekap Supplier</h3>
          <p className="text-sm text-muted-foreground mt-1">{supplierName} · Cabang {branchName}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rec-date" className="block text-xs font-medium text-muted-foreground mb-1">
              Per tanggal (tanggal di rekap supplier) <span className="text-destructive">*</span>
            </label>
            <input id="rec-date" type="date" required max={today} value={asOfDate} onChange={e => setAsOfDate(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="rec-amount" className="block text-xs font-medium text-muted-foreground mb-1">
              Sisa hutang menurut supplier (Rp) <span className="text-destructive">*</span>
            </label>
            <input
              id="rec-amount"
              required
              inputMode="numeric"
              placeholder="ketik dari rekap / WA supplier"
              value={supplierDigits === '' ? '' : Number(supplierDigits).toLocaleString('id-ID')}
              onChange={e => setSupplierDigits(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13))}
              className={input}
            />
          </div>
        </div>

        {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
        {lines === null && !loadError && <p className="text-sm text-muted-foreground">Menghitung sisa hutang…</p>}

        {lines !== null && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2">
                <p className="text-xs text-muted-foreground">Menurut sistem per {tanggal(asOfDate)}</p>
                <p className="text-lg font-semibold">{rupiah(systemBalance)}</p>
                <p className="text-xs text-muted-foreground">{lines.length} nota belum lunas</p>
              </div>
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2">
                <p className="text-xs text-muted-foreground">Menurut supplier</p>
                <p className="text-lg font-semibold">{supplierBalance === null ? '—' : rupiah(supplierBalance)}</p>
              </div>
              <div className={`rounded-md border px-3 py-2 ${difference === null ? 'border-border' : difference === 0 ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}>
                <p className="text-xs text-muted-foreground">Selisih</p>
                <p className={`text-lg font-semibold ${difference === 0 ? 'text-emerald-700' : difference ? 'text-red-700' : ''}`}>
                  {difference === null ? '—' : difference === 0 ? 'Cocok' : rupiah(difference)}
                </p>
                {difference !== null && difference > 0 && <p className="text-xs text-red-800">Sistem lebih besar — mungkin ada bayar yang belum dicatat</p>}
                {difference !== null && difference < 0 && <p className="text-xs text-red-800">Supplier lebih besar — mungkin ada nota yang belum masuk sistem</p>}
              </div>
            </div>

            {anyPending && (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Ada nota yang harga fakturnya belum diisi (tanda Perkiraan) — nilainya bisa berbeda dengan rekap supplier.
              </p>
            )}

            {lines.length > 0 && (
              <div className="rounded-md border border-border">
                <p className="px-3 py-2 text-xs text-muted-foreground border-b border-border">
                  Tidak wajib: centang nota yang ada di rekap supplier untuk mencari sumber selisih.
                  {inRecap.size > 0 && <> Dicentang {inRecap.size} nota = <b>{rupiah(checkedTotal)}</b>.</>}
                </p>
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs text-muted-foreground sticky top-0 bg-background">
                      <tr className="border-b border-border">
                        <th className="px-3 py-1.5 text-left font-medium">Ada di rekap?</th>
                        <th className="px-3 py-1.5 text-left font-medium">Nota</th>
                        <th className="px-3 py-1.5 text-left font-medium">No. Faktur supplier</th>
                        <th className="px-3 py-1.5 text-right font-medium">Sisa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map(l => (
                        <tr key={l.payableId} className="border-b border-border/60">
                          <td className="px-3 py-1.5">
                            <input
                              type="checkbox"
                              aria-label={`${l.poNumber} ada di rekap supplier`}
                              checked={inRecap.has(l.payableId)}
                              onChange={() => toggle(l.payableId)}
                              className="h-4 w-4"
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <span className="font-mono text-xs">{l.poNumber}</span>
                            <span className="block text-xs text-muted-foreground">{formatWIB(l.createdAt)}</span>
                          </td>
                          <td className="px-3 py-1.5">
                            {l.invoiceNumber ? (
                              <span className="text-xs">{l.invoiceNumber}</span>
                            ) : (
                              <input
                                aria-label={`No. Faktur ${l.poNumber}`}
                                maxLength={100}
                                placeholder="isi bila ada (tidak wajib)"
                                value={invoices[l.payableId] ?? ''}
                                onChange={e => setInvoices(prev => ({ ...prev, [l.payableId]: e.target.value }))}
                                className="w-full px-2 py-1 text-xs border border-input rounded bg-background"
                              />
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap">
                            {rupiah(l.outstanding)}
                            {l.pricePending && <span className="block text-xs text-amber-700">Perkiraan</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        <div>
          <label htmlFor="rec-note" className="block text-xs font-medium text-muted-foreground mb-1">
            Catatan {difference !== null && difference !== 0 ? <span className="text-destructive">* (wajib karena ada selisih)</span> : '(tidak wajib)'}
          </label>
          <textarea
            id="rec-note"
            rows={2}
            maxLength={1000}
            required={difference !== null && difference !== 0}
            minLength={difference !== null && difference !== 0 ? 5 : undefined}
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="mis. rekap WA tgl 9 Des dari sales; selisih karena nota 12 Okt belum diinput"
            className={input}
          />
        </div>

        <ProofPhotoField value={photo} onChange={setPhoto} onUploadingChange={setPhotoUploading} disabled={saving} label="Foto Rekap Supplier (tidak wajib)" />

        <p className="text-xs text-muted-foreground">
          Menyimpan catatan ini <b>tidak mengubah</b> hutang atau pembayaran. Selisih dibetulkan lewat Catat Bayar (tanggal boleh mundur),
          Bebaskan Hutang, atau Ubah Isi PO — lalu cocokkan lagi.
        </p>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 text-sm rounded-md border border-border text-foreground hover:bg-muted disabled:opacity-50">
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || photoUploading || lines === null}
            className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? 'Menyimpan…' : difference === 0 ? 'Simpan — Cocok' : 'Simpan Catatan'}
          </button>
        </div>
      </form>
    </div>
  )
}

function CancelDialog({ record, onClose, onSaved }: { record: ReconcileRecord; onClose: () => void; onSaved: () => void }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (reason.trim().length < 5) return setError('Alasan wajib diisi (minimal 5 huruf)')
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/bo/supplier-payables/reconcile/${record.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return setError(data.error ?? `Gagal membatalkan (${res.status})`)
      onSaved()
    } catch {
      setError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <form role="dialog" aria-modal="true" aria-labelledby="rec-cancel-title" onSubmit={submit} className="bg-background rounded-lg shadow-lg w-full max-w-md mx-4 p-6 space-y-4">
        <div>
          <h3 id="rec-cancel-title" className="text-base font-semibold text-foreground">Batalkan Catatan Cocok</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Per {tanggal(record.asOfDate)} · {record.status === 'MATCHED' ? 'Cocok' : `Selisih ${rupiah(record.difference)}`}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">Catatan tetap terlihat dengan tanda Dibatalkan. Hutang tidak berubah.</p>
        <div>
          <label htmlFor="rec-cancel-reason" className="block text-xs font-medium text-muted-foreground mb-1">
            Alasan <span className="text-destructive">*</span>
          </label>
          <textarea
            id="rec-cancel-reason"
            required
            minLength={5}
            rows={3}
            maxLength={500}
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="mis. salah ketik angka rekap"
            className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 text-sm rounded-md border border-border hover:bg-muted disabled:opacity-50">Tutup</button>
          <button type="submit" disabled={saving} className="px-4 py-2 text-sm rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50">
            {saving ? 'Menyimpan…' : 'Batalkan Catatan'}
          </button>
        </div>
      </form>
    </div>
  )
}
