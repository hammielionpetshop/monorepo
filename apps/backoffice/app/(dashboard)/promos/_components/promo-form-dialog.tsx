'use client'

import { useEffect, useState } from 'react'
import { NewBadge } from '@/components/ui/new-badge'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import {
  buildPromoPayload, changeShape, emptyPromoForm, emptySlot, isGiftShape, isSingleSlotShape, previewPromoForm, slotRolesFor,
  usedProductIdsFor, PROMO_FORM_SHAPES, PROMO_FORM_SHAPES_BARU, PROMO_FORM_SHAPE_HINT, PROMO_FORM_SHAPE_LABEL,
  PROMO_QUOTA_KIND_LABEL, PROMO_SLOT_ROLE_LABEL,
  type PromoFormItem, type PromoFormPreview, type PromoFormState, type PromoPayload,
} from '@/lib/promo/promo-form'
import type { BranchOption, PromoItemOption, PromoLoss } from './types'
import { SlotCard } from './slot-card'

const inputClass =
  'w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring'
const labelClass = 'mb-1 block text-xs font-medium text-muted-foreground'
const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

/** Pratinjau wajib sebelum simpan (S3): harga akhir per barang/rasa tiap slot + contoh harga paket. */
function PreviewTable({ preview }: { preview: PromoFormPreview }) {
  return (
    <div className="space-y-3">
      <div className="max-h-72 space-y-3 overflow-y-auto rounded-md border border-border p-2 text-xs">
        {preview.slots.map((slot, i) => (
          <div key={i}>
            <p className="font-semibold">
              {slot.title} — {PROMO_SLOT_ROLE_LABEL[slot.role]}{slot.qty != null ? ` · ${slot.qty} pcs` : ' · semua pcs'}
            </p>
            <table className="mt-1 w-full">
              <tbody>
                {slot.rows.map((row, j) => (
                  <tr key={j} className="border-t border-border/60">
                    <td className="py-0.5 pr-2">{row.name}</td>
                    <td className="py-0.5 pr-2 text-right text-muted-foreground">{row.price == null ? '—' : rupiah(row.price)}</td>
                    <td className="py-0.5 text-right font-medium">
                      {row.price == null
                        ? 'belum ada harga Retail'
                        : row.notCut
                          ? <span className="text-amber-700">tidak dipotong</span>
                          : row.promoPrice === 0 ? 'GRATIS' : rupiah(row.promoPrice!)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      {preview.packagePrice && (
        <p className="rounded-md bg-primary/5 p-2 text-sm">
          Contoh harga satu paket: <b>{rupiah(preview.packagePrice.min)}</b>
          {preview.packagePrice.max !== preview.packagePrice.min && <> (termurah) – <b>{rupiah(preview.packagePrice.max)}</b> (termahal)</>}
          {' '}— harga normal {rupiah(preview.packagePrice.normalMin)}
          {preview.packagePrice.normalMax !== preview.packagePrice.normalMin && <>–{rupiah(preview.packagePrice.normalMax)}</>}.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Harga di atas memakai harga Retail cabang yang sedang dibuka. Harga jual di bawah modal akan diperingatkan sesudah ini.
      </p>
    </div>
  )
}

/**
 * Form buat promo baru (popup). Isi promo yang sudah dibuat tidak bisa diubah; `copyFrom` mengisi
 * form dari promo lama ("Salin jadi promo baru") dan bisa sekaligus menonaktifkan promo lama itu.
 */
export default function PromoFormDialog({
  items, branches, today, defaultBranchIds, copyFrom, onClose, onCreated,
}: {
  items: PromoItemOption[]
  branches: BranchOption[]
  today: string
  defaultBranchIds: number[]
  copyFrom?: { id: number; name: string; isActive: boolean; form: PromoFormState & { copiedFromOldBundling?: boolean } }
  onClose: () => void
  onCreated: (name: string) => void
}) {
  const [form, setForm] = useState<PromoFormState>(() => copyFrom?.form ?? emptyPromoForm(today, defaultBranchIds))
  const [replaceOld, setReplaceOld] = useState(copyFrom?.isActive ?? false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [losses, setLosses] = useState<{ payload: PromoPayload; rows: PromoLoss[] } | null>(null)
  const [review, setReview] = useState<{ payload: PromoPayload; preview: PromoFormPreview } | null>(null)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const set = <K extends keyof PromoFormState>(key: K, value: PromoFormState[K]) => setForm((f) => ({ ...f, [key]: value }))
  const lookup = (item: PromoFormItem) => {
    const p = items.find((i) => i.productId === item.productId)
    const uom = p?.uoms.find((u) => u.uomId === item.uomId)
    return { name: `${p?.name ?? `#${item.productId}`} (${uom?.code ?? ''})`, price: uom?.price ?? null }
  }
  const single = isSingleSlotShape(form.shape)
  const gift = isGiftShape(form.shape)
  const roles = slotRolesFor(form.shape)

  async function send(payload: PromoPayload) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/bo/promos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(copyFrom && replaceOld ? { ...payload, replacePromoId: copyFrom.id } : payload),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string; losses?: PromoLoss[] }
      if (res.status === 409 && data.code === 'PROMO_LOSS') {
        setLosses({ payload, rows: data.losses ?? [] })
        return
      }
      if (!res.ok) {
        setError(data.error ?? `Gagal menyimpan (${res.status})`)
        return
      }
      onCreated(payload.name)
    } catch {
      setError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setBusy(false)
    }
  }

  function submit() {
    const built = buildPromoPayload(form)
    if ('error' in built) {
      setError(built.error)
      return
    }
    // Pratinjau wajib: manajemen melihat harga akhir per rasa sebelum promo tersimpan.
    setReview({ payload: built.payload, preview: previewPromoForm(form, lookup) })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 py-8">
      {review && (
        <RequiredChoiceDialog
          title="Periksa harga promo sebelum disimpan"
          actions={[
            { label: 'Kembali, ubah dulu', variant: 'secondary', disabled: busy, onClick: () => setReview(null) },
            {
              label: busy ? 'Menyimpan…' : 'Harga sudah benar, simpan',
              disabled: busy,
              onClick: () => {
                const payload = review.payload
                setReview(null)
                void send(payload)
              },
            },
          ]}
        >
          <PreviewTable preview={review.preview} />
        </RequiredChoiceDialog>
      )}
      {losses && (
        <RequiredChoiceDialog
          title="Harga promo di bawah modal"
          tone="danger"
          actions={[
            { label: 'Batal, perbaiki dulu', variant: 'secondary', disabled: busy, onClick: () => setLosses(null) },
            {
              label: busy ? 'Menyimpan…' : 'Tetap buat (jual rugi)',
              variant: 'destructive',
              disabled: busy,
              onClick: () => {
                const payload = { ...losses.payload, acceptLoss: true }
                setLosses(null)
                void send(payload)
              },
            },
          ]}
        >
          <p>Barang berikut akan terjual di bawah modalnya selama promo:</p>
          <ul className="max-h-60 space-y-1 overflow-y-auto rounded-md border border-border p-2 text-xs">
            {losses.rows.map((l, i) => (
              <li key={i}>
                <b>{l.productName} ({l.uomCode})</b> di {l.branchName}: harga {rupiah(l.price)} → promo <b>{rupiah(l.promoPrice)}</b>,
                modal {rupiah(l.cost)} (rugi {rupiah(l.cost - l.promoPrice)} per pcs)
              </li>
            ))}
          </ul>
          <p>Bila tetap dibuat, pilihan ini tercatat atas nama Anda.</p>
        </RequiredChoiceDialog>
      )}
      <div role="dialog" aria-modal="true" aria-labelledby="promo-form-title" className="mx-4 w-full max-w-2xl rounded-lg bg-background shadow-xl">
        <div className="h-1.5 rounded-t-lg bg-primary" />
        <div className="space-y-5 p-6">
          <h3 id="promo-form-title" className="text-base font-semibold text-foreground">
            {copyFrom ? 'Salin jadi promo baru' : 'Buat promo'}
          </h3>
          {copyFrom && (
            <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
              <p>
                Isian disalin dari <b>{copyFrom.name}</b>. Ubah yang perlu, lalu simpan — tersimpan sebagai promo baru dengan
                kuota mulai dari nol. Promo lama dan nota yang memakainya tidak berubah.
              </p>
              {copyFrom.form.copiedFromOldBundling && (
                <p className="mt-2 text-amber-700">
                  Promo ini bundling bentuk lama. Disalin ke bentuk Paket: barang yang dipotong sekarang menjadi slot yang
                  <b> wajib ada</b> di keranjang. Periksa slotnya sebelum menyimpan.
                </p>
              )}
              {copyFrom.isActive && (
                <label className="mt-2 flex items-center gap-2">
                  <input type="checkbox" checked={replaceOld} onChange={(e) => setReplaceOld(e.target.checked)} />
                  Nonaktifkan promo lama <b>{copyFrom.name}</b> setelah promo baru tersimpan
                </label>
              )}
            </div>
          )}

          <fieldset>
            <legend className={labelClass}>Bentuk promo</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {PROMO_FORM_SHAPES.map((shape) => (
                <label
                  key={shape}
                  className={`cursor-pointer rounded-md border p-3 text-sm ${form.shape === shape ? 'border-primary bg-primary/5' : 'border-border'}`}
                >
                  <input type="radio" name="promo-shape" className="mr-2" checked={form.shape === shape} onChange={() => setForm((f) => changeShape(f, shape))} />
                  <b>{PROMO_FORM_SHAPE_LABEL[shape]}</b>
                  {PROMO_FORM_SHAPES_BARU.includes(shape) && <NewBadge feature="fitur/promo-paket" className="ml-2 align-middle" />}
                  <span className="mt-1 block text-xs text-muted-foreground">{PROMO_FORM_SHAPE_HINT[shape]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Nama promo (tampil di kasir & struk)</label>
              <input className={inputClass} value={form.name} maxLength={100} onChange={(e) => set('name', e.target.value)} placeholder="mis. Promo Gajian" required data-required-message="Isi nama promo." />
            </div>
            <div>
              <label className={labelClass}>Catatan (opsional)</label>
              <input className={inputClass} value={form.note} maxLength={500} onChange={(e) => set('note', e.target.value)} />
            </div>
          </div>

          {branches.length > 1 && (
            <fieldset>
              <legend className={labelClass}>Berlaku di cabang</legend>
              <div
                className="flex flex-wrap gap-3 text-sm"
                data-required
                data-filled={form.branchIds.length > 0 ? 'true' : 'false'}
                data-required-message="Pilih sekurangnya satu cabang."
              >
                {branches.map((b) => (
                  <label key={b.id} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={form.branchIds.includes(b.id)}
                      onChange={(e) => set('branchIds', e.target.checked ? [...form.branchIds, b.id] : form.branchIds.filter((id) => id !== b.id))}
                    />
                    {b.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="space-y-2">
            <legend className={labelClass}>Masa berlaku (WIB)</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex gap-2">
                <input type="date" className={inputClass} value={form.startDate} onChange={(e) => set('startDate', e.target.value)} aria-label="Tanggal mulai" required data-required-message="Isi tanggal mulai." />
                <input type="time" className={`${inputClass} w-32`} value={form.startTime} onChange={(e) => set('startTime', e.target.value)} aria-label="Jam mulai" required data-required-message="Isi jam mulai." />
              </div>
              <div className="flex gap-2">
                <input type="date" className={inputClass} value={form.endDate} onChange={(e) => set('endDate', e.target.value)} aria-label="Tanggal selesai" required data-required-message="Isi tanggal selesai." />
                <input type="time" className={`${inputClass} w-32`} value={form.endTime} onChange={(e) => set('endTime', e.target.value)} aria-label="Jam selesai" required data-required-message="Isi jam selesai." />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.useDailyHours} onChange={(e) => set('useDailyHours', e.target.checked)} />
              Hanya jam tertentu tiap hari
            </label>
            {form.useDailyHours && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <input type="time" className={`${inputClass} w-32`} value={form.dailyFrom} onChange={(e) => set('dailyFrom', e.target.value)} aria-label="Jam mulai tiap hari" required data-required-message="Isi jam mulai tiap hari." />
                sampai
                <input type="time" className={`${inputClass} w-32`} value={form.dailyTo} onChange={(e) => set('dailyTo', e.target.value)} aria-label="Jam selesai tiap hari" required data-required-message="Isi jam selesai tiap hari." />
                <span className="text-xs text-muted-foreground">Boleh melewati tengah malam (mis. 22.00 sampai 02.00).</span>
              </div>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className={labelClass}>
              {single ? 'Barang promo (satu barang, atau banyak rasa sekaligus)' : 'Slot promo'}
            </legend>
            {form.slots.map((slot, i) => (
              <SlotCard
                key={i}
                title={single ? 'Barang promo' : `Slot ${i + 1}`}
                items={items}
                slot={slot}
                roles={roles}
                qtyLabel={single ? (form.shape === 'MULAI_N' ? 'Harga khusus mulai (pcs)' : null) : slot.role === 'SYARAT' ? 'Minimal' : 'Jumlah per paket'}
                usedProductIds={usedProductIdsFor(form, i)}
                onChange={(next) => set('slots', form.slots.map((x, j) => (j === i ? next : x)))}
                onRemove={single || form.slots.length <= 1 ? undefined : () => set('slots', form.slots.filter((_, j) => j !== i))}
              />
            ))}
            {!single && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => set('slots', [...form.slots, emptySlot(gift ? 'GRATIS' : form.shape === 'PAKET' ? 'HARGA_JADI' : 'SYARAT')])}
                  className="inline-flex items-center gap-1.5 rounded-md border border-primary px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
                >
                  + Tambah slot
                </button>
                <span className="text-xs text-muted-foreground">
                  {form.shape === 'PAKET'
                    ? 'Semua slot wajib ada di keranjang. Slot berisi banyak rasa = rasa apa saja.'
                    : 'Slot berisi banyak barang = rasa/aroma bebas dicampur, dihitung total.'}
                </span>
              </div>
            )}
            {gift && (
              <p className="text-xs text-amber-600">
                Barang hadiah ditambahkan sebagai baris GRATIS (Rp 0) — modalnya tetap dihitung, jadi harga jualnya di bawah modal.
                Saat menyimpan Anda akan diminta menyetujui &ldquo;jual rugi&rdquo;.
              </p>
            )}
            {!single && (
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.isMultiple} onChange={(e) => set('isMultiple', e.target.checked)} />
                  Berlaku kelipatan ({form.shape === 'PAKET' ? '2 paket lengkap → 2× harga paket' : `beli 2× syarat → ${gift ? 'hadiah' : 'potongan'} 2×`})
                </label>
                {form.isMultiple && (
                  <label className="flex items-center gap-2">
                    paling banyak
                    <input className={`${inputClass} w-20`} inputMode="numeric" value={form.maxPerNote} onChange={(e) => set('maxPerNote', e.target.value)} />
                    × per nota (kosong = tanpa batas)
                  </label>
                )}
              </div>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className={`${labelClass} flex items-center gap-2`}>
              Batas kuota & stok <NewBadge feature="fitur/promo-kuota" />
            </legend>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <select
                className={`${inputClass} w-auto`}
                value={form.quotaKind}
                onChange={(e) => set('quotaKind', e.target.value as PromoFormState['quotaKind'])}
                aria-label="Jenis kuota"
              >
                <option value="">Tanpa kuota (tak terbatas)</option>
                {Object.entries(PROMO_QUOTA_KIND_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {form.quotaKind && (
                <label className="flex items-center gap-2">
                  jatah
                  <input
                    className={`${inputClass} w-24`}
                    inputMode="numeric"
                    value={form.quotaPerBranch}
                    onChange={(e) => set('quotaPerBranch', e.target.value)}
                    aria-label="Jatah kuota per cabang"
                    required
                    data-required-message="Isi jatah kuota per cabang, atau pilih Tanpa kuota."
                  />
                  {form.quotaKind === 'PCS' ? 'pcs hadiah' : 'nota'} per cabang
                </label>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {form.quotaKind === 'PCS'
                ? 'Promo berhenti setelah sekian pcs barang hadiah terpakai di cabang itu. Bila jatah tinggal sedikit, sisanya dipotong sebagian.'
                : form.quotaKind === 'NOTA'
                  ? 'Promo berhenti setelah sekian nota memakainya di cabang itu.'
                  : 'Tiap cabang punya jatah sendiri dan tidak dicampur. Kosongkan untuk promo tanpa batas kuota.'}
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.requireStock} onChange={(e) => set('requireStock', e.target.checked)} />
              Hanya tawarkan bila stok barang hadiah di cabang itu masih ada
            </label>
          </fieldset>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex justify-end gap-3 border-t border-border pt-4">
            <button type="button" disabled={busy} onClick={onClose} className="rounded-md border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50">
              Batal
            </button>
            <button type="button" disabled={busy} onClick={submit} data-check-required className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {busy ? 'Menyimpan…' : 'Simpan promo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
