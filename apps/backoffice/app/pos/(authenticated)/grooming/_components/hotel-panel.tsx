'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { TicketSheet } from '@/lib/escpos-hotel-ticket'
import { buildTicketSheetsEscpos } from '@/lib/escpos-hotel-ticket'
import { todayWibDate } from '@/lib/payment-date'
import { printTicketEscpos } from '@/lib/print-grooming-ticket'
import HotelActionDialog, { type HotelAction } from './hotel-action-dialog'
import HotelCheckoutDialog, { type HotelSaleContext } from './hotel-checkout-dialog'
import { HotelGuide } from './hotel-guide'
import HotelIntakePanel from './hotel-intake-panel'
import TicketSheetsPrint from './ticket-sheets-print'
import {
  foodLabel, formatDay, groomerTicketSheet, hotelEstimate, petDescription, stayAction, stayTicketSheets, type HotelStay,
} from './hotel-types'
import { formatDateTime, formatRp, type PersonOption, type ServiceOption } from './types'

type View = 'aktif' | 'terima' | 'selesai'

const inputClass = 'border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring'
const smallButton = 'rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50'

const CLOSED_LABEL: Partial<Record<HotelStay['status'], string>> = {
  SELESAI: 'SUDAH KELUAR', DIRETUR: 'SUDAH KELUAR — UANG DIKEMBALIKAN', DIBATALKAN: 'DIBATALKAN',
}

export default function HotelPanel({ sale, hotelServices, groomingServices, groomers, onChanged }: {
  sale: HotelSaleContext
  hotelServices: ServiceOption[]
  groomingServices: ServiceOption[]
  groomers: PersonOption[]
  /** Isi hotel berubah → angka di tab ikut diperbarui. */
  onChanged: () => void
}) {
  const [view, setView] = useState<View>('aktif')
  const [stays, setStays] = useState<HotelStay[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [date, setDate] = useState(todayWibDate())
  const [reloadKey, setReloadKey] = useState(0)
  const [action, setAction] = useState<HotelAction | null>(null)
  const [paying, setPaying] = useState<{ stay: HotelStay; others: HotelStay[] } | null>(null)
  const [browserSheets, setBrowserSheets] = useState<TicketSheet[]>([])

  useEffect(() => {
    if (view === 'terima') return
    const ctrl = new AbortController()
    const q = search.trim()
    setStays(null)
    setError(null)
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ view, ...(q ? { q } : view === 'selesai' && date ? { from: date, to: date } : {}) })
      try {
        const res = await fetch(`/api/pos/hotel/stays?${params}`, { signal: ctrl.signal })
        const data = await res.json().catch(() => ({}))
        if (res.ok) setStays(data as HotelStay[])
        else setError((data as { error?: string }).error ?? 'Gagal memuat daftar hotel')
      } catch {
        if (!ctrl.signal.aborted) setError('Terjadi kesalahan jaringan saat memuat daftar hotel')
      }
    }, q ? 250 : 0)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [view, search, date, reloadKey])

  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1)
    onChanged()
  }, [onChanged])

  const print = useCallback(async (stay: HotelStay, groomingId: number | null) => {
    const grooming = groomingId === null ? null : stay.groomings.find((g) => g.id === groomingId)
    if (grooming === undefined) return
    // Pencatatan cetak yang gagal tidak menghalangi karcisnya keluar.
    const isReprint = await stayAction<{ isReprint: boolean }>(stay.id, { action: 'ticket-printed', groomingId })
      .then((r) => r.isReprint)
      .catch(() => (grooming ?? stay).ticketPrintCount > 0)
    const store = sale.storeInfo.storeName
    const sheets = grooming ? [groomerTicketSheet(stay, grooming, store, isReprint)] : stayTicketSheets(stay, store, isReprint)
    setBrowserSheets(sheets)
    const route = await printTicketEscpos(buildTicketSheetsEscpos(sheets), () => { setTimeout(() => window.print(), 150) })
    if (route === 'qz' || route === 'bluetooth') toast.success(`Karcis dicetak (${sheets.length} lembar)`)
  }, [sale.storeInfo.storeName])

  if (hotelServices.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Cabang ini belum menerima hotel kucing: belum ada produk berjenis “Jasa Penitipan” yang punya harga di sini. Owner/GM bisa
        mengisi harganya di Back Office.
      </div>
    )
  }

  const canPay = sale.shiftId !== null
  const views: { id: View; label: string }[] = [
    { id: 'aktif', label: 'Sedang Menginap' }, { id: 'terima', label: '+ Terima Kucing' }, { id: 'selesai', label: 'Riwayat' },
  ]

  /** Kucing lain milik pemilik ini diambil dari server, karena daftar di layar bisa sedang tersaring pencarian. */
  async function openPayment(stay: HotelStay) {
    try {
      const res = await fetch('/api/pos/hotel/stays?view=aktif')
      if (!res.ok) throw new Error()
      const all = (await res.json()) as HotelStay[]
      const fresh = all.find((s) => s.id === stay.id)
      if (!fresh) {
        toast.error('Kucing ini sudah tidak ada di daftar menginap')
        refresh()
        return
      }
      setPaying({ stay: fresh, others: all.filter((s) => s.id !== stay.id && s.owner.id === stay.owner.id) })
    } catch {
      toast.error('Gagal memuat data hotel, silakan coba lagi')
    }
  }

  function onActionDone(updated: HotelStay, done: HotelAction) {
    setAction(null)
    refresh()
    if (done.kind === 'grooming') {
      const newest = updated.groomings[updated.groomings.length - 1]
      toast.success('Grooming tercatat. Ditagih saat kucing keluar.')
      if (newest) void print(updated, newest.id)
    } else {
      toast.success(done.kind === 'plan' ? 'Rencana keluar diubah' : 'Dibatalkan')
    }
  }

  return (
    <div className="space-y-4">
      <TicketSheetsPrint sheets={browserSheets} />

      <div className="flex flex-wrap items-center gap-2">
        {views.map((v) => (
          <button key={v.id} type="button" onClick={() => setView(v.id)}
            className={`rounded-md border px-3 py-2 text-sm font-semibold ${view === v.id ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted'}`}>
            {v.label}
          </button>
        ))}
        <span className="ml-auto"><HotelGuide /></span>
      </div>

      {view === 'terima' ? (
        <HotelIntakePanel
          hotelServices={hotelServices}
          groomingServices={groomingServices}
          onSaved={(stay) => {
            toast.success(`${stay.pet.name} tercatat menginap (${stay.ticketNumber})`)
            setSearch('')
            setView('aktif')
            refresh()
            void print(stay, null)
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <input className={`${inputClass} w-full max-w-md`} value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder={`Cari kucing, pemilik, nomor HP, atau karcis HOTEL${view === 'selesai' ? ', atau nomor nota' : ''}`} />
            {view === 'selesai' && (
              <label className="flex items-center gap-2 text-sm">
                Tanggal masuk
                <input type="date" className={inputClass} value={date} disabled={Boolean(search.trim())} onChange={(e) => setDate(e.target.value)} />
              </label>
            )}
          </div>
          {view === 'aktif' && !canPay && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900">
              Anda belum berada di shift yang terbuka. Kucing tetap bisa diterima; <b>Keluar & Bayar</b> baru bisa setelah shift dibuka di tab Kasir.
            </p>
          )}
          {error && <p className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
          {!error && stays === null && <p className="text-sm text-muted-foreground">Memuat…</p>}
          {stays?.length === 0 && (
            <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              {search.trim() ? 'Tidak ditemukan.' : view === 'aktif' ? 'Tidak ada kucing yang sedang menginap.' : 'Tidak ada catatan untuk tanggal ini.'}
            </p>
          )}
          <ul className="space-y-2">
            {stays?.map((s) => {
              const estimate = hotelEstimate(s, hotelServices)
              const staying = s.status === 'MENGINAP'
              return (
                <li key={s.id} className={`rounded-lg border p-3 text-sm ${s.overdueDays > 0 ? 'border-red-500/60 bg-red-500/5' : s.status === 'PERLU_NOTA' ? 'border-amber-500/50 bg-amber-500/5' : 'border-border bg-card'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold">{s.pet.name}</span>
                    <span className="text-muted-foreground">{petDescription(s.pet)} · {s.ticketNumber}</span>
                    {s.overdueDays > 0 && <span className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-bold text-white">LEWAT JADWAL {s.overdueDays} HARI</span>}
                    {s.status === 'PERLU_NOTA' && <span className="rounded-md bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">SUDAH KELUAR — PERLU NOTA ULANG</span>}
                    {CLOSED_LABEL[s.status] && <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{CLOSED_LABEL[s.status]}</span>}
                  </div>
                  <p className="mt-1">{s.owner.name} · {s.owner.phone ? <a href={`tel:${s.owner.phone}`} className="font-medium underline">{s.owner.phone}</a> : 'tanpa nomor'}</p>
                  <p>
                    Masuk {formatDay(s.checkedInAt)} · {s.checkedOutAt ? `Keluar ${formatDay(s.checkedOutAt)}` : `Rencana keluar ${formatDay(s.plannedOutOn)}`}
                    {s.status !== 'DIBATALKAN' && <> · <b>{s.days} hari</b></>}
                    {view === 'aktif' && estimate !== null && <> = {formatRp(estimate)}</>}
                    {s.trxNumber && <> · Nota {s.trxNumber}</>}
                  </p>
                  <p className="text-muted-foreground">Makanan: {foodLabel(s)} · Kondisi: {s.condition}</p>
                  {s.backdateReason && <p className="text-xs text-muted-foreground">Tanggal masuk mundur: {s.backdateReason}</p>}
                  {s.cancelReason && <p className="text-xs text-muted-foreground">Batal {formatDateTime(s.cancelledAt)}: {s.cancelReason}</p>}
                  {s.groomingRequested && s.groomings.length === 0 && staying && (
                    <p className="font-medium text-amber-700">Minta di-grooming: {s.groomingServiceName}. Belum dikerjakan.</p>
                  )}
                  {s.groomings.map((g) => (
                    <p key={g.id}>
                      Grooming: {g.serviceName} · {g.groomer.name} · {formatDateTime(g.recordedAt)}
                      <button type="button" onClick={() => { void print(s, g.id) }} className="ml-2 text-xs font-medium text-primary hover:underline">Cetak karcis</button>
                      {staying && (
                        <button type="button" onClick={() => setAction({ kind: 'cancelGrooming', stay: s, groomingId: g.id })} className="ml-2 text-xs font-medium text-destructive hover:underline">Batalkan</button>
                      )}
                    </p>
                  ))}
                  {view === 'aktif' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" disabled={!canPay} title={canPay ? undefined : 'Buka shift dulu'} onClick={() => { void openPayment(s) }}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                        {staying ? 'Keluar & Bayar' : 'Buat Nota Ulang'}
                      </button>
                      {staying && (
                        <>
                          <button type="button" className={smallButton} onClick={() => setAction({ kind: 'grooming', stay: s })}>Catat Grooming</button>
                          <button type="button" className={smallButton} onClick={() => setAction({ kind: 'plan', stay: s })}>Ubah Rencana Keluar</button>
                          <button type="button" className={smallButton} onClick={() => { void print(s, null) }}>Cetak Karcis</button>
                        </>
                      )}
                      <button type="button" className={`${smallButton} text-destructive`} onClick={() => setAction({ kind: 'cancel', stay: s })}>Batalkan</button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}

      {action && (
        <HotelActionDialog action={action} groomers={groomers} groomingServices={groomingServices} onClose={() => setAction(null)} onDone={onActionDone} />
      )}
      {paying && sale.shiftId !== null && (
        <HotelCheckoutDialog
          key={paying.stay.id}
          first={paying.stay}
          candidates={paying.others}
          sale={{ ...sale, shiftId: sale.shiftId }}
          hotelServices={hotelServices}
          groomingServices={groomingServices}
          onStayChanged={onChanged}
          onRecordGrooming={(stay) => { setPaying(null); setAction({ kind: 'grooming', stay }) }}
          onDone={(message) => {
            setPaying(null)
            refresh()
            if (message) toast.success(message)
          }}
        />
      )}
    </div>
  )
}
