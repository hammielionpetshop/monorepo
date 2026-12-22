'use client'

import { useState } from 'react'
import { addDays, HOTEL_BACKDATE_MAX_DAYS, HOTEL_REASON_MAX, HOTEL_REASON_MIN, HOTEL_TEXT_MAX } from '@/lib/hotel-stay-rules'
import { todayWibDate } from '@/lib/payment-date'
import OwnerPetPicker from './owner-pet-picker'
import { hotelRequest, type HotelStay } from './hotel-types'
import { formatRp, priceForTier, type Owner, type OwnerPet, type ServiceOption } from './types'

const inputClass =
  'mt-1 w-full border border-input rounded-md px-3 py-2 text-sm font-normal bg-background focus:outline-none focus:ring-2 focus:ring-ring'

/** Terima kucing yang menginap. Belum ada uang, jadi tidak perlu shift. */
export default function HotelIntakePanel({ hotelServices, groomingServices, onSaved }: {
  hotelServices: ServiceOption[]
  groomingServices: ServiceOption[]
  onSaved: (stay: HotelStay) => void
}) {
  const today = todayWibDate()
  const [owner, setOwner] = useState<Owner | null>(null)
  const [pet, setPet] = useState<OwnerPet | null>(null)
  const [productId, setProductId] = useState(hotelServices.length === 1 ? String(hotelServices[0].productId) : '')
  const [checkedInOn, setCheckedInOn] = useState(today)
  const [backdateReason, setBackdateReason] = useState('')
  const [plannedOutOn, setPlannedOutOn] = useState('')
  const [condition, setCondition] = useState('')
  const [foodSource, setFoodSource] = useState<'' | 'PEMILIK' | 'TOKO'>('')
  const [foodNote, setFoodNote] = useState('')
  // '' = belum dipilih, 'TIDAK', atau id jasa grooming.
  const [grooming, setGrooming] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tier = owner?.tierType ?? 'RETAIL'
  const price = (s: ServiceOption) => {
    const p = priceForTier(s.tierPrices, tier)
    return p ? formatRp(p.price) : 'belum ada harga'
  }
  const backdated = checkedInOn < today

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!owner || !pet || busy) return
    setBusy(true)
    setError(null)
    try {
      onSaved(await hotelRequest<HotelStay>('/api/pos/hotel/stays', {
        customerId: owner.id,
        petId: pet.id,
        productId: Number(productId),
        checkedInOn: backdated ? checkedInOn : null,
        backdateReason: backdated ? backdateReason : null,
        plannedOutOn, condition, foodSource, foodNote,
        groomingProductId: grooming === 'TIDAK' ? null : Number(grooming),
      }))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <OwnerPetPicker owner={owner} pet={pet} onChange={(o, p) => { setOwner(o); setPet(p); setError(null) }} />

      {owner && pet && (
        <form onSubmit={(e) => { void save(e) }} className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground sm:col-span-2">2. Titip {pet.name}</h2>

          <label className="block text-sm font-medium sm:col-span-2">
            Jasa hotel *
            <select required className={inputClass} value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">-- Pilih jasa --</option>
              {hotelServices.map((s) => <option key={s.productId} value={s.productId}>{s.name} — {price(s)} / hari</option>)}
            </select>
          </label>

          <label className="block text-sm font-medium">
            Tanggal masuk *
            <input required type="date" className={inputClass} value={checkedInOn} min={addDays(today, -HOTEL_BACKDATE_MAX_DAYS)} max={today}
              onChange={(e) => setCheckedInOn(e.target.value)} />
          </label>
          <label className="block text-sm font-medium">
            Rencana keluar *
            <input required type="date" className={inputClass} value={plannedOutOn} min={today} onChange={(e) => setPlannedOutOn(e.target.value)} />
          </label>
          {backdated && (
            <label className="block text-sm font-medium sm:col-span-2">
              Alasan tanggal masuk mundur *
              <input required minLength={HOTEL_REASON_MIN} maxLength={HOTEL_REASON_MAX} className={inputClass} value={backdateReason}
                placeholder="mis. kucing sudah menginap sebelum menu Hotel ada" onChange={(e) => setBackdateReason(e.target.value)} />
              <span className="mt-1 block text-xs font-normal text-muted-foreground">Hari dihitung sejak tanggal masuk ini.</span>
            </label>
          )}

          <label className="block text-sm font-medium sm:col-span-2">
            Kondisi kucing hari ini *
            <textarea required rows={2} maxLength={HOTEL_TEXT_MAX} className={inputClass} value={condition}
              placeholder="mis. sehat; ada luka kecil di telinga kiri" onChange={(e) => setCondition(e.target.value)} />
          </label>

          <label className="block text-sm font-medium">
            Makanan *
            <select required className={inputClass} value={foodSource} onChange={(e) => setFoodSource(e.target.value as typeof foodSource)}>
              <option value="">-- Pilih --</option>
              <option value="PEMILIK">Dibawa pemilik</option>
              <option value="TOKO">Dari toko (dijual terpisah)</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            {foodSource === 'TOKO' ? 'Catatan makanan' : 'Makanan dan takarannya *'}
            <input required={foodSource !== 'TOKO'} maxLength={HOTEL_TEXT_MAX} className={inputClass} value={foodNote}
              placeholder="mis. Whiskas basah, 2x sehari" onChange={(e) => setFoodNote(e.target.value)} />
          </label>

          <label className="block text-sm font-medium sm:col-span-2">
            Mau di-grooming selama menginap? *
            <select required className={inputClass} value={grooming} onChange={(e) => setGrooming(e.target.value)}>
              <option value="">-- Pilih --</option>
              <option value="TIDAK">Tidak</option>
              {groomingServices.map((s) => <option key={s.productId} value={s.productId}>Ya, {s.name} — {price(s)}</option>)}
            </select>
            <span className="mt-1 block text-xs font-normal text-muted-foreground">Groomer dipilih nanti, saat dikerjakan.</span>
          </label>

          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <button type="submit" disabled={busy} className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {busy ? 'Menyimpan…' : 'Terima & Cetak Karcis'}
            </button>
            <p className="mt-2 text-xs text-muted-foreground">Belum dibayar. Pembayaran saat kucing keluar, dihitung per malam (paling sedikit 1 hari).</p>
          </div>
        </form>
      )}
    </div>
  )
}
