'use client'

import { useMemo, useState } from 'react'
import { ProductSelect } from '@/components/ui/product-select'
import {
  isCutRole, parseWholeNumber, promoPricePreview, PROMO_SLOT_ROLE_LABEL,
  type PromoFormItem, type PromoFormSlot, type PromoSlotRole,
} from '@/lib/promo/promo-form'
import type { PromoItemOption } from './types'

const inputClass =
  'w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring'

const ROLE_TONE: Record<PromoSlotRole, string> = {
  SYARAT: 'border-border bg-muted/30',
  HARGA_JADI: 'border-primary/40 bg-primary/5',
  POTONG_PER_PCS: 'border-primary/40 bg-primary/5',
  GRATIS: 'border-emerald-400/50 bg-emerald-50/60 dark:bg-emerald-950/20',
}

/**
 * Satu kartu slot di form promo (S3): barang (satu atau banyak rasa, satu satuan), jumlah per satu
 * kali pakai, dan peran / cara potong + nilainya. Banyak anggota = "rasa apa saja", dihitung
 * bersama. Slot Gratis hanya satu barang (manajemen memilih rasanya, keputusan owner 2026-12-02).
 */
export function SlotCard({
  title, items, slot, roles, qtyLabel, usedProductIds, onChange, onRemove,
}: {
  title: string
  items: PromoItemOption[]
  slot: PromoFormSlot
  roles: readonly PromoSlotRole[]
  /** Label isian jumlah; null = jumlah tidak ditanyakan (semua pcs). */
  qtyLabel: string | null
  /** Barang yang sudah dipakai slot lain — tidak boleh masuk dua kali. */
  usedProductIds: Set<number>
  onChange: (next: PromoFormSlot) => void
  onRemove?: () => void
}) {
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const byId = useMemo(() => new Map(items.map((i) => [i.productId, i])), [items])

  const single = slot.role === 'GRATIS'
  const full = single && slot.members.length >= 1
  const firstMember = slot.members[0]
  const uomCode = firstMember
    ? byId.get(firstMember.productId)?.uoms.find((u) => u.uomId === firstMember.uomId)?.code ?? null
    : null
  const memberIds = new Set(slot.members.map((m) => m.productId))
  const available = (i: PromoItemOption) => !memberIds.has(i.productId) && !usedProductIds.has(i.productId)

  const add = (products: PromoItemOption[]) => {
    const added: PromoFormItem[] = []
    let skippedUom = 0
    let currentCode = uomCode
    for (const product of products) {
      if (!available(product)) continue
      if (single && slot.members.length + added.length >= 1) break
      const uom = currentCode ? product.uoms.find((u) => u.code === currentCode) : product.uoms[0]
      if (!uom) {
        skippedUom += 1
        continue
      }
      currentCode = uom.code
      added.push({ productId: product.productId, uomId: uom.uomId })
    }
    onChange({ ...slot, members: [...slot.members, ...added] })
    setNotice(skippedUom > 0 ? `${skippedUom} barang dilewati karena tidak punya satuan ${currentCode}.` : null)
  }

  const term = query.trim().toLowerCase()
  const matches = term.length >= 2
    ? items.filter((i) => available(i) && (i.name.toLowerCase().includes(term) || (i.sku ?? '').toLowerCase().includes(term)))
    : []

  const changeUom = (code: string) => {
    const next: PromoFormItem[] = []
    let dropped = 0
    for (const m of slot.members) {
      const uom = byId.get(m.productId)?.uoms.find((u) => u.code === code)
      if (uom) next.push({ productId: m.productId, uomId: uom.uomId })
      else dropped += 1
    }
    onChange({ ...slot, members: next })
    setNotice(dropped > 0 ? `${dropped} barang dikeluarkan karena tidak punya satuan ${code}.` : null)
  }
  const slotCodes = firstMember ? [...new Set(byId.get(firstMember.productId)?.uoms.map((u) => u.code) ?? [])] : []

  const changeRole = (role: PromoSlotRole) => {
    // Slot Gratis hanya satu barang: anggota lebih dikeluarkan dengan pemberitahuan.
    if (role === 'GRATIS' && slot.members.length > 1) {
      onChange({ ...slot, role, members: slot.members.slice(0, 1) })
      setNotice('Barang gratis dipilih satu per satu — hanya barang pertama yang disimpan di slot ini.')
      return
    }
    onChange({ ...slot, role })
  }

  const value = parseWholeNumber(slot.value)
  const priceOf = (m: PromoFormItem) => byId.get(m.productId)?.uoms.find((u) => u.uomId === m.uomId)?.price ?? null

  return (
    <div className={`space-y-2 rounded-md border p-3 ${ROLE_TONE[slot.role]}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{title}</span>
        {roles.length > 1 ? (
          <select className={`${inputClass} w-auto`} value={slot.role} onChange={(e) => changeRole(e.target.value as PromoSlotRole)} aria-label={`Peran ${title}`}>
            {roles.map((r) => <option key={r} value={r}>{PROMO_SLOT_ROLE_LABEL[r]}</option>)}
          </select>
        ) : (
          <span className="text-muted-foreground">{PROMO_SLOT_ROLE_LABEL[slot.role]}</span>
        )}
        {isCutRole(slot.role) && (
          <input
            className={`${inputClass} w-32`}
            inputMode="numeric"
            value={slot.value}
            onChange={(e) => onChange({ ...slot, value: e.target.value })}
            placeholder="Rupiah"
            aria-label={`Nilai ${title}`}
            required
            data-required-message="Isi besar potongan / harga promo (Rupiah)."
          />
        )}
        {onRemove && (
          <button type="button" className="ml-auto text-xs text-destructive hover:underline" onClick={onRemove}>
            Hapus slot
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {qtyLabel && (
          <>
            <span className="text-muted-foreground">{qtyLabel}</span>
            <input
              className={`${inputClass} w-20`}
              inputMode="numeric"
              value={slot.qty}
              onChange={(e) => onChange({ ...slot, qty: e.target.value })}
              aria-label={`Jumlah ${title}`}
              required
              data-required-message="Isi jumlah pcs."
            />
          </>
        )}
        {slotCodes.length > 1 ? (
          <select className={`${inputClass} w-auto`} value={uomCode ?? ''} onChange={(e) => changeUom(e.target.value)} aria-label={`Satuan ${title}`}>
            {slotCodes.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        ) : (
          <span>{uomCode ?? 'pcs'}</span>
        )}
        {slot.members.length > 1 && <span className="text-xs text-muted-foreground">— rasa/varian bebas dicampur, dihitung bersama</span>}
      </div>

      {slot.members.length > 0 && (
        <ul className="space-y-0.5">
          {slot.members.map((m) => {
            const price = priceOf(m)
            const after = price != null && isCutRole(slot.role) && value ? promoPricePreview({ type: slot.role, value }, price) : null
            const notCut = after != null && price != null && slot.role === 'HARGA_JADI' && value != null && value >= price
            return (
              <li key={m.productId} className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  className="text-destructive"
                  aria-label={`Keluarkan ${byId.get(m.productId)?.name ?? ''} dari slot`}
                  onClick={() => onChange({ ...slot, members: slot.members.filter((x) => x.productId !== m.productId) })}
                >
                  ×
                </button>
                <span className="font-medium">{byId.get(m.productId)?.name ?? `#${m.productId}`}</span>
                <span className="text-muted-foreground">
                  {price == null
                    ? 'belum ada harga Retail di cabang ini'
                    : slot.role === 'GRATIS' ? `Rp ${price.toLocaleString('id-ID')} → GRATIS`
                      : after ?? `Rp ${price.toLocaleString('id-ID')}`}
                </span>
                {notCut && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">tidak dipotong (harga normal sudah di bawahnya)</span>}
              </li>
            )
          })}
        </ul>
      )}

      {!full && (
        <>
          <div
            className="flex flex-wrap items-center gap-2"
            data-required
            data-filled={slot.members.length > 0 ? 'true' : 'false'}
            data-required-message={single ? 'Pilih barang promonya.' : 'Pilih sekurangnya satu barang.'}
          >
            <input
              className={`${inputClass} min-w-48 flex-1`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={single ? 'Cari barang gratis' : 'Cari nama, mis. markotop pouch'}
              aria-label={`Cari barang untuk ${title}`}
            />
            {!single && (
              <button
                type="button"
                disabled={matches.length === 0}
                onClick={() => { add(matches); setQuery('') }}
                className="rounded-md border border-primary px-3 py-2 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
              >
                Tambah semua hasil ({matches.length})
              </button>
            )}
          </div>
          {matches.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {matches.slice(0, 8).map((m) => m.name).join(' · ')}{matches.length > 8 ? ` · dan ${matches.length - 8} lainnya` : ''}
            </p>
          )}
          <div className="min-w-56">
            <ProductSelect
              products={items.filter(available).map((i) => ({ id: i.productId, name: i.name, sku: i.sku }))}
              value=""
              onChange={(v) => {
                const picked = byId.get(Number(v))
                if (picked) add([picked])
                if (picked && uomCode && !picked.uoms.some((u) => u.code === uomCode)) setNotice(`${picked.name} tidak punya satuan ${uomCode}.`)
              }}
              placeholder={single ? '-- pilih barang gratis --' : '-- atau tambah satu barang --'}
            />
          </div>
        </>
      )}
      {notice && <p className="text-xs text-amber-700">{notice}</p>}
    </div>
  )
}
