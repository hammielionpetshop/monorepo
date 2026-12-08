import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, roles, users, unitsOfMeasure, products, productUomConversions, monthEndPositions, monthEndPositionStocks,
  monthEndPositionCancellations, monthEndPositionStockSources, suppliers, purchaseOrders, productStockBatches,
  interBranchTransfers, interBranchTransferItems, eq, and, sql,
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

  it('asal stok per supplier / kiriman cabang / tanpa asal ikut dicatat; jumlahnya sama dengan baris stok', async () => {
    const uomId = (await db.insert(unitsOfMeasure).values({ code: `Q${run}`, name: 'PCS asal', isBase: true }).returning())[0].id
    const productC = (await db.insert(products).values({ name: `Posisi C ${run}`, baseUomId: uomId, defaultCostPrice: 50 }).returning())[0].id
    const gudang = (await db.insert(branches).values({ code: `PG${run}`, name: `Gudang Posisi ${run}` }).returning())[0].id
    const supA = (await db.insert(suppliers).values({ name: `Sup A ${run}` }).returning())[0].id
    const supB = (await db.insert(suppliers).values({ name: `Sup B ${run}` }).returning())[0].id
    const po = async (supplierId: number, no: string) => (await db.insert(purchaseOrders).values({
      poNumber: `PO-${run}-${no}`, branchId, supplierId, totalAmount: 0, createdById: userId,
    }).returning())[0].id
    const poA = await po(supA, 'A')
    const poB = await po(supB, 'B')
    const ibt = (await db.insert(interBranchTransfers).values({
      ibtNumber: `IBT-${run}`, sourceBranchId: gudang, destinationBranchId: branchId, requestedById: userId, status: 'RECEIVED',
    }).returning())[0].id
    const ti = (await db.insert(interBranchTransferItems).values({
      transferId: ibt, productId: productC, uomId, qtyRequested: 3, qtyShipped: 3, qtyReceived: 3,
    }).returning())[0].id
    const batch = (qty: number, cost: number, extra: { purchaseOrderId?: number; transferItemId?: number }) => ({
      productId: productC, branchId, uomId, qtyReceived: qty, qtyRemaining: qty, costPrice: cost, ...extra,
    })
    await db.insert(productStockBatches).values([
      batch(4, 100, { purchaseOrderId: poA }),
      batch(2, 100, { purchaseOrderId: poA }),
      batch(5, 200, { purchaseOrderId: poB }),
      batch(3, 150, { transferItemId: ti }),
      batch(1, 70, {}),
    ])

    const created = await captureMonthEndPosition({ kind: 'MANUAL', takenBy: userId, reason: 'tes asal supplier' })
    const [header] = await db.select().from(monthEndPositions).where(eq(monthEndPositions.id, created!.id))
    expect((header.summary as PositionSummary).stock.sourcesRecorded).toBe(true)

    const rows = await db.select().from(monthEndPositionStockSources).where(and(
      eq(monthEndPositionStockSources.positionId, created!.id),
      eq(monthEndPositionStockSources.branchId, branchId),
      eq(monthEndPositionStockSources.productId, productC),
    ))
    const pick = (r: (typeof rows)[number]) =>
      [r.sourceKind, r.supplierName ?? r.sourceBranchName, r.qtyBase, r.value]
    expect(rows.map(pick).sort()).toEqual([
      ['BRANCH', `Gudang Posisi ${run}`, 3, 450],
      ['SUPPLIER', `Sup A ${run}`, 6, 600],
      ['SUPPLIER', `Sup B ${run}`, 5, 1000],
      ['UNKNOWN', null, 1, 70],
    ].sort())

    // Total asal per baris = nilai baris stok, untuk SEMUA baris catatan.
    const mismatch = await db.execute(sql`
      select s.branch_id, s.product_id from petshop.month_end_position_stocks s
      left join (select branch_id, product_id, sum(value) as v, sum(qty_base) as q
        from petshop.month_end_position_stock_sources where position_id = ${created!.id} group by 1, 2) x
        on x.branch_id = s.branch_id and x.product_id = s.product_id
      where s.position_id = ${created!.id} and (x.v is distinct from s.value or x.q is distinct from s.qty_base)`)
    expect(mismatch).toHaveLength(0)

    // Lihat Posisi Saat Ini menghitung asal yang sama.
    const { sources } = await previewMonthEndPosition()
    expect(sources.filter((x) => x.branchId === branchId && x.productId === productC)).toHaveLength(4)

    // Tidak bisa diubah/dihapus.
    await expect(db.delete(monthEndPositionStockSources).where(eq(monthEndPositionStockSources.id, rows[0].id))).rejects.toThrow()
    await expect(db.update(monthEndPositionStockSources).set({ value: 1 }).where(eq(monthEndPositionStockSources.id, rows[0].id)))
      .rejects.toThrow()
  })
})
