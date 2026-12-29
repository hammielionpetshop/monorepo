import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, productUomCosts, suppliers, roles, users,
  purchaseOrders, purchaseOrderItems,
} from '../db'
import { ownerApprovalReason } from './po-approval'

// Batas persetujuan Owner untuk PO dengan harga menyusul, di DB lokal.
const run = randomUUID().slice(0, 8)
let branchId: number
let userId: number
let supplierId: number
let pcs: number
let knownId: number
let unknownId: number
let seq = 0

async function reason(items: { productId: number; qty: number; unitCost: number }[]) {
  seq += 1
  const totalAmount = items.reduce((sum, i) => sum + i.qty * i.unitCost, 0)
  const [po] = await db.insert(purchaseOrders).values({
    poNumber: `PO-BTS-${run}-${seq}`, branchId, supplierId, status: 'PENDING_APPROVAL', totalAmount, createdById: userId,
  }).returning()
  await db.insert(purchaseOrderItems).values(items.map((i) => ({
    poId: po.id, productId: i.productId, uomId: pcs, qtyOrdered: i.qty, unitCost: i.unitCost,
  })))
  return ownerApprovalReason(po)
}

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `BTS${run}`, name: `Cabang Batas ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `BTS${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `BTS${run}`, roleId, branchId }).returning())[0].id
  supplierId = (await db.insert(suppliers).values({ name: `Supplier Batas ${run}` }).returning())[0].id
  pcs = (await db.insert(unitsOfMeasure).values({ code: `B${run}`, name: 'PCS tes', isBase: true }).returning())[0].id
  knownId = (await db.insert(products).values({ name: `Pakan Batas ${run}`, baseUomId: pcs, defaultCostPrice: 0 }).returning())[0].id
  unknownId = (await db.insert(products).values({ name: `Barang Baru ${run}`, baseUomId: pcs, defaultCostPrice: 0 }).returning())[0].id
  await db.insert(productUomCosts).values({ productId: knownId, uomId: pcs, branchId, costPrice: 100_000 })
}, 60_000)

describe('ownerApprovalReason', () => {
  it('semua berharga: hanya total PO yang dilihat, batasnya tepat Rp5 juta', async () => {
    expect(await reason([{ productId: knownId, qty: 1, unitCost: 4_999_999 }])).toBeNull()
    expect(await reason([{ productId: knownId, qty: 1, unitCost: 5_000_000 }])).toContain('Owner')
  })

  it('harga menyusul: dihitung dari modal terakhir, batasnya tepat Rp5 juta', async () => {
    expect(await reason([{ productId: knownId, qty: 49, unitCost: 0 }])).toBeNull()
    expect(await reason([{ productId: knownId, qty: 50, unitCost: 0 }])).toContain('5.000.000 (1 barang')
  })

  it('campuran: barang berharga dan perkiraan dijumlahkan', async () => {
    const priced = { productId: unknownId, qty: 1, unitCost: 4_000_000 }
    expect(await reason([priced, { productId: knownId, qty: 9, unitCost: 0 }])).toBeNull()
    expect(await reason([priced, { productId: knownId, qty: 10, unitCost: 0 }])).toContain('5.000.000')
  })

  it('tanpa harga dan tanpa modal terakhir: barangnya disebut dan diminta ke Owner', async () => {
    expect(await reason([{ productId: unknownId, qty: 1, unitCost: 0 }])).toContain(`Barang Baru ${run}`)
  })
})
