import { randomUUID } from 'node:crypto'
import { beforeAll, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, productUomConversions, roles, users, shifts, transactions, transactionItems,
  stockAdjustments, stockOpnames, stockOpnameItems, productStocks,
} from '../db'
import { getStockMutationTimeline, TIMELINE_PAGE_SIZE, type StockMutationTimelineEntry } from './stock-mutation-summary'

// Riwayat stok (Ringkasan Stok per Produk): terbaru di atas, angka hitungan opname, tanda nota batal,
// dan halaman berikutnya. SAK = 5 PCS (satuan dasar).
const run = randomUUID().slice(0, 8)
const at = (minute: number) => new Date(Date.UTC(2026, 9, 10, 3, minute))
let branchId: number
let productId: number

async function timeline(direction?: 'in' | 'out', cursor?: number | null) {
  const t = await getStockMutationTimeline({ productId, branchId, startDate: '2026-10-10', endDate: '2026-10-10', mode: 'transaction', direction, cursor })
  if (t?.mode !== 'transaction') throw new Error('timeline tidak terbaca')
  return t
}

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `RS${run}`, name: `Gudang RS ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `RS${run}` }).returning())[0].id
  const userId = (await db.insert(users).values({ name: `RS${run}`, roleId, branchId }).returning())[0].id
  const pcs = (await db.insert(unitsOfMeasure).values({ code: `P${run}`, name: 'PCS tes', isBase: true }).returning())[0].id
  const sak = (await db.insert(unitsOfMeasure).values({ code: `S${run}`, name: 'SAK tes' }).returning())[0].id
  productId = (await db.insert(products).values({ name: `Riwayat ${run}`, baseUomId: pcs, defaultCostPrice: 1000 }).returning())[0].id
  await db.insert(productUomConversions).values({ productId, uomId: sak, ratio: 5 })
  const shiftId = (await db.insert(shifts).values({ branchId, openedById: userId, shiftNumber: 1, assignedCashiers: [userId], openingCash: 0 }).returning())[0].id

  // 120 penyesuaian +1, nota 1 sak yang dibatalkan (keluar lalu kembali), lalu opname −1 sak → 1 sak.
  await db.insert(stockAdjustments).values(Array.from({ length: 120 }, (_, i) => ({
    productId, branchId, adjustedById: userId, previousQty: i, newQty: i + 1, reason: 'tes', createdAt: new Date(at(0).getTime() + i * 1000),
  })))
  const [trx] = await db.insert(transactions).values({
    trxNumber: `RS-${run}`, branchId, shiftId, cashierId: userId, totalAmount: 5000, payableAmount: 5000, paidAmount: 5000, changeAmount: 0,
    status: 'VOIDED', createdAt: at(10), updatedAt: at(11),
  }).returning()
  await db.insert(transactionItems).values({ transactionId: trx.id, productId, uomId: sak, qty: 1, unitPrice: 5000, cogs: 5000, totalPrice: 5000, priceTier: 'RETAIL' })
  const [so] = await db.insert(stockOpnames).values({ soNumber: `SO-${run}`, type: 'FULL', branchId, createdById: userId, approvedById: userId, status: 'APPROVED', approvedAt: at(20) }).returning()
  await db.insert(stockOpnameItems).values({
    soId: so.id, productId, uomId: sak, systemQty: -1, physicalQty: 1, varianceQty: 2, varianceReason: 'nota belum dicatat', countedByName: 'Annisa', itemStatus: 'APPROVED', decidedAt: at(20),
  })
  await db.insert(productStocks).values({ productId, branchId, uomId: pcs, qty: 5 })
})

it('menampilkan yang terbaru dulu dengan saldo bersambung sampai stok awal, tanpa baris dobel antar halaman', async () => {
  const first = await timeline()
  expect(first.units.map((u) => u.ratio)).toEqual([5, 1])
  expect([first.closingQty, first.openingQty, first.total]).toEqual([5, -125, 123])
  expect(first.movements).toEqual({ ADJUSTMENT: 120, SALE_OUT: -5, SALE_VOID: 5, OPNAME: 10 })
  expect(first.entries).toHaveLength(TIMELINE_PAGE_SIZE)
  const second = await timeline(undefined, first.nextCursor)
  expect(second.nextCursor).toBeNull()

  const all: StockMutationTimelineEntry[] = [...first.entries, ...second.entries]
  expect(new Set(all.map((e) => e.id)).size).toBe(123)
  let expected = first.closingQty
  for (const e of all) {
    expect(e.balance).toBe(expected)
    expected -= e.qtyBase
  }
  expect(expected).toBe(first.openingQty)
})

it('opname membawa catatan & hasil hitung dalam satuan dasar; nota batal ditandai di baris jualnya saja', async () => {
  const [opname, voidRow, sale, adjustment] = (await timeline()).entries
  expect([opname.movementType, opname.qtyBase, opname.notes]).toEqual(['OPNAME', 10, 'nota belum dicatat'])
  expect(opname.opname).toEqual({ systemQty: -5, physicalQty: 5, countedBy: 'Annisa' })
  expect([voidRow.movementType, voidRow.voided]).toEqual(['SALE_VOID', false])
  expect([sale.movementType, sale.voided, sale.opname]).toEqual(['SALE_OUT', true, null])
  expect(adjustment.opname).toBeNull()
})

it('saringan barang masuk / keluar tidak mengubah saldo', async () => {
  const out = await timeline('out')
  expect(out.entries.map((e) => [e.movementType, e.qtyBase, e.balance])).toEqual([['SALE_OUT', -5, -10]])
  expect((await timeline('in')).total).toBe(122)
})
