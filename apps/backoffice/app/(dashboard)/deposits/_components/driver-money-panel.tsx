'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatRupiah, formatWIB } from '@petshop/shared'
import { formatRupiahInput, parseRupiahInput } from '@/lib/number-input'
import {
  EMPTY_DRIVER_MONEY_FILTER, driverNames, filterMarks, filterReceipts, filterStoreDeposits, filterTrips, isDriverMoneyFilterActive,
} from '@/lib/driver-money-filter'
import {
  DRIVER_MONEY_MARK_LABEL, DRIVER_MONEY_RED_DAYS, HANDOVER_REPORT_LABEL, type DriverMoneyNote, type DriverMoneyPayment, type DriverMoneySettings, type DriverMoneyTrip, type OpenCashNote, type StoreDeposit,
} from '@/lib/services/driver-money-rules'
import type { DriverMoneyCashState, DriverMoneyTransferState, ReceivedReceipt, TransferMethodChoice } from '@/lib/services/driver-money'
import type { DriverMoneyMarkRow } from '@/lib/services/driver-money-marks'
import type { DepositDestination } from '@/lib/services/deposit-queries'
import { NewBadge } from '@/components/ui/new-badge'
import { Modal, btnPrimary, btnSecondary, inputClass, postJson, settlementText } from './deposit-forms'
import {
  CancelMarkModal, MarkList, MarksHeading, MoneyTargetField, NoteDialogs, NoteExtras, initialMoneyTarget, moneyTargetPlace, moneyTargetReady,
  type MoneyTarget, type NoteDialog,
} from './driver-money-corrections'
import { DriverMoneyFilterBar } from './driver-money-filter-bar'
import { StoreDepositDialogs, StoreDepositList, type DepositDialog } from './driver-money-deposits'
import { DriverMoneyReport, ReceiptStory } from './driver-money-summary'

// Tab Uang Driver. Terima tunai trip truk per nota, ke Tempat Uang Finance atau diserahkan ke laci kasir cabang pemilik nota
// (kasir menerimanya di POS, components/pos/driver-money-handovers.tsx), dan Batalkan per toko / semua (Owner/GM).
// Tahap 3: Terima transfer per toko (pelunasan non-tunai → antrean Non-tunai). Bila susunan tampilan diubah, ubah juga
// contoh di driver-money-guide.tsx.

type ReadyTrip = DriverMoneyTrip & { cash: Record<string, DriverMoneyCashState>; transfers: Record<string, DriverMoneyTransferState> }
type Data = {
  ready: ReadyTrip[]; running: DriverMoneyTrip[]; received: ReceivedReceipt[]; transferMethods: TransferMethodChoice[]; drawerBranchIds: number[]
  settings: DriverMoneySettings; marks: DriverMoneyMarkRow[]; deposits: StoreDeposit[]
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

/** Nota tunai yang dipilih Finance beserta cara bayar (toko) asalnya. */
type CashPick = { payment: DriverMoneyPayment; note: OpenCashNote; state: DriverMoneyCashState }
const pickKey = (p: { payment: { paymentId: number }; note: { transactionId: number } }) => `${p.payment.paymentId}-${p.note.transactionId}`
/** Titipan: uang toko lebih kecil dari tagihan nota-nota yang belum diterima, jadi pembagiannya boleh diubah Finance. */
const splittable = (state: DriverMoneyCashState) => state.notes.length > 1 && state.notes.reduce((a, n) => a + n.bill, 0) > state.left

function ReceiveCashModal({ trip, picks, destinations, drawerBranchIds, onClose, onDone }: {
  trip: DriverMoneyTrip; picks: CashPick[]; destinations: DepositDestination[]; drawerBranchIds: number[]
  onClose: () => void; onDone: (text: string) => void
}) {
  const [money, setMoney] = useState<MoneyTarget>(() => initialMoneyTarget(destinations))
  const target = money.to
  const [shares, setShares] = useState<Record<string, string>>(() =>
    Object.fromEntries(picks.map((p) => [pickKey(p), p.note.suggested > 0 ? formatRupiahInput(String(p.note.suggested)) : ''])))
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const rows = picks.map((p) => {
    const key = pickKey(p)
    const editable = splittable(p.state)
    const paid = editable ? parseRupiahInput(shares[key] ?? '') : p.note.suggested
    return { ...p, key, editable, paid, cash: parseRupiahInput(counts[key] ?? '') }
  })
  const branches = [...new Map(picks.map((p) => [p.note.branchId, p.note.branchName ?? 'cabang nota'])).entries()].map(([id, name]) => ({ id, name }))
  const branchName = branches[0]?.name ?? 'cabang nota'
  const filled = rows.every((r) => r.paid != null && r.cash != null)
  const expected = rows.reduce((a, r) => a + (r.paid ?? 0), 0)
  const received = rows.reduce((a, r) => a + (r.cash ?? 0), 0)
  const short = filled ? expected - received : 0

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!moneyTargetReady(money) || !filled) return
    const over = rows.find((r) => r.cash! > r.paid!)
    if (over) {
      setError(`Uang nota ${over.note.trxNumber} tidak boleh melebihi ${formatRupiah(over.paid!)}. Uang lebih dikembalikan ke driver atau dicatat di Arus Kas.`)
      return
    }
    setBusy(true)
    setError(null)
    const { ok, data } = await postJson('/api/bo/deposits/driver-money/receive', {
      tripId: trip.tripId, moneyPlaceId: moneyTargetPlace(money), note: note || null,
      lines: rows.map((r) => ({ paymentId: r.payment.paymentId, transactionId: r.note.transactionId, paid: r.paid, cash: r.cash })),
    })
    setBusy(false)
    if (!ok) { setError(String(data.error)); return }
    const settlements = (data.settlements as unknown[] | undefined) ?? []
    const shortText = short ? ` · kurang serah ${formatRupiah(short)} atas nama ${trip.carrierName ?? 'driver'}` : ''
    onDone(target === 'BRANCH'
      ? `${String(data.receiptNumber)}: piutang nota sudah dibayar, uang ${formatRupiah(received)} diserahkan ke ${branchName} dan menunggu diterima kasirnya di POS${shortText}`
      : `Uang driver ${String(data.receiptNumber)} diterima ${formatRupiah(received)}${shortText}${settlements.map(settlementText).join('')}`)
  }

  return (
    <Modal title={picks.length === 1 ? `Terima nota ${picks[0].note.trxNumber}` : `Terima ${picks.length} nota ${trip.tripNumber}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm">Trip {trip.tripNumber} · pembawa uang <span className="font-medium">{trip.carrierName ?? '-'}</span></p>

        <MoneyTargetField value={money} onChange={setMoney} branches={branches} destinations={destinations} drawerBranchIds={drawerBranchIds} />

        {rows.map((r) => {
          const restDebt = r.paid == null ? 0 : r.note.remaining - r.paid
          return (
            <div key={r.key} className="space-y-2 rounded-md border border-border p-3">
              <p className="text-sm">
                <span className="font-medium">{r.note.trxNumber}</span> · {r.payment.store} · {r.note.branchName ?? '-'}
                <span className="block text-xs text-muted-foreground">
                  Tagihan {formatRupiah(r.note.bill)} · {r.payment.methodLabel}
                  {!r.editable && <> · dibawa driver <strong className="text-foreground tabular-nums">{formatRupiah(r.note.suggested)}</strong></>}
                </span>
              </p>
              {r.editable && (
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">Bagian nota ini dari titipan {formatRupiah(r.state.left)} <span className="text-red-600">*</span></span>
                  <input required inputMode="numeric" value={shares[r.key] ?? ''} placeholder="0"
                    onChange={(e) => setShares((v) => ({ ...v, [r.key]: formatRupiahInput(e.target.value) }))} className={`${inputClass} text-right tabular-nums`} />
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Toko menitip satu uang untuk {r.state.notes.length} nota. Paling banyak {formatRupiah(r.note.max)}; sisanya untuk nota lain.
                  </span>
                </label>
              )}
              <label className="block">
                <span className="mb-1 block text-sm font-medium">Uang yang benar-benar diterima (hitung fisik) <span className="text-red-600">*</span></span>
                <input required inputMode="numeric" value={counts[r.key] ?? ''} placeholder="0"
                  onChange={(e) => setCounts((v) => ({ ...v, [r.key]: formatRupiahInput(e.target.value) }))} className={`${inputClass} text-right tabular-nums`} />
              </label>
              {r.paid != null && r.paid > 0 && restDebt > 0 && (
                <p className="text-xs text-muted-foreground">Nota ini dicicil: sisa piutang toko {formatRupiah(restDebt)} masih ditagih.</p>
              )}
            </div>
          )
        })}

        {filled && rows.length > 1 && <p className="text-right text-sm">Jumlah diterima <span className="font-semibold tabular-nums">{formatRupiah(received)}</span></p>}
        {short > 0 && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            Kurang serah {formatRupiah(short)} dicatat atas nama <strong>{trip.carrierName ?? 'driver'}</strong>. Piutang nota tetap dibayar sebesar yang
            diserahkan toko ke driver; tindak lanjut kurang serah di HRIS, gaji tidak dipotong otomatis.
          </p>
        )}
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Catatan (boleh kosong)</span>
          <input value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={busy} className={btnSecondary}>Batal</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Menyimpan…' : target === 'BRANCH' ? `Serahkan ke ${branchName}` : 'Terima'}</button>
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
  // Serahan ke cabang: yang dibalik bukan saldo Tempat Uang, jadi uang fisiknya harus ikut diambil kembali.
  const moneyBack = (amount: number) => !receipt.handover ? `uang ${formatRupiah(amount)} dibalik dari ${receipt.placeName}`
    : receipt.handover.acceptedAt ? `kas yang harus ada di laci ${receipt.handover.branchName} berkurang ${formatRupiah(amount)} (ambil uangnya dari laci)`
      : `serahan ${formatRupiah(amount)} ke ${receipt.handover.branchName} ditarik (minta uangnya kembali)`
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!reason.trim()) return
    setBusy(true)
    setError(null)
    const { ok, data } = await postJson(`/api/bo/deposits/driver-money/${receipt.id}/cancel`, { reason, paymentId: store?.paymentId ?? null })
    setBusy(false)
    if (!ok) { setError(String(data.error)); return }
    if (store) {
      onDone(`Nota ${storeNotes} dikeluarkan dari ${receipt.receiptNumber}: piutangnya terbuka lagi, ${moneyBack(storeCash)}. Nota lain tetap lunas${data.replacementNumber ? ` di nomor baru ${String(data.replacementNumber)}` : ''}`)
      return
    }
    onDone(receipt.kind === 'TRANSFER'
      ? `Penerimaan ${receipt.receiptNumber} dibatalkan: piutang nota terbuka lagi, transfer ${formatRupiah(receipt.received)} keluar dari antrean Non-tunai`
      : `Penerimaan ${receipt.receiptNumber} dibatalkan: piutang nota terbuka lagi, ${moneyBack(receipt.received)}`)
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
            <p>Hanya nota di atas yang dibatalkan: piutangnya terbuka lagi, {moneyBack(storeCash)}, dan
              notanya kembali ke Belum diterima. Nota toko lain di {receipt.receiptNumber} tetap lunas dan pindah ke nomor UD baru.</p>
            <p className="text-xs text-muted-foreground">Bila catatan driver yang salah, betulkan cara bayarnya di Logistik dulu, baru Terima tunai lagi.</p>
          </div>
        ) : receipt.kind === 'TRANSFER' ? (
          <p className="text-sm">Pelunasan piutang {receipt.lines.length} nota dibatalkan (piutang terbuka lagi) dan transfer {formatRupiah(receipt.received)}
            {' '}keluar dari antrean Non-tunai ({receipt.placeName}). Kalau baris Non-tunai itu sudah diverifikasi, baris itu akan bertanda
            angka berubah — periksa lagi di tab Non-tunai. Transfer toko ini kembali ke Belum diterima.</p>
        ) : (
          <p className="text-sm">Pelunasan piutang {receipt.lines.length} nota dibatalkan (piutang terbuka lagi), {moneyBack(receipt.received)}
            {!receipt.handover && ', dan pelunasan otomatis utang antar cabang ikut dibalik'}. Notanya kembali ke Belum diterima di trip {receipt.tripNumber}.</p>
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

function CashAction({ trip, picked, onReceive }: { trip: ReadyTrip; picked: number; onReceive: () => void }) {
  if (trip.source === 'SELF' && trip.cashTotal > 0) {
    return (
      <p className="border-b border-border bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
        Tunai antar sendiri diserahkan PJ ke laci kasir cabang, lalu ikut Setoran shift cabang itu — tidak diterima di sini.
      </p>
    )
  }
  if (trip.cashTotal <= 0) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
      <p className="text-xs text-muted-foreground">Tunai belum diterima: <span className="font-semibold text-foreground tabular-nums">{formatRupiah(trip.cashTotal)}</span>
        {' '}· tekan Terima di tiap nota, atau centang beberapa nota yang tujuannya sama
      </p>
      {picked > 0 && <button type="button" onClick={onReceive} className={btnPrimary}>Terima {picked} nota yang dicentang</button>}
    </div>
  )
}

/** Nota-nota satu toko yang membayar tunai (truk): tiap nota diterima sendiri. */
function CashNotes({ payment, state, picked, onToggle, onReceive, extras }: {
  payment: DriverMoneyPayment; state: DriverMoneyCashState; picked: Set<string>; onToggle: (key: string) => void; onReceive: (pick: CashPick) => void
  extras: (note: DriverMoneyNote) => React.ReactNode
}) {
  const split = splittable(state)
  return (
    <div className="space-y-1">
      {state.hold && <p className="text-amber-800 dark:text-amber-300"><strong>Ditahan:</strong> {state.hold}</p>}
      {payment.notes.map((n) => {
        const done = state.received.find((x) => x.transactionId === n.transactionId)
        const open = state.notes.find((x) => x.transactionId === n.transactionId)
        const key = `${payment.paymentId}-${n.transactionId}`
        const canReceive = open != null && !open.hold && !state.hold && open.max > 0
        return (
          <div key={n.transactionId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-dashed border-border py-1 last:border-0">
            <label className="flex min-w-0 flex-1 items-start gap-2">
              {canReceive && <input type="checkbox" checked={picked.has(key)} onChange={() => onToggle(key)} aria-label={`Pilih nota ${n.number}`} className="mt-0.5" />}
              <span>
                <span className="font-medium">{n.number}</span>
                {n.branchName && <span className="text-muted-foreground"> · {n.branchName}</span>}
                <span className="tabular-nums"> · {formatRupiah(n.bill)}</span>
                {split && open && !open.hold && <span className="block text-muted-foreground">bagian titipan {formatRupiah(open.suggested)} (bisa diubah)</span>}
                {open?.hold && <span className="block text-amber-800 dark:text-amber-300"><strong>Ditahan:</strong> {open.hold}</span>}
              </span>
            </label>
            {done && <span className="text-green-700 dark:text-green-300">✓ {formatRupiah(done.paid)} · {done.receiptNumber}</span>}
            {canReceive && <button type="button" onClick={() => onReceive({ payment, note: open, state })} className={btnPrimary}>Terima</button>}
            {open && state.left > 0 && extras(n)}
          </div>
        )
      })}
    </div>
  )
}

/** Trip Selesai: pilihan nota tunai disimpan per trip. */
function ReadyTripCard({ trip, storeTotal, onReceiveCash, onReceiveTransfer, onNote }: {
  storeTotal: number
  onNote: (dialog: NoteDialog) => void
  trip: ReadyTrip; onReceiveCash: (picks: CashPick[]) => void; onReceiveTransfer: (p: DriverMoneyPayment, branchIds: number[]) => void
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const picks = trip.payments.flatMap((payment) => {
    const state = trip.cash[payment.key]
    return (state?.notes ?? []).map((note) => ({ payment, note, state })).filter((p) => picked.has(pickKey(p)))
  })
  const toggle = (key: string) => setPicked((prev) => {
    const next = new Set(prev)
    if (!next.delete(key)) next.add(key)
    return next
  })
  // Catatan satu nota yang belum diterima: pembayaran di kasir/BO, catatan driver salah, dan uang untuk nota lama.
  const extras = (payment: DriverMoneyPayment, left: number, note: DriverMoneyNote) => (
    <NoteExtras target={{ trip, payment, note, share: Math.min(note.bill, left) }} onOpen={onNote} />
  )
  return (
    <TripCard trip={trip} storeTotal={storeTotal} locked={false}
      noteExtra={(p, n) => p.kind === 'TRANSFER' && trip.transfers[p.key]?.state !== 'RECEIVED' ? extras(p, p.received, n) : null}
      action={<CashAction trip={trip} picked={picks.length} onReceive={() => onReceiveCash(picks)} />}
      cashNotes={(p) => trip.cash[p.key] && p.notes.length > 0
        ? <CashNotes payment={p} state={trip.cash[p.key]} picked={picked} onToggle={toggle} onReceive={(pick) => onReceiveCash([pick])}
            extras={(note) => extras(p, trip.cash[p.key].left, note)} />
        : null}
      paymentAction={(p) => {
        const st = trip.transfers[p.key]
        return <TransferAction state={st} onReceive={() => st?.state === 'READY' && onReceiveTransfer(p, st.branchIds)} />
      }} />
  )
}

function TripCard({ trip, storeTotal, locked, action, cashNotes, paymentAction, noteExtra }: {
  /** Jumlah toko di trip ini sebelum disaring. */
  storeTotal: number
  noteExtra?: (p: DriverMoneyPayment, n: DriverMoneyNote) => React.ReactNode
  trip: DriverMoneyTrip; locked: boolean; action?: React.ReactNode
  cashNotes?: (p: DriverMoneyPayment) => React.ReactNode; paymentAction?: (p: DriverMoneyPayment) => React.ReactNode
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
          {trip.payments.length < storeTotal && (
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">Tampil {trip.payments.length} dari {storeTotal} toko sesuai filter; jumlah uang hanya toko yang tampil.</p>
          )}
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
                  {cashNotes?.(p) ?? (p.notes.length === 0 ? <span className="text-muted-foreground">Nota tidak tercatat</span> : p.notes.map((n) => (
                    <div key={n.transactionId}>
                      <span className="font-medium">{n.number}</span>
                      {n.branchName && <span className="text-muted-foreground"> · {n.branchName}</span>}
                      <span className="tabular-nums"> · {formatRupiah(n.bill)}</span>
                      {noteExtra?.(p, n)}
                    </div>
                  )))}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  <span className="font-semibold">{formatRupiah(p.received)}</span>
                  {p.closed > 0 && <p className="text-xs text-muted-foreground">{formatRupiah(p.closed)} sudah ditutup</p>}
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

function ReceivedList({ receipts, empty, canCorrect, onCancel }: { receipts: ReceivedReceipt[]; empty: string; canCorrect: boolean; onCancel: (target: CancelTarget) => void }) {
  if (receipts.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-3 py-2 text-left font-medium">No. / trip</th>
            <th className="px-3 py-2 text-left font-medium">Nota lunas (cabang · piutang lunas · uang sampai)</th>
            <th className="px-3 py-2 text-right font-medium">Diterima</th>
            <th className="px-3 py-2 text-left font-medium">Utang toko yang dibayar <NewBadge feature="fitur/uang-driver-pelunasan" /></th>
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
                  <span className="ml-1 rounded border border-border px-1 text-[10px] font-normal text-muted-foreground">{r.kind === 'TRANSFER' ? 'Transfer' : r.source === 'DEPOSIT' ? 'Titipan' : 'Tunai'}</span>
                </p>
                <p className="text-xs text-muted-foreground">{r.tripNumber} · {r.carrierName ?? '-'}</p>
                {r.status === 'CANCELLED' && <p className="text-xs text-red-600">Dibatalkan{r.cancelledAt ? ` ${formatWIB(r.cancelledAt)}` : ''}: {r.cancelReason}</p>}
                {r.correction && <p className="text-xs text-muted-foreground">{DRIVER_MONEY_MARK_LABEL[r.correction.kind]} (catatan driver: {r.correction.trxNumber})</p>}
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
              <td className="max-w-[320px] px-3 py-2 text-xs"><ReceiptStory receipt={r} /></td>
              <td className="px-3 py-2 text-xs text-muted-foreground">
                {r.kind === 'TRANSFER' ? `${r.placeName} · cek di Non-tunai` : r.placeName}
                {r.handover && r.status === 'ACTIVE' && (r.handover.acceptedAt
                  ? <span className="block text-green-700 dark:text-green-300">✓ Diterima kasir {r.handover.acceptedByName ?? ''} · Shift #{r.handover.shiftNumber} · {formatWIB(r.handover.acceptedAt)}</span>
                  : <span className="block font-medium text-amber-700 dark:text-amber-300">Menunggu diterima kasir</span>)}
                <br />{r.createdByName ?? '-'} · {formatWIB(r.createdAt)}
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

/** Uang yang sudah diserahkan ke cabang tetapi belum diterima kasirnya, beserta laporan kasir bila ada. */
function PendingHandovers({ receipts }: { receipts: ReceivedReceipt[] }) {
  if (!receipts.length) return null
  return (
    <section className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
      <h2 className="font-semibold">Diserahkan ke cabang, belum diterima kasir ({receipts.length}) <NewBadge feature="fitur/uang-driver-per-nota" /></h2>
      <ul className="mt-2 space-y-2">
        {receipts.map((r) => (
          <li key={r.id}>
            <span className="font-medium">{r.receiptNumber}</span> · {r.handover!.branchName} · <span className="font-semibold tabular-nums">{formatRupiah(r.received)}</span>
            <span className="text-xs text-muted-foreground"> · diserahkan {r.createdByName ?? '-'} {formatWIB(r.createdAt)}</span>
            {r.handover!.report && (
              <span className="block text-xs font-medium text-red-600 dark:text-red-400">
                Laporan kasir {r.handover!.report.byName ?? ''} ({formatWIB(r.handover!.report.at)}): {HANDOVER_REPORT_LABEL[r.handover!.report.kind]} — {r.handover!.report.note}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Kasir menerimanya di POS Kasir › Shift. Salah serah atau jumlahnya beda? Owner/GM menekan Batalkan di Sudah diterima, lalu nota diterima ulang.</p>
    </section>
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
  const [receiving, setReceiving] = useState<{ trip: ReadyTrip; picks: CashPick[] } | null>(null)
  const [cancelling, setCancelling] = useState<CancelTarget | null>(null)
  const [transfer, setTransfer] = useState<{ trip: ReadyTrip; payment: DriverMoneyPayment; branchIds: number[] } | null>(null)
  const [noteDialog, setNoteDialog] = useState<NoteDialog | null>(null)
  const [cancellingMark, setCancellingMark] = useState<DriverMoneyMarkRow | null>(null)
  const [depositDialog, setDepositDialog] = useState<DepositDialog | null>(null)
  const [editingStart, setEditingStart] = useState(false)
  const [filter, setFilter] = useState(EMPTY_DRIVER_MONEY_FILTER)
  const { from, to } = filter
  const loadNo = useRef(0)
  const financePlaces = destinations.filter((d) => d.heldBy === 'FINANCE')

  const load = useCallback(async () => {
    // Tanggal bisa diganti cepat; jawaban permintaan yang lama tidak boleh menimpa yang baru.
    const no = ++loadNo.current
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (branchFilter !== '') q.set('branchId', String(branchFilter))
      if (from) q.set('from', from)
      if (to) q.set('to', to)
      const res = await fetch(`/api/bo/deposits/driver-money?${q}`)
      const body = await res.json().catch(() => ({}))
      if (no !== loadNo.current) return
      if (!res.ok) throw new Error(body.error ?? `Gagal memuat (${res.status})`)
      setData(body as Data)
    } catch (e) {
      if (no === loadNo.current) onError(e instanceof Error ? e.message : 'Gagal memuat Uang Driver')
    } finally {
      if (no === loadNo.current) setLoading(false)
    }
  }, [branchFilter, from, to, onError])

  useEffect(() => { load() }, [load])

  const shown = useMemo(() => data && {
    ready: filterTrips(data.ready, filter, (t, p) => t.cash[p.key]?.left ?? p.received),
    running: filterTrips(data.running, filter),
    deposits: filterStoreDeposits(data.deposits, filter),
    received: filterReceipts(data.received, filter),
    marks: filterMarks(data.marks, filter),
    drivers: driverNames([data.ready, data.running, data.deposits, data.received, data.marks], filter.driver),
  }, [data, filter])

  if (!data || !shown) return loading ? <p className="text-sm text-muted-foreground">Memuat…</p> : null

  const sum = (trips: { trip: DriverMoneyTrip }[], k: 'cashTotal' | 'transferTotal') => trips.reduce((a, t) => a + t.trip[k], 0)
  const filtered = isDriverMoneyFilterActive(filter)
  const emptyText = (text: string) => filtered ? 'Tidak ada yang cocok dengan filter.' : text
  const period = !from && !to ? '30 hari terakhir'
    : from === to ? dayLabel(from)
    : [from && `dari ${dayLabel(from)}`, to && `sampai ${dayLabel(to)}`].filter(Boolean).join(' ')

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

      {!filter.redOnly && (
        <DriverMoneyReport receipts={shown.received} period={period} from={from} to={to}
          onPeriod={(start, end) => setFilter({ ...filter, from: start, to: end })} />
      )}

      <DriverMoneyFilterBar filter={filter} drivers={shown.drivers} loading={loading} onChange={setFilter} />

      <PendingHandovers receipts={shown.received.filter((x) => x.status === 'ACTIVE' && x.handover != null && x.handover.acceptedAt == null)} />

      <section>
        <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-sm font-semibold">Belum diterima — trip Selesai ({shown.ready.length}) <NewBadge feature="fitur/uang-driver-per-nota" /></h2>
          {shown.ready.length > 0 && (
            <span className="text-xs text-muted-foreground">
              Tunai {formatRupiah(sum(shown.ready, 'cashTotal'))} · Transfer {formatRupiah(sum(shown.ready, 'transferTotal'))}
            </span>
          )}
        </div>
        {shown.ready.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyText('Tidak ada uang driver yang menunggu diterima.')}</p>
        ) : (
          <div className="space-y-3">
            {shown.ready.map(({ trip, full }) => (
              <ReadyTripCard key={full.key} trip={trip} storeTotal={full.payments.length} onReceiveCash={(picks) => setReceiving({ trip: full, picks })}
                onReceiveTransfer={(payment, branchIds) => setTransfer({ trip: full, payment, branchIds })} onNote={setNoteDialog} />
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Merah = sudah lebih dari {DRIVER_MONEY_RED_DAYS} hari sejak dicatat driver. Transfer diterima per toko sesudah dicocokkan dengan
          mutasi; sesudah diterima, transfer itu muncul di tab Non-tunai (cabang nota, tanggal hari ini) untuk dicek rekeningnya seperti biasa.
        </p>
      </section>

      <StoreDepositList deposits={shown.deposits} empty={emptyText('Tidak ada titipan toko yang menunggu diterima.')} onOpen={setDepositDialog} />

      <section>
        <h2 className="mb-2 text-sm font-semibold">Trip belum selesai — terkunci ({shown.running.length})</h2>
        {shown.running.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyText('Tidak ada trip berjalan yang membawa uang.')}</p>
        ) : (
          <div className="space-y-3">{shown.running.map(({ trip, full }) => <TripCard key={full.key} trip={trip} storeTotal={full.payments.length} locked />)}</div>
        )}
      </section>

      {filter.redOnly ? (
        <p className="text-xs text-muted-foreground">Sudah diterima dan catatan yang ditutup disembunyikan karena &quot;Hanya yang merah&quot; dicentang.</p>
      ) : <>
      <section>
        <h2 className="mb-2 text-sm font-semibold">Sudah diterima — {period} ({shown.received.filter((r) => r.status === 'ACTIVE').length}) <NewBadge feature="fitur/uang-driver-batal-nota" /></h2>
        <ReceivedList receipts={shown.received} empty={emptyText('Belum ada uang driver yang diterima 30 hari terakhir.')} canCorrect={canCorrect} onCancel={setCancelling} />
      </section>

      <section>
        <MarksHeading count={shown.marks.filter((m) => m.status === 'ACTIVE').length} period={period} />
        {filter.kind !== '' && <p className="mb-2 text-xs text-muted-foreground">Filter Cara bayar tidak berlaku di bagian ini.</p>}
        <MarkList marks={shown.marks} empty={emptyText('Belum ada catatan driver yang ditutup atau dikoreksi 30 hari terakhir.')} onCancel={setCancellingMark} />
      </section>
      </>}

      {depositDialog && (
        <StoreDepositDialogs dialog={depositDialog} destinations={financePlaces} drawerBranchIds={data.drawerBranchIds}
          onClose={() => setDepositDialog(null)} onDone={(text) => { setDepositDialog(null); onSuccess(text); load() }} />
      )}
      {noteDialog && (
        <NoteDialogs dialog={noteDialog} methods={data.transferMethods} destinations={financePlaces} drawerBranchIds={data.drawerBranchIds}
          onClose={() => setNoteDialog(null)} onDone={(text) => { setNoteDialog(null); onSuccess(text); load() }} />
      )}
      {cancellingMark && (
        <CancelMarkModal mark={cancellingMark}
          onClose={() => setCancellingMark(null)} onDone={(text) => { setCancellingMark(null); onSuccess(text); load() }} />
      )}
      {receiving && (
        <ReceiveCashModal trip={receiving.trip} picks={receiving.picks} destinations={financePlaces} drawerBranchIds={data.drawerBranchIds}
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
