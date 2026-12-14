import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, productUomConversions, productPrices, productUomCosts, roles, users, and, eq,
} from '../db'
import { applyMarkup, copyAllBranchPrices, copyProductPricesToBranches, getProductCopyPreview, PriceCopyError } from './price-copy-service'
import { getPriceHistory } from './price-service'

const run = randomUUID().slice(0, 8)
let a: number
let b: number
let c: number
let userId: number
let pcs: number
let dus: number
let seq = 0

const price = (productId: number, branchId: number, uomId: number, tierType: string, value: number) =>
  ({ productId, branchId, uomId, tierType, price: value })

async function makeProduct() {
  const id = (await db.insert(products).values({ name: `Salin ${run} ${++seq}`, baseUomId: pcs }).returning())[0].id
  await db.insert(productUomConversions).values({ productId: id, uomId: dus, ratio: 12 })
  await db.insert(productPrices).values([
    price(id, a, pcs, 'RETAIL', 6000), price(id, a, dus, 'GROSIR', 66000),
    price(id, b, pcs, 'RETAIL', 5000), price(id, b, pcs, 'MEMBER', 4900), price(id, b, dus, 'GROSIR', 55000),
  ])
  await db.insert(productUomCosts).values([
    { productId: id, branchId: a, uomId: pcs, costPrice: 4500 },
    { productId: id, branchId: b, uomId: pcs, costPrice: 4000 },
  ])
  return id
}

const pricesOf = async (productId: number, branchId: number) =>
  Object.fromEntries((await db.select().from(productPrices).where(and(eq(productPrices.productId, productId), eq(productPrices.branchId, branchId))))
    .map((p) => [`${p.uomId === pcs ? 'PCS' : 'DUS'}:${p.tierType}`, p.price]))
const costOf = async (productId: number, branchId: number) =>
  (await db.select().from(productUomCosts).where(and(eq(productUomCosts.productId, productId), eq(productUomCosts.branchId, branchId))))[0]?.costPrice ?? null

beforeAll(async () => {
  const rows = await db.insert(branches).values(['A', 'B', 'C'].map((x) => ({ code: `${x}${run}`, name: `Cabang ${x} ${run}` }))).returning()
  ;[a, b, c] = rows.map((r) => r.id)
  const roleId = (await db.insert(roles).values({ name: `SH${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `Owner SH ${run}`, roleId, branchId: a }).returning())[0].id
  pcs = (await db.insert(unitsOfMeasure).values({ code: `SP${run}`, name: 'Pcs tes', isBase: true }).returning())[0].id
  dus = (await db.insert(unitsOfMeasure).values({ code: `SD${run}`, name: 'Dus tes', isBase: false }).returning())[0].id
})

describe('Salin harga antar cabang (DB lokal)', () => {
  it('menyalin harga jual satu produk saja; modal, produk lain, dan jenis harga tanpa sumber tidak berubah', async () => {
    const id = await makeProduct()
    const other = await makeProduct()
    const preview = await getProductCopyPreview(id, a)
    expect(preview.uoms.map((u) => u.uomId)).toEqual([pcs, dus])
    expect(preview.branches.map((x) => x.id)).toEqual(expect.arrayContaining([b, c]))
    expect(preview.branches.some((x) => x.id === a)).toBe(false)

    const result = await copyProductPricesToBranches({
      productId: id, sourceBranchId: a, userId, expectedPrices: preview.source,
      targets: [{ branchId: b, uomIds: [pcs] }, { branchId: c, uomIds: [pcs, dus] }],
    })
    expect(result).toEqual({ changedPrices: 3, changedBranches: 2 })
    expect(await pricesOf(id, b)).toEqual({ 'PCS:RETAIL': 6000, 'PCS:MEMBER': 4900, 'DUS:GROSIR': 55000 })
    expect(await pricesOf(id, c)).toEqual({ 'PCS:RETAIL': 6000, 'DUS:GROSIR': 66000 })
    expect(await costOf(id, b)).toBe(4000)
    expect(await costOf(id, c)).toBeNull()
    expect(await pricesOf(other, b)).toMatchObject({ 'PCS:RETAIL': 5000 })

    const [entry] = await getPriceHistory({ branchId: b, productId: id, uomId: pcs })
    expect(entry).toMatchObject({ source: 'COPY_BRANCH', reference: `Cabang A ${run}`, userName: `Owner SH ${run}` })
    expect(entry.changes).toEqual([{ kind: 'PRICE', tier: 'RETAIL', from: 5000, to: 6000, deleted: false }])
  })

  it('ditolak bila harga sumber berubah sejak dilihat; tidak ada cabang yang berubah', async () => {
    const id = await makeProduct()
    const { source } = await getProductCopyPreview(id, a)
    await db.update(productPrices).set({ price: 7000 })
      .where(and(eq(productPrices.productId, id), eq(productPrices.branchId, a), eq(productPrices.uomId, pcs)))
    const error = await copyProductPricesToBranches({
      productId: id, sourceBranchId: a, userId, expectedPrices: source, targets: [{ branchId: b, uomIds: [pcs] }],
    }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(PriceCopyError)
    expect((error as PriceCopyError).status).toBe(409)
    expect(await pricesOf(id, b)).toMatchObject({ 'PCS:RETAIL': 5000 })
  })

  it('salin semua produk: markup dibulatkan, modal tidak ikut, dan riwayat tercatat', async () => {
    const id = await makeProduct()
    const input = { sourceBranchId: a, sourceBranchName: `Cabang A ${run}`, targetBranchId: b, markupPercent: 2.5, includeCost: false, userId }
    expect((await copyAllBranchPrices(input)).copied).toBeGreaterThanOrEqual(2)
    expect(await pricesOf(id, b)).toEqual({ 'PCS:RETAIL': 6150, 'PCS:MEMBER': 4900, 'DUS:GROSIR': 67650 })
    expect(await costOf(id, b)).toBe(4000)
    const [entry] = await getPriceHistory({ branchId: b, productId: id, uomId: dus })
    expect(entry.changes).toEqual([{ kind: 'PRICE', tier: 'GROSIR', from: 55000, to: 67650, deleted: false }])

    expect((await copyAllBranchPrices(input)).copied).toBe(0)
    await copyAllBranchPrices({ ...input, includeCost: true })
    expect(await costOf(id, b)).toBe(4500)
  })

  it('markup: pembulatan ke rupiah terdekat', () => {
    expect(applyMarkup(1005, 10)).toBe(1106)
    expect(applyMarkup(5000, -99)).toBe(50)
    expect(applyMarkup(5000, 0)).toBe(5000)
  })
})
