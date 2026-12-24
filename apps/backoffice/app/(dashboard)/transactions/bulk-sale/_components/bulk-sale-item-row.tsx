'use client'

import { priceTierName } from '@petshop/shared'
import { forwardRef } from 'react'
import { calculateRowSubtotal } from './bulk-sale-calculations'
import { hasUsablePrice, internalRetailWarning, pickInternalTierPrice, pricesForUom } from './bulk-sale-pricing'
import type { BulkSalePriceOption, BulkSaleRow } from './types'
import { formatRupiahInput } from '@/lib/number-input'
import { differsFromLastPrice, formatLastPriceDate, type LastBulkPrice } from './bulk-sale-last-price'

type BulkSaleItemRowProps = {
  row: BulkSaleRow
  onChange: (row: BulkSaleRow) => void
  onRemove: () => void
  onLastFieldTab: () => void
  disabled?: boolean
  stockWarning?: string | null
  // Baris PO Internal: tier bawaan termurah & peringatan bila memakai RETAIL.
  internalTransfer?: boolean
  // Harga nota Bulk Sale terakhir customer ini untuk produk & satuan yang sama (kanban #57).
  lastPrice?: LastBulkPrice | null
}

function parseIntegerInput(value: string) {
  const parsed = parseInt(value.replace(/\D/g, ''), 10)
  return Number.isNaN(parsed) ? 0 : parsed
}

function safeSubtotal(row: Pick<BulkSaleRow, 'qty' | 'unitPrice' | 'discountAmount'>) {
  try {
    return calculateRowSubtotal(row)
  } catch {
    return 0
  }
}

function firstPriceForUom(prices: BulkSalePriceOption[], uomId: number) {
  return pricesForUom(prices, uomId)[0] ?? null
}

function clampDiscount(discountAmount: number, qty: number, unitPrice: number) {
  return Math.min(discountAmount, qty * unitPrice)
}

const BulkSaleItemRow = forwardRef<HTMLInputElement, BulkSaleItemRowProps>(
  ({ row, onChange, onRemove, onLastFieldTab, disabled, stockWarning, internalTransfer, lastPrice }, ref) => {
    // Satuan yang belum punya harga (atau harganya 0) tetap ditampilkan tapi tidak
    // bisa dipilih: server menolaknya lewat INVALID_PRICE, jadi lebih baik terlihat
    // sebagai "belum diisi" daripada berujung galat saat simpan.
    const priceOptions = pricesForUom(row.availablePrices, row.uomId)
    const basePrice = priceOptions.find((price) => price.priceTier === row.priceTier)?.price ?? null
    const isCustomPrice = basePrice !== null && row.unitPrice !== basePrice
    const differsFromLast = differsFromLastPrice(row.unitPrice, lastPrice)
    const retailWarning = internalTransfer
      ? internalRetailWarning(row.availablePrices, row.uomId, row.priceTier)
      : null

    function updateRow(patch: Partial<BulkSaleRow>) {
      const draftRow = { ...row, ...patch }
      const nextRow = {
        ...draftRow,
        discountAmount: clampDiscount(draftRow.discountAmount, draftRow.qty, draftRow.unitPrice),
      }
      onChange({ ...nextRow, subtotal: safeSubtotal(nextRow) })
    }

    function handleRowKeyDown(event: React.KeyboardEvent<HTMLTableRowElement>) {
      if (event.key === 'Delete') {
        event.preventDefault()
        onRemove()
      }
    }

    return (
      <tr
        className={`border-t border-border ${stockWarning ? 'bg-red-50/60 dark:bg-red-950/20' : ''}`}
        onKeyDown={handleRowKeyDown}
      >
        <td className="px-3 py-2">
          <div className="font-medium text-xs text-foreground">{row.productName}</div>
          <div className="text-xs text-muted-foreground">{row.productCode}</div>
          {stockWarning && (
            <div className="mt-0.5 text-[11px] font-medium text-red-600 dark:text-red-400">⚠ {stockWarning}</div>
          )}
        </td>
        <td className="px-2 py-2">
          <input
            ref={ref}
            type="text"
            inputMode="numeric"
            value={row.qty === 0 ? '' : String(row.qty)}
            onChange={(event) => updateRow({ qty: parseIntegerInput(event.target.value) })}
            onFocus={(event) => event.target.select()}
            disabled={disabled}
            placeholder="0"
            className="w-full border border-border rounded px-2 py-1 text-xs text-center bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
          />
        </td>
        <td className="px-2 py-2">
          <select
            value={row.uomId}
            onChange={(event) => {
              const uomId = parseInt(event.target.value, 10)
              const selectedUom = row.availableUoms.find((uom) => uom.uomId === uomId)
              if (!selectedUom) return

              const selectedPrice = internalTransfer
                ? pickInternalTierPrice(row.availablePrices, uomId)
                : firstPriceForUom(row.availablePrices, uomId)
              updateRow({
                uomId,
                uomCode: selectedUom.uomCode,
                // Berat ikut UOM terpilih — kalau tidak diperbarui, tonase akan
                // memakai berat UOM lama dan salah sebesar rasio konversinya.
                weightGram: selectedUom.weightGram ?? null,
                priceTier: selectedPrice?.priceTier ?? '',
                unitPrice: selectedPrice?.price ?? 0,
              })
            }}
            disabled={disabled}
            className="w-full border border-border rounded px-1.5 py-1 text-xs bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
          >
            {row.availableUoms.map((uom) => {
              const priced = hasUsablePrice(row.availablePrices, uom.uomId)
              return (
                <option key={uom.uomId} value={uom.uomId} disabled={!priced && uom.uomId !== row.uomId}>
                  {priced ? uom.uomCode : `${uom.uomCode} (harga belum diisi)`}
                </option>
              )
            })}
          </select>
        </td>
        <td className="px-2 py-2">
          <select
            value={row.priceTier}
            onChange={(event) => {
              const priceTier = event.target.value
              const selectedPrice = priceOptions.find((price) => price.priceTier === priceTier)
              updateRow({ priceTier, unitPrice: selectedPrice?.price ?? 0 })
            }}
            disabled={disabled}
            title={retailWarning ? `Harga RETAIL: ${retailWarning}` : undefined}
            className={`w-full border rounded px-1.5 py-1 text-xs bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 ${
              retailWarning ? 'border-amber-500 text-amber-700 dark:text-amber-300 font-semibold' : 'border-border'
            }`}
          >
            {priceOptions.length === 0 ? (
              <option value="">Tidak ada harga</option>
            ) : (
              priceOptions.map((price) => (
                <option key={`${price.uomId}-${price.priceTier}`} value={price.priceTier}>
                  {priceTierName(price.priceTier)}
                </option>
              ))
            )}
          </select>
          {retailWarning && (
            <div className="mt-0.5 text-[10px] leading-tight text-amber-600 dark:text-amber-400">
              ⚠ {retailWarning}
            </div>
          )}
        </td>
        <td className="px-2 py-2">
          <input
            type="text"
            inputMode="numeric"
            value={row.unitPrice === 0 ? '' : formatRupiahInput(row.unitPrice)}
            onChange={(event) => updateRow({ unitPrice: parseIntegerInput(event.target.value) })}
            onFocus={(event) => event.target.select()}
            disabled={disabled}
            placeholder="0"
            className={`w-full border rounded px-2 py-1 text-xs text-right bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 ${
              differsFromLast
                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 font-semibold'
                : isCustomPrice
                  ? 'border-yellow-400'
                  : 'border-border'
            }`}
          />
          {lastPrice && (
            <div
              className={`mt-0.5 text-right text-[10px] leading-tight ${
                differsFromLast ? 'font-semibold text-amber-600 dark:text-amber-400' : 'text-muted-foreground'
              }`}
              title={`Nota ${lastPrice.trxNumber} · ${lastPrice.qty} ${row.uomCode}${
                lastPrice.discountAmount > 0 ? ` · diskon baris ${lastPrice.discountAmount.toLocaleString('id-ID')}` : ''
              }`}
            >
              {differsFromLast ? '⚠ beda dgn terakhir ' : 'terakhir '}
              {lastPrice.unitPrice.toLocaleString('id-ID')} · {formatLastPriceDate(lastPrice.soldAt)}
              {lastPrice.discountAmount > 0 && ` · disk ${lastPrice.discountAmount.toLocaleString('id-ID')}`}
            </div>
          )}
          {isCustomPrice && basePrice !== null && (
            <div className="mt-0.5 text-right text-[10px] text-yellow-600" title={`Harga tier: ${basePrice.toLocaleString('id-ID')}`}>
              custom (tier {basePrice.toLocaleString('id-ID')})
            </div>
          )}
        </td>
        <td className="px-2 py-2">
          <input
            type="text"
            inputMode="numeric"
            value={row.discountAmount === 0 ? '' : formatRupiahInput(row.discountAmount)}
            onChange={(event) => updateRow({ discountAmount: parseIntegerInput(event.target.value) })}
            onFocus={(event) => event.target.select()}
            onKeyDown={(event) => {
              if (event.key === 'Tab' && !event.shiftKey) onLastFieldTab()
            }}
            disabled={disabled}
            placeholder="0"
            className="w-full border border-border rounded px-2 py-1 text-xs text-right bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
          />
        </td>
        <td className="px-2 py-2 text-right text-xs font-medium text-foreground">
          {row.subtotal.toLocaleString('id-ID')}
        </td>
        <td className="px-2 py-2 text-center">
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            tabIndex={-1}
            className="text-destructive hover:text-destructive/80 text-xs px-1.5 py-1 rounded hover:bg-destructive/10 transition-colors disabled:opacity-50"
            aria-label={`Hapus ${row.productName}`}
            title="Hapus baris (Delete)"
          >
            x
          </button>
        </td>
      </tr>
    )
  },
)

BulkSaleItemRow.displayName = 'BulkSaleItemRow'

export default BulkSaleItemRow
