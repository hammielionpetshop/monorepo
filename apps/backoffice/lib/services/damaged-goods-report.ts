// Laporan Barang Rusak: satu jalur tulis untuk POS kasir dan HRIS (Penjaga Produk SO-6, spec
// docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md §12). Laporan masuk PENDING; stok TIDAK dipotong di
// sini — baru dipotong saat kantor menyetujui (route bo/damaged-goods/[id]/approve).
import { mkdir, writeFile } from 'fs/promises'
import { join } from 'path'
import { randomUUID } from 'crypto'
import Big from 'big.js'
import { fifoDeduct } from '@petshop/shared'
import {
  db,
  damagedGoods,
  damagedGoodsItems,
  shifts,
  products,
  productStockBatches,
  productUomConversions,
  unitsOfMeasure,
  eq,
  and,
  desc,
  inArray,
  sql,
} from '@/lib/db'
import { UPLOAD_IMAGE_EXTENSIONS, UPLOAD_MAX_BYTES } from '@/lib/proof-photo'

/** Alasan yang boleh dipakai laporan BARU. "HILANG" dihapus (owner 2026-12-03, K12): barang hilang = minus SO. */
export const NEW_DAMAGED_REASONS = ['RUSAK', 'EXPIRED'] as const
export type NewDamagedReason = (typeof NEW_DAMAGED_REASONS)[number]

export class DamagedReportError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export type DamagedItemInput = { productId: number; uomId: number; qty: number; photoUrl: string }

export type DamagedReporter =
  | { kind: 'POS'; userId: number }
  | { kind: 'HRIS'; employeeId: number; employeeName: string }

/** Simpan satu foto ke volume unggahan kasir (sama dengan /api/pos/uploads) dan kembalikan URL-nya. */
export async function saveDamagedPhoto(file: File): Promise<string> {
  const extension = UPLOAD_IMAGE_EXTENSIONS[file.type]
  if (!extension) throw new DamagedReportError(400, 'Hanya berkas foto (JPG, PNG, WEBP) yang bisa diunggah')
  if (file.size <= 0 || file.size > UPLOAD_MAX_BYTES) throw new DamagedReportError(400, 'Ukuran foto terlalu besar (maksimal 15 MB)')
  const uploadDir = process.env.UPLOAD_DIR ?? join(process.cwd(), 'public/uploads')
  await mkdir(uploadDir, { recursive: true })
  const filename = `${randomUUID()}.${extension}`
  await writeFile(join(uploadDir, filename), Buffer.from(await file.arrayBuffer()))
  return `/uploads/${filename}`
}

/**
 * Estimasi HPP TANPA memotong stok — baca batch FIFO apa adanya sekadar untuk menampilkan estimasi kerugian; nilai
 * NYATA dihitung ulang oleh StockService.deductStock saat approve (batch bisa berubah di antaranya).
 */
export async function estimateLossValue(branchId: number, productId: number, uomId: number, qty: number): Promise<number> {
  const [product] = await db
    .select({ baseUomId: products.baseUomId, defaultCostPrice: products.defaultCostPrice })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1)

  const baseUomId = product?.baseUomId ?? uomId
  let ratio = 1
  if (uomId !== baseUomId) {
    const [conv] = await db
      .select({ ratio: productUomConversions.ratio })
      .from(productUomConversions)
      .where(and(eq(productUomConversions.productId, productId), eq(productUomConversions.uomId, uomId)))
      .limit(1)
    ratio = conv?.ratio ?? 1
  }
  const qtyBase = Math.round(qty * ratio)

  const batches = await db
    .select({ id: productStockBatches.id, qtyRemaining: productStockBatches.qtyRemaining, costPrice: productStockBatches.costPrice, receivedAt: productStockBatches.receivedAt })
    .from(productStockBatches)
    .where(and(
      eq(productStockBatches.branchId, branchId),
      eq(productStockBatches.productId, productId),
      sql`${productStockBatches.qtyRemaining} > 0`,
    ))
    .orderBy(productStockBatches.receivedAt)

  const result = fifoDeduct(
    batches.map((b) => ({ batchId: b.id, qtyRemaining: b.qtyRemaining, costPrice: b.costPrice, receivedAt: b.receivedAt })),
    qtyBase,
    true, // allowNegative — ini cuma estimasi tampilan, jangan sampai menolak laporan
  )

  let totalCogs = result.totalCogs
  if (result.shortfallQty > 0 && Number(product?.defaultCostPrice) > 0) {
    totalCogs = new Big(totalCogs).plus(new Big(String(product!.defaultCostPrice)).times(result.shortfallQty)).toNumber()
  }
  return Math.round(totalCogs)
}

/** Satuan harus milik barang itu (satuan dasar atau konversinya) — dipakai jalur HRIS yang datang dari HP. */
export async function assertUnitsBelong(items: readonly { productId: number; uomId: number }[]): Promise<void> {
  const ids = [...new Set(items.map((i) => i.productId))]
  const rows = await db
    .select({ id: products.id, baseUomId: products.baseUomId, kind: products.productKind, active: products.isActive })
    .from(products)
    .where(inArray(products.id, ids))
  const conv = await db
    .select({ productId: productUomConversions.productId, uomId: productUomConversions.uomId })
    .from(productUomConversions)
    .where(inArray(productUomConversions.productId, ids))
  const byId = new Map(rows.map((r) => [r.id, r]))
  for (const item of items) {
    const p = byId.get(item.productId)
    if (!p || p.kind !== 'BARANG' || !p.active) throw new DamagedReportError(400, 'Barang tidak ditemukan atau bukan barang stok.')
    const ok = p.baseUomId === item.uomId || conv.some((c) => c.productId === item.productId && c.uomId === item.uomId)
    if (!ok) throw new DamagedReportError(400, 'Satuan tidak cocok dengan barangnya.')
  }
}

/** Laporan yang sudah dibuat dengan `clientRef` ini (kiriman ulang dari HP), atau null. */
export async function damagedReportByClientRef(clientRef: string) {
  const [same] = await db.select().from(damagedGoods).where(eq(damagedGoods.clientRef, clientRef)).limit(1)
  return same ?? null
}

/**
 * Tulis laporan PENDING. `clientRef` (HRIS) membuat kirim ulang aman: laporan yang sama dikembalikan, tidak dobel.
 */
export async function createDamagedReport(input: {
  branchId: number
  reason: NewDamagedReason
  notes?: string | null
  items: readonly DamagedItemInput[]
  reporter: DamagedReporter
  clientRef?: string | null
}) {
  if (!input.items.length) throw new DamagedReportError(400, 'Minimal satu item barang rusak')
  if (input.items.some((it) => !it.photoUrl)) throw new DamagedReportError(400, 'Foto wajib diisi untuk setiap item')
  if (input.clientRef) {
    const same = await damagedReportByClientRef(input.clientRef)
    if (same) return { header: same, repeated: true }
  }

  const [activeShift] = await db
    .select({ id: shifts.id })
    .from(shifts)
    .where(and(eq(shifts.branchId, input.branchId), eq(shifts.status, 'OPEN')))
    .limit(1)

  let totalLossValue = 0
  const rows: { productId: number; uomId: number; qty: number; costPrice: number; lossValue: number; photoUrl: string | null }[] = []
  for (const item of input.items) {
    const lossValue = await estimateLossValue(input.branchId, item.productId, item.uomId, item.qty)
    totalLossValue += lossValue
    rows.push({
      productId: item.productId,
      uomId: item.uomId,
      qty: item.qty,
      costPrice: item.qty > 0 ? Math.round(lossValue / item.qty) : 0,
      lossValue,
      photoUrl: item.photoUrl ?? null,
    })
  }

  const reporter = input.reporter
  try {
    const header = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(damagedGoods)
        .values({
          branchId: input.branchId,
          shiftId: activeShift?.id ?? null,
          reportedById: reporter.kind === 'POS' ? reporter.userId : null,
          reportedVia: reporter.kind,
          hrisEmployeeId: reporter.kind === 'HRIS' ? reporter.employeeId : null,
          hrisEmployeeName: reporter.kind === 'HRIS' ? reporter.employeeName : null,
          clientRef: input.clientRef ?? null,
          reason: input.reason,
          notes: input.notes ?? null,
          totalLossValue,
          status: 'PENDING',
          reportedAt: new Date(),
        })
        .returning()
      await tx.insert(damagedGoodsItems).values(rows.map((it) => ({ ...it, damagedGoodsId: created.id })))
      return created
    })
    return { header, repeated: false }
  } catch (error) {
    // Dua kiriman bersamaan dengan clientRef sama: yang kalah membaca hasil yang menang.
    if (input.clientRef) {
      const [same] = await db.select().from(damagedGoods).where(eq(damagedGoods.clientRef, input.clientRef)).limit(1)
      if (same) return { header: same, repeated: true }
    }
    throw error
  }
}

/** Laporan milik satu karyawan HRIS (terbaru dulu) untuk layar "Laporan Saya". Tanpa angka stok. */
export async function listHrisEmployeeReports(employeeId: number, limit = 50) {
  const headers = await db
    .select({
      id: damagedGoods.id,
      branchId: damagedGoods.branchId,
      reason: damagedGoods.reason,
      notes: damagedGoods.notes,
      reportedAt: damagedGoods.reportedAt,
      status: damagedGoods.status,
      rejectionReason: damagedGoods.rejectionReason,
      resolutionAction: damagedGoods.resolutionAction,
    })
    .from(damagedGoods)
    .where(eq(damagedGoods.hrisEmployeeId, employeeId))
    .orderBy(desc(damagedGoods.reportedAt))
    .limit(limit)
  const ids = headers.map((h) => h.id)
  const items = ids.length
    ? await db
        .select({
          damagedGoodsId: damagedGoodsItems.damagedGoodsId,
          productName: products.name,
          uomCode: unitsOfMeasure.code,
          qty: damagedGoodsItems.qty,
          photoUrl: damagedGoodsItems.photoUrl,
        })
        .from(damagedGoodsItems)
        .leftJoin(products, eq(damagedGoodsItems.productId, products.id))
        .leftJoin(unitsOfMeasure, eq(damagedGoodsItems.uomId, unitsOfMeasure.id))
        .where(inArray(damagedGoodsItems.damagedGoodsId, ids))
    : []
  return headers.map((h) => ({
    ...h,
    reportedAt: h.reportedAt.toISOString(),
    items: items
      .filter((i) => i.damagedGoodsId === h.id)
      .map((i) => ({ productName: i.productName ?? 'Produk Dihapus', uomCode: i.uomCode ?? '-', qty: i.qty, photoUrl: i.photoUrl })),
  }))
}

/** Barang (cabang kasir) yang masih punya laporan barang rusak PENDING — penahan Setujui SO Bulanan (B4). */
export async function pendingDamagedProductIds(branchId: number, productIds: readonly number[]): Promise<Set<number>> {
  if (!productIds.length) return new Set()
  const rows = await db
    .selectDistinct({ productId: damagedGoodsItems.productId })
    .from(damagedGoodsItems)
    .innerJoin(damagedGoods, eq(damagedGoods.id, damagedGoodsItems.damagedGoodsId))
    .where(and(eq(damagedGoods.branchId, branchId), eq(damagedGoods.status, 'PENDING'), inArray(damagedGoodsItems.productId, [...productIds])))
  return new Set(rows.map((r) => r.productId))
}
