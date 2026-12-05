'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatWIB } from '@petshop/shared'
import { ProofPhotoField } from '@/components/ui/proof-photo-field'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import { NewBadge } from '@/components/ui/new-badge'
import { isNonCashMethod } from '@/lib/proof-photo'
import { digitsOnly, formatRupiahInput } from '@/lib/number-input'
import type { PaymentMethod } from '../../../_components/types'

/** Satu baris Isi Deposit (Tahap 4a). */
/** Jenis baris buku deposit (Tahap 4b menambah USE dan RESTORE). */
const DEPOSIT_KIND_LABEL: Record<string, string> = {
  TOPUP: 'Isi deposit',
  USE: 'Dipakai untuk nota piutang',
  RESTORE: 'Kembali dari retur/pembatalan nota',
}

export interface DepositEntry {
  id: number
  kind: string
  amount: number
  note: string | null
  paymentMethodName: string | null
  createdAt: Date | string
  createdByName: string | null
  voidedAt: Date | string | null
  voidedByName: string | null
  voidReason: string | null
}

interface Props {
  customerId: number
  customerName: string
  branchId: number
  balance: number
  entries: DepositEntry[]
  /** Total sisa piutang cabang ini — Isi Deposit melunasi nota ini dulu. */
  openDebtTotal: number
  paymentMethods: PaymentMethod[]
  /** Owner/GM saja. */
  canVoid: boolean
  onSaved: (message: string) => void
}

const IDR = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 })

function formatDateOnly(value: Date | string | null): string {
  return formatWIB(value, { day: '2-digit', month: 'short', year: 'numeric' })
}

/**
 * Kotak Deposit Pelanggan di layar Pelunasan Piutang: saldo cabang ini, tombol Isi Deposit, dan riwayatnya.
 * Keputusan owner 5 Des: uang yang masuk melunasi nota terbuka cabang ini dulu (tertua), sisanya jadi deposit.
 */
export default function CustomerDepositPanel({
  customerId,
  customerName,
  branchId,
  balance,
  entries,
  openDebtTotal,
  paymentMethods,
  canVoid,
  onSaved,
}: Props) {
  const router = useRouter()
  const methods = paymentMethods.filter((m) => m.type !== 'DEBT')
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [methodId, setMethodId] = useState<number | ''>(methods[0]?.id ?? '')
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [voidTarget, setVoidTarget] = useState<DepositEntry | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState<string | null>(null)

  const amountNum = amount ? parseInt(amount, 10) : 0
  const showsPhoto = isNonCashMethod(methods.find((m) => m.id === methodId))
  const toDebts = Math.min(amountNum, openDebtTotal)
  const toDeposit = amountNum - toDebts

  function openForm() {
    setAmount('')
    setNote('')
    setPhoto(null)
    setError(null)
    setOpen(true)
  }

  async function submit() {
    if (submitting) return
    if (!amountNum || amountNum <= 0) return setError('Isi nominal uang yang diterima')
    if (!methodId) return setError('Pilih metode pembayaran')
    if (photoUploading) return setError('Tunggu foto selesai diunggah')
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`/api/bo/customers/${customerId}/deposit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId,
          amount: amountNum,
          paymentMethodId: Number(methodId),
          note: note.trim() || undefined,
          proofPhotoUrl: showsPhoto ? photo ?? undefined : undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Terjadi kesalahan')
        return
      }
      setOpen(false)
      const paid = Number(data.paidToDebts) || 0
      const deposited = Number(data.deposited) || 0
      onSaved(
        `Uang ${IDR.format(amountNum)} diterima` +
          (paid > 0 ? `: ${IDR.format(paid)} melunasi nota piutang` : '') +
          (deposited > 0 ? `${paid > 0 ? ',' : ':'} ${IDR.format(deposited)} masuk deposit` : '') +
          `. Saldo deposit sekarang ${IDR.format(Number(data.balance) || 0)}.`
      )
      router.refresh()
    } catch {
      setError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSubmitting(false)
    }
  }

  async function submitVoid() {
    if (!voidTarget || submitting) return
    if (!voidReason.trim()) return setVoidError('Alasan pembatalan wajib diisi')
    setSubmitting(true)
    setVoidError(null)
    try {
      const res = await fetch(`/api/bo/customers/${customerId}/deposit/${voidTarget.id}/void`, {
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
      onSaved(`Isi deposit ${IDR.format(voidTarget.amount)} dibatalkan. Saldo deposit sekarang ${IDR.format(Number(data.balance) || 0)}.`)
      router.refresh()
    } catch {
      setVoidError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-xs text-muted-foreground">
            Saldo Deposit cabang ini <NewBadge feature="fitur/deposit-pelanggan" className="ml-1" />
          </p>
          <p className={`text-lg font-semibold ${balance > 0 ? 'text-green-700' : ''}`}>{IDR.format(balance)}</p>
          <p className="text-xs text-muted-foreground">Uang titipan {customerName}; hanya berlaku di cabang ini.</p>
        </div>
        <button
          type="button"
          onClick={openForm}
          className="px-4 py-2 text-sm rounded-md border border-green-600 text-green-800 hover:bg-green-50 transition-colors"
        >
          Isi Deposit
        </button>
      </div>

      {entries.length > 0 && (
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Tanggal</th>
                <th className="px-3 py-2 text-left">Keterangan</th>
                <th className="px-3 py-2 text-left">Metode</th>
                <th className="px-3 py-2 text-right">Jumlah</th>
                <th className="px-3 py-2 text-left">Oleh</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className={`border-t border-border ${e.voidedAt ? 'text-muted-foreground' : ''}`}>
                  <td className="px-3 py-2">{formatDateOnly(e.createdAt)}</td>
                  <td className="px-3 py-2">{e.note ?? DEPOSIT_KIND_LABEL[e.kind] ?? 'Isi deposit'}</td>
                  <td className="px-3 py-2">{e.paymentMethodName ?? '-'}</td>
                  <td className={`px-3 py-2 text-right ${e.voidedAt ? 'line-through' : ''} ${e.amount < 0 ? 'text-red-700' : ''}`}>{IDR.format(e.amount)}</td>
                  <td className="px-3 py-2">{e.createdByName ?? '-'}</td>
                  <td className="px-3 py-2">
                    {e.voidedAt
                      ? `Dibatalkan ${formatDateOnly(e.voidedAt)}${e.voidedByName ? ` oleh ${e.voidedByName}` : ''}${e.voidReason ? `: ${e.voidReason}` : ''}`
                      : e.kind === 'USE' ? 'Dipakai' : e.kind === 'RESTORE' ? 'Kembali' : 'Masuk'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {canVoid && e.kind === 'TOPUP' && !e.voidedAt && (
                      <button
                        type="button"
                        onClick={() => { setVoidReason(''); setVoidError(null); setVoidTarget(e) }}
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

      {open && (
        <RequiredChoiceDialog
          title="Isi Deposit Pelanggan"
          actions={[
            { label: 'Batal', onClick: () => setOpen(false), disabled: submitting },
            { label: submitting ? 'Menyimpan...' : 'Simpan', onClick: () => void submit(), variant: 'primary', disabled: submitting },
          ]}
        >
          <p>Uang titipan {customerName} untuk cabang ini.</p>
          <label className="block text-sm font-medium text-foreground mt-2">
            Uang Diterima <span className="text-destructive">*</span>
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={formatRupiahInput(amount)}
            onChange={(e) => { setAmount(digitsOnly(e.target.value)); setError(null) }}
            placeholder="Masukkan nominal"
            className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
          />
          <label className="block text-sm font-medium text-foreground mt-2">
            Metode Pembayaran <span className="text-destructive">*</span>
          </label>
          <select
            value={methodId}
            onChange={(e) => setMethodId(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
          >
            {methods.map((pm) => (
              <option key={pm.id} value={pm.id}>{pm.name}</option>
            ))}
          </select>
          {showsPhoto && (
            <div className="mt-2">
              <ProofPhotoField value={photo} onChange={setPhoto} onUploadingChange={setPhotoUploading} disabled={submitting} />
            </div>
          )}
          <label className="block text-sm font-medium text-foreground mt-2">Keterangan</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Opsional, mis. titipan belanja minggu depan"
            maxLength={255}
            className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
          />
          {openDebtTotal > 0 && (
            <p className="text-sm text-amber-800 mt-2">
              Pelanggan masih punya piutang {IDR.format(openDebtTotal)} di cabang ini. Uang ini melunasi nota tertua dulu
              {amountNum > 0 && (
                <>
                  : <span className="font-semibold">{IDR.format(toDebts)}</span> untuk nota,{' '}
                  <span className="font-semibold">{IDR.format(toDeposit)}</span> masuk deposit
                </>
              )}
              .
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </RequiredChoiceDialog>
      )}

      {voidTarget && (
        <RequiredChoiceDialog
          title="Batalkan isi deposit"
          tone="warning"
          actions={[
            { label: 'Tutup', onClick: () => setVoidTarget(null), disabled: submitting },
            { label: submitting ? 'Menyimpan...' : 'Ya, batalkan', onClick: () => void submitVoid(), variant: 'primary', disabled: submitting },
          ]}
        >
          <p>
            Isi deposit {IDR.format(voidTarget.amount)} ({voidTarget.paymentMethodName ?? '-'}) dibatalkan: saldo deposit berkurang
            dan uangnya tidak lagi dihitung di laci / verifikasi non-tunai. Pastikan uangnya memang dikembalikan atau salah catat.
          </p>
          <label className="block text-sm font-medium text-foreground mt-2">
            Alasan pembatalan <span className="text-destructive">*</span>
          </label>
          <input
            type="text"
            value={voidReason}
            onChange={(e) => { setVoidReason(e.target.value); setVoidError(null) }}
            maxLength={255}
            className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
          />
          {voidError && <p className="text-sm text-destructive">{voidError}</p>}
        </RequiredChoiceDialog>
      )}
    </div>
  )
}
