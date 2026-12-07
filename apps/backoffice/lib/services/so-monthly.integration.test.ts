import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { db, branches, unitsOfMeasure, products, productStocks, productStockBatches, roles, users, stockOpnames, stockOpnameItems, damagedGoods, eq, and } from '../db'
import { createDamagedReport, listHrisEmployeeReports, pendingDamagedProductIds } from './damaged-goods-report'

vi.mock('@/lib/authz', () => ({
  requirePermission: async () => ({ userId, branchId, branchScope: 'ALL', role: 'OWNER' }),
  getAuth: async () => ({ userId, branchId, branchScope: 'ALL', role: 'OWNER' }),
  hasPermission: () => true,
}))

import { POST as createSoRoute } from '../../app/api/bo/stock-opnames/route'
import { PATCH as decideRoute } from '../../app/api/bo/stock-opnames/[id]/items/decide/route'
import { PATCH as editItemsRoute } from '../../app/api/bo/stock-opnames/[id]/items/route'
import { POST as officeCountRoute } from '../../app/api/bo/stock-opnames/[id]/monthly/office-count/route'
import {
  monthlyProgress, monthlyReview, monthlySoNumber, officeCountMonthly, openMonthlySo, recordMonthlyCount, recordMonthlyRecount, recountDueOn, requestMonthlyRecount,
  SoMonthlyError,
} from './so-monthly'

// SO Bulanan (Penjaga Produk SO-2): barang A stok 10 dihitung 8 (selisih −2), barang B stok 5 dihitung 5 (cocok).
const run = randomUUID().slice(0, 8)
const period = '2026-12-26'
let branchId: number
let userId: number
let a: number
let b: number
let c: number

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
  c = (await db.insert(products).values({ name: `SB C ${run}`, baseUomId: pcs, defaultCostPrice: 1000 }).returning())[0].id
  await db.insert(productStocks).values([
    { productId: a, branchId, uomId: pcs, qty: 10 }, { productId: b, branchId, uomId: pcs, qty: 5 }, { productId: c, branchId, uomId: pcs, qty: 20 },
  ])
  await db.insert(productStockBatches).values([
    { productId: a, branchId, uomId: pcs, qtyReceived: 10, qtyRemaining: 10, costPrice: 1000 },
    { productId: b, branchId, uomId: pcs, qtyReceived: 5, qtyRemaining: 5, costPrice: 1000 },
    { productId: c, branchId, uomId: pcs, qtyReceived: 20, qtyRemaining: 20, costPrice: 1000 },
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

  it('SO-3: tenggat hitung ulang 3 hari, tidak lewat tanggal 25', () => {
    expect(recountDueOn('2027-01-10', period)).toBe('2027-01-13')
    expect(recountDueOn('2027-01-24', period)).toBe('2027-01-25')
  })

  it('SO-3: Hitung Ulang — tidak bisa disetujui/ditolak/diubah selagi menunggu; hitungan ke-2 terakhir lalu disetujui', async () => {
    const [so] = await db.select().from(stockOpnames).where(and(eq(stockOpnames.branchId, branchId), eq(stockOpnames.periodStart, period)))
    const ctx = { params: Promise.resolve({ id: String(so.id) }) }
    const first = await recordMonthlyCount({ branchId, periodStart: period, productId: c, physicalBaseQty: 12, employeeId: 7, employeeName: 'Ani' })
    await expect(recordMonthlyRecount({ branchId, periodStart: period, productId: c, physicalBaseQty: 18, employeeId: 7, employeeName: 'Ani' }))
      .rejects.toMatchObject({ status: 409 })
    await expect(requestMonthlyRecount({ soId: so.id, itemId: first.itemId, userId, note: 'x' })).rejects.toMatchObject({ status: 400 })
    const req = await requestMonthlyRecount({ soId: so.id, itemId: first.itemId, userId, note: 'selisih terlalu besar', today: '2027-01-10' })
    expect(req.dueOn).toBe('2027-01-13')
    await expect(requestMonthlyRecount({ soId: so.id, itemId: first.itemId, userId, note: 'minta lagi dong' })).rejects.toMatchObject({ status: 409 })
    const progress = await monthlyProgress({ branchId, periodStart: period })
    expect(progress.open && progress.items.find((i) => i.productId === c)).toMatchObject({ recountWanted: true, recountDueOn: '2027-01-13' })

    expect((await decideRoute(json({ decisions: [{ itemId: first.itemId, action: 'APPROVE' }] }, 'PATCH') as never, ctx)).status).toBe(409)
    expect((await decideRoute(json({ decisions: [{ itemId: first.itemId, action: 'REJECT', note: 'tolak' }] }, 'PATCH') as never, ctx)).status).toBe(400)
    expect((await editItemsRoute(json({ items: [{ id: first.itemId, physicalQty: 20 }] }, 'PATCH') as never, ctx)).status).toBe(400)

    expect((await recordMonthlyRecount({ branchId, periodStart: period, productId: c, physicalBaseQty: 18, employeeId: 9, employeeName: 'Caca' })).repeated).toBe(false)
    expect((await recordMonthlyRecount({ branchId, periodStart: period, productId: c, physicalBaseQty: 18, employeeId: 9, employeeName: 'Caca' })).repeated).toBe(true)
    await expect(recordMonthlyRecount({ branchId, periodStart: period, productId: c, physicalBaseQty: 17, employeeId: 9, employeeName: 'Caca' }))
      .rejects.toMatchObject({ status: 409 })
    await expect(requestMonthlyRecount({ soId: so.id, itemId: first.itemId, userId, note: 'ketiga kalinya' })).rejects.toMatchObject({ status: 409 })

    const review = await monthlyReview(so.id)
    expect(review?.items.find((i) => i.productId === c)).toMatchObject({
      physicalQty: 12, isRecounted: true, recountPhysicalQty: 18, recountVarianceQty: -2, varianceCostValue: 2000, recountedByName: 'Caca',
    })
    expect(await stockOf(c)).toBe(20)
    expect((await decideRoute(json({ decisions: [{ itemId: first.itemId, action: 'APPROVE' }] }, 'PATCH') as never, ctx)).status).toBeLessThan(300)
    expect(await stockOf(c)).toBe(18)
  })

  it('SO-6: laporan barang rusak dari HRIS — clientRef tidak dobel; PENDING menahan Setujui SO; lepas setelah diputuskan', async () => {
    const [so] = await db.select().from(stockOpnames).where(and(eq(stockOpnames.branchId, branchId), eq(stockOpnames.periodStart, period)))
    const ctx = { params: Promise.resolve({ id: String(so.id) }) }
    const hrisEmployee = 100_000 + Math.floor(Math.random() * 1_000_000)
    const [pcs] = await db.select({ uomId: products.baseUomId }).from(products).where(eq(products.id, b))
    // Barang D stok 7 dihitung 6 (selisih −1): satu rusak sudah dilapor tetapi belum diputuskan.
    const d = (await db.insert(products).values({ name: `SB D ${run}`, baseUomId: pcs.uomId, defaultCostPrice: 1000 }).returning())[0].id
    await db.insert(productStocks).values({ productId: d, branchId, uomId: pcs.uomId, qty: 7 })
    await db.insert(productStockBatches).values({ productId: d, branchId, uomId: pcs.uomId, qtyReceived: 7, qtyRemaining: 7, costPrice: 1000 })
    await recordMonthlyCount({ branchId, periodStart: period, productId: d, physicalBaseQty: 6, employeeId: 7, employeeName: 'Ani' })
    const input = {
      branchId, reason: 'RUSAK' as const, notes: 'sobek', clientRef: `ref-${run}`,
      items: [{ productId: d, uomId: pcs.uomId, qty: 1, photoUrl: '/uploads/tes.jpg' }],
      reporter: { kind: 'HRIS' as const, employeeId: hrisEmployee, employeeName: 'Tari' },
    }
    const first = await createDamagedReport(input)
    expect(first.repeated).toBe(false)
    expect(first.header).toMatchObject({ reportedById: null, reportedVia: 'HRIS', hrisEmployeeName: 'Tari', status: 'PENDING' })
    const again = await createDamagedReport(input)
    expect(again).toMatchObject({ repeated: true, header: { id: first.header.id } })
    expect((await listHrisEmployeeReports(hrisEmployee)).map((r) => r.id)).toEqual([first.header.id])
    // Laporan tanpa pelapor sama sekali ditolak DB (CHECK damaged_goods_reporter_present).
    await expect(db.insert(damagedGoods).values({ branchId, reason: 'RUSAK', totalLossValue: 0, status: 'PENDING', reportedAt: new Date() })).rejects.toThrow()

    expect([...(await pendingDamagedProductIds(branchId, [a, b, c, d]))]).toEqual([d])
    const progress = await monthlyProgress({ branchId, periodStart: period })
    expect(progress.open && progress.damagedPendingProductIds).toEqual([d])
    const [item] = await db.select().from(stockOpnameItems).where(and(eq(stockOpnameItems.soId, so.id), eq(stockOpnameItems.productId, d)))
    const held = await decideRoute(json({ decisions: [{ itemId: item.id, action: 'APPROVE' }] }, 'PATCH') as never, ctx)
    expect(held.status).toBe(409)
    expect((await held.json()).error).toMatch(/Laporan Barang Rusak/)

    await db.update(damagedGoods).set({ status: 'REJECTED', rejectionReason: 'tes' }).where(eq(damagedGoods.id, first.header.id))
    expect((await pendingDamagedProductIds(branchId, [d])).size).toBe(0)
    expect((await decideRoute(json({ decisions: [{ itemId: item.id, action: 'APPROVE' }] }, 'PATCH') as never, ctx)).status).toBeLessThan(300)
    expect(await stockOf(d)).toBe(6)
  })

  it('Tahap 2a: Hitung Kantor — saat menunggu hitung ulang, barang belum dihitung penjaga; langsung disetujui pakai angka kantor', async () => {
    const [so] = await db.select().from(stockOpnames).where(and(eq(stockOpnames.branchId, branchId), eq(stockOpnames.periodStart, period)))
    const ctx = { params: Promise.resolve({ id: String(so.id) }) }
    const [pcs] = await db.select({ uomId: products.baseUomId }).from(products).where(eq(products.id, b))
    const make = async (name: string, qty: number) => {
      const id = (await db.insert(products).values({ name: `${name} ${run}`, baseUomId: pcs.uomId, defaultCostPrice: 1000 }).returning())[0].id
      await db.insert(productStocks).values({ productId: id, branchId, uomId: pcs.uomId, qty })
      await db.insert(productStockBatches).values({ productId: id, branchId, uomId: pcs.uomId, qtyReceived: qty, qtyRemaining: qty, costPrice: 1000 })
      return id
    }
    // E: stok 10, penjaga hitung 4 (−6), kantor minta hitung ulang, lalu kantor datang sendiri: 9 (−1).
    const e = await make('SB E', 10)
    const counted = await recordMonthlyCount({ branchId, periodStart: period, productId: e, physicalBaseQty: 4, employeeId: 7, employeeName: 'Ani' })
    await requestMonthlyRecount({ soId: so.id, itemId: counted.itemId, userId, note: 'selisih terlalu besar', today: '2027-01-10' })
    await expect(officeCountMonthly({ soId: so.id, userId, itemId: counted.itemId, physicalBaseQty: 9, witnesses: [' ', ''] })).rejects.toMatchObject({ status: 400 })
    await expect(officeCountMonthly({ soId: so.id, userId, itemId: counted.itemId, physicalBaseQty: -1, witnesses: ['Ani'] })).rejects.toMatchObject({ status: 400 })
    const res = await officeCountRoute(json({ itemId: counted.itemId, physicalQty: 9, witnesses: ['Ani', 'Ani', 'Budi'], note: 'satu di gudang' }) as never, ctx)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ varianceQty: -1, varianceCostValue: 1000 })
    expect(await stockOf(e)).toBe(9)
    const [item] = await db.select().from(stockOpnameItems).where(eq(stockOpnameItems.id, counted.itemId))
    expect(item).toMatchObject({
      itemStatus: 'APPROVED', decidedById: userId, physicalQty: 4, varianceQty: -6, countedByName: 'Ani',
      officeSystemQty: 10, officePhysicalQty: 9, officeVarianceQty: -1, officeWitnesses: 'Ani, Budi', officeNote: 'satu di gudang', varianceCostValue: 1000,
    })
    // Sudah diputuskan: hitung kantor kedua, hitung ulang penjaga, dan Setujui ditolak.
    await expect(officeCountMonthly({ soId: so.id, userId, itemId: counted.itemId, physicalBaseQty: 8, witnesses: ['Ani'] })).rejects.toMatchObject({ status: 409 })
    await expect(recordMonthlyRecount({ branchId, periodStart: period, productId: e, physicalBaseQty: 9, employeeId: 7, employeeName: 'Ani' }))
      .rejects.toMatchObject({ status: 409 })
    expect((await decideRoute(json({ decisions: [{ itemId: counted.itemId, action: 'APPROVE' }] }, 'PATCH') as never, ctx)).status).toBe(409)
    const progress = await monthlyProgress({ branchId, periodStart: period })
    expect(progress.open && progress.items.find((i) => i.productId === e)).toMatchObject({ done: true, recountWanted: false })

    // F: belum dihitung penjaga sama sekali → muncul di daftar belum dihitung; kantor hitung 3 dari stok 5 (−2).
    const f = await make('SB F', 5)
    expect((await monthlyReview(so.id))?.uncounted.map((u) => u.productId)).toContain(f)
    const fr = await officeCountMonthly({ soId: so.id, userId, productId: f, physicalBaseQty: 3, witnesses: ['Budi'] })
    expect(fr.varianceQty).toBe(-2)
    expect(await stockOf(f)).toBe(3)
    const review = await monthlyReview(so.id)
    expect(review?.uncounted.map((u) => u.productId)).not.toContain(f)
    expect(review?.items.find((i) => i.productId === f)).toMatchObject({ itemStatus: 'APPROVED', countedByName: null, officePhysicalQty: 3, officeVarianceQty: -2 })
    // Penjaga yang menyusul mengirim hitungan barang itu ditolak (sudah masuk SO), dan kantor tidak bisa menghitungnya dobel.
    await expect(recordMonthlyCount({ branchId, periodStart: period, productId: f, physicalBaseQty: 3, employeeId: 7, employeeName: 'Ani' }))
      .rejects.toMatchObject({ status: 409 })
    await expect(officeCountMonthly({ soId: so.id, userId, productId: f, physicalBaseQty: 3, witnesses: ['Budi'] })).rejects.toMatchObject({ status: 409 })
    // Pilihan saksi = akun kasir aktif cabang (pengguna tes ini bukan KASIR/MANAGER, jadi tidak ikut).
    expect(review?.witnessChoices).not.toContain(`SB${run}`)
  })
})
