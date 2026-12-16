'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatWIB } from '@petshop/shared'
import TransactionDetailModal from '../../../../../transactions/_components/transaction-detail-modal'
import { ProofPhotoField } from '@/components/ui/proof-photo-field'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import { isNonCashMethod } from '@/lib/proof-photo'
import { digitsOnly, formatRupiahInput } from '@/lib/number-input'
import { alokasiPembayaranHutang } from '@/lib/debt-payment-alloc'
import { isOverdue } from '../../../_lib/group-by-customer'
import type { ReceivableRow, PaymentMethod } from '../../../_components/types'
import { useDriverMoneyQuestion } from '@/components/driver-money-question'
import { DriverDepositNotice } from '@/components/driver-deposit-notice'
import { BoDebtGuide } from '@/components/debt-payment-guide'
import { NewBadge } from '@/components/ui/new-badge'
import CustomerDepositPanel, { type DepositEntry } from './customer-deposit-panel'

/** Satu baris buku pemutihan (Tahap 3). RETURN = potongan retur atas bagian yang diputihkan (angka negatif). */
export interface WriteOffEntry {
  id: number
  kind: string
  amount: number
  reason: string
  createdAt: Date | string
  createdByName: string | null
  voidedAt: Date | string | null
  voidedByName: string | null
  voidReason: string | null
  trxNumber: string | null
  debtNote: string | null
}

interface Props {
  customerId: number
  customerName: string
  rows: ReceivableRow[]
  paymentMethods: PaymentMethod[]
  writeOffs: WriteOffEntry[]
  /** Owner/GM saja (keputusan owner 4 Des). */
  canWriteOff: boolean
  /** Cabang halaman ini; null = piutang lama tanpa cabang (deposit tidak tersedia). */
  branchId: number | null
  /** Tahap 4a: saldo deposit pelanggan di cabang ini + riwayat isi deposit. */
  depositBalance: number
  depositEntries: DepositEntry[]
}

type WriteOffMode = 'WITH_PAYMENT' | 'ONLY'

const IDR = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

function formatDateOnly(value: Date | string | null): string {
  return formatWIB(value, { day: '2-digit', month: 'short', year: 'numeric' })
}

function noteLabel(r: ReceivableRow): string {
  return r.trxNumber ?? (r.note ? `Manual: ${r.note}` : 'Piutang manual')
}

export default function CustomerReceivableWorkClient({
  customerId,
  customerName,
  rows,
  paymentMethods,
  writeOffs,
  canWriteOff,
  branchId,
  depositBalance,
  depositEntries,
}: Props) {
  const driverQuestion = useDriverMoneyQuestion()
  const router = useRouter()

  // Nota paling lama di atas: urutan yang sama dengan pembagian uang.
  const notes = useMemo(
    () =>
      [...rows].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id
      ),
    [rows]
  )

  // Keputusan owner 4 Des: awalnya tidak ada yang tercentang, karyawan memilih sendiri.
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [amount, setAmount] = useState('')
  const [methodId, setMethodId] = useState<number | ''>(paymentMethods[0]?.id ?? '')
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [confirmShort, setConfirmShort] = useState(false)
  const [confirmOver, setConfirmOver] = useState(false)
  const [detailTrx, setDetailTrx] = useState<string | null>(null)
  const [writeOffMode, setWriteOffMode] = useState<WriteOffMode | null>(null)
  const [writeOffReason, setWriteOffReason] = useState('')
  const [writeOffError, setWriteOffError] = useState<string | null>(null)
  const [voidTarget, setVoidTarget] = useState<WriteOffEntry | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState<string | null>(null)

  const showsPhoto = isNonCashMethod(paymentMethods.find((m) => m.id === methodId))

  // Sesudah data dimuat ulang, buang centang nota yang sudah tidak ada (lunas).
  useEffect(() => {
    setChecked((prev) => {
      const ids = new Set(notes.map((n) => n.id))
      const next = new Set([...prev].filter((id) => ids.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [notes])

  const selected = useMemo(() => notes.filter((n) => checked.has(n.id)), [notes, checked])
  const selectedTotal = useMemo(() => selected.reduce((s, n) => s + n.remainingAmount, 0), [selected])
  const totalRemaining = useMemo(() => notes.reduce((s, n) => s + n.remainingAmount, 0), [notes])
  const amountNum = amount ? parseInt(amount, 10) : 0

  const plan = useMemo(() => alokasiPembayaranHutang(selected, amountNum), [selected, amountNum])
  const allocById = useMemo(() => new Map(plan.alokasi.map((a) => [a.debtId, a])), [plan])
  const shortBy = selectedTotal - amountNum
  const overBy = amountNum - selectedTotal
  // Keputusan owner 5 Des: kelebihan melunasi nota lain cabang ini yang belum dicentang (tertua) dulu, sisanya deposit.
  const overToOtherNotes = overBy > 0 ? Math.min(overBy, totalRemaining - selectedTotal) : 0
  const overToDeposit = overBy > 0 ? overBy - overToOtherNotes : 0

  const allChecked = notes.length > 0 && checked.size === notes.length

  function toggle(id: number) {
    setFormError(null)
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setFormError(null)
    setChecked(allChecked ? new Set() : new Set(notes.map((n) => n.id)))
  }

  function validate(): string | null {
    if (selected.length === 0) return 'Centang dulu nota yang dibayar pelanggan'
    if (!amountNum || amountNum <= 0) return 'Isi uang yang diterima'
    if (overBy > 0 && branchId === null) {
      return `Uang diterima lebih ${IDR.format(overBy)} dari total nota yang dicentang. Piutang lama tanpa cabang tidak bisa memakai deposit — kurangi nominal.`
    }
    if (!methodId) return 'Pilih metode pembayaran'
    if (photoUploading) return 'Tunggu foto selesai diunggah'
    return null
  }

  function handleSave() {
    const err = validate()
    if (err) {
      setFormError(err)
      return
    }
    setFormError(null)
    if (shortBy > 0) {
      setConfirmShort(true)
      return
    }
    if (overBy > 0) {
      setConfirmOver(true)
      return
    }
    void submit()
  }

  function handleWriteOffOnly() {
    if (selected.length === 0) {
      setFormError('Centang dulu nota yang akan diputihkan')
      return
    }
    if (amountNum > 0) {
      setFormError('Ada uang diterima: pakai "Simpan Pembayaran" lalu pilih "Simpan & putihkan sisanya". Untuk memutihkan tanpa uang, kosongkan Uang Diterima.')
      return
    }
    setFormError(null)
    setWriteOffReason('')
    setWriteOffError(null)
    setWriteOffMode('ONLY')
  }

  function closeWriteOff() {
    setWriteOffMode(null)
    setWriteOffError(null)
  }

  async function submitWriteOffOnly() {
    if (submitting) return
    if (!writeOffReason.trim()) {
      setWriteOffError('Alasan pemutihan wajib diisi')
      return
    }
    setSubmitting(true)
    setWriteOffError(null)
    try {
      const res = await fetch(`/api/bo/customers/${customerId}/debts/write-off`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ debtIds: selected.map((n) => n.id), reason: writeOffReason.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setWriteOffError(typeof data.error === 'string' ? data.error : 'Terjadi kesalahan')
        if (res.status === 409) router.refresh()
        return
      }
      setWriteOffMode(null)
      setSuccessMsg(`${data.count} nota diputihkan, total ${IDR.format(Number(data.total) || 0)} dicatat sebagai beban "Piutang diputihkan".`)
      setChecked(new Set())
      router.refresh()
    } catch {
      setWriteOffError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSubmitting(false)
    }
  }

  async function submitVoid() {
    if (!voidTarget || submitting) return
    if (!voidReason.trim()) {
      setVoidError('Alasan pembatalan wajib diisi')
      return
    }
    setSubmitting(true)
    setVoidError(null)
    try {
      const res = await fetch(`/api/bo/customers/${customerId}/debts/write-offs/${voidTarget.id}/void`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: voidReason.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setVoidError(typeof data.error === 'string' ? data.error : 'Terjadi kesalahan')
        return
      }
      setVoidTarget(null)
      setSuccessMsg(`Pemutihan ${IDR.format(voidTarget.amount)} dibatalkan — sisa itu kembali menjadi piutang.`)
      router.refresh()
    } catch {
      setVoidError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSubmitting(false)
    }
  }

  async function submit(writeOffRemainder = false) {
    setConfirmShort(false)
    setConfirmOver(false)
    if (submitting) return
    if (writeOffRemainder && !writeOffReason.trim()) {
      setWriteOffError('Alasan pemutihan wajib diisi')
      return
    }
    setSubmitting(true)
    setFormError(null)
    try {
      const res = await driverQuestion.send(`/api/bo/customers/${customerId}/debts/pay-bulk`, {
        amount: amountNum,
        paymentMethodId: Number(methodId),
        note: note.trim() || undefined,
        proofPhotoUrl: showsPhoto ? photo ?? undefined : undefined,
        debtIds: selected.map((n) => n.id),
        writeOffRemainder: writeOffRemainder ? { reason: writeOffReason.trim() } : undefined,
        overpayToDeposit: overBy > 0 && branchId !== null ? { branchId } : undefined,
      })
      if (!res) return
      const data = res.data
      if (!res.ok) {
        const msg = typeof data.error === 'string' ? data.error : 'Terjadi kesalahan'
        if (writeOffRemainder) setWriteOffError(msg)
        else setFormError(msg)
        if (res.status === 409) router.refresh()
        return
      }
      setWriteOffMode(null)
      const settled = typeof data.settledCount === 'number' ? data.settledCount : 0
      const touched = typeof data.touchedCount === 'number' ? data.touchedCount : 0
      const partial = touched - settled
      const woCount = Number(data.writtenOffCount) || 0
      const otherPaid = Number(data.otherDebtsPaid) || 0
      const deposited = Number(data.deposited) || 0
      setSuccessMsg(
        `Pembayaran ${IDR.format(amountNum)} tersimpan` +
          (woCount > 0
            ? `; sisa ${woCount} nota (${IDR.format(Number(data.writtenOffTotal) || 0)}) diputihkan jadi beban.`
            : `: ${settled} nota lunas` + (partial > 0 ? `, ${partial} nota masih bersisa (menggantung).` : '.')) +
          (otherPaid > 0 ? ` Kelebihan ${IDR.format(otherPaid)} melunasi nota lain yang belum dicentang.` : '') +
          (deposited > 0 ? ` ${IDR.format(deposited)} masuk deposit (saldo ${IDR.format(Number(data.depositBalance) || 0)}).` : '')
      )
      setAmount('')
      setNote('')
      setPhoto(null)
      setChecked(new Set())
      router.refresh()
    } catch {
      if (writeOffRemainder) setWriteOffError('Terjadi kesalahan jaringan, silakan coba lagi')
      else setFormError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSubmitting(false)
    }
  }

  const shortNotes = plan.alokasi.filter((a) => a.remainingAmountBaru > 0)
  const untouched = selected.filter((n) => !allocById.has(n.id))

  return (
    <div className="space-y-6">
      {driverQuestion.dialog}
      <BoDebtGuide />
      {successMsg && (
        <div role="status" aria-live="polite" className="px-4 py-3 rounded-md text-sm bg-green-50 border border-green-200 text-green-800">
          {successMsg}
          {notes.length === 0 && (
            <>
              {' '}Semua piutang pelanggan ini di cabang ini sudah lunas.{' '}
              <Link href="/reports/receivables" className="underline font-medium">
                Kembali ke Laporan Piutang
              </Link>
            </>
          )}
        </div>
      )}

      <DriverDepositNotice customerId={customerId} />

      {branchId !== null && (
        <CustomerDepositPanel
          customerId={customerId}
          customerName={customerName}
          branchId={branchId}
          balance={depositBalance}
          entries={depositEntries}
          openDebtTotal={totalRemaining}
          paymentMethods={paymentMethods}
          canVoid={canWriteOff}
          onSaved={(msg) => { setSuccessMsg(msg); setChecked(new Set()) }}
        />
      )}

      {notes.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
          Tidak ada nota yang belum lunas untuk {customerName} di cabang ini.
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-border bg-card p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Total sisa piutang</p>
                <p className="text-lg font-semibold">{IDR.format(totalRemaining)}</p>
                <p className="text-xs text-muted-foreground">{notes.length} nota belum lunas</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Nota dicentang</p>
                <p className="text-lg font-semibold">{IDR.format(selectedTotal)}</p>
                <p className="text-xs text-muted-foreground">{selected.length} nota</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Uang diterima</p>
                <p className="text-lg font-semibold">{IDR.format(amountNum)}</p>
                {amountNum > 0 && selected.length > 0 && shortBy > 0 && (
                  <p className="text-xs text-amber-700">Kurang {IDR.format(shortBy)} — sisanya tetap piutang</p>
                )}
                {amountNum > 0 && selected.length > 0 && overBy > 0 && (
                  <p className={`text-xs ${branchId === null ? 'text-destructive' : 'text-green-700'}`}>
                    Lebih {IDR.format(overBy)} dari nota dicentang
                    {branchId !== null &&
                      ` — ${overToOtherNotes > 0 ? `${IDR.format(overToOtherNotes)} ke nota lain, ` : ''}${IDR.format(overToDeposit)} jadi deposit`}
                  </p>
                )}
              </div>
            </div>

            {formError && (
              <div role="alert" aria-live="assertive" className="px-3 py-2 rounded-md text-sm bg-destructive/10 border border-destructive/20 text-destructive">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Uang Diterima <span className="text-destructive">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatRupiahInput(amount)}
                    onChange={(e) => { setAmount(digitsOnly(e.target.value)); setFormError(null) }}
                    placeholder="Masukkan nominal"
                    required
                    data-required-message="Isi nominal uang yang diterima."
                    className="flex-1 px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    type="button"
                    onClick={() => { setAmount(selectedTotal > 0 ? String(selectedTotal) : ''); setFormError(null) }}
                    disabled={selectedTotal === 0}
                    className="px-3 py-2 text-xs rounded-md border border-border hover:bg-muted disabled:opacity-50"
                  >
                    Isi = total dicentang
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Metode Pembayaran <span className="text-destructive">*</span>
                </label>
                <select
                  value={methodId}
                  onChange={(e) => setMethodId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {paymentMethods.map((pm) => (
                    <option key={pm.id} value={pm.id}>{pm.name}</option>
                  ))}
                </select>
              </div>
              {showsPhoto && (
                <div className="md:col-span-2">
                  <ProofPhotoField value={photo} onChange={setPhoto} onUploadingChange={setPhotoUploading} disabled={submitting} />
                </div>
              )}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-foreground mb-1">Keterangan</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Opsional"
                  maxLength={255}
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Uang dibagi ke nota yang dicentang mulai dari yang paling lama. Kolom &quot;Sesudah dibayar&quot; di tabel menunjukkan hasilnya.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {canWriteOff && (
                  <button
                    type="button"
                    onClick={handleWriteOffOnly}
                    disabled={submitting}
                    className="px-4 py-2 text-sm rounded-md border border-amber-400 text-amber-800 hover:bg-amber-50 transition-colors disabled:opacity-50"
                  >
                    Putihkan nota dicentang <NewBadge feature="fitur/putihkan-piutang" className="ml-1" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSave}
                  data-check-required
                  disabled={submitting}
                  className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Pembayaran'}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left w-10">
                    <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Centang semua nota" />
                  </th>
                  <th className="px-3 py-2 text-left">No. Nota</th>
                  <th className="px-3 py-2 text-left">Tgl. Nota</th>
                  <th className="px-3 py-2 text-left">Jatuh Tempo</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Sudah Dibayar</th>
                  <th className="px-3 py-2 text-right">Sisa</th>
                  <th className="px-3 py-2 text-right">Sesudah Dibayar</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((n) => {
                  const isChecked = checked.has(n.id)
                  const alloc = allocById.get(n.id)
                  const overdueRow = isOverdue(n.dueAt, n.status)
                  return (
                    <tr key={n.id} className={`border-t border-border ${isChecked ? 'bg-primary/5' : ''}`}>
                      <td className="px-3 py-2">
                        <input type="checkbox" checked={isChecked} onChange={() => toggle(n.id)} aria-label={`Centang ${noteLabel(n)}`} />
                      </td>
                      <td className="px-3 py-2">
                        {n.trxNumber ? (
                          <button type="button" onClick={() => setDetailTrx(n.trxNumber)} className="font-mono text-xs hover:underline text-left">
                            {n.trxNumber}
                          </button>
                        ) : (
                          <span className="italic text-muted-foreground">{noteLabel(n)}</span>
                        )}
                        {n.isGrooming && (
                          <span className="ml-1.5 rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">Grooming</span>
                        )}
                      </td>
                      <td className="px-3 py-2">{formatDateOnly(n.trxCreatedAt ?? n.createdAt)}</td>
                      <td className={`px-3 py-2 ${overdueRow ? 'text-destructive font-semibold' : ''}`}>
                        {formatDateOnly(n.dueAt)}{overdueRow ? ' ⚠' : ''}
                      </td>
                      <td className="px-3 py-2 text-right">{IDR.format(n.totalAmount)}</td>
                      <td className="px-3 py-2 text-right">
                        {IDR.format(n.paidAmount)}
                        {(n.depositAppliedAmount ?? 0) > 0 && (
                          <span className="block text-[11px] text-green-700">+ deposit {IDR.format(n.depositAppliedAmount ?? 0)}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">{IDR.format(n.remainingAmount)}</td>
                      <td className="px-3 py-2 text-right">
                        {!isChecked || amountNum <= 0 ? (
                          <span className="text-muted-foreground">-</span>
                        ) : alloc ? (
                          alloc.statusBaru === 'PAID' ? (
                            <span className="text-green-700 font-medium">Lunas</span>
                          ) : (
                            <span className="text-amber-700 font-medium">Sisa {IDR.format(alloc.remainingAmountBaru)}</span>
                          )
                        ) : (
                          <span className="text-amber-700">Belum terbayar</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {confirmShort && (
        <RequiredChoiceDialog
          title="Uang kurang dari nota yang dicentang"
          tone="warning"
          actions={[
            { label: 'Periksa lagi', onClick: () => setConfirmShort(false) },
            ...(canWriteOff
              ? [{
                  label: 'Simpan & putihkan sisanya',
                  onClick: () => {
                    setConfirmShort(false)
                    setWriteOffReason('')
                    setWriteOffError(null)
                    setWriteOffMode('WITH_PAYMENT')
                  },
                  disabled: submitting,
                }]
              : []),
            { label: 'Ya, simpan (sisa tetap piutang)', onClick: () => void submit(), variant: 'primary' as const, disabled: submitting },
          ]}
        >
          <p>
            Uang diterima {IDR.format(amountNum)}, total nota dicentang {IDR.format(selectedTotal)}.
            Kurang <span className="font-semibold">{IDR.format(shortBy)}</span>.
          </p>
          <p>Sisa ini <span className="font-semibold">tetap menjadi piutang</span> pelanggan (menggantung):</p>
          <ul className="list-disc pl-5">
            {shortNotes.map((a) => {
              const n = selected.find((s) => s.id === a.debtId)
              return (
                <li key={a.debtId}>
                  {n ? noteLabel(n) : `Nota #${a.debtId}`}: sisa {IDR.format(a.remainingAmountBaru)}
                </li>
              )
            })}
            {untouched.map((n) => (
              <li key={n.id}>
                {noteLabel(n)}: belum terbayar, sisa {IDR.format(n.remainingAmount)}
              </li>
            ))}
          </ul>
        </RequiredChoiceDialog>
      )}

      {confirmOver && (
        <RequiredChoiceDialog
          title="Uang lebih dari nota yang dicentang"
          tone="success"
          actions={[
            { label: 'Periksa lagi', onClick: () => setConfirmOver(false) },
            { label: submitting ? 'Menyimpan...' : 'Ya, simpan', onClick: () => void submit(), variant: 'primary' as const, disabled: submitting },
          ]}
        >
          <p>
            Uang diterima {IDR.format(amountNum)}, total nota dicentang {IDR.format(selectedTotal)}.
            Lebih <span className="font-semibold">{IDR.format(overBy)}</span>:
          </p>
          <ul className="list-disc pl-5">
            <li>Nota dicentang: lunas semua.</li>
            {overToOtherNotes > 0 && (
              <li>
                {IDR.format(overToOtherNotes)} melunasi nota lain cabang ini yang belum dicentang, mulai dari yang paling lama.
              </li>
            )}
            {overToDeposit > 0 && (
              <li>
                <span className="font-semibold">{IDR.format(overToDeposit)}</span> masuk <span className="font-semibold">Deposit</span>{' '}
                {customerName} di cabang ini (saldo jadi {IDR.format(depositBalance + overToDeposit)}).
              </li>
            )}
          </ul>
        </RequiredChoiceDialog>
      )}

      {writeOffMode && (
        <RequiredChoiceDialog
          title={writeOffMode === 'ONLY' ? 'Putihkan sisa nota dicentang' : 'Simpan pembayaran & putihkan sisanya'}
          tone="danger"
          actions={[
            { label: 'Batal', onClick: closeWriteOff, disabled: submitting },
            {
              label: submitting ? 'Menyimpan...' : 'Ya, putihkan',
              onClick: () => void (writeOffMode === 'ONLY' ? submitWriteOffOnly() : submit(true)),
              variant: 'destructive',
              disabled: submitting,
              checkRequired: true,
            },
          ]}
        >
          {writeOffMode === 'WITH_PAYMENT' ? (
            <p>
              Uang {IDR.format(amountNum)} dicatat sebagai pembayaran. Sisa{' '}
              <span className="font-semibold">{IDR.format(shortBy)}</span> dari nota berikut{' '}
              <span className="font-semibold">tidak ditagih lagi</span> dan dicatat sebagai beban &quot;Piutang diputihkan&quot; di Laba Rugi:
            </p>
          ) : (
            <p>
              Seluruh sisa <span className="font-semibold">{IDR.format(selectedTotal)}</span> dari nota berikut{' '}
              <span className="font-semibold">tidak ditagih lagi</span> dan dicatat sebagai beban &quot;Piutang diputihkan&quot; di Laba Rugi:
            </p>
          )}
          <ul className="list-disc pl-5">
            {writeOffMode === 'WITH_PAYMENT'
              ? [
                  ...shortNotes.map((a) => {
                    const n = selected.find((s) => s.id === a.debtId)
                    return (
                      <li key={a.debtId}>{n ? noteLabel(n) : `Nota #${a.debtId}`}: diputihkan {IDR.format(a.remainingAmountBaru)}</li>
                    )
                  }),
                  ...untouched.map((n) => (
                    <li key={n.id}>{noteLabel(n)}: diputihkan {IDR.format(n.remainingAmount)}</li>
                  )),
                ]
              : selected.map((n) => (
                  <li key={n.id}>{noteLabel(n)}: diputihkan {IDR.format(n.remainingAmount)}</li>
                ))}
          </ul>
          <label className="block text-sm font-medium text-foreground mt-2">
            Alasan pemutihan <span className="text-destructive">*</span>
          </label>
          <input
            type="text"
            value={writeOffReason}
            onChange={(e) => { setWriteOffReason(e.target.value); setWriteOffError(null) }}
            placeholder="Mis. sisa kembalian kecil, pelanggan pindah kota"
            maxLength={255}
            required
            data-required-message="Tulis alasan pemutihan."
            className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
          />
          {writeOffError && <p className="text-sm text-destructive">{writeOffError}</p>}
          <p className="text-xs text-muted-foreground">Salah putihkan? Owner/GM bisa membatalkannya di Riwayat Pemutihan di bawah.</p>
        </RequiredChoiceDialog>
      )}

      {voidTarget && (
        <RequiredChoiceDialog
          title="Batalkan pemutihan"
          tone="warning"
          actions={[
            { label: 'Tutup', onClick: () => setVoidTarget(null), disabled: submitting },
            { label: submitting ? 'Menyimpan...' : 'Ya, batalkan pemutihan', onClick: () => void submitVoid(), variant: 'primary', disabled: submitting, checkRequired: true },
          ]}
        >
          <p>
            Pemutihan {IDR.format(voidTarget.amount)} untuk {voidTarget.trxNumber ?? voidTarget.debtNote ?? 'nota ini'} dibatalkan:
            sisa itu <span className="font-semibold">kembali menjadi piutang</span> pelanggan dan bebannya di Laba Rugi dikurangi.
          </p>
          <label className="block text-sm font-medium text-foreground mt-2">
            Alasan pembatalan <span className="text-destructive">*</span>
          </label>
          <input
            type="text"
            value={voidReason}
            onChange={(e) => { setVoidReason(e.target.value); setVoidError(null) }}
            maxLength={255}
            required
            data-required-message="Tulis alasan pembatalan."
            className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
          />
          {voidError && <p className="text-sm text-destructive">{voidError}</p>}
        </RequiredChoiceDialog>
      )}

      {writeOffs.length > 0 && (
        <div className="rounded-lg border border-border bg-card overflow-x-auto">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Riwayat Pemutihan</h2>
            <p className="text-xs text-muted-foreground">Sisa piutang yang tidak ditagih lagi dan dicatat sebagai beban.</p>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Tanggal</th>
                <th className="px-3 py-2 text-left">No. Nota</th>
                <th className="px-3 py-2 text-right">Jumlah</th>
                <th className="px-3 py-2 text-left">Alasan</th>
                <th className="px-3 py-2 text-left">Oleh</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {writeOffs.map((w) => (
                <tr key={w.id} className={`border-t border-border ${w.voidedAt ? 'text-muted-foreground' : ''}`}>
                  <td className="px-3 py-2">{formatDateOnly(w.createdAt)}</td>
                  <td className="px-3 py-2 font-mono text-xs">{w.trxNumber ?? (w.debtNote ? `Manual: ${w.debtNote}` : 'Piutang manual')}</td>
                  <td className={`px-3 py-2 text-right ${w.voidedAt ? 'line-through' : ''}`}>{IDR.format(w.amount)}</td>
                  <td className="px-3 py-2">{w.kind === 'RETURN' ? `Dipotong ${w.reason}` : w.reason}</td>
                  <td className="px-3 py-2">{w.createdByName ?? '-'}</td>
                  <td className="px-3 py-2">
                    {w.voidedAt ? (
                      <span title={w.voidReason ?? ''}>
                        Dibatalkan {formatDateOnly(w.voidedAt)}{w.voidedByName ? ` oleh ${w.voidedByName}` : ''}{w.voidReason ? `: ${w.voidReason}` : ''}
                      </span>
                    ) : w.kind === 'RETURN' ? (
                      'Potongan retur'
                    ) : (
                      'Aktif'
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {canWriteOff && w.kind === 'WRITE_OFF' && !w.voidedAt && (
                      <button
                        type="button"
                        onClick={() => { setVoidReason(''); setVoidError(null); setVoidTarget(w) }}
                        className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted"
                      >
                        Batalkan
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detailTrx && <TransactionDetailModal trxNumber={detailTrx} onClose={() => setDetailTrx(null)} />}
    </div>
  )
}
