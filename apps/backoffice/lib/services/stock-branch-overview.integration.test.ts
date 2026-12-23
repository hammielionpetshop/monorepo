import { randomUUID } from 'node:crypto'
import { beforeAll, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, productUomConversions, productStocks, productStockBatches, stockShortfalls,
} from '../db'
import { getStockBranchOverview } from './stock-branch-overview'

// Tab Stok per Cabang: sisa mengikuti stok sistem, bukan jumlah batch. SAK = 25 PCS.
const run = randomUUID().slice(0, 8)
const ids: Record<string, number> = {}
let productId: number

beforeAll(async () => {
  for (const name of ['Gudang', 'Raja', 'Sisa', 'Kosong']) {
    ids[name] = (await db.insert(branches).values({ code: `${name[0]}${run}`, name: `${name} ${run}` }).returning())[0].id
  }
  const pcs = (await db.insert(unitsOfMeasure).values({ code: `P${run}`, name: 'PCS tes', isBase: true }).returning())[0].id
  const sak = (await db.insert(unitsOfMeasure).values({ code: `S${run}`, name: 'SAK tes' }).returning())[0].id
  productId = (await db.insert(products).values({ name: `Cabang ${run}`, baseUomId: pcs, defaultCostPrice: 1000 }).returning())[0].id
  await db.insert(productUomConversions).values({ productId, uomId: sak, ratio: 25 })
  await db.insert(productStockBatches).values({ productId, branchId: ids.Raja, uomId: pcs, qtyReceived: 125, qtyRemaining: 94, costPrice: 1000 })
  await db.insert(stockShortfalls).values([
    { productId, branchId: ids.Raja, qtyShort: 1, qtyRemaining: 1, costPricePerUnit: 1000, sourceType: 'SALE', writtenOffAt: new Date() },
    { productId, branchId: ids.Gudang, qtyShort: 25, qtyRemaining: 25, costPricePerUnit: 1000, sourceType: 'SALE' },
  ])
  await db.insert(productStocks).values([
    { productId, branchId: ids.Raja, uomId: pcs, qty: 93 },
    { productId, branchId: ids.Gudang, uomId: pcs, qty: -25 },
    { productId, branchId: ids.Sisa, uomId: sak, qty: 2 },
    { productId, branchId: ids.Kosong, uomId: pcs, qty: 0 },
  ])
})

it('memakai stok sistem per cabang, termasuk yang minus dan yang tanpa rincian barang masuk', async () => {
  const data = await getStockBranchOverview(productId)
  expect(data?.units.map((u) => u.ratio)).toEqual([25, 1])
  expect(data?.branches.map((b) => [b.branchId, b.systemQty, b.totalQty, b.totalValue, b.writtenOffQty])).toEqual([
    [ids.Gudang, -25, '0', '0', '0'],
    [ids.Raja, 93, '94', '94000', '1'],
    [ids.Sisa, 50, '0', '0', '0'],
  ])
  expect(data?.branches[1].batches[0].sourceBranchName).toBeNull()
})

it('pengguna satu cabang hanya melihat cabangnya', async () => {
  expect((await getStockBranchOverview(productId, ids.Sisa))?.branches.map((b) => b.branchId)).toEqual([ids.Sisa])
})
