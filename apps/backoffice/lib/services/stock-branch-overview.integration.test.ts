import { randomUUID } from 'node:crypto'
import { beforeAll, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, productUomConversions, productStocks, productStockBatches, stockShortfalls,
  interBranchTransferItems, interBranchTransfers, purchaseOrders, roles, suppliers, users,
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

it('barang masuk menyebut supplier pembelian atau cabang pengirimnya', async () => {
  const uomId = (await db.insert(unitsOfMeasure).values({ code: `A${run}`, name: 'PCS asal', isBase: true }).returning())[0].id
  const itemId = (await db.insert(products).values({ name: `Asal ${run}`, baseUomId: uomId, defaultCostPrice: 1000 }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `ASL${run}` }).returning())[0].id
  const userId = (await db.insert(users).values({ name: `ASL${run}`, roleId, branchId: ids.Gudang }).returning())[0].id
  const supplierId = (await db.insert(suppliers).values({ name: `Supplier ${run}` }).returning())[0].id
  const purchaseOrderId = (await db.insert(purchaseOrders).values({
    poNumber: `PO-ASL-${run}`, branchId: ids.Raja, supplierId, totalAmount: 0, createdById: userId,
  }).returning())[0].id
  const transferId = (await db.insert(interBranchTransfers).values({
    ibtNumber: `IBT-ASL-${run}`, sourceBranchId: ids.Gudang, destinationBranchId: ids.Raja, requestedById: userId, status: 'RECEIVED',
  }).returning())[0].id
  const transferItemId = (await db.insert(interBranchTransferItems).values({
    transferId, productId: itemId, uomId, qtyRequested: 5, costPriceAtTransfer: 1000,
  }).returning())[0].id
  const batch = { productId: itemId, branchId: ids.Raja, uomId, qtyReceived: 5, qtyRemaining: 5, costPrice: 1000 }
  await db.insert(productStockBatches).values([
    { ...batch, purchaseOrderId, receivedAt: new Date('2026-12-01') },
    { ...batch, transferItemId, receivedAt: new Date('2026-12-02') },
    { ...batch, receivedAt: new Date('2026-12-03') },
  ])

  const batches = (await getStockBranchOverview(itemId))?.branches[0].batches
  expect(batches?.map((b) => [b.poNumber, b.supplierName, b.sourceBranchName])).toEqual([
    [`PO-ASL-${run}`, `Supplier ${run}`, null],
    [null, null, `Gudang ${run}`],
    [null, null, null],
  ])
})
