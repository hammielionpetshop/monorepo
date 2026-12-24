'use client'

import { priceTierName } from '@petshop/shared'
import { useState, useEffect } from 'react'
import Big from 'big.js'
import Link from 'next/link'
import { useCartStore, formatRupiah, isServiceLine } from './cart-store'
import { usePromoCart, promoLineSubtotal, promoPartialNote, cartPromoGrandTotal, cartPromoTotal } from './promo-cart'
import LineDiscountDialog from './line-discount-dialog'
import { manualDiscountReasonLabel } from '@/lib/manual-discount'
import { isOngkirItem } from '@/lib/ongkir'
import { NewBadge } from '@/components/ui/new-badge'
import BulkTierDialog from './bulk-tier-dialog'
import { tierRank } from './price-tier'
import { useConnection } from '@/components/connection/connection-provider'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import { useShortcutLock } from './shortcut-lock'

interface CartPanelProps {
  onCheckout: () => void
  onOpenCustomerSearch: () => void
  onHold: () => void
  onPreview: () => void
}

export default function CartPanel({ onCheckout, onOpenCustomerSearch, onHold, onPreview }: CartPanelProps) {
  const items = useCartStore((s) => s.items)
  const updateQty = useCartStore((s) => s.updateQty)
  const removeItem = useCartStore((s) => s.removeItem)
  const setItemTier = useCartStore((s) => s.setItemTier)
  const selectedCustomer = useCartStore((s) => s.selectedCustomer)
  const setSelectedCustomer = useCartStore((s) => s.setSelectedCustomer)
  const removeServiceLines = useCartStore((s) => s.removeServiceLines)
  const setItemDiscount = useCartStore((s) => s.setItemDiscount)
  const sourceIbt = useCartStore((s) => s.sourceIbt)
  const outOfScope = Boolean(sourceIbt)
  const customerTier = selectedCustomer?.tierType ?? null
  // Promo otomatis (P2d): dihitung di layar dengan mesin promo + jam server, selaras urutan item.
  // Baris hadiah gratis (P4d) ditambahkan otomatis — terkunci, kasir tak bisa menghapusnya.
  const { awards: promoAwards, giftLines } = usePromoCart(items, customerTier, outOfScope)
  const firstPromoIndex = promoAwards.findIndex((a) => a)
  // Diskon per barang: barang biasa saja. Ongkir punya "gratis ongkir" sendiri di layar bayar,
  // baris grooming diatur dari tab Grooming, nota PO Internal tidak boleh didiskon, dan baris yang
  // sudah kena promo tidak boleh didiskon manual (promo menang; server menolak gabungannya).
  const canDiscount = (item: (typeof items)[number], index: number) =>
    !sourceIbt && !isServiceLine(item) && !isOngkirItem(item) && !promoAwards[index]
  const firstDiscountable = items.find((item, index) => canDiscount(item, index))
  // Diskon manual yang benar-benar berlaku = baris berdiskon yang belum ketiban promo.
  const manualDiscountTotal = items
    .reduce((acc, item, index) => (item.manualDiscount && !promoAwards[index] ? acc.plus(item.discountAmount) : acc), new Big(0))
    .round(0)
    .toString()
  const promoTotal = cartPromoTotal(promoAwards)
  const [discountKey, setDiscountKey] = useState<{ productId: number; uomId: number; priceTier: string } | null>(null)
  const discountItem = discountKey
    ? items.find((i) => !isServiceLine(i) && i.productId === discountKey.productId && i.uomId === discountKey.uomId && i.priceTier === discountKey.priceTier)
    : undefined
  // Baris jasa dari tab Grooming ("Tambah belanja"): terkunci di sini, pelanggan = pemilik kucing.
  const hasHotel = items.some((i) => i.hotel)
  const groomingCount = items.filter((i) => i.grooming).length
  const serviceLabel = hasHotel ? 'hotel kucing' : 'grooming'
  const hasService = items.some(isServiceLine)
  const grandTotal = cartPromoGrandTotal(items, promoAwards)
  const isEmpty = items.length === 0
  // Item yang tidak bisa memakai tier pelanggan karena harganya belum diisi.
  const fallbackItemCount = customerTier
    ? items.filter((i) => i.priceTier !== customerTier).length
    : 0
  const { isOnline } = useConnection()
  const [bulkTierOpen, setBulkTierOpen] = useState(false)
  const [releaseOpen, setReleaseOpen] = useState(false)
  // Selama jendela "Lepas grooming" terbuka, F8/F9/F10 dan scanner tidak boleh jalan di belakangnya.
  useShortcutLock(releaseOpen)
  const [customerSpend, setCustomerSpend] = useState<number | null>(null)
  const [customerDebt, setCustomerDebt] = useState(0)
  const [spendLoading, setSpendLoading] = useState(false)

  useEffect(() => {
    const customerId = selectedCustomer?.id
    if (!customerId) {
      setCustomerSpend(null)
      setCustomerDebt(0)
      setSpendLoading(false)
      return
    }
    let active = true
    setSpendLoading(true)
    setCustomerSpend(null)
    setCustomerDebt(0)
    fetch(`/api/customers/${customerId}/summary?scope=pos`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return
        setCustomerSpend(data ? Number(data.total) : null)
        setCustomerDebt(data ? Number(data.outstandingDebt) || 0 : 0)
      })
      .catch(() => {
        if (active) setCustomerSpend(null)
      })
      .finally(() => {
        if (active) setSpendLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedCustomer?.id])

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-foreground leading-tight">Keranjang</h2>
          <p className="text-xs text-muted-foreground">{items.length} item</p>
        </div>
        {!isEmpty && (
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={onPreview}
              className="min-h-[40px] px-2.5 py-2 rounded-lg border border-border bg-background hover:bg-accent text-xs font-medium text-foreground transition-colors flex items-center gap-1 active:scale-[0.98]"
              aria-label="Preview keranjang untuk dikirim ke pelanggan"
              title="Preview lengkap untuk di-screenshot (F7)"
            >
              <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              Preview
            </button>
            <button
              type="button"
              onClick={() => setBulkTierOpen(true)}
              className="min-h-[40px] px-2.5 py-2 rounded-lg border border-border bg-background hover:bg-accent text-xs font-medium text-foreground transition-colors flex items-center gap-1 active:scale-[0.98]"
              aria-label="Ubah tier harga semua item"
            >
              <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7h18M3 12h18M3 17h18" />
              </svg>
              Tier
            </button>
          </div>
        )}
      </div>

      {/* Customer section */}
      <div className="px-4 py-2 border-b border-border flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenCustomerSearch}
          className="flex-1 flex items-center gap-2 text-sm text-left min-h-[44px] rounded-lg hover:bg-accent transition-colors px-1"
          aria-label="Pilih pelanggan"
        >
          <svg className="w-4 h-4 text-muted-foreground flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
          {selectedCustomer ? (
            <span className="flex flex-col min-w-0">
              <span className="font-medium text-foreground truncate flex items-center gap-1.5">
                {selectedCustomer.name}
                {customerTier && customerTier !== 'RETAIL' && (
                  <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-bold tracking-wide flex-shrink-0">
                    {customerTier}
                  </span>
                )}
              </span>
              {spendLoading ? (
                <span className="text-xs text-muted-foreground">Memuat belanja...</span>
              ) : customerSpend !== null ? (
                <span className="text-xs text-muted-foreground truncate">
                  Belanja 30 hari: {formatRupiah(String(customerSpend))}
                </span>
              ) : null}
            </span>
          ) : (
            <span className="text-muted-foreground">Pilih Pelanggan (Opsional)</span>
          )}
          {!selectedCustomer && (
            <kbd className="ml-auto text-xs opacity-50 font-mono font-normal">F9</kbd>
          )}
        </button>
        {selectedCustomer && !hasService && (
          <button
            type="button"
            onClick={() => setSelectedCustomer(null)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground hover:text-foreground rounded-lg transition-colors flex-shrink-0"
            aria-label="Batalkan pilihan pelanggan"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {selectedCustomer && customerDebt > 0 && (
        <div className="px-4 py-2 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 flex items-center justify-between gap-2">
          <span className="text-xs text-red-800 dark:text-red-200 leading-snug">
            Piutang belum lunas:{' '}
            <span className="font-bold tabular-nums">{formatRupiah(String(customerDebt))}</span>
          </span>
          <Link
            href={`/pos/piutang?customerId=${selectedCustomer.id}`}
            className="text-xs font-medium text-red-700 dark:text-red-300 hover:underline flex-shrink-0"
          >
            Lihat / bayar
          </Link>
        </div>
      )}

      {hasService && (
        <div className="px-4 py-2 bg-sky-50 dark:bg-sky-950/40 border-b border-sky-200 dark:border-sky-900 flex items-center justify-between gap-2">
          <span className="text-xs text-sky-900 dark:text-sky-100 leading-snug">
            Nota ini berisi {serviceLabel}{!hasHotel && groomingCount > 0 ? ` (${groomingCount} kucing)` : ''}. Pelanggan = pemilik kucing.
            Tambahkan barang belanjaannya, lalu Bayar.
          </span>
          <button
            type="button"
            onClick={() => setReleaseOpen(true)}
            className="text-xs font-medium text-sky-800 dark:text-sky-200 hover:underline flex-shrink-0"
          >
            Lepas {serviceLabel}
          </button>
        </div>
      )}

      {fallbackItemCount > 0 && (
        <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 leading-snug">
          {fallbackItemCount} item belum punya harga {priceTierName(customerTier ?? '')} — memakai tier lain (lihat label
          tiap item).
        </div>
      )}

      {/* Item list */}
      <div className="flex-1 overflow-y-auto">
        {isEmpty ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-6 text-center">
            <p className="text-3xl mb-2">🛒</p>
            <p className="text-sm">Keranjang kosong</p>
            <p className="text-xs mt-1">Pilih produk dari daftar sebelah kiri</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item, index) => {
              const award = promoAwards[index] ?? null
              return isServiceLine(item) ? (
              <li key={`jasa_${index}`} className="px-4 py-3 flex items-start justify-between gap-2 bg-sky-50/60 dark:bg-sky-950/20">
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium text-foreground leading-tight line-clamp-2 block">
                    {item.productName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {item.hotel ? 'Hotel kucing' : item.grooming ? 'Jasa grooming' : 'Delivery antar-jemput'} · {item.qty} × {formatRupiah(item.unitPrice)} · {priceTierName(item.priceTier)}
                  </span>
                  {award ? (
                    <span className="block text-xs font-medium text-green-600">
                      🎁 {award.promoName} −{formatRupiah(String(award.amount))}{promoPartialNote(item, award)}
                    </span>
                  ) : item.manualDiscount && (
                    <span className="block text-xs font-medium text-orange-600">
                      Diskon −{formatRupiah(item.discountAmount)} · {manualDiscountReasonLabel(item.manualDiscount.reasonCode, item.manualDiscount.reasonNote)}
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-foreground flex-shrink-0">{formatRupiah(promoLineSubtotal(item, award))}</p>
              </li>
            ) : (
              <li key={`${item.productId}_${item.uomId}_${item.priceTier}`} className="px-4 py-3 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-medium text-foreground leading-tight line-clamp-2 block">
                      {item.productName}
                    </span>
                    <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                      {item.uomCode} ·
                      {Object.keys(item.tierPrices ?? {}).length > 1 ? (
                        <select
                          value={item.priceTier}
                          onChange={(e) => setItemTier(item.productId, item.uomId, item.priceTier, e.target.value)}
                          aria-label={`Ubah tier harga ${item.productName}`}
                          title={
                            customerTier && item.priceTier !== customerTier
                              ? `Harga ${priceTierName(customerTier)} belum diisi — memakai ${priceTierName(item.priceTier)}`
                              : 'Ubah tier harga item ini'
                          }
                          className={`bg-transparent border-none p-0 pr-3.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary/50 rounded cursor-pointer ${
                            customerTier && item.priceTier !== customerTier
                              ? 'text-amber-600'
                              : 'text-foreground'
                          }`}
                        >
                          {Object.keys(item.tierPrices)
                            .sort((a, b) => tierRank(a) - tierRank(b))
                            .map((t) => (
                              <option key={t} value={t}>{priceTierName(t)}</option>
                            ))}
                        </select>
                      ) : (
                        <span
                          className={
                            customerTier && item.priceTier !== customerTier
                              ? 'text-amber-600'
                              : undefined
                          }
                          title={
                            customerTier && item.priceTier !== customerTier
                              ? `Harga ${priceTierName(customerTier)} belum diisi — memakai ${priceTierName(item.priceTier)}`
                              : undefined
                          }
                        >
                          {priceTierName(item.priceTier)}
                        </span>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.productId, item.uomId, item.priceTier)}
                    className="text-destructive hover:text-destructive/70 text-xs min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg transition-colors flex-shrink-0"
                    aria-label="Hapus item"
                  >
                    ✕
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {/* Qty stepper */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, item.uomId, item.priceTier, item.qty - 1)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-border bg-background hover:bg-accent text-foreground font-bold text-lg transition-colors"
                    >
                      −
                    </button>
                    <span className="w-10 text-center text-base font-semibold tabular-nums">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, item.uomId, item.priceTier, item.qty + 1)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-border bg-background hover:bg-accent text-foreground font-bold text-lg transition-colors"
                    >
                      +
                    </button>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">
                      {formatRupiah(item.unitPrice)} / {item.uomCode}
                    </p>
                    <p className="text-sm font-bold text-foreground">
                      {formatRupiah(promoLineSubtotal(item, award))}
                    </p>
                  </div>
                </div>

                {award ? (
                  <span
                    className="self-start inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-900/20 text-xs font-semibold text-green-700 dark:text-green-400"
                    title="Promo otomatis — tidak bisa digabung diskon manual"
                  >
                    🎁 {award.promoName} −{formatRupiah(String(award.amount))}{promoPartialNote(item, award)}
                    {index === firstPromoIndex && <NewBadge feature="fitur/promo-kasir" />}
                  </span>
                ) : canDiscount(item, index) && (
                  <button
                    type="button"
                    onClick={() => setDiscountKey({ productId: item.productId, uomId: item.uomId, priceTier: item.priceTier })}
                    className={`self-start min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold text-left transition-colors inline-flex items-center gap-1.5 ${
                      item.manualDiscount
                        ? 'border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400'
                        : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground'
                    }`}
                    aria-label={`Diskon untuk ${item.productName}`}
                  >
                    {item.manualDiscount
                      ? `Diskon −${formatRupiah(item.discountAmount)} · ${manualDiscountReasonLabel(item.manualDiscount.reasonCode, item.manualDiscount.reasonNote)} (ubah)`
                      : '+ Diskon'}
                    {item === firstDiscountable && !item.manualDiscount && <NewBadge feature="fitur/diskon-per-barang" />}
                  </button>
                )}
              </li>
            )
          })}
          {/* Baris hadiah gratis (P4d): otomatis, terkunci — tanpa stepper, hapus, atau diskon. */}
          {giftLines.map((gift, gi) => (
            <li
              key={`hadiah_${gift.productId}_${gift.uomId}_${gi}`}
              className="px-4 py-3 flex items-start justify-between gap-2 bg-green-50/60 dark:bg-green-950/20"
            >
              <div className="flex-1 min-w-0">
                <span className="text-sm font-medium text-foreground leading-tight line-clamp-2 block">
                  🎁 {gift.productName}
                </span>
                <span className="block text-xs font-medium text-green-700 dark:text-green-400">
                  {gift.promoGift?.promoName} · {gift.qty} {gift.uomCode} GRATIS
                  {gi === 0 && <NewBadge feature="fitur/promo-gratis" />}
                </span>
              </div>
              <p className="text-sm font-bold text-green-700 dark:text-green-400 flex-shrink-0">GRATIS</p>
            </li>
          ))}
          </ul>
        )}
      </div>

      {/* Footer total + bayar */}
      <div className="border-t border-border p-4 flex flex-col gap-3">
        {promoTotal !== '0' && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Promo (sudah dipotong)</span>
            <span className="font-semibold text-green-600 tabular-nums">−{formatRupiah(promoTotal)}</span>
          </div>
        )}
        {manualDiscountTotal !== '0' && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Diskon barang (sudah dipotong)</span>
            <span className="font-semibold text-orange-600 tabular-nums">−{formatRupiah(manualDiscountTotal)}</span>
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground font-medium">Total</span>
          <span className="text-lg font-extrabold text-foreground tabular-nums">
            {formatRupiah(grandTotal)}
          </span>
        </div>
        {!isOnline && !isEmpty && (
          <p className="text-xs font-medium text-destructive leading-snug">
            Koneksi terputus — pembayaran & tahan transaksi dinonaktifkan sampai koneksi pulih.
            Isi keranjang tetap tersimpan.
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onHold}
            disabled={isEmpty || !isOnline}
            title={!isOnline ? 'Tidak bisa menahan transaksi saat koneksi terputus' : undefined}
            className="min-h-[52px] px-4 rounded-xl border border-border bg-background text-sm font-semibold text-foreground hover:bg-accent active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            aria-label="Tahan transaksi"
          >
            Tahan <kbd className="ml-0.5 text-xs opacity-50 font-mono font-normal">F8</kbd>
          </button>
          <button
            type="button"
            onClick={onCheckout}
            disabled={isEmpty || !isOnline}
            title={!isOnline ? 'Tidak bisa memproses pembayaran saat koneksi terputus' : undefined}
            className="flex-1 min-h-[52px] bg-primary text-primary-foreground rounded-xl text-base font-bold hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-lg shadow-primary/20"
          >
            {isOnline ? (
              <>
                Bayar <kbd className="ml-1 text-xs opacity-50 font-mono font-normal">F10</kbd>
              </>
            ) : (
              'Menunggu koneksi'
            )}
          </button>
        </div>
      </div>

      {bulkTierOpen && <BulkTierDialog onClose={() => setBulkTierOpen(false)} />}

      {discountKey && discountItem && (
        <LineDiscountDialog
          productName={discountItem.productName}
          qty={discountItem.qty}
          unitPrice={discountItem.unitPrice}
          current={discountItem.manualDiscount}
          onClose={() => setDiscountKey(null)}
          onRemove={() => {
            setItemDiscount(discountKey.productId, discountKey.uomId, discountKey.priceTier, null)
            setDiscountKey(null)
          }}
          onSave={(entry) => {
            setItemDiscount(discountKey.productId, discountKey.uomId, discountKey.priceTier, entry)
            setDiscountKey(null)
          }}
        />
      )}

      {releaseOpen && (
        <RequiredChoiceDialog
          title={`Lepas ${serviceLabel} dari keranjang?`}
          tone="warning"
          actions={[
            { label: 'Tidak, biarkan', variant: 'secondary', onClick: () => setReleaseOpen(false) },
            {
              label: `Ya, lepas ${serviceLabel}`,
              variant: 'destructive',
              onClick: () => {
                removeServiceLines()
                setReleaseOpen(false)
              },
            },
          ]}
        >
          <p>
            Semua baris {hasHotel ? 'hotel dan grooming-nya' : 'grooming'}{items.some((i) => i.delivery) ? ' dan ongkos kirim delivery-nya' : ''} keluar dari keranjang ini.
            Barang belanjaan tetap ada.
          </p>
          <p>
            Belum ada nota yang tersimpan. {hasHotel
              ? 'Kucingnya tetap tercatat di Grooming › Hotel; tekan Keluar & Bayar lagi di sana.'
              : 'Data kucingnya diisi ulang dari tab Grooming.'}
          </p>
        </RequiredChoiceDialog>
      )}
    </div>
  )
}
