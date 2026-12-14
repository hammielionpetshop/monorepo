'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatRupiah, formatWIB } from '@petshop/shared'
import { formatRupiahInput, parseRupiahInput } from '@/lib/number-input'
import {
  DRIVER_MONEY_RED_DAYS, type DriverMoneyPayment, type DriverMoneySettings, type DriverMoneyTrip,
} from '@/lib/services/driver-money-rules'
import type { DriverMoneyCashState, DriverMoneyTransferState, ReceivedReceipt, TransferMethodChoice } from '@/lib/services/driver-money'
import type { DepositDestination } from '@/lib/services/deposit-queries'
import { NewBadge } from '@/components/ui/new-badge'
import { Modal, btnPrimary, btnSecondary, inputClass, postJson, settlementText } from './deposit-forms'

// Tab Uang Driver. Tahap 2: Terima tunai trip truk (langsung ke Tempat Uang Finance) dan Batalkan per toko / semua (Owner/GM).
// Tahap 3: Terima transfer per toko (pelunasan non-tunai → antrean Non-tunai). Bila susunan tampilan diubah, ubah juga
// contoh di driver-money-guide.tsx.

type ReadyTrip = DriverMoneyTrip & { cash: DriverMoneyCashState | null; transfers: Record<string, DriverMoneyTransferState> }
type Data = {
  ready: ReadyTrip[]; running: DriverMoneyTrip[]; received: ReceivedReceipt[]; transferMethods: TransferMethodChoice[]; settings: DriverMoneySettings
}

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })

/** Tahap 5: tanggal mulai Uang Driver (Owner/GM, beralasan). */
function StartDateModal({ current, onClose, onDone }: { current: string | null; onClose: () => void; onDone: (text: string) => void }) {
  const [date, setDate] = useState(current ?? '')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!date || !reason.trim()) return
    setBusy(true)
    setError(null)
    const { ok, data } = await postJson('/api/bo/deposits/driver-money/settings', { startDate: date, reason }, 'PUT')
    setBusy(false)
    if (!ok) { setError(String(data.error)); return }
    onDone(`Tanggal mulai Uang Driver: ${dayLabel(date)}`)
  }
  return (
    <Modal title="Tanggal mulai Uang Driver" onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm">
          Uang yang dicatat driver <strong>sebelum</strong> tanggal ini tidak tampil di tab Uang Driver dan tidak bisa diterima di sini —
          uangnya diurus cara lama (pelunasan di kasir). Mulai tanggal ini, semua uang driver diterima lewat tab ini.
        </p>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Mulai tanggal <span className="text-red-600">*</span></span>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Alasan <span className="text-red-600">*</span></span>
          <input required maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}
            placeholder="mis. Uang Driver mulai dipakai" />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={btnSecondary}>Tutup</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        </div>
      </form>
    </Modal>
  )
}

function ReceiveCashModal({ trip, expected, destinations, onClose, onDone }: {
  trip: DriverMoneyTrip; expected: number; destinations: DepositDestination[]; onClose: () => void; onDone: (text: string) => void
}) {
  const [placeId, setPlaceId] = useState<number | ''>(() => destinations.find((d) => d.kind === 'CASH' && /brankas/i.test(d.name))?.id ?? '')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const received = parseRupiahInput(amount)
  const short = received == null ? null : expected - received

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (placeId === '' || received == null) return
    if (received > expected) { setError(`Uang diterima tidak boleh melebihi ${formatRupiah(expected)}. Uang lebih dikembalikan ke driver atau dicatat di Arus Kas.`); return }
    setBusy(true)
    setError(null)
    const { ok, data } = await postJson('/api/bo/deposits/driver-money/receive', { tripId: trip.tripId, moneyPlaceId: placeId, receivedAmount: received, note: note || null })
    setBusy(false)
    if (!ok) { setError(String(data.error)); return }
    const settlements = (data.settlements as unknown[] | undefined) ?? []
    onDone(`Uang driver ${String(data.receiptNumber)} diterima ${formatRupiah(received)}${short ? ` · kurang serah ${formatRupiah(short)} atas nama ${trip.carrierName ?? 'driver'}` : ''}${settlements.map(settlementText).join('')}`)
  }

  return (
    <Modal title={`Terima tunai ${trip.tripNumber}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
          <p>Pembawa uang: <span className="font-medium">{trip.carrierName ?? '-'}</span></p>
          <p>Tunai yang dibayar toko ke driver: <span className="font-semibold tabular-nums">{formatRupiah(expected)}</span></p>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Masuk ke Tempat Uang (dipegang Finance) <span className="text-red-600">*</span></span>
          <select required value={placeId} onChange={(e) => setPlaceId(e.target.value ? Number(e.target.value) : '')} className={inputClass}>
            <option value="">— pilih tujuan —</option>
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>{d.name} ({d.kind === 'BANK' ? `Rekening${d.bankName ? ` ${d.bankName}` : ''}` : 'Tunai'}) · {d.branchName}</option>
            ))}
          </select>
          {destinations.length === 0 && <span className="mt-1 block text-xs text-red-600">Belum ada Tempat Uang aktif yang dipegang Finance (atur di Tempat Uang).</span>}
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Uang yang benar-benar diterima (hitung fisik) <span className="text-red-600">*</span></span>
          <input required inputMode="numeric" value={amount} onChange={(e) => setAmount(formatRupiahInput(e.target.value))} placeholder="0"
            className={`${inputClass} text-right tabular-nums`} />
          <span className="mt-1 block text-xs text-muted-foreground">Ketik hasil hitungan uang di tangan, bukan disalin dari angka di atas.</span>
        </label>
        {short != null && short > 0 && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            Kurang serah {formatRupiah(short)} dicatat atas nama <strong>{trip.carrierName ?? 'driver'}</strong>. Piutang nota toko tetap lunas penuh
            (toko sudah membayar); tindak lanjut kurang serah di HRIS, gaji tidak dipotong otomatis.
          </p>
        )}
        {short != null && short < 0 && <p className="text-xs text-red-600">Lebih dari uang yang dibawa driver — periksa lagi hitungannya.</p>}
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Catatan (boleh kosong)</span>
          <input value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={busy} className={btnSecondary}>Batal</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Menyimpan…' : 'Terima'}</button>
        </div>
      </form>
    </Modal>
  )
}

function ReceiveTransferModal({ trip, payment, branchIds, methods, onClose, onDone }: {
  trip: DriverMoneyTrip; payment: DriverMoneyPayment; branchIds: number[]; methods: TransferMethodChoice[]
  onClose: () => void; onDone: (text: string) => void
}) {
  // Hanya metode yang ditautkan ke rekening di semua cabang nota toko ini (Pengaturan › Metode bayar per toko).
  const choices = methods.filter((m) => branchIds.every((b) => m.branchIds.includes(b)))
  const [methodId, setMethodId] = useState<number | ''>('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const received = parseRupiahInput(amount)
  const left = received == null ? null : payment.received - received

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (methodId === '' || received == null) return
    if (received <= 0) { setError('Uang masuk harus lebih dari 0. Kalau belum ada di mutasi, biarkan dulu (jangan diterima).'); return }
    if (received > payment.received) { setError(`Uang masuk tidak boleh melebihi ${formatRupiah(payment.received)} yang dicatat driver.`); return }
    setBusy(true)
    setError(null)
    const { ok, data } = await postJson('/api/bo/deposits/driver-money/receive-transfer', {
      source: payment.source, paymentId: payment.paymentId, paymentMethodId: methodId, receivedAmount: received, note: note || null,
    })
    setBusy(false)
    if (!ok) { setError(String(data.error)); return }
    const method = choices.find((m) => m.id === methodId)?.name ?? ''
    onDone(`Transfer ${payment.store} ${String(data.receiptNumber)} diterima ${formatRupiah(received)} ke ${method}${left ? ` · sisa ${formatRupiah(left)} tetap piutang toko` : ''}. Cocokkan rekeningnya di tab Non-tunai.`)
  }

  return (
    <Modal title={`Terima transfer ${payment.store}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
          <p>Trip {trip.tripNumber} · dicatat oleh <span className="font-medium">{trip.carrierName ?? '-'}</span> · {formatWIB(payment.recordedAt)}</p>
          <p>Transfer yang dicatat driver: <span className="font-semibold tabular-nums">{formatRupiah(payment.received)}</span>
            {payment.proofUrl && <a href={payment.proofUrl} target="_blank" rel="noreferrer" className="ml-2 text-xs text-primary hover:underline">lihat foto bukti</a>}
          </p>
          <p className="text-xs text-muted-foreground">Nota: {payment.notes.map((n) => `${n.number} (${formatRupiah(n.bill)})`).join(', ')}</p>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Masuk ke rekening (metode bayar) <span className="text-red-600">*</span></span>
          <select required value={methodId} onChange={(e) => setMethodId(e.target.value ? Number(e.target.value) : '')} className={inputClass}>
            <option value="">— pilih rekening penerima —</option>
            {choices.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          {choices.length === 0 && <span className="mt-1 block text-xs text-red-600">Belum ada metode bayar yang ditautkan ke rekening di cabang nota ini (atur di Metode bayar per toko).</span>}
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Uang yang masuk menurut mutasi bank <span className="text-red-600">*</span></span>
          <input required inputMode="numeric" value={amount} onChange={(e) => setAmount(formatRupiahInput(e.target.value))} placeholder="0"
            className={`${inputClass} text-right tabular-nums`} />
          <span className="mt-1 block text-xs text-muted-foreground">Ketik angka dari mutasi rekening, bukan disalin dari catatan driver. Belum ada di mutasi? Tutup saja, terima nanti.</span>
        </label>
        {left != null && left > 0 && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            Kurang {formatRupiah(left)} dari catatan driver. Sisa ini <strong>tetap piutang toko</strong> (bukan tanggungan driver) dan bisa
            ditagih lagi lewat Pelanggan › Piutang.
          </p>
        )}
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Catatan (boleh kosong)</span>
          <input value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={busy} className={btnSecondary}>Batal</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Menyimpan…' : 'Terima transfer'}</button>
        </div>
      </form>
    </Modal>
  )
}

function TransferAction({ state, onReceive }: { state: DriverMoneyTransferState | undefined; onReceive: () => void }) {
  if (!state) return null
  if (state.state === 'RECEIVED') return <p className="text-xs text-green-700 dark:text-green-300">✓ Diterima {state.receiptNumber}</p>
  if (state.state === 'HOLD') {
    return (
      <div className="text-left text-xs text-amber-800 dark:text-amber-300">
        <p className="font-semibold">Ditahan — cocokkan dulu:</p>
        <ul className="ml-4 list-disc">{state.holds.map((h, i) => <li key={i}>{h}</li>)}</ul>
      </div>
    )
  }
  return <button type="button" onClick={onReceive} className={`${btnPrimary} mt-1`}>Terima transfer</button>
}

type StoreLines = { paymentId: number; lines: ReceivedReceipt['lines'] }

/** Nota per toko (satu cara bayar di Logistik): batas terkecil yang bisa dibatalkan. */
function linesByStore(receipt: ReceivedReceipt): StoreLines[] {
  const groups = new Map<number, StoreLines>()
  for (const l of receipt.lines) {
    const group = groups.get(l.paymentId) ?? { paymentId: l.paymentId, lines: [] }
    group.lines.push(l)
    groups.set(l.paymentId, group)
  }
  return [...groups.values()]
}

/** `store` terisi = hanya nota toko itu yang dibatalkan; kosong = seluruh penerimaan. */
type CancelTarget = { receipt: ReceivedReceipt; store: StoreLines | null }

function CancelReceiptModal({ target, onClose, onDone }: { target: CancelTarget; onClose: () => void; onDone: (text: string) => void }) {
  const { receipt, store } = target
  const storeCash = store?.lines.reduce((a, l) => a + l.cash, 0) ?? 0
  const storeNotes = store?.lines.map((l) => l.trxNumber).join(', ') ?? ''
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!reason.trim()) return
    setBusy(true)
    setError(null)
    const { ok, data } = await postJson(`/api/bo/deposits/driver-money/${receipt.id}/cancel`, { reason, paymentId: store?.paymentId ?? null })
    setBusy(false)
    if (!ok) { setError(String(data.error)); return }
    if (store) {
      onDone(`Nota ${storeNotes} dikeluarkan dari ${receipt.receiptNumber}: piutangnya terbuka lagi, uang ${formatRupiah(storeCash)} dibalik dari ${receipt.placeName}. Nota lain tetap lunas${data.replacementNumber ? ` di nomor baru ${String(data.replacementNumber)}` : ''}`)
      return
    }
    onDone(receipt.kind === 'TRANSFER'
      ? `Penerimaan ${receipt.receiptNumber} dibatalkan: piutang nota terbuka lagi, transfer ${formatRupiah(receipt.received)} keluar dari antrean Non-tunai`
      : `Penerimaan ${receipt.receiptNumber} dibatalkan: piutang nota terbuka lagi, uang ${formatRupiah(receipt.received)} dibalik dari ${receipt.placeName}`)
  }
  return (
    <Modal title={store ? `Batalkan nota ${storeNotes}` : `Batalkan ${receipt.receiptNumber}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        {store ? (
          <div className="space-y-2 text-sm">
            <ul className="rounded-md bg-muted/50 px-3 py-2 text-xs">
              {store.lines.map((l) => <li key={l.trxNumber}><span className="font-medium">{l.trxNumber}</span> · {l.store} · {l.branchName} · {formatRupiah(l.paid)}</li>)}
            </ul>
            {store.lines.length > 1 && <p>{store.lines.length} nota ini dibayar sekaligus oleh satu toko, jadi dibatalkan bersama.</p>}
            <p>Hanya nota di atas yang dibatalkan: piutangnya terbuka lagi, uang {formatRupiah(storeCash)} dibalik dari {receipt.placeName}, dan
              notanya kembali ke Belum diterima. Nota toko lain di {receipt.receiptNumber} tetap lunas dan pindah ke nomor UD baru.</p>
            <p className="text-xs text-muted-foreground">Bila catatan driver yang salah, betulkan cara bayarnya di Logistik dulu, baru Terima tunai lagi.</p>
          </div>
        ) : receipt.kind === 'TRANSFER' ? (
          <p className="text-sm">Pelunasan piutang {receipt.lines.length} nota dibatalkan (piutang terbuka lagi) dan transfer {formatRupiah(receipt.received)}
            {' '}keluar dari antrean Non-tunai ({receipt.placeName}). Kalau baris Non-tunai itu sudah diverifikasi, baris itu akan bertanda
            angka berubah — periksa lagi di tab Non-tunai. Transfer toko ini kembali ke Belum diterima.</p>
        ) : (
          <p className="text-sm">Pelunasan piutang {receipt.lines.length} nota dibatalkan (piutang terbuka lagi), uang {formatRupiah(receipt.received)} dibalik dari
            {' '}{receipt.placeName}, dan pelunasan otomatis utang antar cabang ikut dibalik. Trip {receipt.tripNumber} kembali ke Belum diterima.</p>
        )}
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Alasan <span className="text-red-600">*</span></span>
          <input required minLength={1} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={btnSecondary}>Tutup</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Menyimpan…' : store ? 'Batalkan nota ini' : 'Batalkan penerimaan'}</button>
        </div>
      </form>
    </Modal>
  )
}

function CashAction({ trip, onReceive }: { trip: ReadyTrip; onReceive: () => void }) {
  const c = trip.cash
  if (trip.source === 'SELF' && trip.cashTotal > 0) {
    return (
      <p className="border-b border-border bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
        Tunai antar sendiri diserahkan PJ ke laci kasir cabang, lalu ikut Setoran shift cabang itu — tidak diterima di sini.
      </p>
    )
  }
  if (!c) return null
  if (c.state === 'RECEIVED') {
    return <p className="border-b border-border bg-green-500/10 px-4 py-2 text-xs text-green-800 dark:text-green-300">✓ Tunai sudah diterima ({c.receiptNumber}); yang tersisa di kotak ini hanya transfer.</p>
  }
  if (c.state === 'HOLD') {
    return (
      <div className="border-b border-border bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300">
        <p className="font-semibold">Tunai {formatRupiah(trip.cashTotal)} ditahan — cocokkan dulu:</p>
        <ul className="ml-4 list-disc">{c.holds.map((h, i) => <li key={i}>{h}</li>)}</ul>
        {c.otherReceipts && <p>Tunai toko lain di trip ini sudah diterima ({c.otherReceipts.join(', ')}).</p>}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
      <p className="text-xs text-muted-foreground">Tunai siap diterima: <span className="font-semibold text-foreground tabular-nums">{formatRupiah(c.expected)}</span>
        {c.otherReceipts && <> · toko lain di trip ini sudah diterima ({c.otherReceipts.join(', ')})</>}
      </p>
      <button type="button" onClick={onReceive} className={btnPrimary}>Terima tunai</button>
    </div>
  )
}

function TripCard({ trip, locked, action, paymentAction }: {
  trip: DriverMoneyTrip; locked: boolean; action?: React.ReactNode; paymentAction?: (p: DriverMoneyPayment) => React.ReactNode
}) {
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
      {action}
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
                  {p.kind === 'TRANSFER' && paymentAction?.(p)}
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

function ReceivedList({ receipts, canCorrect, onCancel }: { receipts: ReceivedReceipt[]; canCorrect: boolean; onCancel: (target: CancelTarget) => void }) {
  if (receipts.length === 0) return <p className="text-sm text-muted-foreground">Belum ada uang driver yang diterima 30 hari terakhir.</p>
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-3 py-2 text-left font-medium">No. / trip</th>
            <th className="px-3 py-2 text-left font-medium">Nota lunas (cabang · piutang lunas · uang sampai)</th>
            <th className="px-3 py-2 text-right font-medium">Diterima</th>
            <th className="px-3 py-2 text-left font-medium">Ke / oleh</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {receipts.map((r) => {
            const stores = linesByStore(r)
            // Satu toko saja = sama dengan membatalkan seluruh penerimaan, cukup satu tombol.
            const perStore = canCorrect && r.status === 'ACTIVE' && r.kind === 'CASH' && stores.length > 1
            return (
            <tr key={r.id} className={`border-b border-border last:border-0 align-top ${r.status === 'CANCELLED' ? 'opacity-60' : ''}`}>
              <td className="px-3 py-2">
                <p className={`font-medium ${r.status === 'CANCELLED' ? 'line-through' : ''}`}>
                  {r.receiptNumber}
                  <span className="ml-1 rounded border border-border px-1 text-[10px] font-normal text-muted-foreground">{r.kind === 'TRANSFER' ? 'Transfer' : 'Tunai'}</span>
                </p>
                <p className="text-xs text-muted-foreground">{r.tripNumber} · {r.carrierName ?? '-'}</p>
                {r.status === 'CANCELLED' && <p className="text-xs text-red-600">Dibatalkan{r.cancelledAt ? ` ${formatWIB(r.cancelledAt)}` : ''}: {r.cancelReason}</p>}
                {r.replacedBy && <p className="text-xs text-muted-foreground">Nota lainnya pindah ke {r.replacedBy}</p>}
                {r.replaces && <p className="text-xs text-muted-foreground">Pengganti {r.replaces}</p>}
              </td>
              <td className="px-3 py-2 text-xs">
                {stores.map((g) => (
                  <div key={g.paymentId} className={perStore ? 'flex items-start justify-between gap-3 border-b border-dashed border-border py-1 last:border-0' : ''}>
                    <div>
                      {g.lines.map((l) => (
                        <div key={l.trxNumber}>
                          <span className="font-medium">{l.trxNumber}</span> · {l.store} · {l.branchName} · <span className="tabular-nums">{formatRupiah(l.paid)}</span>
                          {l.cash !== l.paid && <span className="text-amber-700 dark:text-amber-300 tabular-nums"> · sampai {formatRupiah(l.cash)}</span>}
                        </div>
                      ))}
                    </div>
                    {perStore && (
                      <button type="button" onClick={() => onCancel({ receipt: r, store: g })} className="shrink-0 text-xs text-red-600 hover:underline">
                        {g.lines.length > 1 ? `Batalkan ${g.lines.length} nota ini` : 'Batalkan nota ini'}
                      </button>
                    )}
                  </div>
                ))}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                <p className="font-semibold">{formatRupiah(r.received)}</p>
                {r.shortfall > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">kurang serah {formatRupiah(r.shortfall)}</p>}
                {r.kind === 'TRANSFER' && r.received < r.expected && (
                  <p className="text-xs text-muted-foreground">dicatat driver {formatRupiah(r.expected)}; sisa tetap piutang toko</p>
                )}
              </td>
              <td className="px-3 py-2 text-xs text-muted-foreground">
                {r.kind === 'TRANSFER' ? `${r.placeName} · cek di Non-tunai` : r.placeName}<br />{r.createdByName ?? '-'} · {formatWIB(r.createdAt)}
                {r.note && <><br />Catatan: {r.note}</>}
              </td>
              <td className="px-3 py-2 text-right">
                {canCorrect && r.status === 'ACTIVE' && (
                  <button type="button" onClick={() => onCancel({ receipt: r, store: null })} className="text-xs text-red-600 hover:underline">{perStore ? 'Batalkan semua' : 'Batalkan'}</button>
                )}
              </td>
            </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function DriverMoneyPanel({ branchFilter, destinations, canCorrect, onError, onSuccess }: {
  branchFilter: number | ''
  destinations: DepositDestination[]
  canCorrect: boolean
  onError: (text: string) => void
  onSuccess: (text: string) => void
}) {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(false)
  const [receiving, setReceiving] = useState<{ trip: ReadyTrip; expected: number } | null>(null)
  const [cancelling, setCancelling] = useState<CancelTarget | null>(null)
  const [transfer, setTransfer] = useState<{ trip: ReadyTrip; payment: DriverMoneyPayment; branchIds: number[] } | null>(null)
  const [editingStart, setEditingStart] = useState(false)
  const financePlaces = destinations.filter((d) => d.heldBy === 'FINANCE')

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
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-sm ${data.settings.startDate
        ? 'border-border bg-muted/40' : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'}`}>
        {data.settings.startDate ? (
          <span>Uang Driver mulai <strong>{dayLabel(data.settings.startDate)}</strong> · uang yang dicatat driver sebelum tanggal itu diurus di kasir.</span>
        ) : (
          <span>Tanggal mulai Uang Driver belum diisi: semua uang driver sejak Logistik dipakai ikut tampil, termasuk yang mungkin sudah dilunasi di kasir.</span>
        )}
        {canCorrect && (
          <button type="button" onClick={() => setEditingStart(true)} className={btnSecondary}>
            {data.settings.startDate ? 'Ubah tanggal mulai' : 'Isi tanggal mulai'}
          </button>
        )}
      </div>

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
          <div className="space-y-3">
            {data.ready.map((t) => (
              <TripCard key={t.key} trip={t} locked={false}
                action={<CashAction trip={t} onReceive={() => t.cash?.state === 'READY' && setReceiving({ trip: t, expected: t.cash.expected })} />}
                paymentAction={(p) => {
                  const st = t.transfers[p.key]
                  return <TransferAction state={st} onReceive={() => st?.state === 'READY' && setTransfer({ trip: t, payment: p, branchIds: st.branchIds })} />
                }} />
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Merah = sudah lebih dari {DRIVER_MONEY_RED_DAYS} hari sejak dicatat driver. Transfer diterima per toko sesudah dicocokkan dengan
          mutasi; sesudah diterima, transfer itu muncul di tab Non-tunai (cabang nota, tanggal hari ini) untuk dicek rekeningnya seperti biasa.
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

      <section>
        <h2 className="mb-2 text-sm font-semibold">Sudah diterima — 30 hari terakhir ({data.received.filter((r) => r.status === 'ACTIVE').length}) <NewBadge feature="fitur/uang-driver-batal-nota" /></h2>
        <ReceivedList receipts={data.received} canCorrect={canCorrect} onCancel={setCancelling} />
      </section>

      {receiving && (
        <ReceiveCashModal trip={receiving.trip} expected={receiving.expected} destinations={financePlaces}
          onClose={() => setReceiving(null)} onDone={(text) => { setReceiving(null); onSuccess(text); load() }} />
      )}
      {transfer && (
        <ReceiveTransferModal trip={transfer.trip} payment={transfer.payment} branchIds={transfer.branchIds} methods={data.transferMethods}
          onClose={() => setTransfer(null)} onDone={(text) => { setTransfer(null); onSuccess(text); load() }} />
      )}
      {editingStart && (
        <StartDateModal current={data.settings.startDate}
          onClose={() => setEditingStart(false)} onDone={(text) => { setEditingStart(false); onSuccess(text); load() }} />
      )}
      {cancelling && (
        <CancelReceiptModal target={cancelling}
          onClose={() => setCancelling(null)} onDone={(text) => { setCancelling(null); onSuccess(text); load() }} />
      )}
    </div>
  )
}
