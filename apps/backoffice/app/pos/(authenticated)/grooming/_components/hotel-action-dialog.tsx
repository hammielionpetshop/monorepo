'use client'

import { useState, type ReactNode } from 'react'
import { HOTEL_REASON_MAX, HOTEL_REASON_MIN, HOTEL_TEXT_MAX } from '@/lib/hotel-stay-rules'
import { todayWibDate } from '@/lib/payment-date'
import { formatDay, stayAction, type HotelStay } from './hotel-types'
import type { PersonOption, ServiceOption } from './types'

export type HotelAction =
  | { kind: 'plan'; stay: HotelStay }
  | { kind: 'cancel'; stay: HotelStay }
  | { kind: 'grooming'; stay: HotelStay }
  | { kind: 'cancelGrooming'; stay: HotelStay; groomingId: number }

const inputClass =
  'mt-1 w-full border border-input rounded-md px-3 py-2 text-sm font-normal bg-background focus:outline-none focus:ring-2 focus:ring-ring'

/** Jendela isian satu tindakan pada catatan menginap. Hanya tertutup lewat tombolnya. */
export default function HotelActionDialog({ action, groomers, groomingServices, onClose, onDone }: {
  action: HotelAction
  groomers: PersonOption[]
  groomingServices: ServiceOption[]
  onClose: () => void
  onDone: (stay: HotelStay, action: HotelAction) => void
}) {
  const { stay } = action
  const [plannedOutOn, setPlannedOutOn] = useState(stay.plannedOutOn)
  const [reason, setReason] = useState('')
  const [productId, setProductId] = useState(stay.groomingProductId ? String(stay.groomingProductId) : '')
  const [groomerId, setGroomerId] = useState('')
  const [condition, setCondition] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reasonField = (
    <label className="block text-sm font-medium">
      Alasan *
      <input required minLength={HOTEL_REASON_MIN} maxLength={HOTEL_REASON_MAX} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
    </label>
  )

  const view: { title: string; submit: string; destructive?: boolean; body: Record<string, unknown>; fields: ReactNode } = (() => {
    switch (action.kind) {
      case 'plan':
        return {
          title: `Ubah rencana keluar ${stay.pet.name}`,
          submit: 'Simpan',
          body: { action: 'change-plan', plannedOutOn },
          fields: (
            <>
              <p className="text-sm">Rencana sekarang: <b>{formatDay(stay.plannedOutOn)}</b></p>
              <label className="block text-sm font-medium">
                Rencana keluar baru *
                <input required type="date" min={todayWibDate()} className={inputClass} value={plannedOutOn} onChange={(e) => setPlannedOutOn(e.target.value)} />
              </label>
            </>
          ),
        }
      case 'cancel':
        return {
          title: `Batalkan catatan ${stay.ticketNumber} (${stay.pet.name})?`,
          submit: 'Ya, batalkan',
          destructive: true,
          body: { action: 'cancel', reason },
          fields: (
            <>
              <p className="text-sm">
                {stay.status === 'PERLU_NOTA'
                  ? 'Hari menginapnya tidak akan ditagih lagi.'
                  : 'Pakai hanya bila salah input atau tidak jadi menginap. Kucing yang dijemput harus lewat Keluar & Bayar.'}
              </p>
              {reasonField}
            </>
          ),
        }
      case 'cancelGrooming':
        return {
          title: `Batalkan catatan grooming ${stay.pet.name}?`,
          submit: 'Ya, batalkan',
          destructive: true,
          body: { action: 'cancel-grooming', groomingId: action.groomingId, reason },
          fields: (
            <>
              <p className="text-sm">Grooming ini tidak ikut ditagih. Bila salah groomer, catat ulang yang benar sesudahnya.</p>
              {reasonField}
            </>
          ),
        }
      case 'grooming':
        return {
          title: `Catat grooming ${stay.pet.name}`,
          submit: 'Simpan & Cetak Karcis',
          body: { action: 'record-grooming', productId: Number(productId), groomerId: Number(groomerId), condition },
          fields: (
            <>
              <label className="block text-sm font-medium">
                Jasa grooming *
                <select required className={inputClass} value={productId} onChange={(e) => setProductId(e.target.value)}>
                  <option value="">-- Pilih jasa --</option>
                  {groomingServices.map((s) => <option key={s.productId} value={s.productId}>{s.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">
                Groomer * (1 orang)
                <select required className={inputClass} value={groomerId} onChange={(e) => setGroomerId(e.target.value)}>
                  <option value="">-- Pilih groomer --</option>
                  {groomers.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">
                Kondisi kucing saat dikerjakan *
                <textarea required rows={2} maxLength={HOTEL_TEXT_MAX} className={inputClass} value={condition} onChange={(e) => setCondition(e.target.value)} />
              </label>
              <p className="text-xs text-muted-foreground">Ditagih bersama hotel saat kucing keluar. Bonus groomer masuk pada hari itu.</p>
            </>
          ),
        }
    }
  })()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      onDone(await stayAction(stay.id, view.body), action)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={view.title}>
      <form onSubmit={(e) => { void submit(e) }} className="max-h-full w-full max-w-md space-y-3 overflow-y-auto rounded-lg bg-background p-6 shadow-xl">
        <h3 className="text-base font-semibold">{view.title}</h3>
        {view.fields}
        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" disabled={busy} onClick={onClose} className="rounded-md border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50">Kembali</button>
          <button type="submit" disabled={busy}
            className={`rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50 ${view.destructive ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : 'bg-primary text-primary-foreground hover:bg-primary/90'}`}>
            {busy ? 'Menyimpan…' : view.submit}
          </button>
        </div>
      </form>
    </div>
  )
}
