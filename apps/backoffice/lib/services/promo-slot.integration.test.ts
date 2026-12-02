import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, productPrices, productUomCosts, roles, users, shifts,
  paymentMethods, transactionItems, appSettings, eq,
} from '../db'
import { StockService } from './stock-service'
import { TransactionService } from './transaction-service'
import { PromoSaleError } from './promo-sale-service'
import { createPromo, loadPromoRules, setPromoEnabled, PROMO_SWITCH_SETTING_KEY } from './promo-service'

// Slot barang yang dipotong (migrasi 0074): Paket Markotop = 1 Dry rasa apa saja (harga jadi 40.000)
// + 1 Pouch rasa apa saja (harga jadi 10.000). Disimpan & dibaca ulang dengan nomor kelompok, dan
// server (hakim nota) hanya menerima SATU Pouch terpotong per paket walau Pouch beda rasa lebih dari satu.
const run = randomUUID().slice(0, 8)
let toko: number
let userId: number
let pcs: number
let cashMethodId: number
let shiftId: number
let dry1: number
let dry2: number
let pouch1: number
let pouch2: number
let promoId: number
let switchBefore: string | undefined

const NOW = new Date()
const hours = (h: number) => new Date(NOW.getTime() + h * 3600_000).toISOString()
const actor = () => ({ userId, branchId: toko })
const DRY_PRICE = 45000
const POUCH_PRICE = 12000

interface Line { productId: number; qty: number; unitPrice: number; promo?: { promoId: number; amount: number } }

const sale = (lines: Line[]) => {
  const items = lines.map((l) => {
    const discountAmount = l.promo?.amount ?? 0
    return {
      productId: l.productId, uomId: pcs, qty: l.qty, unitPrice: l.unitPrice, priceTier: 'RETAIL',
      discountAmount, subtotal: l.qty * l.unitPrice - discountAmount,
      ...(l.promo ? { promo: l.promo } : {}),
    }
  })
  const sum = items.reduce((s, i) => s + i.subtotal, 0)
  return TransactionService.createTransaction({
    branchId: toko, cashierId: userId, shiftId, localTrxNumber: `PS-${randomUUID()}`,
    items, payments: [{ paymentMethodId: cashMethodId, amount: sum }],
    totals: { subtotal: sum, discountTotal: 0, grandTotal: sum }, amountPaid: sum, change: 0,
  } as never) as Promise<{ id: number }>
}

beforeAll(async () => {
  toko = (await db.insert(branches).values({ code: `PS${run}`, name: `Toko Slot ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `PS${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `Kasir PS ${run}`, roleId, branchId: toko }).returning())[0].id
  pcs = (await db.insert(unitsOfMeasure).values({ code: `PS${run}`, name: 'Pcs tes', isBase: true }).returning())[0].id
  cashMethodId = (await db.insert(paymentMethods).values({ name: `Tunai PS ${run}`, type: 'CASH' }).returning())[0].id
  shiftId = (await db.insert(shifts).values({ branchId: toko, openedById: userId, shiftNumber: 1, assignedCashiers: [userId], openingCash: 0 }).returning())[0].id
  const product = async (name: string, price: number) => {
    const id = (await db.insert(products).values({ name: `${name} ${run}`, baseUomId: pcs, defaultCostPrice: 1000 }).returning())[0].id
    await db.transaction((tx) => StockService.addStock(tx, toko, id, pcs, '50', '1000'))
    await db.insert(productUomCosts).values({ productId: id, branchId: toko, uomId: pcs, costPrice: 1000 })
    await db.insert(productPrices).values({ productId: id, branchId: toko, uomId: pcs, tierType: 'RETAIL', price })
    return id
  }
  dry1 = await product('Markotop Dry Tuna', DRY_PRICE)
  dry2 = await product('Markotop Dry Salmon', DRY_PRICE)
  pouch1 = await product('Markotop Pouch Tuna', POUCH_PRICE)
  pouch2 = await product('Markotop Pouch Ayam', POUCH_PRICE)

  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, PROMO_SWITCH_SETTING_KEY))
  switchBefore = row?.value
  await setPromoEnabled(true, actor())
  const dry = [dry1, dry2]
  const pouch = [pouch1, pouch2]
  promoId = (await createPromo({
    name: `Paket Markotop ${run}`, kind: 'BUNDLING', note: null, branchIds: [toko],
    startsAt: hours(-1), endsAt: hours(24), dailyStartMinute: null, dailyEndMinute: null,
    isMultiple: true, maxPerNote: null, quotaKind: null, quotaPerBranch: null, requireStock: false,
    conditions: [
      ...dry.map((productId) => ({ productId, uomId: pcs, minQty: 1, groupNo: 1 })),
      ...pouch.map((productId) => ({ productId, uomId: pcs, minQty: 1, groupNo: 2 })),
    ],
    rewards: [
      ...dry.map((productId) => ({ productId, uomId: pcs, type: 'HARGA_JADI' as const, value: 40000, qty: 1, groupNo: 1 })),
      ...pouch.map((productId) => ({ productId, uomId: pcs, type: 'HARGA_JADI' as const, value: 10000, qty: 1, groupNo: 2 })),
    ],
  }, actor(), { acceptLoss: true })).id
})

afterAll(async () => {
  if (switchBefore === undefined) await db.delete(appSettings).where(eq(appSettings.key, PROMO_SWITCH_SETTING_KEY))
  else await db.update(appSettings).set({ value: switchBefore }).where(eq(appSettings.key, PROMO_SWITCH_SETTING_KEY))
})

describe('promo slot / Paket Harga Spesial (DB lokal)', () => {
  it('tersimpan dan terbaca ulang dengan nomor kelompok barang yang dipotong', async () => {
    const rule = (await loadPromoRules(toko, new Date())).find((r) => r.id === promoId)!
    expect(rule.rewards.map((r) => [r.productId, r.value, r.qty, r.groupNo])).toEqual([
      [dry1, 40000, 1, 1], [dry2, 40000, 1, 1], [pouch1, 10000, 1, 2], [pouch2, 10000, 1, 2],
    ])
  })

  it('1 Dry + 1 Pouch → server menerima harga paket, satu nomor paket', async () => {
    const trx = await sale([
      { productId: dry2, qty: 1, unitPrice: DRY_PRICE, promo: { promoId, amount: 5000 } },
      { productId: pouch1, qty: 1, unitPrice: POUCH_PRICE, promo: { promoId, amount: 2000 } },
    ])
    const rows = await db.select().from(transactionItems).where(eq(transactionItems.transactionId, trx.id))
    expect(rows.map((r) => r.totalPrice).sort()).toEqual([10000, 40000])
    expect(rows[0]!.promoPackageNo).not.toBeNull()
    expect(rows.every((r) => r.promoPackageNo === rows[0]!.promoPackageNo)).toBe(true)
  })

  it('1 Dry + 2 Pouch beda rasa: kedua Pouch diklaim terpotong → ditolak server', async () => {
    const error = await sale([
      { productId: dry1, qty: 1, unitPrice: DRY_PRICE, promo: { promoId, amount: 5000 } },
      { productId: pouch1, qty: 1, unitPrice: POUCH_PRICE, promo: { promoId, amount: 2000 } },
      { productId: pouch2, qty: 1, unitPrice: POUCH_PRICE, promo: { promoId, amount: 2000 } },
    ]).then(() => null, (e: unknown) => e)
    expect(error).toBeInstanceOf(PromoSaleError)
    expect(error).toMatchObject({ code: 'PROMO_CHANGED' })
  })

  it('1 Dry + 2 Pouch beda rasa: hanya satu Pouch terpotong → diterima', async () => {
    const trx = await sale([
      { productId: dry1, qty: 1, unitPrice: DRY_PRICE, promo: { promoId, amount: 5000 } },
      { productId: pouch1, qty: 1, unitPrice: POUCH_PRICE, promo: { promoId, amount: 2000 } },
      { productId: pouch2, qty: 1, unitPrice: POUCH_PRICE },
    ])
    const rows = await db.select().from(transactionItems).where(eq(transactionItems.transactionId, trx.id))
    expect(rows.reduce((s, r) => s + r.totalPrice, 0)).toBe(40000 + 10000 + POUCH_PRICE)
  })
})
