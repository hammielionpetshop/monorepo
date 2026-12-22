'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import CheckoutModal from '@/components/pos/checkout-modal'
import { newCheckoutRequestId } from '@/components/pos/checkout-request-id'
import { hasServiceLines, useCartStore, type CartItem } from '@/components/pos/cart-store'
import LineDiscountDialog from '@/components/pos/line-discount-dialog'
import type { BootstrapPaymentMethod } from '@/components/pos/pos-client'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import { manualDiscountReasonLabel, type ManualDiscountEntry } from '@/lib/manual-discount'
import type { ReceiptStoreInfo } from '@/lib/receipt-info'
import { buildHotelBill, stayAction, type HotelBillLine, type HotelStay } from './hotel-types'
import { cartTotal, formatRp, type ServiceOption } from './types'

export interface HotelSaleContext {
  paymentMethods: BootstrapPaymentMethod[]
  /** null = belum ada shift yang bisa dipakai. */
  shiftId: number | null
  cashierId: number
  cashierName: string
  branchId: number
  branchName: string
  storeInfo: ReceiptStoreInfo
}

/**
 * Keluar & Bayar: pilih kucing yang keluar (satu pemilik, satu nota), lalu layar bayar kasir yang sama.
 * Begitu nota tersimpan, server mencatat kucingnya keluar; tidak ada langkah "diambil" tersendiri.
 */
export default function HotelCheckoutDialog({ first, candidates, sale, hotelServices, groomingServices, onRecordGrooming, onStayChanged, onDone }: {
  first: HotelStay
  /** Kucing lain milik pemilik yang sama yang juga bisa dibayar sekarang. */
  candidates: HotelStay[]
  sale: HotelSaleContext & { shiftId: number }
  hotelServices: ServiceOption[]
  groomingServices: ServiceOption[]
  onRecordGrooming: (stay: HotelStay) => void
  onStayChanged: () => void
  onDone: (message: string | null) => void
}) {
  const router = useRouter()
  const [stays, setStays] = useState([first, ...candidates])
  const [chosen, setChosen] = useState<number[]>([first.id])
  const [discounts, setDiscounts] = useState<Record<string, ManualDiscountEntry>>({})
  const [discountLine, setDiscountLine] = useState<HotelBillLine | null>(null)
  const [checkout, setCheckout] = useState<{ items: CartItem[]; requestId: string; debt: boolean } | null>(null)
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const savedRef = useRef(false)

  const selected = stays.filter((s) => chosen.includes(s.id))
  const pending = selected.find((s) => s.groomingRequested && s.groomings.length === 0)
  let lines: HotelBillLine[] = []
  let billError: string | null = null
  try {
    lines = buildHotelBill(selected, hotelServices, groomingServices, discounts)
  } catch (e) {
    billError = (e as Error).message
  }
  const items = lines.map((l) => l.item)
  const blocked = busy || Boolean(billError) || Boolean(pending) || items.length === 0

  async function decline(stay: HotelStay) {
    setBusy(true)
    setError(null)
    try {
      const updated = await stayAction(stay.id, { action: 'decline-grooming' })
      setStays((all) => all.map((s) => (s.id === updated.id ? updated : s)))
      onStayChanged()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function openCheckout(debt: boolean) {
    if (debt && !sale.paymentMethods.some((m) => m.type === 'DEBT')) return setError('Metode Piutang belum tersedia. Hubungi Owner.')
    savedRef.current = false
    setError(null)
    setCheckout({ items, requestId: newCheckoutRequestId(), debt })
  }

  function addShopping(replace: boolean) {
    const cart = useCartStore.getState()
    if (cart.sourceIbt) return setError('Keranjang tab Kasir sedang memproses PO Internal. Selesaikan atau batalkan dulu.')
    if (!replace && hasServiceLines(cart.items)) return setConfirmReplace(true)
    cart.addServiceLines(items, { id: first.owner.id, name: first.owner.name, tierType: first.owner.tierType })
    router.push('/pos')
  }

  if (checkout) {
    const close = () => {
      if (savedRef.current) onDone('Nota tersimpan. Kucing tercatat sudah keluar.')
      else setCheckout(null)
    }
    return (
      <CheckoutModal
        items={checkout.items}
        grandTotal={cartTotal(checkout.items)}
        paymentMethods={sale.paymentMethods}
        shiftId={sale.shiftId}
        cashierId={sale.cashierId}
        cashierName={sale.cashierName}
        branchId={sale.branchId}
        branchName={sale.branchName}
        storeInfo={sale.storeInfo}
        customerId={first.owner.id}
        customerName={first.owner.name}
        customerTier={first.owner.tierType}
        clientRequestId={checkout.requestId}
        initialPaymentType={checkout.debt ? 'DEBT' : undefined}
        onSaved={() => { savedRef.current = true }}
        onClose={close}
        onSuccess={close}
      />
    )
  }

  if (discountLine) {
    const { key, item } = discountLine
    const set = (entry?: ManualDiscountEntry) => {
      setDiscounts((all) => {
        const next = { ...all }
        if (entry) next[key] = entry
        else delete next[key]
        return next
      })
      setDiscountLine(null)
    }
    return (
      <LineDiscountDialog productName={item.productName} qty={item.qty} unitPrice={item.unitPrice} current={discounts[key]}
        onSave={set} onRemove={() => set()} onClose={() => setDiscountLine(null)} />
    )
  }

  if (confirmReplace) {
    return (
      <RequiredChoiceDialog
        title="Keranjang Kasir sudah berisi grooming atau hotel lain"
        tone="warning"
        actions={[
          { label: 'Kembali', variant: 'secondary', onClick: () => setConfirmReplace(false) },
          { label: 'Ganti dengan yang ini', variant: 'primary', onClick: () => addShopping(true) },
        ]}
      >
        <p>Jasa yang lama di keranjang belum dibayar dan akan keluar dari keranjang. Barang belanjaannya tetap ada.</p>
      </RequiredChoiceDialog>
    )
  }

  const actionClass = 'rounded-lg border px-4 py-3 text-sm font-semibold disabled:opacity-50'
  return (
    <RequiredChoiceDialog
      title={`Keluar & Bayar — ${first.owner.name}`}
      actions={[{ label: 'Kembali', variant: 'secondary', onClick: () => onDone(null), disabled: busy }]}
    >
      <div className="max-h-[60vh] space-y-3 overflow-y-auto">
        {stays.length > 1 && (
          <fieldset>
            <legend className="text-xs font-medium text-muted-foreground">Kucing yang keluar sekarang</legend>
            {stays.map((s) => (
              <label key={s.id} className="mt-1 flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4" checked={chosen.includes(s.id)}
                  onChange={(e) => setChosen(e.target.checked ? [...chosen, s.id] : chosen.filter((id) => id !== s.id))} />
                {s.pet.name} <span className="text-xs text-muted-foreground">({s.ticketNumber}, {s.days} hari)</span>
              </label>
            ))}
          </fieldset>
        )}

        <ul className="divide-y divide-border rounded-md border border-border">
          {lines.map((l) => (
            <li key={l.key} className="flex items-start justify-between gap-2 px-3 py-2">
              <div>
                <span className="font-medium">{l.item.productName}</span>
                <span className="block text-xs text-muted-foreground">{l.item.qty}{l.item.hotel ? ' hari' : ''} × {formatRp(l.item.unitPrice)}</span>
                {l.item.manualDiscount && (
                  <span className="block text-xs text-orange-600">
                    Diskon −{formatRp(l.item.discountAmount)} · {manualDiscountReasonLabel(l.item.manualDiscount.reasonCode, l.item.manualDiscount.reasonNote)}
                  </span>
                )}
                <button type="button" onClick={() => setDiscountLine(l)} className="text-xs font-medium text-orange-700 hover:underline">
                  {l.item.manualDiscount ? 'Ubah diskon' : '+ Diskon'}
                </button>
              </div>
              <span className="font-semibold tabular-nums">{formatRp(l.item.subtotal)}</span>
            </li>
          ))}
          <li className="flex justify-between px-3 py-2 font-bold"><span>Total</span><span className="tabular-nums">{formatRp(cartTotal(items))}</span></li>
        </ul>

        {pending && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2">
            <p><b>{pending.pet.name}</b> minta di-grooming ({pending.groomingServiceName ?? 'jasa grooming'}), tetapi belum dicatat.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => onRecordGrooming(pending)} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Catat sekarang</button>
              <button type="button" disabled={busy} onClick={() => { void decline(pending) }} className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted">Tidak jadi di-grooming</button>
            </div>
          </div>
        )}
        {(error ?? billError) && <p className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">{error ?? billError}</p>}

        <div className="grid gap-2">
          <button type="button" disabled={blocked} onClick={() => openCheckout(false)} className={`${actionClass} border-primary bg-primary text-primary-foreground hover:bg-primary/90`}>Lunas sekarang</button>
          <button type="button" disabled={blocked} onClick={() => addShopping(false)} className={`${actionClass} border-primary/40 bg-primary/10 text-primary hover:bg-primary/20`}>+ Tambah belanja (makanan, barang lain)</button>
          <button type="button" disabled={blocked} onClick={() => openCheckout(true)} className={`${actionClass} border-amber-500/40 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20`}>Belum bayar (piutang)</button>
        </div>
      </div>
    </RequiredChoiceDialog>
  )
}
