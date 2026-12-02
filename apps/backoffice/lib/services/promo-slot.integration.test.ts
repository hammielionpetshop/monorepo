import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, productPrices, productUomCosts, roles, users, shifts,
  paymentMethods, transactionItems, transactionItemDiscounts, appSettings, eq,
} from '../db'
import { StockService } from './stock-service'
import { TransactionService } from './transaction-service'
import { PromoSaleError } from './promo-sale-service'
import { ReturService, ReturError } from './retur-service'
import { createPromo, loadPromoRules, setPromoEnabled, PROMO_SWITCH_SETTING_KEY } from './promo-service'
import { buildPromoPayload, emptyPromoForm, type PromoFormState } from '../promo/promo-form'
import { cartPromoResult } from '@/components/pos/promo-cart'
import type { CartItem } from '@/components/pos/cart-store'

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

// S2 — server hakim untuk paket berkelompok: kelipatan, catatan potongan, dan retur paket utuh.
describe('promo slot di server: kelipatan, catatan potongan, retur paket utuh (DB lokal)', () => {
  const errorOf = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e)
  const itemsOf = (trxId: number) =>
    db.select().from(transactionItems).where(eq(transactionItems.transactionId, trxId)).orderBy(transactionItems.id)

  it('kelipatan nyala: 2 Dry beda rasa + 2 Pouch beda rasa = 2 paket, semua terpotong', async () => {
    const trx = await sale([
      { productId: dry1, qty: 1, unitPrice: DRY_PRICE, promo: { promoId, amount: 5000 } },
      { productId: dry2, qty: 1, unitPrice: DRY_PRICE, promo: { promoId, amount: 5000 } },
      { productId: pouch1, qty: 1, unitPrice: POUCH_PRICE, promo: { promoId, amount: 2000 } },
      { productId: pouch2, qty: 1, unitPrice: POUCH_PRICE, promo: { promoId, amount: 2000 } },
    ])
    const rows = await itemsOf(trx.id)
    expect(rows.reduce((s, r) => s + r.totalPrice, 0)).toBe(2 * (40000 + 10000))
    // Satu promo paket per nota = satu nomor grup (perilaku P4c), termasuk saat dipakai 2 kali.
    expect(new Set(rows.map((r) => r.promoPackageNo))).toEqual(new Set([1]))
    // Potongan PROMO tercatat per baris, lengkap dengan salinan aturan berkelompok.
    const cuts = await db.select().from(transactionItemDiscounts).where(eq(transactionItemDiscounts.transactionId, trx.id))
    expect(cuts.map((c) => c.amount).sort((a, b) => a - b)).toEqual([2000, 2000, 5000, 5000])
    const snapshot = cuts[0]!.promotionSnapshot as { rewards: { groupNo: number | null }[] }
    expect(snapshot.rewards.map((r) => r.groupNo)).toEqual([1, 1, 2, 2])
  })

  it('kelipatan: layar hanya memotong 1 paket padahal 2 paket berlaku → ditolak (hitung ulang)', async () => {
    const error = await errorOf(sale([
      { productId: dry1, qty: 2, unitPrice: DRY_PRICE, promo: { promoId, amount: 5000 } },
      { productId: pouch1, qty: 2, unitPrice: POUCH_PRICE, promo: { promoId, amount: 2000 } },
    ]))
    expect(error).toBeInstanceOf(PromoSaleError)
    expect(error).toMatchObject({ code: 'PROMO_CHANGED' })
  })

  it('Dry tanpa Pouch: paket tidak terpenuhi, klaim potongan ditolak; tanpa klaim diterima harga normal', async () => {
    const error = await errorOf(sale([{ productId: dry1, qty: 1, unitPrice: DRY_PRICE, promo: { promoId, amount: 5000 } }]))
    expect(error).toMatchObject({ code: 'PROMO_CHANGED' })
    const trx = await sale([{ productId: dry1, qty: 1, unitPrice: DRY_PRICE }])
    const rows = await itemsOf(trx.id)
    expect(rows[0]!.totalPrice).toBe(DRY_PRICE)
    expect(rows[0]!.promoPackageNo).toBeNull()
  })

  it('retur hanya Pouch dari paket ditolak; retur paket utuh (Dry + Pouch) diterima', async () => {
    const trx = await sale([
      { productId: dry1, qty: 1, unitPrice: DRY_PRICE, promo: { promoId, amount: 5000 } },
      { productId: pouch2, qty: 1, unitPrice: POUCH_PRICE, promo: { promoId, amount: 2000 } },
    ])
    const rows = await itemsOf(trx.id)
    const dryRow = rows.find((r) => r.productId === dry1)!
    const pouchRow = rows.find((r) => r.productId === pouch2)!
    const partial = await errorOf(ReturService.processRetur({
      transactionId: trx.id, actorBranchId: toko, isPrivileged: true, processedById: userId,
      reason: 'coba retur pouch saja', items: [{ transactionItemId: pouchRow.id, qty: '1' }], dryRun: true,
    }))
    expect(partial).toBeInstanceOf(ReturError)
    expect(partial).toMatchObject({ code: 'PARTIAL_PACKAGE' })
    await ReturService.processRetur({
      transactionId: trx.id, actorBranchId: toko, isPrivileged: true, processedById: userId,
      reason: 'retur paket utuh', items: [{ transactionItemId: dryRow.id, qty: '1' }, { transactionItemId: pouchRow.id, qty: '1' }],
      dryRun: true,
    })
  })
})

// S3 + S4: promo dibuat lewat isian form Paket (kartu slot) → dihitung layar kasir → diterima server.
describe('promo slot: form Paket → layar kasir → server (DB lokal)', () => {
  it('isian slot tersimpan, layar kasir memotong 1 Pouch dari 2, server menerima nota itu', async () => {
    const product = async (name: string, price: number) => {
      const id = (await db.insert(products).values({ name: `${name} ${run}`, baseUomId: pcs, defaultCostPrice: 1000 }).returning())[0].id
      await db.transaction((tx) => StockService.addStock(tx, toko, id, pcs, '50', '1000'))
      await db.insert(productUomCosts).values({ productId: id, branchId: toko, uomId: pcs, costPrice: 1000 })
      await db.insert(productPrices).values({ productId: id, branchId: toko, uomId: pcs, tierType: 'RETAIL', price })
      return id
    }
    const kering = [await product('Form Dry A', 50000), await product('Form Dry B', 52000)]
    const basah = [await product('Form Pouch A', 13000), await product('Form Pouch B', 13000)]
    const form: PromoFormState = {
      ...emptyPromoForm('2026-12-02', [toko]),
      shape: 'PAKET', name: `Paket Form ${run}`, isMultiple: true,
      startDate: hours(-1).slice(0, 10), startTime: '00:00', endDate: hours(48).slice(0, 10), endTime: '23:59',
      slots: [
        { role: 'HARGA_JADI', members: kering.map((productId) => ({ productId, uomId: pcs })), qty: '1', value: '45.000' },
        { role: 'POTONG_PER_PCS', members: basah.map((productId) => ({ productId, uomId: pcs })), qty: '1', value: '1.000' },
      ],
    }
    const built = buildPromoPayload(form)
    if ('error' in built) throw new Error(built.error)
    const created = await createPromo(built.payload, actor(), { acceptLoss: true })

    const rules = (await loadPromoRules(toko, new Date())).filter((r) => r.id === created.id)
    const cart: CartItem[] = [
      { productId: kering[1]!, productName: 'Dry B', uomId: pcs, uomCode: 'PCS', qty: 1, unitPrice: '52000', priceTier: 'RETAIL', discountAmount: '0', subtotal: '52000', tierPrices: {} },
      { productId: basah[0]!, productName: 'Pouch A', uomId: pcs, uomCode: 'PCS', qty: 2, unitPrice: '13000', priceTier: 'RETAIL', discountAmount: '0', subtotal: '26000', tierPrices: {} },
    ]
    const { awards } = cartPromoResult(cart, 'RETAIL', false, { enabled: true, rules, branchId: toko, nowMs: Date.now() })
    expect(awards.map((a) => a && [a.units, a.amount])).toEqual([[1, 7000], [1, 1000]])

    const trx = await sale(cart.map((item, i) => ({
      productId: item.productId, qty: item.qty, unitPrice: Number(item.unitPrice),
      ...(awards[i] ? { promo: { promoId: awards[i]!.promoId, amount: awards[i]!.amount } } : {}),
    })))
    const rows = await db.select().from(transactionItems).where(eq(transactionItems.transactionId, trx.id))
    expect(rows.map((r) => Number(r.totalPrice)).sort((a, b) => a - b)).toEqual([25000, 45000])
    expect(new Set(rows.map((r) => r.promoPackageNo)).size).toBe(1)
  })
})
