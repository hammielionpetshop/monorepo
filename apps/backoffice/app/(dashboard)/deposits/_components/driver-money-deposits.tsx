'use client'

import { useEffect, useState } from 'react'
import { formatRupiah, formatWIB } from '@petshop/shared'
import { formatRupiahInput, parseRupiahInput } from '@/lib/number-input'
import { oldestFirst, type StoreDeposit } from '@/lib/services/driver-money-rules'
import type { StoreDepositOptions } from '@/lib/services/driver-money-deposits'
import type { OldNote } from '@/lib/services/driver-money-corrections'
import type { DepositDestination } from '@/lib/services/deposit-queries'
import { NewBadge } from '@/components/ui/new-badge'
import { Modal, btnPrimary, inputClass } from './deposit-forms'
import {
  FormEnd, MoneyTargetField, ReasonField, initialMoneyTarget, moneyTargetPlace, moneyTargetReady, numberClass, useSave, type MoneyTarget,
} from './driver-money-corrections'

// Tab Uang Driver: titipan toko untuk nota lama (spec 2026-12-16-kunci-piutang-lewat-driver §Tahap 2). Bila susunannya diubah, ubah juga
// driver-money-guide.tsx.

export type DepositDialog = { kind: 'RECEIVE' | 'CLOSE'; deposit: StoreDeposit }

/** Titipan yang belum diterima; trip yang belum selesai tampil terkunci. */
export function StoreDepositList({ deposits, onOpen }: { deposits: StoreDeposit[]; onOpen: (dialog: DepositDialog) => void }) {
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold">Titipan toko untuk nota lama ({deposits.length}) <NewBadge feature="fitur/titip-bayar-nota-lama" /></h2>
        {deposits.length > 0 && <span className="text-xs text-muted-foreground">Tunai {formatRupiah(deposits.reduce((a, d) => a + d.amount, 0))}</span>}
      </div>
      {deposits.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada titipan toko yang menunggu diterima.</p> : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
          {deposits.map((d) => (
            <li key={d.id} className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2 ${d.red ? 'bg-red-500/10' : ''}`}>
              <div className="min-w-0">
                <p><span className="font-medium">{d.store}</span> · <span className="font-semibold tabular-nums">{formatRupiah(d.amount)}</span></p>
                <p className={`text-xs ${d.red ? 'font-semibold text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                  {d.carrierName ?? 'Driver'} · {d.tripNumber} · dicatat {formatWIB(d.recordedAt)} ({d.days} hari)
                </p>
              </div>
              {d.tripDone ? (
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => onOpen({ kind: 'CLOSE', deposit: d })} className="text-xs text-primary hover:underline">Titipan salah catat</button>
                  <button type="button" onClick={() => onOpen({ kind: 'RECEIVE', deposit: d })} className={btnPrimary}>Terima titipan</button>
                </div>
              ) : <span className="text-xs text-amber-800 dark:text-amber-300">🔒 Trip belum Selesai</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type DialogProps = { deposit: StoreDeposit; onClose: () => void; onDone: (text: string) => void }

function ReceiveDepositModal({ deposit, destinations, drawerBranchIds, onClose, onDone }: DialogProps & { destinations: DepositDestination[]; drawerBranchIds: number[] }) {
  const [options, setOptions] = useState<StoreDepositOptions | null>(null)
  const [amount, setAmount] = useState(formatRupiahInput(String(deposit.amount)))
  const [parts, setParts] = useState<Record<number, string>>({})
  const [cash, setCash] = useState('')
  const [branchId, setBranchId] = useState<number | ''>(deposit.branches.length === 1 ? deposit.branches[0].id : '')
  const [money, setMoney] = useState<MoneyTarget>(() => initialMoneyTarget(destinations))
  const [reason, setReason] = useState('')
  const { busy, error, setError, save } = useSave(onDone)
  const url = `/api/bo/deposits/driver-money/store-deposits/${deposit.id}`

  const spread = (total: number, notes: OldNote[]) => Object.fromEntries(
    oldestFirst(total, notes).lines.map((l) => [l.debtId, formatRupiahInput(String(l.amount))]))
  useEffect(() => {
    let active = true
    fetch(url)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error ?? 'Gagal memuat nota toko')
        if (!active) return
        setOptions(data)
        setParts(spread(deposit.amount, data.notes))
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Gagal memuat nota toko'))
    return () => { active = false }
  }, [url, deposit.amount, setError])

  const total = parseRupiahInput(amount) ?? 0
  const counted = parseRupiahInput(cash)
  const chosen = (options?.notes ?? []).map((n) => ({ note: n, amount: parseRupiahInput(parts[n.debtId] ?? '') ?? 0 })).filter((x) => x.amount > 0)
  const allocated = chosen.reduce((a, x) => a + x.amount, 0)
  const left = total - allocated
  const short = cash !== '' && counted != null ? Math.max(0, total - counted) : 0
  const depositBranch = deposit.branches.find((b) => b.id === branchId)
  const branches = [...new Map([
    ...chosen.map((x) => [x.note.branchId, x.note.branchName] as const),
    ...(left > 0 && depositBranch ? [[depositBranch.id, depositBranch.name] as const] : []),
  ]).entries()].map(([id, name]) => ({ id, name }))

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!options || !moneyTargetReady(money)) return
    if (total <= 0) { setError('Uang dari toko harus lebih dari 0. Uangnya tidak ada? Pakai Titipan salah catat.'); return }
    const over = chosen.find((x) => x.amount > x.note.remaining)
    if (over) { setError(`Nota ${over.note.trxNumber}: paling banyak ${formatRupiah(over.note.remaining)}.`); return }
    if (left < 0) { setError(`Pembagian ke nota melebihi uangnya sebesar ${formatRupiah(-left)}.`); return }
    if (counted == null || counted > total) { setError('Uang dihitung tidak boleh melebihi uang dari toko. Bila toko memang menitip lebih banyak, betulkan dulu angka uang dari toko.'); return }
    save(url, {
      action: 'RECEIVE', amount: total, cash: counted, moneyPlaceId: moneyTargetPlace(money), depositBranchId: left > 0 ? branchId || null : null,
      allocations: chosen.map((x) => ({ debtId: x.note.debtId, amount: x.amount })), reason: total !== deposit.amount ? reason : null,
    }, (data) => `${String(data.receiptNumber)}: titipan ${deposit.store} diterima`
      + `${chosen.length ? `, ${formatRupiah(allocated)} membayar ${chosen.length} nota` : ''}`
      + `${left > 0 ? `, ${formatRupiah(left)} masuk Deposit Pelanggan` : ''}`
      + `${short ? ` · kurang serah ${formatRupiah(short)} atas nama ${deposit.carrierName ?? 'driver'}` : ''}.`)
  }

  return (
    <Modal title={`Terima titipan ${deposit.store}`} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded-md bg-muted/50 px-3 py-2 text-sm">
          <p>Dicatat driver: <span className="font-semibold tabular-nums">{formatRupiah(deposit.amount)}</span></p>
          <p className="text-xs text-muted-foreground">{deposit.carrierName ?? '-'} · trip {deposit.tripNumber} · {formatWIB(deposit.recordedAt)}</p>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Uang dari toko <span className="text-red-600">*</span></span>
          <input required inputMode="numeric" value={amount} placeholder="0" className={numberClass}
            onChange={(e) => {
              const text = formatRupiahInput(e.target.value)
              setAmount(text)
              setParts(spread(parseRupiahInput(text) ?? 0, options?.notes ?? []))
            }} />
          <span className="mt-1 block text-xs text-muted-foreground">Ubah hanya bila driver salah ketik. Uang yang hilang di jalan jangan dikurangi di sini; ketik di uang yang dihitung.</span>
        </label>
        {total !== deposit.amount && <ReasonField value={reason} onChange={setReason} placeholder="mis. driver salah ketik, kata toko 500.000" />}
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-sm font-medium">Dipakai membayar nota (tertua di atas)</p>
          {!options && !error && <p className="text-sm text-muted-foreground">Memuat…</p>}
          {options?.notes.length === 0 && <p className="text-sm text-muted-foreground">Tidak ada nota terbuka yang bisa dibayar.</p>}
          {options?.notes.map((n) => (
            <label key={n.debtId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="min-w-0 flex-1"><span className="font-medium">{n.trxNumber}</span> · {n.branchName}
                <span className="block text-xs text-muted-foreground">{formatWIB(n.createdAt)} · sisa {formatRupiah(n.remaining)}</span></span>
              <input inputMode="numeric" value={parts[n.debtId] ?? ''} placeholder="0" aria-label={`Bagian nota ${n.trxNumber}`}
                onChange={(e) => setParts((v) => ({ ...v, [n.debtId]: formatRupiahInput(e.target.value) }))} className={`${numberClass} max-w-36`} />
            </label>
          ))}
          {!!options?.carried.length && (
            <p className="text-xs text-muted-foreground">Belum bisa dipilih karena uangnya sendiri masih dibawa driver: {options.carried.map((n) => n.trxNumber).join(', ')}.</p>
          )}
          {options && left > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Sisa {formatRupiah(left)} masuk <strong>Deposit Pelanggan</strong>. Hanya bisa bila toko ini tidak punya nota terbuka lagi di cabang itu.
              </p>
              {deposit.branches.length > 1 && (
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">Deposit di cabang <span className="text-red-600">*</span></span>
                  <select required value={branchId} onChange={(e) => setBranchId(e.target.value ? Number(e.target.value) : '')} className={inputClass}>
                    <option value="">— pilih cabang —</option>
                    {deposit.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Uang yang benar-benar diterima (hitung fisik) <span className="text-red-600">*</span></span>
          <input required inputMode="numeric" value={cash} placeholder="0" onChange={(e) => setCash(formatRupiahInput(e.target.value))} className={numberClass} />
          {short > 0 && <span className="mt-1 block text-xs text-amber-800 dark:text-amber-300">Kurang serah {formatRupiah(short)} dicatat atas nama {deposit.carrierName ?? 'driver'}.</span>}
        </label>
        <MoneyTargetField value={money} onChange={setMoney} branches={branches} destinations={destinations} drawerBranchIds={drawerBranchIds} />
        <FormEnd error={error} busy={busy} label="Terima titipan" onClose={onClose} />
      </form>
    </Modal>
  )
}

function CloseDepositModal({ deposit, onClose, onDone }: DialogProps) {
  const [reason, setReason] = useState('')
  const { busy, error, save } = useSave(onDone)
  return (
    <Modal title={`Titipan salah catat: ${deposit.store}`} onClose={onClose} busy={busy}>
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault()
        save(`/api/bo/deposits/driver-money/store-deposits/${deposit.id}`, { action: 'CLOSE', reason }, () => `Titipan ${deposit.store} ${formatRupiah(deposit.amount)} ditutup karena salah catat.`)
      }}>
        <p className="text-sm">Pakai ini hanya bila toko <strong>tidak pernah</strong> menitipkan uang {formatRupiah(deposit.amount)} itu. Tanyakan ke toko dan {deposit.carrierName ?? 'driver'} dulu.</p>
        <p className="text-xs text-muted-foreground">Uangnya ada tetapi kurang? Tutup jendela ini, tekan Terima titipan, lalu ketik uang yang dihitung supaya tercatat kurang serah.</p>
        <ReasonField value={reason} onChange={setReason} placeholder="mis. kata toko tidak menitip uang" />
        <FormEnd error={error} busy={busy} label="Tutup titipan ini" onClose={onClose} />
      </form>
    </Modal>
  )
}

export function StoreDepositDialogs({ dialog, ...props }: {
  dialog: DepositDialog; destinations: DepositDestination[]; drawerBranchIds: number[]; onClose: () => void; onDone: (text: string) => void
}) {
  return dialog.kind === 'RECEIVE' ? <ReceiveDepositModal deposit={dialog.deposit} {...props} />
    : <CloseDepositModal deposit={dialog.deposit} onClose={props.onClose} onDone={props.onDone} />
}
