import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { db, branches, unitsOfMeasure, products, productStocks, productStockBatches, roles, users, stockOpnames, stockOpnameItems, eq, and } from '../db'

vi.mock('@/lib/authz', () => ({
  requirePermission: async () => ({ userId, branchId, branchScope: 'ALL', role: 'OWNER' }),
  getAuth: async () => ({ userId, branchId, branchScope: 'ALL', role: 'OWNER' }),
  hasPermission: () => true,
}))

import { POST as createSoRoute } from '../../app/api/bo/stock-opnames/route'
import { PATCH as decideRoute } from '../../app/api/bo/stock-opnames/[id]/items/decide/route'
import { monthlyProgress, monthlySoNumber, openMonthlySo, recordMonthlyCount, SoMonthlyError } from './so-monthly'

// SO Bulanan (Penjaga Produk SO-2): barang A stok 10 dihitung 8 (selisih −2), barang B stok 5 dihitung 5 (cocok).
const run = randomUUID().slice(0, 8)
const period = '2026-12-26'
let branchId: number
let userId: number
let a: number
let b: number

const json = (body: unknown, method = 'POST') =>
  new Request('http://localhost', { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const stockOf = async (productId: number) =>
  (await db.select({ qty: productStocks.qty }).from(productStocks).where(and(eq(productStocks.productId, productId), eq(productStocks.branchId, branchId))))[0]?.qty

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `SB${run}`, name: `Toko SB ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `SB${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `SB${run}`, roleId, branchId }).returning())[0].id
  const pcs = (await db.insert(unitsOfMeasure).values({ code: `P${run}`, name: 'PCS tes', isBase: true }).returning())[0].id
  a = (await db.insert(products).values({ name: `SB A ${run}`, baseUomId: pcs, defaultCostPrice: 1000 }).returning())[0].id
  b = (await db.insert(products).values({ name: `SB B ${run}`, baseUomId: pcs, defaultCostPrice: 1000 }).returning())[0].id
  await db.insert(productStocks).values([{ productId: a, branchId, uomId: pcs, qty: 10 }, { productId: b, branchId, uomId: pcs, qty: 5 }])
  await db.insert(productStockBatches).values([
    { productId: a, branchId, uomId: pcs, qtyReceived: 10, qtyRemaining: 10, costPrice: 1000 },
    { productId: b, branchId, uomId: pcs, qtyReceived: 5, qtyRemaining: 5, costPrice: 1000 },
  ])
})

describe('SO Bulanan (DB lokal)', () => {
  it('nomor SO mengikuti bulan akhir periode', () => {
    expect(monthlySoNumber('2026-12-26', 3)).toBe('SOB-202701-3')
    expect(monthlySoNumber('2027-01-26', 3)).toBe('SOB-202702-3')
  })

  it('hitungan sebelum SO dibuka ditolak; buka idempoten', async () => {
    await expect(recordMonthlyCount({ branchId, periodStart: period, productId: a, physicalBaseQty: 8, employeeId: 7, employeeName: 'Ani' }))
      .rejects.toBeInstanceOf(SoMonthlyError)
    const first = await openMonthlySo({ branchId, periodStart: period, userId })
    const again = await openMonthlySo({ branchId, periodStart: period, userId })
    expect(first.created).toBe(true)
    expect(again).toMatchObject({ soId: first.soId, created: false })
    await expect(openMonthlySo({ branchId, periodStart: '2026-12-25', userId })).rejects.toBeInstanceOf(SoMonthlyError)
  })

  it('SO Bulanan tidak menghalangi SO Besar biasa di cabang yang sama', async () => {
    const res = await createSoRoute(json({ branchId }) as never)
    expect(res.status).toBe(201)
  })

  it('hitungan buta: selisih dicatat, ulangan sama aman, angka beda ditolak, stok belum berubah', async () => {
    const counted = await recordMonthlyCount({ branchId, periodStart: period, productId: a, physicalBaseQty: 8, employeeId: 7, employeeName: 'Ani' })
    expect(counted.repeated).toBe(false)
    expect((await recordMonthlyCount({ branchId, periodStart: period, productId: a, physicalBaseQty: 8, employeeId: 7, employeeName: 'Ani' })).repeated).toBe(true)
    await expect(recordMonthlyCount({ branchId, periodStart: period, productId: a, physicalBaseQty: 9, employeeId: 7, employeeName: 'Ani' }))
      .rejects.toMatchObject({ status: 409 })
    await recordMonthlyCount({ branchId, periodStart: period, productId: b, physicalBaseQty: 5, employeeId: 8, employeeName: 'Budi' })
    const [item] = await db.select().from(stockOpnameItems).where(eq(stockOpnameItems.id, counted.itemId))
    expect(item).toMatchObject({ systemQty: 10, physicalQty: 8, varianceQty: -2, itemStatus: 'PENDING', countedByHrisEmployeeId: 7, countedByName: 'Ani' })
    expect(item.varianceCostValue).toBe(2000)
    expect(await stockOf(a)).toBe(10)
    const progress = await monthlyProgress({ branchId, periodStart: period })
    expect(progress.open && progress.status).toBe('PENDING')
    expect(progress.open && progress.items.map((i) => [i.productId, i.done]).sort()).toEqual([[a, false], [b, true]].sort())
    expect(JSON.stringify(progress)).not.toMatch(/systemQty|varianceQty|physicalQty/)
  })

  it('kantor menyetujui per barang → stok dikoreksi dengan delta', async () => {
    const [so] = await db.select().from(stockOpnames).where(and(eq(stockOpnames.branchId, branchId), eq(stockOpnames.periodStart, period)))
    const [item] = await db.select().from(stockOpnameItems).where(and(eq(stockOpnameItems.soId, so.id), eq(stockOpnameItems.productId, a)))
    const res = await decideRoute(json({ decisions: [{ itemId: item.id, action: 'APPROVE' }] }, 'PATCH') as never, { params: Promise.resolve({ id: String(so.id) }) })
    expect(res.status).toBeLessThan(300)
    expect(await stockOf(a)).toBe(8)
  })
})
