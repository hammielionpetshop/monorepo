import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, roles, users, unitsOfMeasure, products, productUomConversions, monthEndPositions, monthEndPositionStocks,
  monthEndPositionCancellations, eq, and, sql,
} from '../db'
import { StockService } from './stock-service'
import {
  cancelMonthEndPosition, captureMonthEndPosition, previewMonthEndPosition, type PositionSummary,
} from './month-end-position'

// Posisi Akhir Bulan: stok per cabang × produk = Σ sisa batch × modal batch (rumus Nilai & Stok Produk),
// catatan tidak bisa diubah/dihapus, dan catatan otomatis hanya satu per tanggal.
const run = randomUUID().slice(0, 8)
let branchId: number
let userId: number
let productA: number
let productB: number

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `PA${run}`, name: `Toko Posisi ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `PA${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `PA${run}`, roleId, branchId }).returning())[0].id
  const uomId = (await db.insert(unitsOfMeasure).values({ code: `P${run}`, name: 'PCS tes', isBase: true }).returning())[0].id
  productA = (await db.insert(products).values({ name: `Posisi A ${run}`, baseUomId: uomId, defaultCostPrice: 100 }).returning())[0].id
  productB = (await db.insert(products).values({ name: `Posisi B ${run}`, baseUomId: uomId, defaultCostPrice: 0 }).returning())[0].id
  const balId = (await db.insert(unitsOfMeasure).values({ code: `B${run}`, name: 'BAL tes', isBase: false }).returning())[0].id
  await db.insert(productUomConversions).values({ productId: productA, uomId: balId, ratio: 10 })
  await db.transaction(async (tx) => {
    await StockService.addStock(tx, branchId, productA, uomId, '10', '1000')
    await StockService.addStock(tx, branchId, productA, uomId, '5', '1200')
    await StockService.addStock(tx, branchId, productB, uomId, '4', '0')
  })
})

describe('Posisi Akhir Bulan (DB lokal)', () => {
  it('mencatat stok per produk dengan nilai modal batch dan ringkasan per cabang', async () => {
    const created = await captureMonthEndPosition({ kind: 'MANUAL', takenBy: userId, reason: 'sesudah SO tes' })
    expect(created).not.toBeNull()
    const rows = await db.select().from(monthEndPositionStocks)
      .where(and(eq(monthEndPositionStocks.positionId, created!.id), eq(monthEndPositionStocks.branchId, branchId)))
    const byProduct = new Map(rows.map((r) => [r.productId, r]))
    expect(byProduct.get(productA)).toMatchObject({ qtyBase: 15, value: 16_000, qtyZeroCost: 0, productName: `Posisi A ${run}` })
    expect(byProduct.get(productB)).toMatchObject({ qtyBase: 4, value: 0, qtyZeroCost: 4 })
    // Satuan besar disimpan saat dicatat (BAL = 10 PCS).
    expect(byProduct.get(productA)?.qtyDisplay).toBe(`1 B${run} 5 P${run}`)
    expect(byProduct.get(productB)?.qtyDisplay).toBe(`4 P${run}`)

    const [header] = await db.select().from(monthEndPositions).where(eq(monthEndPositions.id, created!.id))
    expect(header.kind).toBe('MANUAL')
    expect(header.takenBy).toBe(userId)
    const summary = header.summary as PositionSummary
    expect(summary.stock.branches.find((b) => b.branchId === branchId)).toMatchObject({ value: 16_000, lines: 2 })
    const [{ total }] = await db.execute<{ total: string }>(sql`
      select coalesce(sum(value), 0)::text as total from petshop.month_end_position_stocks where position_id = ${created!.id}`)
    expect(summary.stock.value).toBe(Number(total))
  })

  it('catatan manual tanpa alasan ditolak', async () => {
    await expect(captureMonthEndPosition({ kind: 'MANUAL', takenBy: userId, reason: '   ' })).rejects.toThrow('Alasan wajib')
  })

  it('catatan otomatis hanya satu per tanggal', async () => {
    const date = '2099-12-31'
    await captureMonthEndPosition({ kind: 'AUTOMATIC', positionDate: date, now: new Date('2100-01-01T05:00:00+07:00') })
    expect(await captureMonthEndPosition({ kind: 'AUTOMATIC', positionDate: date })).toBeNull()
    const list = await db.select().from(monthEndPositions)
      .where(and(eq(monthEndPositions.kind, 'AUTOMATIC'), eq(monthEndPositions.positionDate, date)))
    expect(list).toHaveLength(1)
    expect(list[0].isLate).toBe(true)
  })

  it('catatan otomatis harus tanggal terakhir bulan, mulai 31 Desember 2026', async () => {
    await expect(captureMonthEndPosition({ kind: 'AUTOMATIC', positionDate: '2026-11-30' })).rejects.toThrow()
    await expect(captureMonthEndPosition({ kind: 'AUTOMATIC', positionDate: '2099-11-15' })).rejects.toThrow()
  })

  it('catatan tidak bisa diubah atau dihapus', async () => {
    const [one] = await db.select({ id: monthEndPositions.id }).from(monthEndPositions).limit(1)
    await expect(db.update(monthEndPositions).set({ reason: 'ubah' }).where(eq(monthEndPositions.id, one.id))).rejects.toThrow()
    await expect(db.delete(monthEndPositionStocks).where(eq(monthEndPositionStocks.positionId, one.id))).rejects.toThrow()
    await expect(db.delete(monthEndPositions).where(eq(monthEndPositions.id, one.id))).rejects.toThrow()
  })

  it('Lihat Posisi Saat Ini menghitung sama tetapi tidak menyimpan', async () => {
    const [{ before }] = await db.execute<{ before: string }>(sql`select count(*)::text as before from petshop.month_end_positions`)
    const { summary, lines } = await previewMonthEndPosition()
    const a = lines.find((l) => l.branchId === branchId && l.productId === productA)
    expect(a).toMatchObject({ qtyBase: 15, value: 16_000, qtyDisplay: `1 B${run} 5 P${run}` })
    expect(summary.stock.branches.find((b) => b.branchId === branchId)).toMatchObject({ value: 16_000, lines: 2 })
    const [{ after }] = await db.execute<{ after: string }>(sql`select count(*)::text as after from petshop.month_end_positions`)
    expect(after).toBe(before)
  })

  it('catatan manual bisa dibatalkan sekali dengan alasan; otomatis tidak bisa; pembatalan terkunci', async () => {
    const manual = await captureMonthEndPosition({ kind: 'MANUAL', takenBy: userId, reason: 'salah tekan tes' })
    await expect(cancelMonthEndPosition({ positionId: manual!.id, cancelledBy: userId, reason: '  ' })).rejects.toThrow('Alasan wajib')
    await cancelMonthEndPosition({ positionId: manual!.id, cancelledBy: userId, reason: 'salah tekan' })
    await expect(cancelMonthEndPosition({ positionId: manual!.id, cancelledBy: userId, reason: 'lagi' })).rejects.toThrow('sudah dibatalkan')
    // Catatan asli tetap ada.
    expect(await db.select().from(monthEndPositions).where(eq(monthEndPositions.id, manual!.id))).toHaveLength(1)

    const [auto] = await db.select({ id: monthEndPositions.id }).from(monthEndPositions)
      .where(eq(monthEndPositions.kind, 'AUTOMATIC')).limit(1)
    await expect(cancelMonthEndPosition({ positionId: auto.id, cancelledBy: userId, reason: 'coba batal' })).rejects.toThrow('otomatis')
    // Penjaga database juga menolak bila layanan dilewati.
    await expect(db.insert(monthEndPositionCancellations).values({ positionId: auto.id, cancelledBy: userId, reason: 'langsung' })).rejects.toThrow()

    await expect(db.update(monthEndPositionCancellations).set({ reason: 'ubah' })
      .where(eq(monthEndPositionCancellations.positionId, manual!.id))).rejects.toThrow()
    await expect(db.delete(monthEndPositionCancellations)
      .where(eq(monthEndPositionCancellations.positionId, manual!.id))).rejects.toThrow()
  })
})
