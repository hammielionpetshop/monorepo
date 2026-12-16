'use client'

import { useEffect, useState } from 'react'
import { formatRupiah, formatWIB } from '@petshop/shared'
import { formatRupiahInput, parseRupiahInput } from '@/lib/number-input'
import {
  CORRECTION_REASON_MIN, DRIVER_MONEY_MARK_LABEL, oldestFirst, type DirectPayment, type DriverMoneyNote, type DriverMoneyPayment, type DriverMoneyTrip,
} from '@/lib/services/driver-money-rules'
import type { TransferMethodChoice } from '@/lib/services/driver-money'
import type { DriverMoneyMarkRow } from '@/lib/services/driver-money-marks'
import type { OldNote } from '@/lib/services/driver-money-corrections'
import type { DepositDestination } from '@/lib/services/deposit-queries'
import { NewBadge } from '@/components/ui/new-badge'
import { Modal, btnPrimary, btnSecondary, inputClass, postJson } from './deposit-forms'

// Tab Uang Driver: cegah pelunasan dobel (spec 2026-12-16-kunci-piutang-lewat-driver). Pilihan "Uang yang sama / Uang lain",
// "Catatan driver salah", "Untuk nota lama", dan daftar catatan yang ditutup. Bila susunannya diubah, ubah juga driver-money-guide.tsx.

/** Satu nota di catatan driver yang belum diterima; `share` = bagian uang toko yang masih terbuka untuk nota ini. */
export type NoteTarget = { trip: DriverMoneyTrip; payment: DriverMoneyPayment; note: DriverMoneyNote; share: number }
export type NoteDialog = { kind: 'DECIDE' | 'WRONG' | 'OLD_NOTE'; target: NoteTarget }

const noteKey = ({ payment, note }: NoteTarget) => ({ source: payment.source, paymentId: payment.paymentId, transactionId: note.transactionId })
const choiceClass = (on: boolean) => `flex-1 rounded-md border px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50 ${on
  ? 'border-primary bg-primary/10 font-medium' : 'border-border hover:bg-muted'}`
const linkClass = 'text-xs text-primary hover:underline'
export const numberClass = `${inputClass} text-right tabular-nums`

// ── Tujuan uang tunai ────────────────────────────────────────────────────────

export type MoneyTarget = { to: 'FINANCE' | 'BRANCH' | null; placeId: number | '' }
export const initialMoneyTarget = (destinations: DepositDestination[]): MoneyTarget =>
  ({ to: null, placeId: destinations.find((d) => d.kind === 'CASH' && /brankas/i.test(d.name))?.id ?? '' })
export const moneyTargetReady = (t: MoneyTarget) => t.to === 'BRANCH' || (t.to === 'FINANCE' && t.placeId !== '')
export const moneyTargetPlace = (t: MoneyTarget) => (t.to === 'FINANCE' ? t.placeId : null)

export function MoneyTargetField({ value, onChange, branches, destinations, drawerBranchIds }: {
  value: MoneyTarget; onChange: (next: MoneyTarget) => void; branches: { id: number | null; name: string }[]
  destinations: DepositDestination[]; drawerBranchIds: number[]
}) {
  const branchName = branches[0]?.name ?? 'cabang nota'
  const block = branches.length > 1 ? 'Nota yang dipilih milik lebih dari satu cabang. Serahkan per cabang.'
    : !drawerBranchIds.includes(branches[0]?.id ?? -1) ? `${branchName} tidak punya laci kasir aktif.` : null
  return (
    <>
      <div>
        <span className="mb-1 block text-sm font-medium">Uangnya ke mana? <span className="text-red-600">*</span></span>
        <div className="flex flex-col gap-2 sm:flex-row" data-required data-filled={value.to ? 'true' : 'false'} data-required-message="Pilih tujuan uangnya dulu.">
          <button type="button" onClick={() => onChange({ ...value, to: 'FINANCE' })} className={choiceClass(value.to === 'FINANCE')}>Kas / rekening Finance</button>
          <button type="button" disabled={block != null} onClick={() => onChange({ ...value, to: 'BRANCH' })} className={choiceClass(value.to === 'BRANCH')}>
            Serahkan ke {branches.length === 1 ? branchName : 'cabang'}
          </button>
        </div>
        {block && <span className="mt-1 block text-xs text-muted-foreground">{block}</span>}
      </div>
      {value.to === 'FINANCE' && (
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Masuk ke Tempat Uang (dipegang Finance) <span className="text-red-600">*</span></span>
          <select required value={value.placeId} onChange={(e) => onChange({ ...value, placeId: e.target.value ? Number(e.target.value) : '' })} className={inputClass}>
            <option value="">— pilih tujuan —</option>
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>{d.name} ({d.kind === 'BANK' ? `Rekening${d.bankName ? ` ${d.bankName}` : ''}` : 'Tunai'}) · {d.branchName}</option>
            ))}
          </select>
          {destinations.length === 0 && <span className="mt-1 block text-xs text-red-600">Belum ada Tempat Uang aktif yang dipegang Finance (atur di Tempat Uang).</span>}
        </label>
      )}
      {value.to === 'BRANCH' && (
        <p className="rounded-md border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-blue-800 dark:text-blue-300">
          Piutang nota langsung dibayar. Uangnya <strong>menunggu diterima kasir {branchName}</strong> di POS, lalu ikut setoran shift kasir itu.
          Shift mereka tidak bisa ditutup sebelum uang ini diterima atau dilaporkan belum diterima.
        </p>
      )}
    </>
  )
}

// ── Tanda dan tombol di baris nota ───────────────────────────────────────────

const ANSWER = { CUSTOMER: 'kata penerimanya: dari konsumen', DRIVER: 'kata penerimanya: dari driver' }
const answerText = (d: DirectPayment) => d.answer ? ANSWER[d.answer] : d.kind === 'DEPOSIT' ? 'potong deposit otomatis, tidak ditanyakan' : 'tidak ditanyakan'

/** Pembayaran di luar Uang Driver untuk nota ini dan tombol-tombol untuk membereskannya. */
export function NoteExtras({ target, onOpen }: { target: NoteTarget; onOpen: (dialog: NoteDialog) => void }) {
  const direct = target.note.direct ?? []
  const pending = direct.some((d) => d.pending)
  const open = (kind: NoteDialog['kind']) => () => onOpen({ kind, target })
  return (
    <div className="mt-0.5 w-full space-y-1">
      {direct.map((d) => (
        <p key={d.key} className={d.pending ? 'text-amber-800 dark:text-amber-300' : 'text-muted-foreground'}>
          Sudah ada pembayaran <span className="font-semibold tabular-nums">{formatRupiah(d.amount)}</span> di kasir/BO ({formatWIB(d.at)}, {d.byName ?? '-'}, {d.methodName})
          {' '}— {answerText(d)}{d.choice === 'SAME' ? ' · dipilih: uang yang sama' : d.choice === 'OTHER' ? ' · dipilih: uang lain' : ''}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {pending && <button type="button" onClick={open('DECIDE')} className={btnPrimary}>Pilih: uang yang sama / uang lain</button>}
        <button type="button" onClick={open('WRONG')} className={linkClass}>Catatan driver salah</button>
        {target.payment.kind === 'CASH' && <button type="button" onClick={open('OLD_NOTE')} className={linkClass}>Untuk nota lama</button>}
      </div>
    </div>
  )
}

function NoteSummary({ trip, payment, note, share }: NoteTarget) {
  return (
    <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
      <p><span className="font-medium">{note.number}</span> · {payment.store}{note.branchName ? ` · ${note.branchName}` : ''}</p>
      <p>Catatan driver: {payment.methodLabel} <span className="font-semibold tabular-nums">{formatRupiah(share)}</span></p>
      <p className="text-xs text-muted-foreground">{trip.carrierName ?? '-'} · trip {trip.tripNumber} · {formatWIB(payment.recordedAt)}</p>
    </div>
  )
}

export function ReasonField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">Alasan <span className="text-red-600">*</span></span>
      <input required minLength={CORRECTION_REASON_MIN} maxLength={255} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} placeholder={placeholder} />
    </label>
  )
}

export function FormEnd({ error, busy, label, onClose }: { error: string | null; busy: boolean; label: string; onClose: () => void }) {
  return (
    <>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} disabled={busy} className={btnSecondary}>Tutup</button>
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Menyimpan…' : label}</button>
      </div>
    </>
  )
}

/** Simpan satu jendela: pesan gagal tampil di jendela, berhasil menutup jendela dan memuat ulang. */
export function useSave(onDone: (text: string) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save(url: string, body: unknown, text: (data: Record<string, unknown>) => string) {
    setBusy(true)
    setError(null)
    const { ok, data } = await postJson(url, body)
    setBusy(false)
    if (!ok) { setError(String(data.error)); return }
    onDone(text(data))
  }
  return { busy, error, setError, save }
}

type ModalProps = { target: NoteTarget; onClose: () => void; onDone: (text: string) => void }
type MoneyProps = ModalProps & { destinations: DepositDestination[]; drawerBranchIds: number[] }

function DecideModal({ target, onClose, onDone }: ModalProps) {
  const pending = (target.note.direct ?? []).filter((d) => d.pending)
  const paid = pending.reduce((a, d) => a + d.amount, 0)
  const [choice, setChoice] = useState<'SAME' | 'OTHER' | null>(null)
  const { busy, error, save } = useSave(onDone)
  const rest = Math.max(0, target.share - paid)
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!choice) return
    save('/api/bo/deposits/driver-money/decide', { ...noteKey(target), choice, keys: pending.map((d) => d.key) }, (data) => choice === 'SAME'
      ? `Nota ${target.note.number}: uang yang sama. Catatan driver ${formatRupiah(Number(data.closed))} ditutup dan tidak dihitung lagi.`
      : `Nota ${target.note.number}: uang lain. Uang dari driver sekarang bisa diterima seperti biasa.`)
  }
  return (
    <Modal title={`Nota ${target.note.number}: uang yang sama?`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <NoteSummary {...target} />
        <ul className="space-y-1 text-sm">
          {pending.map((d) => (
            <li key={d.key}>Dibayar di kasir/BO: <span className="font-semibold tabular-nums">{formatRupiah(d.amount)}</span> · {d.methodName} · {d.byName ?? '-'} · {formatWIB(d.at)}
              <span className="block text-xs text-muted-foreground">{answerText(d)}</span></li>
          ))}
        </ul>
        <div className="flex flex-col gap-2" data-required data-filled={choice ? 'true' : 'false'} data-required-message="Pilih salah satu dulu.">
          <button type="button" onClick={() => setChoice('SAME')} className={choiceClass(choice === 'SAME')}>
            Uang yang sama
            <span className="block text-xs font-normal text-muted-foreground">Uang dari driver itulah yang sudah dibayarkan di kasir/BO. Catatan driver ditutup, tidak dihitung lagi{rest > 0 ? `; sisanya ${formatRupiah(rest)} tetap menunggu` : ''}.</span>
          </button>
          <button type="button" onClick={() => setChoice('OTHER')} className={choiceClass(choice === 'OTHER')}>
            Uang lain
            <span className="block text-xs font-normal text-muted-foreground">Konsumen memang membayar dua kali. Uang dari driver tetap ditagih ke driver dan diterima di sini.</span>
          </button>
        </div>
        <FormEnd error={error} busy={busy} label="Simpan pilihan" onClose={onClose} />
      </form>
    </Modal>
  )
}

function WrongRecordModal({ target, methods, destinations, drawerBranchIds, onClose, onDone }: MoneyProps & { methods: TransferMethodChoice[] }) {
  const { payment, note, share } = target
  const isTransfer = payment.kind === 'TRANSFER'
  const [kind, setKind] = useState<'TO_TRANSFER' | 'NOT_ARRIVED' | 'TO_CASH' | null>(isTransfer ? null : 'TO_TRANSFER')
  const [methodId, setMethodId] = useState<number | ''>('')
  const [amount, setAmount] = useState(isTransfer ? formatRupiahInput(String(share)) : '')
  const [cash, setCash] = useState('')
  const [money, setMoney] = useState<MoneyTarget>(() => initialMoneyTarget(destinations))
  const [reason, setReason] = useState('')
  const { busy, error, setError, save } = useSave(onDone)
  const choices = methods.filter((m) => note.branchId != null && m.branchIds.includes(note.branchId))
  const paid = parseRupiahInput(amount)
  const counted = parseRupiahInput(cash)
  const short = kind === 'TO_CASH' && paid != null && cash !== '' && counted != null ? Math.max(0, paid - counted) : 0

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!kind) return
    const base = { ...noteKey(target), reason }
    if (kind === 'NOT_ARRIVED') {
      save('/api/bo/deposits/driver-money/correct', { ...base, kind }, () =>
        `Nota ${note.number}: catatan transfer ${formatRupiah(share)} ditutup. Nota kembali jadi piutang biasa dan bisa ditagih lagi ke toko.`)
      return
    }
    if (paid == null || paid <= 0 || paid > share) { setError(`Jumlah uang harus lebih dari 0 dan paling banyak ${formatRupiah(share)}.`); return }
    if (kind === 'TO_TRANSFER') {
      save('/api/bo/deposits/driver-money/correct', { ...base, kind, paymentMethodId: methodId, amount: paid }, (data) =>
        `Nota ${note.number}: transfer ${formatRupiah(paid)} diterima (${String(data.receiptNumber)}). Cocokkan rekeningnya di tab Non-tunai.`)
      return
    }
    if (counted == null || counted > paid) { setError('Uang dihitung tidak boleh melebihi uang dari toko.'); return }
    if (!moneyTargetReady(money)) return
    save('/api/bo/deposits/driver-money/correct', { ...base, kind, amount: paid, cash: counted, moneyPlaceId: moneyTargetPlace(money) }, (data) =>
      `Nota ${note.number}: tunai ${formatRupiah(counted)} diterima (${String(data.receiptNumber)})${short ? ` · kurang serah ${formatRupiah(short)} atas nama ${target.trip.carrierName ?? 'driver'}` : ''}.`)
  }

  return (
    <Modal title={`Catatan driver salah: ${note.number}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <NoteSummary {...target} />
        {isTransfer ? (
          <>
            <p className="text-xs text-muted-foreground">Uangnya ada di mutasi, hanya fotonya yang tidak ada? Tutup jendela ini dan tekan <strong>Terima transfer</strong>; foto tidak wajib.</p>
            <div className="flex flex-col gap-2" data-required data-filled={kind ? 'true' : 'false'} data-required-message="Pilih salahnya di mana dulu.">
              <button type="button" onClick={() => setKind('NOT_ARRIVED')} className={choiceClass(kind === 'NOT_ARRIVED')}>
                Katanya transfer, tetapi uangnya belum ada di rekening
                <span className="block text-xs font-normal text-muted-foreground">Catatan driver ditutup, nota kembali jadi piutang biasa dan ditagih lagi ke toko.</span>
              </button>
              <button type="button" onClick={() => setKind('TO_CASH')} className={choiceClass(kind === 'TO_CASH')}>
                Driver salah pilih: sebenarnya tunai
                <span className="block text-xs font-normal text-muted-foreground">Uangnya dihitung dan diterima seperti tunai biasa.</span>
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm">Driver mencatat tunai, ternyata toko <strong>transfer</strong> dan uangnya <strong>sudah ada di mutasi bank</strong>. Nota dibayar dengan transfer itu, dan driver tidak ditagih untuk jumlah ini.</p>
        )}
        {kind === 'NOT_ARRIVED' && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            Tanyakan dulu ke tokonya sebelum menyimpan: sudah transfer ke rekening mana, atau uangnya diberikan ke driver.
          </p>
        )}
        {kind === 'TO_TRANSFER' && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Masuk ke rekening (metode bayar) <span className="text-red-600">*</span></span>
            <select required value={methodId} onChange={(e) => setMethodId(e.target.value ? Number(e.target.value) : '')} className={inputClass}>
              <option value="">— pilih rekening penerima —</option>
              {choices.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {choices.length === 0 && <span className="mt-1 block text-xs text-red-600">Belum ada metode bayar yang ditautkan ke rekening di cabang nota ini (atur di Metode bayar per toko).</span>}
          </label>
        )}
        {(kind === 'TO_TRANSFER' || kind === 'TO_CASH') && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{kind === 'TO_TRANSFER' ? 'Uang yang masuk menurut mutasi bank' : 'Uang yang dibayar toko ke driver'} <span className="text-red-600">*</span></span>
            <input required inputMode="numeric" value={amount} placeholder="0" onChange={(e) => setAmount(formatRupiahInput(e.target.value))} className={numberClass} />
            <span className="mt-1 block text-xs text-muted-foreground">Paling banyak {formatRupiah(share)}. Bila kurang, sisanya tetap menunggu di daftar sebagai {isTransfer ? 'transfer' : 'tunai yang dibawa driver'}.</span>
          </label>
        )}
        {kind === 'TO_CASH' && (
          <>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Uang yang benar-benar diterima (hitung fisik) <span className="text-red-600">*</span></span>
              <input required inputMode="numeric" value={cash} placeholder="0" onChange={(e) => setCash(formatRupiahInput(e.target.value))} className={numberClass} />
              {short > 0 && <span className="mt-1 block text-xs text-amber-800 dark:text-amber-300">Kurang serah {formatRupiah(short)} dicatat atas nama {target.trip.carrierName ?? 'driver'}.</span>}
            </label>
            <MoneyTargetField value={money} onChange={setMoney} branches={[{ id: note.branchId, name: note.branchName ?? 'cabang nota' }]}
              destinations={destinations} drawerBranchIds={drawerBranchIds} />
          </>
        )}
        <ReasonField value={reason} onChange={setReason} placeholder="mis. toko kirim bukti transfer ke kantor" />
        <FormEnd error={error} busy={busy} label={kind === 'NOT_ARRIVED' ? 'Tutup catatan driver' : 'Simpan dan terima'} onClose={onClose} />
      </form>
    </Modal>
  )
}

function OldNoteModal({ target, destinations, drawerBranchIds, onClose, onDone }: MoneyProps) {
  const { note, share } = target
  const [options, setOptions] = useState<{ notes: OldNote[]; carried: OldNote[] } | null>(null)
  const [amount, setAmount] = useState(formatRupiahInput(String(share)))
  const [parts, setParts] = useState<Record<number, string>>({})
  const [cash, setCash] = useState('')
  const [money, setMoney] = useState<MoneyTarget>(() => initialMoneyTarget(destinations))
  const [reason, setReason] = useState('')
  const { busy, error, setError, save } = useSave(onDone)

  const spread = (total: number, notes: OldNote[]) => Object.fromEntries(
    oldestFirst(total, notes).lines.map((l) => [l.debtId, formatRupiahInput(String(l.amount))]))
  useEffect(() => {
    let active = true
    fetch(`/api/bo/deposits/driver-money/old-notes?transactionId=${note.transactionId}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error ?? 'Gagal memuat nota lama')
        if (!active) return
        setOptions(data)
        setParts(spread(share, data.notes))
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Gagal memuat nota lama'))
    return () => { active = false }
  }, [note.transactionId, share, setError])

  const total = parseRupiahInput(amount) ?? 0
  const counted = parseRupiahInput(cash)
  const chosen = (options?.notes ?? []).map((n) => ({ note: n, amount: parseRupiahInput(parts[n.debtId] ?? '') ?? 0 })).filter((x) => x.amount > 0)
  const allocated = chosen.reduce((a, x) => a + x.amount, 0)
  const deposit = total - allocated
  const short = cash !== '' && counted != null ? Math.max(0, total - counted) : 0
  const branches = [...new Map([
    ...chosen.map((x) => [x.note.branchId, x.note.branchName] as const),
    ...(deposit > 0 && note.branchId != null ? [[note.branchId, note.branchName ?? 'cabang nota'] as const] : []),
  ]).entries()].map(([id, name]) => ({ id, name }))

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!options || !moneyTargetReady(money)) return
    if (total <= 0 || total > share) { setError(`Uang yang dipindah harus lebih dari 0 dan paling banyak ${formatRupiah(share)}.`); return }
    const over = chosen.find((x) => x.amount > x.note.remaining)
    if (over) { setError(`Nota ${over.note.trxNumber}: paling banyak ${formatRupiah(over.note.remaining)}.`); return }
    if (deposit < 0) { setError(`Pembagian ke nota lama melebihi uangnya sebesar ${formatRupiah(-deposit)}.`); return }
    if (counted == null || counted > total) { setError('Uang dihitung tidak boleh melebihi uang yang dipindah.'); return }
    save('/api/bo/deposits/driver-money/old-notes', {
      ...noteKey(target), reason, amount: total, cash: counted, moneyPlaceId: moneyTargetPlace(money),
      allocations: chosen.map((x) => ({ debtId: x.note.debtId, amount: x.amount })),
    }, (data) => `${String(data.receiptNumber)}: ${formatRupiah(allocated)} dipakai membayar ${chosen.length} nota lama`
      + `${deposit > 0 ? `, ${formatRupiah(deposit)} masuk Deposit Pelanggan` : ''}. Nota ${note.number} tetap piutang sebesar yang belum dibayar`
      + `${short ? ` · kurang serah ${formatRupiah(short)} atas nama ${target.trip.carrierName ?? 'driver'}` : ''}.`)
  }

  return (
    <Modal title={`Uang ini untuk nota lama, bukan ${note.number}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <NoteSummary {...target} />
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Uang yang dipakai untuk nota lama <span className="text-red-600">*</span></span>
          <input required inputMode="numeric" value={amount} placeholder="0" className={numberClass}
            onChange={(e) => {
              const text = formatRupiahInput(e.target.value)
              setAmount(text)
              setParts(spread(parseRupiahInput(text) ?? 0, options?.notes ?? []))
            }} />
          <span className="mt-1 block text-xs text-muted-foreground">Paling banyak {formatRupiah(share)}. Bila kurang, sisanya tetap menunggu untuk nota {note.number}.</span>
        </label>
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-sm font-medium">Nota lama toko ini (tertua di atas)</p>
          {!options && !error && <p className="text-sm text-muted-foreground">Memuat…</p>}
          {options?.notes.length === 0 && <p className="text-sm text-muted-foreground">Tidak ada nota lama yang masih terbuka.</p>}
          {options?.notes.map((n) => (
            <label key={n.debtId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="min-w-0 flex-1"><span className="font-medium">{n.trxNumber}</span> · {n.branchName}
                <span className="block text-xs text-muted-foreground">{formatWIB(n.createdAt)} · sisa {formatRupiah(n.remaining)}</span></span>
              <input inputMode="numeric" value={parts[n.debtId] ?? ''} placeholder="0" aria-label={`Bagian nota ${n.trxNumber}`}
                onChange={(e) => setParts((v) => ({ ...v, [n.debtId]: formatRupiahInput(e.target.value) }))} className={`${numberClass} max-w-36`} />
            </label>
          ))}
          {!!options?.carried.length && (
            <p className="text-xs text-muted-foreground">Tidak bisa dipilih karena uangnya sendiri masih dibawa driver: {options.carried.map((n) => n.trxNumber).join(', ')}.</p>
          )}
          {options && deposit > 0 && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Sisa {formatRupiah(deposit)} masuk <strong>Deposit Pelanggan</strong>. Hanya bisa bila toko ini tidak punya nota terbuka lain di {note.branchName ?? 'cabang itu'}.
            </p>
          )}
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Uang yang benar-benar diterima (hitung fisik) <span className="text-red-600">*</span></span>
          <input required inputMode="numeric" value={cash} placeholder="0" onChange={(e) => setCash(formatRupiahInput(e.target.value))} className={numberClass} />
          {short > 0 && <span className="mt-1 block text-xs text-amber-800 dark:text-amber-300">Kurang serah {formatRupiah(short)} dicatat atas nama {target.trip.carrierName ?? 'driver'}.</span>}
        </label>
        <MoneyTargetField value={money} onChange={setMoney} branches={branches} destinations={destinations} drawerBranchIds={drawerBranchIds} />
        <ReasonField value={reason} onChange={setReason} placeholder="mis. toko titip bayar nota bulan lalu" />
        <FormEnd error={error} busy={busy} label="Simpan dan terima" onClose={onClose} />
      </form>
    </Modal>
  )
}

export function NoteDialogs({ dialog, methods, destinations, drawerBranchIds, onClose, onDone }: {
  dialog: NoteDialog; methods: TransferMethodChoice[]; destinations: DepositDestination[]; drawerBranchIds: number[]
  onClose: () => void; onDone: (text: string) => void
}) {
  const props = { target: dialog.target, onClose, onDone }
  if (dialog.kind === 'DECIDE') return <DecideModal {...props} />
  if (dialog.kind === 'WRONG') return <WrongRecordModal {...props} methods={methods} destinations={destinations} drawerBranchIds={drawerBranchIds} />
  return <OldNoteModal {...props} destinations={destinations} drawerBranchIds={drawerBranchIds} />
}

// ── Catatan driver yang ditutup / dikoreksi ──────────────────────────────────

export function CancelMarkModal({ mark, onClose, onDone }: { mark: DriverMoneyMarkRow; onClose: () => void; onDone: (text: string) => void }) {
  const [reason, setReason] = useState('')
  const { busy, error, save } = useSave(onDone)
  function submit(e: React.FormEvent) {
    e.preventDefault()
    save(`/api/bo/deposits/driver-money/marks/${mark.id}/cancel`, { reason }, () => mark.amount > 0
      ? `Nota ${mark.trxNumber}: catatan driver ${formatRupiah(mark.amount)} terbuka lagi di Belum diterima.`
      : `Nota ${mark.trxNumber}: pilihan dibatalkan, pilih lagi uang yang sama atau uang lain.`)
  }
  return (
    <Modal title={`Batalkan: ${mark.trxNumber}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm">{DRIVER_MONEY_MARK_LABEL[mark.kind]}{mark.amount > 0 && <> · <span className="font-semibold tabular-nums">{formatRupiah(mark.amount)}</span></>}</p>
        <p className="text-sm text-muted-foreground">
          {mark.amount > 0 ? 'Uang ini kembali ke Belum diterima dan ditagih lagi ke driver. Pembayaran di kasir/BO tidak ikut batal.' : 'Nota ini menunggu pilihan lagi.'}
        </p>
        <ReasonField value={reason} onChange={setReason} placeholder="mis. salah pilih" />
        <FormEnd error={error} busy={busy} label="Batalkan" onClose={onClose} />
      </form>
    </Modal>
  )
}

export function MarkList({ marks, onCancel }: { marks: DriverMoneyMarkRow[]; onCancel: (mark: DriverMoneyMarkRow) => void }) {
  if (marks.length === 0) return <p className="text-sm text-muted-foreground">Belum ada catatan driver yang ditutup atau dikoreksi 30 hari terakhir.</p>
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
      {marks.map((m) => (
        <li key={m.id} className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-3 py-2 ${m.status === 'ACTIVE' ? '' : 'opacity-60'}`}>
          <div className="min-w-0">
            <p className={m.status === 'ACTIVE' ? '' : 'line-through'}>
              <span className="font-medium">{m.trxNumber}</span> · {m.store} · {DRIVER_MONEY_MARK_LABEL[m.kind]}
              {m.amount > 0 && <> · <span className="font-semibold tabular-nums">{formatRupiah(m.amount)}</span></>}
            </p>
            <p className="text-xs text-muted-foreground">
              Driver {m.carrierName ?? '-'} · {m.tripNumber} · oleh {m.byName ?? '-'} {formatWIB(m.at)}{m.reason ? ` · alasan: ${m.reason}` : ''}
            </p>
            {m.status === 'CANCELLED' && <p className="text-xs text-red-600">Dibatalkan {m.voidedByName ?? ''}: {m.voidReason}</p>}
            {m.status === 'RELEASED' && <p className="text-xs text-red-600">Terbuka lagi karena {m.receiptNumber ? `${m.receiptNumber} dibatalkan` : 'pembayaran di kasir/BO dibatalkan'}.</p>}
          </div>
          {m.canCancel ? <button type="button" onClick={() => onCancel(m)} className="text-xs text-red-600 hover:underline">Batalkan</button>
            : m.status === 'ACTIVE' && m.receiptNumber && <span className="text-xs text-muted-foreground">{m.receiptNumber} · batalkan di Sudah diterima</span>}
        </li>
      ))}
    </ul>
  )
}

export function MarksHeading({ count }: { count: number }) {
  return <h2 className="mb-2 text-sm font-semibold">Catatan driver yang ditutup / dikoreksi — 30 hari terakhir ({count}) <NewBadge feature="fitur/uang-driver-tanya-tandai" /></h2>
}
