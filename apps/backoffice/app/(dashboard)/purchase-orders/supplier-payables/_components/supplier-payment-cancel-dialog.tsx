'use client'

import { useState } from 'react'
import { formatDateTime } from '@petshop/shared'
import type { SupplierPayable, SupplierPayment } from './types'

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

/** Batalkan satu pembayaran supplier (Owner/GM): alasan wajib, akibatnya disebut sebelum disimpan. */
export function SupplierPaymentCancelDialog({
  payable,
  payment,
  onClose,
  onSaved,
}: {
  payable: SupplierPayable
  payment: SupplierPayment
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const remainingAfter = Math.max(payable.totalAmount - (payable.paidAmount - payment.amount), 0)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/bo/supplier-payables/${payable.id}/payments/${payment.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? `Gagal membatalkan pembayaran (${res.status})`)
        return
      }
      onSaved(`Pembayaran ${rupiah(payment.amount)} untuk ${payable.poNumber} dibatalkan`)
    } catch {
      setError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-payment-title"
        onSubmit={submit}
        className="bg-background rounded-lg shadow-lg w-full max-w-md mx-4 p-6 space-y-4"
      >
        <div>
          <h3 id="cancel-payment-title" className="text-base font-semibold text-foreground">Batalkan Pembayaran</h3>
          <p className="text-sm text-muted-foreground mt-1">
            {payable.supplierName ?? '-'} · <span className="font-mono">{payable.poNumber}</span>
          </p>
        </div>

        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          <span className="font-semibold">{rupiah(payment.amount)}</span> · {payment.method} · {formatDateTime(payment.paidAt)}
        </div>

        <ul className="list-disc rounded-md border border-amber-200 bg-amber-50 py-2 pl-7 pr-3 text-xs text-amber-900 space-y-1">
          <li>Sisa tagihan menjadi <span className="font-semibold">{rupiah(remainingAfter)}</span>.</li>
          {payment.noMoney ? (
            <li>{rupiah(payment.amount)} kembali ke <span className="font-semibold">Saldo Supplier</span>.</li>
          ) : payment.moneyPlaceName ? (
            <>
              <li>Uang tidak lagi tercatat keluar dari <span className="font-semibold">{payment.moneyPlaceName}</span>, sejak tanggal bayarnya.</li>
              <li>Bila tempat uang itu sudah dihitung (Hitung Kas) sesudah tanggal bayar, minta Finance memeriksa saldonya.</li>
            </>
          ) : (
            <li>Tempat Uang asalnya tidak diketahui, jadi tidak ada saldo yang berubah.</li>
          )}
          <li>Catatannya tetap terlihat bertanda Dibatalkan. Bila uangnya memang keluar, catat lagi yang benar dengan tanggal aslinya.</li>
        </ul>

        <div>
          <label htmlFor="cancel-payment-reason" className="block text-xs font-medium text-muted-foreground mb-1">
            Alasan <span className="text-destructive">*</span>
          </label>
          <textarea
            id="cancel-payment-reason"
            value={reason}
            onChange={e => setReason(e.target.value)}
            rows={3}
            required
            minLength={5}
            maxLength={500}
            placeholder="mis. Salah nominal, seharusnya Rp 1.500.000"
            className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-sm rounded-md border border-border text-foreground hover:bg-muted transition-colors disabled:opacity-50"
          >
            Tidak jadi
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors disabled:opacity-50"
          >
            {saving ? 'Menyimpan…' : 'Batalkan Pembayaran'}
          </button>
        </div>
      </form>
    </div>
  )
}
