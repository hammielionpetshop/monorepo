'use client'

import { useMemo, useState } from 'react'
import { formatWIB } from '@petshop/shared'
import { digitsOnly, formatRupiahInput } from '@/lib/number-input'
import { isNonCashMethod } from '@/lib/proof-photo'
import { planSupplierBulkPayment } from '@/lib/supplier-payable-alloc'
import { ProofPhotoField } from '@/components/ui/proof-photo-field'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import { NewBadge } from '@/components/ui/new-badge'
import { remainingOf } from '../_lib/payable-state'
import { useMoneySource } from './use-money-source'
import type { Option, SupplierPayable } from './types'

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

/**
 * Hutang Supplier Tahap 2 — bayar banyak tagihan sekaligus di layar kerja supplier+cabang.
 * Uang dibagi mulai tagihan paling lama; Saldo Supplier (bila dicentang) dipotong dulu.
 * Uang lebih dari sisa tagihan dicentang ditolak (keputusan owner 8 Des 2026).
 */
export function SupplierBulkPayPanel({
  supplierId,
  branchId,
  selected,
  payableCount,
  creditBalance,
  paymentMethods,
  today,
  onSelectAll,
  onClear,
  onSaved,
}: {
  supplierId: number
  branchId: number
  /** Tagihan yang dicentang (hanya yang bisa dibayar). */
  selected: SupplierPayable[]
  /** Jumlah tagihan yang bisa dibayar di layar ini. */
  payableCount: number
  creditBalance: number
  paymentMethods: Option[]
  today: string
  onSelectAll: () => void
  onClear: () => void
  onSaved: (message: string) => void
}) {
  const [useCredit, setUseCredit] = useState(false)
  const [amount, setAmount] = useState('')
  const [payDate, setPayDate] = useState(today)
  const [payMethod, setPayMethod] = useState('')
  const [payRef, setPayRef] = useState('')
  const [payNote, setPayNote] = useState('')
  const [payPhoto, setPayPhoto] = useState<string | null>(null)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmShort, setConfirmShort] = useState(false)
  const { places, placesError, sourceId, setSourceId, neededKind, sourceOptions, rememberSource } = useMoneySource(paymentMethods, payMethod)

  const amountNum = amount ? parseInt(amount, 10) : 0
  const plan = useMemo(
    () => planSupplierBulkPayment(
      selected.map(p => ({ id: p.id, createdAt: p.createdAt, remaining: remainingOf(p) })),
      amountNum,
      useCredit ? creditBalance : 0,
    ),
    [selected, amountNum, useCredit, creditBalance],
  )
  const showsPhoto = amountNum > 0 && isNonCashMethod(paymentMethods.find(m => m.name === payMethod))
  const byId = useMemo(() => new Map(selected.map(p => [p.id, p])), [selected])
  const allocatedIds = new Set(plan.allocations.map(a => a.payableId))
  const untouched = selected.filter(p => !allocatedIds.has(p.id))

  function validate(): string | null {
    if (selected.length === 0) return 'Centang dulu tagihan yang dibayar (kotak di kiri tabel)'
    if (plan.cashOver > 0) {
      return `Nominal lebih ${rupiah(plan.cashOver)} dari sisa tagihan yang dicentang${plan.creditUsed > 0 ? ' (sesudah dipotong saldo supplier)' : ''}. Kurangi nominal atau centang tagihan lain.`
    }
    if (amountNum <= 0 && plan.creditUsed <= 0) return 'Isi Uang Dibayar'
    if (!payDate || payDate > today) return 'Tanggal bayar tidak boleh melewati hari ini'
    if (amountNum > 0 && !payMethod) return 'Pilih metode pembayaran'
    if (amountNum > 0 && !sourceId) return 'Pilih "Dibayar dari" (Tempat Uang asal pembayaran)'
    if (photoUploading) return 'Tunggu foto selesai diunggah'
    return null
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting) return
    const err = validate()
    if (err) return setFormError(err)
    setFormError(null)
    if (plan.shortBy > 0) return setConfirmShort(true)
    void submit()
  }

  async function submit() {
    if (submitting) return
    setSubmitting(true)
    setFormError(null)
    try {
      const res = await fetch('/api/bo/supplier-payables/pay-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId,
          branchId,
          payableIds: selected.map(p => p.id),
          amount: amountNum,
          useSupplierCredit: useCredit || undefined,
          expectedCredit: useCredit ? plan.creditUsed : undefined,
          method: amountNum > 0 ? payMethod : undefined,
          moneyPlaceId: amountNum > 0 ? Number(sourceId) : undefined,
          paidDate: payDate,
          referenceNumber: payRef.trim() || undefined,
          note: payNote.trim() || undefined,
          proofPhotoUrl: showsPhoto ? payPhoto ?? undefined : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setConfirmShort(false)
        setFormError(data.error ?? 'Terjadi kesalahan')
        return
      }
      if (amountNum > 0) rememberSource()
      setConfirmShort(false)
      setAmount('')
      setUseCredit(false)
      setPayRef('')
      setPayNote('')
      setPayPhoto(null)
      const parts = [`${data.paidBills} tagihan lunas`]
      if (data.partialBills > 0) parts.push(`${data.partialBills} dibayar sebagian`)
      if (data.creditUsed > 0) parts.push(`saldo supplier terpakai ${rupiah(data.creditUsed)}`)
      onSaved(`Pembayaran dicatat — ${parts.join(', ')}`)
    } catch {
      setFormError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSubmitting(false)
    }
  }

  const label = (p: SupplierPayable) => `${p.poNumber} (${formatWIB(p.createdAt)})`

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground inline-flex items-center gap-2">
          Bayar Sekaligus <NewBadge feature="fitur/hutang-supplier-bayar-sekaligus" />
        </h2>
        <div className="flex items-center gap-3 text-xs">
          <button type="button" onClick={onSelectAll} className="text-primary hover:underline" disabled={payableCount === 0}>
            Centang semua ({payableCount})
          </button>
          {selected.length > 0 && (
            <button type="button" onClick={onClear} className="text-muted-foreground hover:underline">
              Hapus centang
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Centang tagihan di tabel bawah, isi uang yang dibayarkan. Uang dibagi mulai dari tagihan paling lama.
      </p>

      {formError && (
        <div role="alert" aria-live="assertive" className="px-3 py-2 rounded-md text-sm bg-destructive/10 border border-destructive/20 text-destructive">
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-md border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Sisa tagihan dicentang</p>
            <p className="text-lg font-semibold">{rupiah(plan.totalRemaining)}</p>
            <p className="text-xs text-muted-foreground">{selected.length} tagihan</p>
          </div>
          <div className="sm:col-span-2 space-y-2">
            {creditBalance > 0 && (
              <label className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 cursor-pointer">
                <input type="checkbox" checked={useCredit} onChange={e => { setUseCredit(e.target.checked); setFormError(null) }} className="mt-0.5" />
                <span>
                  Potong Saldo Supplier dulu — tersedia <span className="font-semibold">{rupiah(creditBalance)}</span>
                  {useCredit && selected.length > 0 && (
                    <span className="block text-xs text-emerald-800">Terpakai {rupiah(plan.creditUsed)} untuk tagihan paling lama. Tidak ada uang keluar untuk bagian ini.</span>
                  )}
                </span>
              </label>
            )}
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Uang Dibayar {!useCredit && <span className="text-destructive">*</span>}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatRupiahInput(amount)}
                  onChange={e => { setAmount(digitsOnly(e.target.value)); setFormError(null) }}
                  onFocus={e => e.target.select()}
                  placeholder={useCredit ? '0 bila cukup dari saldo' : 'Masukkan nominal'}
                  className={`${inputClass} max-w-[14rem]`}
                  required={!useCredit}
                />
                <button
                  type="button"
                  onClick={() => { setAmount(String(Math.max(plan.totalRemaining - plan.creditUsed, 0))); setFormError(null) }}
                  disabled={selected.length === 0}
                  className="text-xs text-primary hover:underline disabled:opacity-50"
                >
                  Isi pas (lunasi semua)
                </button>
              </div>
              {selected.length > 0 && plan.cashOver > 0 && (
                <p className="mt-1 text-xs text-destructive">Lebih {rupiah(plan.cashOver)} dari sisa tagihan — kurangi nominal.</p>
              )}
              {selected.length > 0 && plan.cashOver === 0 && plan.shortBy > 0 && (amountNum > 0 || plan.creditUsed > 0) && (
                <p className="mt-1 text-xs text-amber-700">Kurang {rupiah(plan.shortBy)} — sisanya tetap hutang.</p>
              )}
            </div>
          </div>
        </div>

        {amountNum > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Metode Pembayaran" required>
              <select value={payMethod} onChange={e => setPayMethod(e.target.value)} className={inputClass} required>
                <option value="">— Pilih —</option>
                {paymentMethods.map(m => <option key={m.id} value={m.name}>{m.name}</option>)}
              </select>
            </Field>
            <Field label="Dibayar dari" required>
              {placesError ? (
                <div className="text-sm text-destructive">{placesError}</div>
              ) : !payMethod ? (
                <div className={`${inputClass} bg-muted text-muted-foreground`}>Pilih metode dulu</div>
              ) : (
                <select value={sourceId} onChange={e => setSourceId(e.target.value)} className={inputClass} required disabled={places === null}>
                  <option value="">{places === null ? 'Memuat…' : sourceOptions.length === 0 ? (neededKind === 'CASH' ? 'Belum ada Tempat Uang Tunai' : 'Belum ada Rekening') : '— Pilih —'}</option>
                  {sourceOptions.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name}{p.kind === 'BANK' && p.bankName ? ` · ${p.bankName}${p.accountNumber ? ' ' + p.accountNumber : ''}` : ''}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="No. Bukti Transfer">
              <input type="text" value={payRef} onChange={e => setPayRef(e.target.value)} placeholder="Opsional" maxLength={100} className={inputClass} />
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Tanggal Bayar" required>
            <input type="date" value={payDate} max={today} onChange={e => setPayDate(e.target.value)} className={inputClass} required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Keterangan">
              <input type="text" value={payNote} onChange={e => setPayNote(e.target.value)} placeholder="Opsional" maxLength={500} className={inputClass} />
            </Field>
          </div>
        </div>

        {showsPhoto && (
          <ProofPhotoField value={payPhoto} onChange={setPayPhoto} onUploadingChange={setPhotoUploading} disabled={submitting} />
        )}

        {plan.allocations.length > 0 && plan.cashOver === 0 && (
          <div className="rounded-md border border-border bg-background p-3 text-xs">
            <p className="font-medium text-foreground mb-1">Pembagian (tagihan paling lama dulu):</p>
            <ul className="space-y-0.5">
              {plan.allocations.map(a => {
                const p = byId.get(a.payableId)
                return (
                  <li key={a.payableId}>
                    <span className="font-mono">{p ? label(p) : `#${a.payableId}`}</span>:{' '}
                    {a.credit > 0 && <>saldo {rupiah(a.credit)}{a.cash > 0 && ' + '}</>}
                    {a.cash > 0 && <>uang {rupiah(a.cash)}</>}
                    {' → '}
                    {a.remainingAfter === 0
                      ? <span className="text-green-700 font-medium">lunas</span>
                      : <span className="text-amber-700">sisa {rupiah(a.remainingAfter)}</span>}
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Pembayaran'}
          </button>
        </div>
      </form>

      {confirmShort && (
        <RequiredChoiceDialog
          title="Uang kurang dari tagihan yang dicentang"
          tone="warning"
          actions={[
            { label: 'Periksa lagi', onClick: () => setConfirmShort(false) },
            { label: submitting ? 'Menyimpan...' : 'Ya, simpan (sisa tetap hutang)', onClick: () => void submit(), variant: 'primary', disabled: submitting },
          ]}
        >
          <p>
            Sisa tagihan dicentang {rupiah(plan.totalRemaining)}, dibayar {rupiah(plan.creditUsed + plan.cashUsed)}
            {plan.creditUsed > 0 && <> (saldo {rupiah(plan.creditUsed)} + uang {rupiah(plan.cashUsed)})</>}.
            Kurang <span className="font-semibold">{rupiah(plan.shortBy)}</span>.
          </p>
          <p>Yang <span className="font-semibold">tetap menjadi hutang</span> ke supplier:</p>
          <ul className="list-disc pl-5">
            {plan.allocations.filter(a => a.remainingAfter > 0).map(a => {
              const p = byId.get(a.payableId)
              return <li key={a.payableId}>{p ? label(p) : `#${a.payableId}`}: sisa {rupiah(a.remainingAfter)}</li>
            })}
            {untouched.map(p => (
              <li key={p.id}>{label(p)}: belum terbayar, sisa {rupiah(remainingOf(p))}</li>
            ))}
          </ul>
        </RequiredChoiceDialog>
      )}
    </div>
  )
}

const inputClass = 'w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30'

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-foreground mb-1">
        {label} {required && <span className="text-destructive">*</span>}
      </label>
      {children}
    </div>
  )
}
