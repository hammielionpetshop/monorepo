import Big from 'big.js'
import { z } from 'zod'
import {
  db,
  supplierReturns,
  supplierReturnItems,
  supplierCreditEntries,
  supplierPayables,
  supplierPayablePayments,
  suppliers,
  purchaseOrders,
  purchaseOrderItems,
  productUomCosts,
  auditLogs,
  eq,
  and,
  ne,
  inArray,
  like,
  desc,
  sql,
} from '@/lib/db'
import { poDateStr, isUniqueViolation } from '@/lib/po-number'
import { poDiscountFactorFromHeader } from '@/lib/po-discount'
import { lockProductStocks } from '@/lib/services/stock-lock'
import { StockService, InsufficientStockError } from '@/lib/services/stock-service'
import { StockConflictError } from '@/lib/services/stock-validation'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Executor = typeof db | Tx

export const SUPPLIER_RETURN_REASONS = ['EXPIRED', 'RUSAK', 'TIDAK_DATANG', 'SALAH_KIRIM', 'LAINNYA'] as const
export type SupplierReturnReason = (typeof SUPPLIER_RETURN_REASONS)[number]

export const SUPPLIER_RETURN_REASON_LABELS: Record<SupplierReturnReason, string> = {
  EXPIRED: 'Kadaluarsa',
  RUSAK: 'Rusak',
  TIDAK_DATANG: 'Barang tidak datang / kurang kirim',
  SALAH_KIRIM: 'Salah Kirim',
  LAINNYA: 'Lainnya',
}

/** Metode baris `supplier_payable_payments` yang dibuat retur (potong tagihan). */
export const PAYMENT_METHOD_RETUR = 'RETUR'
/** Metode baris `supplier_payable_payments` yang dibayar dari saldo supplier. */
export const PAYMENT_METHOD_SALDO = 'SALDO SUPPLIER'
/** Metode baris pembayaran NEGATIF yang membalik potongan tagihan saat retur dibatalkan. */
export const PAYMENT_METHOD_RETUR_BATAL = 'BATAL RETUR'
/** Metode yang hanya boleh dibuat sistem — tidak boleh diketik manual di Bayar Hutang Supplier. */
export const SYSTEM_PAYMENT_METHODS = [PAYMENT_METHOD_RETUR, PAYMENT_METHOD_SALDO, PAYMENT_METHOD_RETUR_BATAL]

/** Status yang masih "memakai" qty PO asal — ditolak, ditarik, dan dibatalkan membebaskannya lagi. */
const ACTIVE_RETURN_STATUSES = ['PENDING', 'APPROVED']

export class SupplierReturnError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
    this.name = 'SupplierReturnError'
  }
}

export const supplierReturnRequestSchema = z.object({
  supplierId: z.number().int().positive('Pilih supplier'),
  poId: z.number().int().positive().nullable().optional(),
  reason: z.enum(SUPPLIER_RETURN_REASONS, { message: 'Alasan tidak valid' }),
  notes: z.string().trim().min(5, 'Jelaskan alasan retur (minimal 5 huruf)').max(500, 'Penjelasan maksimal 500 karakter'),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        uomId: z.number().int().positive(),
        poItemId: z.number().int().positive().nullable().optional(),
        qty: z.number().int().positive('Qty harus lebih dari 0'),
        photoUrl: z.string().max(500).nullable().optional(),
      }),
    )
    .min(1, 'Minimal satu barang yang diretur')
    .max(100, 'Maksimal 100 barang per retur'),
})
export type SupplierReturnRequest = z.infer<typeof supplierReturnRequestSchema>

export const supplierReturnApproveSchema = z.object({
  // Harga klaim per satuan untuk barang TANPA PO asal — boleh diubah penyetuju
  // (modal terakhir bisa saja bukan harga yang disepakati dengan supplier).
  prices: z
    .array(z.object({ itemId: z.number().int().positive(), unitPrice: z.number().int().min(0) }))
    .optional(),
})

/**
 * Harga klaim per satuan dari baris PO: harga faktur bila sudah diisi, kalau belum harga PO —
 * sesudah diskon PO (persentase yang sama dengan hutang dan modalnya).
 */
export function poItemClaimPrice(
  item: { unitCost: number; invoiceUnitCost: number | null },
  po: { totalAmount: number; discountAmount: number } = { totalAmount: 0, discountAmount: 0 },
): number | null {
  // invoice_unit_cost = 0 → "menunggu faktur" (alur PO 1.107.56): harganya belum diketahui,
  // dan tagihannya pun masih Rp 0 untuk barang itu — retur belum bisa dinilai.
  if (item.invoiceUnitCost === 0) return null
  const price = item.invoiceUnitCost ?? item.unitCost
  return Number(new Big(price).times(poDiscountFactorFromHeader(po)).round(0))
}

/**
 * Pembagian nilai retur yang disetujui: potong sisa tagihan PO asal lebih dulu, sisanya
 * (PO sudah lunas / dihapus / retur tanpa PO) jadi saldo supplier.
 */
export function splitReturnValue(
  totalValue: number,
  payable: { totalAmount: number; paidAmount: number; status: string } | null,
): { payableDeduction: number; creditAmount: number } {
  const open = payable && payable.status !== 'PAID' && payable.status !== 'WAIVED'
  const remaining = open ? Math.max(0, payable.totalAmount - payable.paidAmount) : 0
  const payableDeduction = Math.min(totalValue, remaining)
  return { payableDeduction, creditAmount: totalValue - payableDeduction }
}

async function generateReturnNumber(executor: Executor, now = new Date()): Promise<string> {
  const dateStr = poDateStr(now)
  const [last] = await executor
    .select({ returnNumber: supplierReturns.returnNumber })
    .from(supplierReturns)
    .where(like(supplierReturns.returnNumber, `RS-${dateStr}-%`))
    .orderBy(desc(supplierReturns.returnNumber))
    .limit(1)
  const lastSeq = Number.parseInt(last?.returnNumber.split('-')[2] ?? '', 10)
  const next = Number.isInteger(lastSeq) && lastSeq > 0 ? lastSeq + 1 : 1
  return `RS-${dateStr}-${next.toString().padStart(4, '0')}`
}

/**
 * Qty per baris PO yang sudah/sedang diretur (PENDING + APPROVED), supaya satu barang PO
 * tidak bisa diretur melebihi yang diterima. `excludeReturnId` = retur yang sedang diproses.
 */
async function returnedQtyByPoItem(executor: Executor, poItemIds: number[], excludeReturnId?: number) {
  const map = new Map<number, number>()
  if (poItemIds.length === 0) return map
  const rows = await executor
    .select({
      poItemId: supplierReturnItems.poItemId,
      qty: sql<number>`CAST(SUM(${supplierReturnItems.qty}) AS INTEGER)`,
    })
    .from(supplierReturnItems)
    .innerJoin(supplierReturns, eq(supplierReturnItems.supplierReturnId, supplierReturns.id))
    .where(and(
      inArray(supplierReturnItems.poItemId, poItemIds),
      inArray(supplierReturns.status, ACTIVE_RETURN_STATUSES),
      excludeReturnId ? ne(supplierReturns.id, excludeReturnId) : undefined,
    ))
    .groupBy(supplierReturnItems.poItemId)
  for (const r of rows) if (r.poItemId) map.set(r.poItemId, Number(r.qty))
  return map
}

/** Baris PO beserta sisa qty yang masih bisa diretur — dipakai form (dropdown PO) dan validasi. */
export async function loadReturnablePoItems(executor: Executor, poId: number, excludeReturnId?: number) {
  const [po] = await executor
    .select({ totalAmount: purchaseOrders.totalAmount, discountAmount: purchaseOrders.discountAmount })
    .from(purchaseOrders)
    .where(eq(purchaseOrders.id, poId))
    .limit(1)
  const items = await executor
    .select({
      id: purchaseOrderItems.id,
      productId: purchaseOrderItems.productId,
      uomId: purchaseOrderItems.uomId,
      qtyReceived: purchaseOrderItems.qtyReceived,
      qtyDamaged: purchaseOrderItems.qtyDamaged,
      unitCost: purchaseOrderItems.unitCost,
      invoiceUnitCost: purchaseOrderItems.invoiceUnitCost,
    })
    .from(purchaseOrderItems)
    .where(eq(purchaseOrderItems.poId, poId))
  const returned = await returnedQtyByPoItem(executor, items.map(i => i.id), excludeReturnId)
  return items.map(i => {
    const alreadyReturned = returned.get(i.id) ?? 0
    return {
      ...i,
      alreadyReturned,
      returnableQty: Math.max(0, i.qtyReceived - i.qtyDamaged - alreadyReturned),
      claimPrice: poItemClaimPrice(i, po),
    }
  })
}

interface PricedItem {
  productId: number
  uomId: number
  poItemId: number | null
  qty: number
  unitPrice: number
  photoUrl: string | null
}

async function priceItems(
  executor: Executor,
  input: SupplierReturnRequest,
  branchId: number,
  excludeReturnId?: number,
): Promise<PricedItem[]> {
  const poId = input.poId ?? null
  if (poId) {
    const [po] = await executor
      .select({
        id: purchaseOrders.id,
        poType: purchaseOrders.poType,
        supplierId: purchaseOrders.supplierId,
        branchId: purchaseOrders.branchId,
        status: purchaseOrders.status,
      })
      .from(purchaseOrders)
      .where(eq(purchaseOrders.id, poId))
      .limit(1)
    if (!po) throw new SupplierReturnError('PO asal tidak ditemukan', 404)
    if (po.poType !== 'EXTERNAL' || po.supplierId !== input.supplierId)
      throw new SupplierReturnError('PO asal bukan milik supplier yang dipilih')
    if (po.branchId !== branchId) throw new SupplierReturnError('PO asal milik cabang lain')
    if (po.status !== 'COMPLETED')
      throw new SupplierReturnError('PO asal belum selesai diterima — retur hanya untuk barang yang sudah masuk stok')

    const poItems = new Map((await loadReturnablePoItems(executor, poId, excludeReturnId)).map(i => [i.id, i]))
    const usedQty = new Map<number, number>()
    return input.items.map(item => {
      const poItem = item.poItemId ? poItems.get(item.poItemId) : undefined
      if (!poItem || poItem.productId !== item.productId)
        throw new SupplierReturnError('Barang yang diretur harus dipilih dari daftar barang PO asal')
      if (poItem.claimPrice === null)
        throw new SupplierReturnError('Harga faktur PO asal belum diisi — isi harga beli dulu sebelum retur')
      const total = (usedQty.get(poItem.id) ?? 0) + item.qty
      if (total > poItem.returnableQty)
        throw new SupplierReturnError(
          poItem.returnableQty > 0
            ? `Qty retur melebihi sisa yang bisa diretur dari PO ini (maks ${poItem.returnableQty})`
            : 'Barang ini dari PO tersebut sudah habis diretur',
        )
      usedQty.set(poItem.id, total)
      return {
        productId: poItem.productId,
        uomId: poItem.uomId, // satuan mengikuti baris PO — harga per satuan itu
        poItemId: poItem.id,
        qty: item.qty,
        unitPrice: poItem.claimPrice,
        photoUrl: item.photoUrl ?? null,
      }
    })
  }

  // Tanpa PO asal: perkiraan harga = modal terakhir barang itu di cabang ini (per satuan).
  const productIds = [...new Set(input.items.map(i => i.productId))]
  const costs = await executor
    .select({ productId: productUomCosts.productId, uomId: productUomCosts.uomId, costPrice: productUomCosts.costPrice })
    .from(productUomCosts)
    .where(and(eq(productUomCosts.branchId, branchId), inArray(productUomCosts.productId, productIds)))
  const costMap = new Map(costs.map(c => [`${c.productId}:${c.uomId}`, c.costPrice]))
  return input.items.map(item => ({
    productId: item.productId,
    uomId: item.uomId,
    poItemId: null,
    qty: item.qty,
    unitPrice: costMap.get(`${item.productId}:${item.uomId}`) ?? 0,
    photoUrl: item.photoUrl ?? null,
  }))
}

export async function createSupplierReturnRequest(params: {
  input: SupplierReturnRequest
  branchId: number
  userId: number
  source: 'POS' | 'BO'
}) {
  const { input, branchId, userId, source } = params
  const [supplier] = await db
    .select({ id: suppliers.id, isActive: suppliers.isActive })
    .from(suppliers)
    .where(eq(suppliers.id, input.supplierId))
    .limit(1)
  if (!supplier) throw new SupplierReturnError('Supplier tidak ditemukan', 404)
  if (!supplier.isActive)
    throw new SupplierReturnError('Supplier ini sudah nonaktif — barang dari Gudang dikembalikan lewat Retur Internal')

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        const priced = await priceItems(tx, input, branchId)
        const totalValue = priced.reduce((acc, it) => acc.plus(new Big(it.unitPrice).times(it.qty)), new Big(0))
        const returnNumber = await generateReturnNumber(tx)
        const [header] = await tx
          .insert(supplierReturns)
          .values({
            returnNumber,
            supplierId: input.supplierId,
            branchId,
            poId: input.poId ?? null,
            reason: input.reason,
            notes: input.notes,
            source,
            status: 'PENDING',
            totalValue: Math.round(totalValue.toNumber()),
            requestedById: userId,
          })
          .returning()
        await tx.insert(supplierReturnItems).values(
          priced.map(it => ({
            supplierReturnId: header.id,
            productId: it.productId,
            uomId: it.uomId,
            poItemId: it.poItemId,
            qty: it.qty,
            unitPrice: it.unitPrice,
            lineValue: Math.round(new Big(it.unitPrice).times(it.qty).toNumber()),
            photoUrl: it.photoUrl,
          })),
        )
        await tx.insert(auditLogs).values({
          branchId,
          userId,
          action: 'SUPPLIER_RETURN_REQUEST',
          tableName: 'supplier_returns',
          recordId: String(header.id),
          newData: JSON.stringify({ returnNumber, supplierId: input.supplierId, poId: input.poId ?? null, totalValue: header.totalValue, source }),
        })
        return header
      })
    } catch (error) {
      // Dua pengajuan di detik yang sama bisa mendapat nomor urut yang sama — coba lagi.
      if (isUniqueViolation(error) && attempt < 2) continue
      throw error
    }
  }
  throw new SupplierReturnError('Gagal membuat nomor retur, coba lagi', 500)
}

/** Kunci baris supplier — penjaga tunggal saldo supplier (retur masuk & pemakaian saldo). */
export async function lockSupplier(tx: Tx, supplierId: number) {
  await tx.select({ id: suppliers.id }).from(suppliers).where(eq(suppliers.id, supplierId)).for('update')
}

export async function supplierCreditBalance(executor: Executor, supplierId: number): Promise<number> {
  const [row] = await executor
    .select({ balance: sql<number>`CAST(COALESCE(SUM(${supplierCreditEntries.amount}), 0) AS INTEGER)` })
    .from(supplierCreditEntries)
    .where(eq(supplierCreditEntries.supplierId, supplierId))
  return Number(row?.balance ?? 0)
}

export async function supplierCreditBalances(executor: Executor): Promise<Map<number, number>> {
  const rows = await executor
    .select({
      supplierId: supplierCreditEntries.supplierId,
      balance: sql<number>`CAST(SUM(${supplierCreditEntries.amount}) AS INTEGER)`,
    })
    .from(supplierCreditEntries)
    .groupBy(supplierCreditEntries.supplierId)
  return new Map(rows.map(r => [r.supplierId, Number(r.balance)]))
}

export async function approveSupplierReturn(params: {
  id: number
  userId: number
  prices?: { itemId: number; unitPrice: number }[]
}) {
  const { id, userId, prices } = params
  return db.transaction(async (tx) => {
    const [header] = await tx.select().from(supplierReturns).where(eq(supplierReturns.id, id)).for('update').limit(1)
    if (!header) throw new SupplierReturnError('Pengajuan retur tidak ditemukan', 404)
    if (header.status !== 'PENDING') throw new SupplierReturnError('Pengajuan ini sudah diproses sebelumnya', 409)

    const items = await tx.select().from(supplierReturnItems).where(eq(supplierReturnItems.supplierReturnId, id))

    // Validasi ulang terhadap PO saat ini (bisa berubah sejak diajukan: faktur dicocokkan,
    // retur lain disetujui lebih dulu). Harga PO diambil ULANG — bukan dari pengajuan.
    let unitPrices = new Map(items.map(it => [it.id, it.unitPrice]))
    if (header.poId) {
      const repriced = await priceItems(tx, {
        supplierId: header.supplierId,
        poId: header.poId,
        reason: header.reason as SupplierReturnReason,
        notes: header.notes,
        items: items.map(it => ({ productId: it.productId, uomId: it.uomId, poItemId: it.poItemId, qty: it.qty })),
      }, header.branchId, id)
      unitPrices = new Map(items.map((it, i) => [it.id, repriced[i].unitPrice]))
    } else if (prices) {
      for (const p of prices) if (unitPrices.has(p.itemId)) unitPrices.set(p.itemId, p.unitPrice)
    }

    await lockProductStocks(tx, header.branchId, items.map(it => it.productId))
    let totalValue = new Big(0)
    let totalCogs = 0
    for (const item of items) {
      // allowNegative=false: barang yang stoknya sudah tidak ada tidak bisa dikirim balik.
      const deduction = await StockService.deductStock(tx, header.branchId, item.productId, item.uomId, item.qty, false)
      const cogs = Math.round(deduction.totalCogs)
      totalCogs += cogs
      const unitPrice = unitPrices.get(item.id) ?? item.unitPrice
      const lineValue = Math.round(new Big(unitPrice).times(item.qty).toNumber())
      totalValue = totalValue.plus(lineValue)
      await tx.update(supplierReturnItems).set({ cogs, unitPrice, lineValue }).where(eq(supplierReturnItems.id, item.id))
    }
    const value = Math.round(totalValue.toNumber())
    if (value <= 0) throw new SupplierReturnError('Nilai retur masih Rp 0 — isi harga barangnya dulu')

    let payable: { id: number; totalAmount: number; paidAmount: number; status: string } | null = null
    if (header.poId) {
      const [row] = await tx
        .select({ id: supplierPayables.id, totalAmount: supplierPayables.totalAmount, paidAmount: supplierPayables.paidAmount, status: supplierPayables.status })
        .from(supplierPayables)
        .where(eq(supplierPayables.poId, header.poId))
        .for('update')
        .limit(1)
      payable = row ?? null
    }
    const { payableDeduction, creditAmount } = splitReturnValue(value, payable)
    const now = new Date()

    let paymentId: number | null = null
    if (payable && payableDeduction > 0) {
      await tx
        .update(supplierPayables)
        .set({
          paidAmount: sql`${supplierPayables.paidAmount} + ${payableDeduction}`,
          status: sql`CASE WHEN ${supplierPayables.paidAmount} + ${payableDeduction} >= ${supplierPayables.totalAmount} THEN 'PAID' ELSE 'PARTIAL' END`,
        })
        .where(eq(supplierPayables.id, payable.id))
      const [payment] = await tx
        .insert(supplierPayablePayments)
        .values({
          payableId: payable.id,
          amount: payableDeduction,
          method: PAYMENT_METHOD_RETUR,
          referenceNumber: header.returnNumber,
          note: `Potong tagihan dari retur ${header.returnNumber}`,
          paidById: userId,
          paidAt: now,
        })
        .returning({ id: supplierPayablePayments.id })
      paymentId = payment.id
    }

    if (creditAmount > 0) {
      await lockSupplier(tx, header.supplierId)
      await tx.insert(supplierCreditEntries).values({
        supplierId: header.supplierId,
        amount: creditAmount,
        sourceType: 'RETUR',
        supplierReturnId: header.id,
        note: header.poId
          ? `Kelebihan retur ${header.returnNumber} (tagihan PO sudah lunas)`
          : `Retur ${header.returnNumber} (tanpa PO asal)`,
        createdById: userId,
        createdAt: now,
      })
    }

    const [updated] = await tx
      .update(supplierReturns)
      .set({
        status: 'APPROVED',
        totalValue: value,
        totalCogs,
        payableDeduction,
        creditAmount,
        payablePaymentId: paymentId,
        resolvedById: userId,
        resolvedAt: now,
      })
      .where(and(eq(supplierReturns.id, id), eq(supplierReturns.status, 'PENDING')))
      .returning()

    await tx.insert(auditLogs).values({
      branchId: header.branchId,
      userId,
      action: 'SUPPLIER_RETURN_APPROVE',
      tableName: 'supplier_returns',
      recordId: String(id),
      newData: JSON.stringify({ returnNumber: header.returnNumber, totalValue: value, totalCogs, payableDeduction, creditAmount, payableId: payable?.id ?? null }),
    })

    return updated
  })
}

export async function rejectSupplierReturn(params: { id: number; userId: number; rejectionReason: string }) {
  const { id, userId, rejectionReason } = params
  return db.transaction(async (tx) => {
    const [header] = await tx.select().from(supplierReturns).where(eq(supplierReturns.id, id)).for('update').limit(1)
    if (!header) throw new SupplierReturnError('Pengajuan retur tidak ditemukan', 404)
    if (header.status !== 'PENDING') throw new SupplierReturnError('Pengajuan ini sudah diproses sebelumnya', 409)

    // Stok & tagihan tidak pernah disentuh selama PENDING — menolak tidak perlu membalik apa pun.
    const [updated] = await tx
      .update(supplierReturns)
      .set({ status: 'REJECTED', resolvedById: userId, resolvedAt: new Date(), rejectionReason })
      .where(and(eq(supplierReturns.id, id), eq(supplierReturns.status, 'PENDING')))
      .returning()

    await tx.insert(auditLogs).values({
      branchId: header.branchId,
      userId,
      action: 'SUPPLIER_RETURN_REJECT',
      tableName: 'supplier_returns',
      recordId: String(id),
      newData: JSON.stringify({ returnNumber: header.returnNumber, rejectionReason }),
    })
    return updated
  })
}

/** Pengaju menarik pengajuannya sendiri yang masih menunggu — tidak ada efek stok/uang. */
export async function withdrawSupplierReturn(params: { id: number; userId: number }) {
  const { id, userId } = params
  return db.transaction(async (tx) => {
    const [header] = await tx.select().from(supplierReturns).where(eq(supplierReturns.id, id)).for('update').limit(1)
    if (!header) throw new SupplierReturnError('Pengajuan retur tidak ditemukan', 404)
    if (header.requestedById !== userId)
      throw new SupplierReturnError('Hanya pengaju yang boleh menarik pengajuan ini', 403)
    if (header.status !== 'PENDING')
      throw new SupplierReturnError('Pengajuan ini sudah diproses — tidak bisa ditarik lagi', 409)

    const [updated] = await tx
      .update(supplierReturns)
      .set({ status: 'WITHDRAWN', resolvedById: userId, resolvedAt: new Date() })
      .where(and(eq(supplierReturns.id, id), eq(supplierReturns.status, 'PENDING')))
      .returning()

    await tx.insert(auditLogs).values({
      branchId: header.branchId,
      userId,
      action: 'SUPPLIER_RETURN_WITHDRAW',
      tableName: 'supplier_returns',
      recordId: String(id),
      newData: JSON.stringify({ returnNumber: header.returnNumber }),
    })
    return updated
  })
}

/**
 * Batalkan retur yang sudah DISETUJUI (OWNER/GM, alasan wajib). Semua efek persetujuan dibalik
 * dalam satu transaksi, masing-masing sebagai catatan baru (tidak ada yang dihapus/diedit):
 * stok masuk lagi dengan modal = HPP saat retur keluar, potongan tagihan PO dibalik lewat baris
 * pembayaran negatif "BATAL RETUR", saldo supplier dari retur ini dikurangi. Ditolak bila saldo
 * itu sudah terpakai membayar tagihan lain — perbaikannya lewat dokumen baru.
 * Urutan kunci sama dengan approveSupplierReturn (stok → tagihan → supplier) supaya tidak deadlock.
 */
export async function cancelSupplierReturn(params: { id: number; userId: number; reason: string }) {
  const { id, userId, reason } = params
  return db.transaction(async (tx) => {
    const [header] = await tx.select().from(supplierReturns).where(eq(supplierReturns.id, id)).for('update').limit(1)
    if (!header) throw new SupplierReturnError('Retur tidak ditemukan', 404)
    if (header.status !== 'APPROVED')
      throw new SupplierReturnError('Hanya retur berstatus Disetujui yang bisa dibatalkan', 409)

    const items = await tx.select().from(supplierReturnItems).where(eq(supplierReturnItems.supplierReturnId, id))
    const now = new Date()

    await lockProductStocks(tx, header.branchId, items.map(it => it.productId))
    for (const item of items) {
      const costPerUnit = item.qty > 0 ? new Big(item.cogs ?? 0).div(item.qty).toString() : '0'
      // Satu aturan pelunasan (2026-12-03): barang yang kembali melunasi utang stok cabang dulu.
      await StockService.addStock(tx, header.branchId, item.productId, item.uomId, String(item.qty), costPerUnit, now, undefined, {
        settleShortfalls: true,
        settleShortfallsReferenceType: 'SUP_RETURN_CANCEL',
        settleShortfallsReferenceId: id,
      })
    }

    let reversalPaymentId: number | null = null
    if (header.payableDeduction > 0) {
      if (!header.payablePaymentId) throw new SupplierReturnError('Catatan potongan tagihan retur ini tidak ditemukan', 500)
      const [original] = await tx
        .select({ payableId: supplierPayablePayments.payableId })
        .from(supplierPayablePayments)
        .where(eq(supplierPayablePayments.id, header.payablePaymentId))
        .limit(1)
      if (!original) throw new SupplierReturnError('Catatan potongan tagihan retur ini tidak ditemukan', 500)
      const [payable] = await tx
        .select({ id: supplierPayables.id, paidAmount: supplierPayables.paidAmount, status: supplierPayables.status })
        .from(supplierPayables)
        .where(eq(supplierPayables.id, original.payableId))
        .for('update')
        .limit(1)
      if (!payable || payable.status === 'WAIVED' || payable.paidAmount < header.payableDeduction)
        throw new SupplierReturnError('Tagihan PO asal sudah berubah sehingga potongannya tidak bisa dibalik — perbaiki dengan dokumen baru', 409)

      await tx
        .update(supplierPayables)
        .set({
          paidAmount: sql`${supplierPayables.paidAmount} - ${header.payableDeduction}`,
          status: sql`CASE WHEN ${supplierPayables.paidAmount} - ${header.payableDeduction} >= ${supplierPayables.totalAmount} THEN 'PAID'
            WHEN ${supplierPayables.paidAmount} - ${header.payableDeduction} > 0 THEN 'PARTIAL' ELSE 'UNPAID' END`,
        })
        .where(eq(supplierPayables.id, payable.id))
      const [payment] = await tx
        .insert(supplierPayablePayments)
        .values({
          payableId: payable.id,
          amount: -header.payableDeduction,
          method: PAYMENT_METHOD_RETUR_BATAL,
          referenceNumber: header.returnNumber,
          note: `Pembatalan retur ${header.returnNumber} — tagihan kembali. Alasan: ${reason}`,
          paidById: userId,
          paidAt: now,
        })
        .returning({ id: supplierPayablePayments.id })
      reversalPaymentId = payment.id
    }

    if (header.creditAmount > 0) {
      await lockSupplier(tx, header.supplierId)
      const balance = await supplierCreditBalance(tx, header.supplierId)
      if (balance < header.creditAmount)
        throw new SupplierReturnError(
          `Saldo supplier dari retur ini sudah terpakai (sisa saldo Rp ${balance.toLocaleString('id-ID')}, ` +
          `retur ini menambah Rp ${header.creditAmount.toLocaleString('id-ID')}). Pembatalan ditolak — perbaiki dengan dokumen baru.`,
          409,
        )
      await tx.insert(supplierCreditEntries).values({
        supplierId: header.supplierId,
        amount: -header.creditAmount,
        sourceType: 'BATAL_RETUR',
        supplierReturnId: header.id,
        note: `Pembatalan retur ${header.returnNumber}`,
        createdById: userId,
        createdAt: now,
      })
    }

    const [updated] = await tx
      .update(supplierReturns)
      .set({ status: 'CANCELLED', cancelledById: userId, cancelledAt: now, cancellationReason: reason })
      .where(and(eq(supplierReturns.id, id), eq(supplierReturns.status, 'APPROVED')))
      .returning()

    await tx.insert(auditLogs).values({
      branchId: header.branchId,
      userId,
      action: 'SUPPLIER_RETURN_CANCEL',
      tableName: 'supplier_returns',
      recordId: String(id),
      newData: JSON.stringify({
        returnNumber: header.returnNumber,
        reason,
        totalCogs: header.totalCogs,
        payableDeduction: header.payableDeduction,
        creditAmount: header.creditAmount,
        reversalPaymentId,
      }),
    })
    return updated
  })
}

export function supplierReturnErrorResponse(error: unknown): { error: string; status: number } | null {
  if (error instanceof SupplierReturnError) return { error: error.message, status: error.status }
  if (error instanceof InsufficientStockError)
    return { error: `Stok tidak cukup untuk salah satu barang (produk #${error.productId}). Cek stok fisik sebelum menyetujui.`, status: 409 }
  if (error instanceof StockConflictError) return { error: error.message, status: 409 }
  return null
}
