'use client'

import { useCallback, useEffect, useState } from 'react'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import { ProofPhotoField, ProofPhotoLink } from '@/components/ui/proof-photo-field'
import { formatWIB } from '@petshop/shared'
import { NewBadge } from '@/components/ui/new-badge'

/**
 * Pengeluaran Susulan (multi laci Tahap 0): pengeluaran yang lupa dicatat kasir, diajukan untuk shift
 * yang sudah tutup. Disetujui Owner/GM → kas sistem shift berkurang dan minus dihitung ulang
 * (Laporan Minus Kasir & HRIS Kurang Kas ikut). Hanya sampai slip gaji periode itu ditutup di HRIS.
 */

interface LateExpenseItem {
  id: number
  cashierName: string | null
  categoryName: string | null
  amount: number
  note: string
  proofImage: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
  requestedBy: number
  requestedByName: string | null
  requestedAt: string
  decidedByName: string | null
  decidedAt: string | null
  decisionReason: string | null
  cancelledByName: string | null
  cancelReason: string | null
}

interface PanelData {
  items: LateExpenseItem[]
  cashiers: { id: number; name: string }[]
  categories: { id: number; name: string }[]
  canRequest: boolean
  canDecide: boolean
  userId: number
}

const STATUS_LABEL: Record<LateExpenseItem['status'], { text: string; cls: string }> = {
  PENDING: { text: 'Menunggu Owner/GM', cls: 'bg-amber-100 text-amber-800' },
  APPROVED: { text: 'Disetujui', cls: 'bg-green-100 text-green-800' },
  REJECTED: { text: 'Ditolak', cls: 'bg-red-100 text-red-800' },
  CANCELLED: { text: 'Dibatalkan', cls: 'bg-muted text-muted-foreground' },
}

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

type Pending =
  | { kind: 'approve'; item: LateExpenseItem }
  | { kind: 'reject'; item: LateExpenseItem }
  | { kind: 'cancel'; item: LateExpenseItem }

export function LateExpensePanel({ shiftId, onChanged }: { shiftId: number; onChanged: () => void }) {
  const [data, setData] = useState<PanelData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ cashierId: '', categoryId: '', categoryCustom: '', amount: '', note: '' })
  const [proof, setProof] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch(`/api/bo/shifts/${shiftId}/late-expenses`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Gagal memuat Pengeluaran Susulan')
      setData(json as PanelData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat Pengeluaran Susulan')
    }
  }, [shiftId])

  useEffect(() => { void load() }, [load])

  async function submit() {
    setFormError(null)
    // Cadangan: kotak kosong sudah ditunjuk penjaga kotak wajib sebelum sampai sini.
    if (!form.cashierId || !(Number(form.amount.replace(/\D/g, '')) > 0) || !form.categoryId
      || (form.categoryId === 'OTHER' && !form.categoryCustom.trim()) || form.note.trim().length < 5) {
      return setFormError('Lengkapi kasir, jumlah, kategori, dan keterangan (minimal 5 huruf)')
    }
    if (uploading) return setFormError('Tunggu foto selesai diunggah')
    setBusy(true)
    try {
      const res = await fetch(`/api/bo/shifts/${shiftId}/late-expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cashierId: Number(form.cashierId),
          categoryId: form.categoryId && form.categoryId !== 'OTHER' ? Number(form.categoryId) : null,
          categoryCustom: form.categoryId === 'OTHER' ? form.categoryCustom : null,
          amount: Number(form.amount.replace(/\D/g, '')),
          note: form.note,
          proofImage: proof,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Gagal mengajukan')
      setShowForm(false)
      setForm({ cashierId: '', categoryId: '', categoryCustom: '', amount: '', note: '' })
      setProof(null)
      await load()
      onChanged()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengajukan')
    } finally {
      setBusy(false)
    }
  }

  async function runAction() {
    if (!pending) return
    setActionError(null)
    setBusy(true)
    try {
      const url = pending.kind === 'cancel'
        ? `/api/bo/late-expenses/${pending.item.id}/cancel`
        : `/api/bo/late-expenses/${pending.item.id}/decide`
      const body = pending.kind === 'cancel'
        ? { reason }
        : { approve: pending.kind === 'approve', reason }
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error ?? 'Gagal menyimpan')
      setPending(null)
      setReason('')
      await load()
      onChanged()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setBusy(false)
    }
  }

  if (error) return <div className="mx-6 mt-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
  if (!data) return null
  if (data.items.length === 0 && !data.canRequest) return null

  const needsReason = pending?.kind === 'reject' || pending?.kind === 'cancel'
  const amountNumber = Number(form.amount.replace(/\D/g, '')) || 0

  return (
    <div className="mx-6 mt-4 rounded-lg border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Pengeluaran Susulan <NewBadge feature="fitur/pengeluaran-susulan" /></h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Pengeluaran yang lupa dicatat kasir. Setelah disetujui Owner/GM, kas sistem shift ini berkurang dan minus
            dihitung ulang (Laporan Minus Kasir & HRIS ikut). Hanya bisa sampai slip gaji periode ini ditutup.
          </p>
        </div>
        {data.canRequest && !showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            Ajukan Pengeluaran Susulan
          </button>
        )}
      </div>

      {showForm && (
        <div className="mt-3 grid gap-3 rounded-md bg-muted/40 p-3 md:grid-cols-2" data-required-scope>
          <label className="text-xs">
            <span className="text-muted-foreground">Kasir yang mengeluarkan uang</span>
            <select
              value={form.cashierId}
              onChange={(e) => setForm({ ...form, cashierId: e.target.value })}
              required
              data-required-message="Pilih kasir yang mengeluarkan uang."
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
            >
              <option value="">Pilih kasir</option>
              {data.cashiers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-xs">
            <span className="text-muted-foreground">Jumlah (Rp)</span>
            <input
              inputMode="numeric"
              value={form.amount}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '')
                setForm({ ...form, amount: digits ? Number(digits).toLocaleString('id-ID') : '' })
              }}
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
              placeholder="0"
              required
              data-required-message="Isi jumlah pengeluaran."
            />
          </label>
          <label className="text-xs">
            <span className="text-muted-foreground">Kategori</span>
            <select
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              required
              data-required-message="Pilih kategori."
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
            >
              <option value="">Pilih kategori</option>
              {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="OTHER">Lainnya (tulis sendiri)</option>
            </select>
          </label>
          {form.categoryId === 'OTHER' ? (
            <label className="text-xs">
              <span className="text-muted-foreground">Kategori lain</span>
              <input
                value={form.categoryCustom}
                onChange={(e) => setForm({ ...form, categoryCustom: e.target.value })}
                required
                data-required-message="Tulis kategori lainnya."
                className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
              />
            </label>
          ) : <div />}
          <label className="text-xs md:col-span-2">
            <span className="text-muted-foreground">Keterangan (untuk apa, kenapa baru dicatat)</span>
            <textarea
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              rows={2}
              required
              minLength={5}
              data-required-message="Tulis keterangan (minimal 5 huruf)."
              className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
            />
          </label>
          <div className="md:col-span-2">
            <ProofPhotoField value={proof} onChange={setProof} onUploadingChange={setUploading} label="Foto Bukti (opsional)" />
          </div>
          {formError && <p className="md:col-span-2 text-xs text-destructive">{formError}</p>}
          <div className="md:col-span-2 flex justify-end gap-2">
            <button
              onClick={() => { setShowForm(false); setFormError(null) }}
              className="rounded-md border border-border px-3 py-1.5 text-xs"
              disabled={busy}
            >
              Batal
            </button>
            <button
              onClick={submit}
              data-check-required
              disabled={busy || uploading || (form.amount !== '' && amountNumber <= 0)}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
            >
              {busy ? 'Menyimpan…' : 'Kirim ke Owner/GM'}
            </button>
          </div>
        </div>
      )}

      {data.items.length > 0 && (
        <div className="mt-3 space-y-2">
          {data.items.map((item) => {
            const st = STATUS_LABEL[item.status]
            const canCancel = (item.status === 'PENDING' && (data.canDecide || item.requestedBy === data.userId))
              || (item.status === 'APPROVED' && data.canDecide)
            return (
              <div key={item.id} className="rounded-md border border-border px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{rupiah(item.amount)}</span>
                    <span className="text-muted-foreground">· {item.categoryName ?? '-'} · {item.cashierName ?? '-'}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${st.cls}`}>{st.text}</span>
                  </div>
                  <div className="flex gap-2">
                    {item.status === 'PENDING' && data.canDecide && (
                      <>
                        <button onClick={() => { setPending({ kind: 'approve', item }); setReason(''); setActionError(null) }} className="rounded-md bg-green-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-green-700">Setujui</button>
                        <button onClick={() => { setPending({ kind: 'reject', item }); setReason(''); setActionError(null) }} className="rounded-md border border-destructive px-2.5 py-1 text-xs font-medium text-destructive">Tolak</button>
                      </>
                    )}
                    {canCancel && (
                      <button onClick={() => { setPending({ kind: 'cancel', item }); setReason(''); setActionError(null) }} className="rounded-md border border-border px-2.5 py-1 text-xs">Batalkan</button>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs text-foreground">{item.note}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Diajukan {item.requestedByName ?? '-'} · {formatWIB(item.requestedAt)}
                  {item.decidedAt && ` · ${item.status === 'REJECTED' ? 'Ditolak' : 'Disetujui'} ${item.decidedByName ?? '-'} ${formatWIB(item.decidedAt)}`}
                  {item.decisionReason && ` — ${item.decisionReason}`}
                  {item.status === 'CANCELLED' && ` · Dibatalkan ${item.cancelledByName ?? '-'}${item.cancelReason ? ` — ${item.cancelReason}` : ''}`}
                </p>
                {item.proofImage && <div className="mt-1"><ProofPhotoLink url={item.proofImage} /></div>}
              </div>
            )
          })}
        </div>
      )}

      {pending && (
        <RequiredChoiceDialog
          title={pending.kind === 'approve' ? 'Setujui Pengeluaran Susulan?' : pending.kind === 'reject' ? 'Tolak Pengeluaran Susulan?' : 'Batalkan Pengeluaran Susulan?'}
          tone={pending.kind === 'approve' ? 'warning' : 'danger'}
          actions={[
            {
              label: busy ? 'Menyimpan…' : pending.kind === 'approve' ? 'Ya, setujui' : pending.kind === 'reject' ? 'Ya, tolak' : 'Ya, batalkan',
              onClick: runAction,
              variant: pending.kind === 'approve' ? 'primary' : 'destructive',
              disabled: busy,
              checkRequired: true,
            },
            { label: 'Kembali', onClick: () => { setPending(null); setActionError(null) }, variant: 'secondary', disabled: busy },
          ]}
        >
          <div className="space-y-2 text-sm">
            <p>
              <b>{rupiah(pending.item.amount)}</b> · {pending.item.categoryName ?? '-'} · {pending.item.cashierName ?? '-'}
            </p>
            {pending.kind === 'approve' && (
              <p className="text-muted-foreground">Kas sistem shift ini berkurang {rupiah(pending.item.amount)} sehingga minus shift ikut berkurang. Laporan Minus Kasir dan HRIS menyesuaikan.</p>
            )}
            {pending.kind === 'cancel' && pending.item.status === 'APPROVED' && (
              <p className="text-muted-foreground">Kas sistem shift dikembalikan seperti sebelum disetujui (minus kembali seperti semula).</p>
            )}
            {(needsReason || pending.kind === 'approve') && (
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                required={needsReason}
                minLength={3}
                data-required-message="Tulis alasan (minimal 3 huruf)."
                placeholder={needsReason ? 'Alasan (wajib)' : 'Catatan (opsional)'}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
              />
            )}
            {actionError && <p className="text-xs text-destructive">{actionError}</p>}
          </div>
        </RequiredChoiceDialog>
      )}
    </div>
  )
}

/** Daftar ajuan yang menunggu Owner/GM, di atas Riwayat Shift. Klik = buka detail shift-nya. */
export function LateExpensePendingBanner({ onOpenShift, refreshKey }: { onOpenShift: (shiftId: number) => void; refreshKey: number }) {
  const [items, setItems] = useState<{ id: number; shiftId: number; shiftNumber: number; branchName: string | null; amount: number; cashierName: string | null; shiftClosedAt: string | null }[]>([])
  useEffect(() => {
    let alive = true
    fetch('/api/bo/late-expenses')
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((j) => { if (alive) setItems(j.items ?? []) })
      .catch(() => {})
    return () => { alive = false }
  }, [refreshKey])
  if (items.length === 0) return null
  return (
    <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm">
      <p className="font-semibold text-amber-900">{items.length} Pengeluaran Susulan menunggu keputusan Owner/GM</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {items.map((i) => (
          <button
            key={i.id}
            onClick={() => onOpenShift(i.shiftId)}
            className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs text-amber-900 hover:bg-amber-100"
          >
            {i.branchName ?? '-'} · Shift {i.shiftNumber}{i.shiftClosedAt ? ` · ${formatWIB(i.shiftClosedAt, { day: '2-digit', month: 'short' })}` : ''} · {i.cashierName ?? '-'} · {rupiah(i.amount)}
          </button>
        ))}
      </div>
    </div>
  )
}
