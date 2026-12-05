import { lockProductStocks } from './stock-lock'
import Big from 'big.js'
import {
  db,
  transactions,
  transactionItems,
  transactionPayments,
  transactionEdits,
  paymentMethods,
  customerDebts,
  products,
  productStocks,
  stockShortfalls,
  shifts,
  returns,
  auditLogs,
  eq,
  and,
  inArray,
  isNull,
} from '../db'
import { StockService } from './stock-service'
import { isServiceKind } from '../product-kind'
import { noteHeaderDiscount } from '../line-net-value'
import { recordedDiscountItemIds } from './line-discount-service'
import { applyDepositToOpenDebtsInTx, lockDepositForTransactionInTx, restoreDepositInTx } from './customer-deposit-service'

export type TransactionEditErrorCode =
  | 'TRX_NOT_FOUND'
  | 'TRX_NOT_COMPLETED'
  | 'SHIFT_CLOSED'
  | 'HAS_RETURN'
  | 'DEBT_HAS_PAYMENT'
  | 'DEBT_WRITTEN_OFF'
  | 'LINKED_SOURCE'
  | 'NO_ITEMS'
  | 'ITEM_NOT_FOUND'
  | 'PRODUCT_NOT_FOUND'
  | 'PAYMENT_INSUFFICIENT'
  | 'CUSTOMER_REQUIRED_FOR_DEBT'
  | 'SERVICE_ITEM_LOCKED'
  | 'DISCOUNT_ITEM_LOCKED'
  | 'DISCOUNT_NOT_ALLOWED'

export class TransactionEditError extends Error {
  constructor(
    public readonly code: TransactionEditErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'TransactionEditError'
  }
}

export interface EditItemInput {
  /** null = item baru yang ditambahkan lewat koreksi ini */
  transactionItemId: number | null
  productId: number
  uomId: number
  qty: number
  unitPrice: number
  discountAmount: number
  priceTier: string
}

export interface EditPaymentInput {
  paymentMethodId: number
  amount: number
  referenceNumber?: string | null
}

export interface EditTransactionParams {
  txId: number
  branchId: number
  /** Kasir yang mengetik koreksi */
  actorUserId: number
  /** Pemilik izin `transaction.edit` yang PIN-nya diverifikasi route */
  approvedById: number | null
  reason: string
  items: EditItemInput[]
  payments: EditPaymentInput[]
  customerId?: number | null
  dueAt?: string | null
}

export interface TransactionEditResult {
  trxNumber: string
  revision: number
  payableAmount: number
  paidAmount: number
  changeAmount: number
}

interface ExistingItem {
  id: number
  productId: number | null
  productName: string | null
  productSku: string | null
  uomId: number
  qty: number
  unitPrice: number
  totalPrice: number
  discountAmount: number
  priceTier: string
  cogs: number | null
  originalQty: number | null
  originalCogs: number | null
  isRemoved: boolean
  isService: boolean
  promoPackageNo: number | null
}

/**
 * Kembalikan stok ke gudang sebesar `qty` (dalam UOM item) dengan harga modal
 * yang sama seperti saat dipotong, supaya HPP batch tidak melar saat dikoreksi.
 * Barang yang kembali melunasi utang stok dulu — milik nota ini sendiri lebih dulu
 * (satu aturan pelunasan, keputusan owner 2026-12-03).
 */
async function returnStockForQty(
  tx: any,
  txId: number,
  branchId: number,
  productId: number,
  uomId: number,
  qty: number,
  cogsForQty: number,
): Promise<void> {
  if (qty <= 0) return
  const costPerUom = new Big(cogsForQty).div(qty).toFixed(6)
  await StockService.addStock(tx, branchId, productId, uomId, String(qty), costPerUom, undefined, undefined, {
    settleShortfalls: true,
    settleShortfallsReferenceType: 'TRANSACTION_EDIT',
    settleShortfallsReferenceId: txId,
    settleShortfallsPreferTransactionId: txId,
  })
}

function lineGross(qty: number, unitPrice: number): number {
  return Math.round(new Big(qty).times(unitPrice).toNumber())
}

function lineNet(qty: number, unitPrice: number, discount: number): number {
  return Math.max(0, lineGross(qty, unitPrice) - Math.round(discount))
}

export class TransactionEditService {
  /**
   * Koreksi item transaksi yang sudah tersimpan — nomor nota tetap, stok & pembayaran
   * ikut disesuaikan, riwayat revisi dicatat.
   *
   * Kasus yang ditangani: qty salah, produk salah (ganti produk/satuan), item kelebihan
   * (hapus), item terlewat (tambah). Semua dalam satu DB transaction.
   *
   * Ganti produk/satuan sengaja diperlakukan sebagai "hapus baris lama + tambah baris baru",
   * bukan update di tempat: baris lama menyimpan `original_qty` milik produk lama, jadi
   * menimpa `product_id`-nya akan memindahkan penjualan asli ke produk yang salah di buku
   * besar stok.
   */
  static async editTransaction(params: EditTransactionParams): Promise<TransactionEditResult> {
    const { txId, branchId, actorUserId, approvedById, reason } = params

    if (!Array.isArray(params.items) || params.items.length === 0) {
      throw new TransactionEditError('NO_ITEMS', 'Transaksi harus tetap memiliki minimal satu item')
    }

    return await db.transaction(async (tx) => {
      // 1. Kunci header transaksi — mencegah balapan dengan void / koreksi lain
      const [trx] = await tx
        .select({
          id: transactions.id,
          trxNumber: transactions.trxNumber,
          branchId: transactions.branchId,
          shiftId: transactions.shiftId,
          cashierId: transactions.cashierId,
          customerId: transactions.customerId,
          status: transactions.status,
          revision: transactions.revision,
          totalAmount: transactions.totalAmount,
          discountAmount: transactions.discountAmount,
          payableAmount: transactions.payableAmount,
          paidAmount: transactions.paidAmount,
          changeAmount: transactions.changeAmount,
          sourceIbtId: transactions.sourceIbtId,
          sourceOrderId: transactions.sourceOrderId,
        })
        .from(transactions)
        .where(and(eq(transactions.id, txId), eq(transactions.branchId, branchId)))
        .for('update')
        .limit(1)

      if (!trx) {
        throw new TransactionEditError('TRX_NOT_FOUND', 'Transaksi tidak ditemukan')
      }
      if (trx.status !== 'COMPLETED') {
        throw new TransactionEditError(
          'TRX_NOT_COMPLETED',
          'Hanya transaksi berstatus COMPLETED yang bisa dikoreksi',
        )
      }

      // Bulk sale hasil konversi Internal PO / order portal: harga jualnya sudah dipakai
      // sebagai modal cabang penerima, mengoreksinya akan membuat modal itu menyimpang.
      if (trx.sourceIbtId != null || trx.sourceOrderId != null) {
        throw new TransactionEditError(
          'LINKED_SOURCE',
          'Transaksi hasil konversi Internal PO atau order pelanggan tidak bisa dikoreksi. Gunakan void bila perlu dibatalkan.',
        )
      }

      // 2. Shift wajib masih terbuka — setelah shift ditutup, uangnya sudah direkap
      //    dan disetor sehingga koreksi membuat kas tidak cocok.
      const [shift] = await tx
        .select({ status: shifts.status })
        .from(shifts)
        .where(eq(shifts.id, trx.shiftId))
        .limit(1)
      if (!shift || shift.status !== 'OPEN') {
        throw new TransactionEditError(
          'SHIFT_CLOSED',
          'Shift sudah ditutup, koreksi transaksi tidak diizinkan. Gunakan retur untuk penyesuaian.',
        )
      }

      // 3. Sudah pernah diretur → qty item jadi acuan sisa retur, mengubahnya bikin retur ganda
      const activeReturns = await tx
        .select({ id: returns.id })
        .from(returns)
        .where(and(eq(returns.transactionId, txId), isNull(returns.cancelledAt)))
        .limit(1)
      if (activeReturns.length > 0) {
        throw new TransactionEditError(
          'HAS_RETURN',
          'Transaksi ini sudah memiliki retur. Batalkan retur terlebih dahulu sebelum mengoreksi.',
        )
      }

      // 4. Hutang yang sudah menerima pembayaran = uang riil sudah masuk
      await lockDepositForTransactionInTx(tx, txId)
      const debtRows = await tx
        .select({
          id: customerDebts.id,
          customerId: customerDebts.customerId,
          branchId: customerDebts.branchId,
          paidAmount: customerDebts.paidAmount,
          writtenOffAmount: customerDebts.writtenOffAmount,
          depositAppliedAmount: customerDebts.depositAppliedAmount,
          status: customerDebts.status,
        })
        .from(customerDebts)
        .where(eq(customerDebts.transactionId, txId))
        .for('update')
      const activeDebts = debtRows.filter((d: any) => d.status !== 'VOIDED')
      if (activeDebts.some((d: any) => d.paidAmount > 0)) {
        throw new TransactionEditError(
          'DEBT_HAS_PAYMENT',
          'Transaksi tidak bisa dikoreksi karena hutang pelanggannya sudah menerima pembayaran. Koreksi pembayaran hutang terlebih dahulu.',
        )
      }
      if (activeDebts.some((d: any) => d.writtenOffAmount > 0)) {
        throw new TransactionEditError(
          'DEBT_WRITTEN_OFF',
          'Transaksi tidak bisa dikoreksi karena sisa piutangnya sudah diputihkan. Minta Owner/GM membatalkan pemutihan di Laporan Piutang terlebih dahulu.',
        )
      }

      const identities = await tx.select({ productId: transactionItems.productId }).from(transactionItems)
        .where(eq(transactionItems.transactionId, txId))
      await lockProductStocks(tx, branchId, [...identities.map(i => i.productId).filter((id): id is number => id !== null), ...params.items.map(i => i.productId)])

      // 5. Item lama
      const existingItems: ExistingItem[] = await tx
        .select({
          id: transactionItems.id,
          productId: transactionItems.productId,
          productName: transactionItems.productName,
          productSku: transactionItems.productSku,
          uomId: transactionItems.uomId,
          qty: transactionItems.qty,
          unitPrice: transactionItems.unitPrice,
          totalPrice: transactionItems.totalPrice,
          discountAmount: transactionItems.discountAmount,
          priceTier: transactionItems.priceTier,
          cogs: transactionItems.cogs,
          originalQty: transactionItems.originalQty,
          originalCogs: transactionItems.originalCogs,
          isRemoved: transactionItems.isRemoved,
          isService: transactionItems.isService,
          promoPackageNo: transactionItems.promoPackageNo,
        })
        .from(transactionItems)
        .where(eq(transactionItems.transactionId, txId))

      const activeItems = existingItems.filter((i) => !i.isRemoved)
      const itemById = new Map(activeItems.map((i) => [i.id, i]))

      // 6. Pilah input jadi: baris yang di-update, baris yang dihapus, baris baru.
      //    Ganti produk/satuan masuk kategori hapus + tambah (lihat catatan di JSDoc).
      const updates: { existing: ExistingItem; input: EditItemInput }[] = []
      const additions: EditItemInput[] = []
      const keptIds = new Set<number>()

      for (const input of params.items) {
        if (input.transactionItemId == null) {
          additions.push(input)
          continue
        }
        const existing = itemById.get(input.transactionItemId)
        if (!existing) {
          throw new TransactionEditError(
            'ITEM_NOT_FOUND',
            `Item transaksi #${input.transactionItemId} tidak ditemukan pada transaksi ini`,
          )
        }
        if (existing.productId !== input.productId || existing.uomId !== input.uomId) {
          additions.push(input)
          continue
        }
        keptIds.add(existing.id)
        updates.push({ existing, input })
      }

      const removals = activeItems.filter((i) => !keptIds.has(i.id))

      // Baris jasa dikunci dari koreksi: tidak punya stok untuk disesuaikan, dan (mulai tahap
      // tab Grooming) menempel ke data kucing, groomer, dan bonus. Jalan keluarnya batal nota
      // atau retur — bukan ubah diam-diam. Baris barang pada nota yang sama tetap bisa dikoreksi.
      const serviceCheckIds = Array.from(
        new Set(
          [...activeItems.map((i) => i.productId), ...additions.map((a) => Number(a.productId))].filter(
            (id): id is number => id != null,
          ),
        ),
      )
      const kindRows: { id: number; productKind: string }[] =
        serviceCheckIds.length > 0
          ? await tx
              .select({ id: products.id, productKind: products.productKind })
              .from(products)
              .where(inArray(products.id, serviceCheckIds))
          : []
      const serviceProductIds = new Set(kindRows.filter((p) => isServiceKind(p.productKind)).map((p) => p.id))
      const isServiceLine = (item: ExistingItem) =>
        item.isService || (item.productId != null && serviceProductIds.has(item.productId))
      const serviceLocked =
        removals.some(isServiceLine) ||
        additions.some((a) => serviceProductIds.has(Number(a.productId))) ||
        updates.some(
          ({ existing, input }) =>
            isServiceLine(existing) &&
            (Math.round(Number(input.qty)) !== existing.qty ||
              Math.round(Number(input.unitPrice)) !== existing.unitPrice ||
              Math.round(Number(input.discountAmount)) !== existing.discountAmount ||
              input.priceTier !== existing.priceTier),
        )
      if (serviceLocked) {
        throw new TransactionEditError(
          'SERVICE_ITEM_LOCKED',
          'Baris jasa (grooming) tidak bisa dikoreksi, ditambah, atau dihapus lewat Koreksi. Gunakan batal nota atau retur.',
        )
      }

      // Baris berdiskon per barang (punya catatan potongan) dikunci seperti baris jasa: potongan
      // itu tercatat dengan alasan dan pelakunya, dan tidak ada edit/hapus untuk catatan uang.
      // Baris lain di nota yang sama tetap bisa dikoreksi.
      //
      // Baris paket promo (beli X gratis Y / bundling, P4e) ikut dikunci walau tidak berdiskon:
      // baris syarat "beli 2" tidak punya catatan potongan (yang berdiskon cuma hadiahnya), tapi
      // mengubah qty-nya akan membuat nota tidak lagi memenuhi syarat promo sementara hadiahnya
      // tetap. Baris segrup ditandai `promo_package_no`; jalan keluar kalau salah = batal / retur.
      const discountedItemIds = await recordedDiscountItemIds(tx, txId)
      const packageItemIds = existingItems.filter((i) => i.promoPackageNo != null).map((i) => i.id)
      const lockedItemIds = new Set<number>([...discountedItemIds, ...packageItemIds])
      const discountLocked =
        removals.some((r) => lockedItemIds.has(r.id)) ||
        updates.some(
          ({ existing, input }) =>
            lockedItemIds.has(existing.id) &&
            (Math.round(Number(input.qty)) !== existing.qty ||
              Math.round(Number(input.unitPrice)) !== existing.unitPrice ||
              Math.round(Number(input.discountAmount)) !== existing.discountAmount ||
              input.priceTier !== existing.priceTier),
        )
      if (discountLocked) {
        throw new TransactionEditError(
          'DISCOUNT_ITEM_LOCKED',
          'Baris yang sudah didiskon atau bagian dari paket promo (beli X gratis Y / bundling) tidak bisa dikoreksi atau dihapus lewat Koreksi. Gunakan batal nota atau retur.',
        )
      }

      // Koreksi bukan pintu diskon: potongan baris tidak boleh bertambah, dan barang yang baru
      // ditambahkan tidak boleh membawa potongan — diskon hanya lewat tombol Diskon di kasir,
      // yang mewajibkan alasan dan mencatatnya.
      const discountAdded =
        updates.some(({ existing, input }) => Math.round(Number(input.discountAmount)) > existing.discountAmount) ||
        additions.some((a) => {
          const source = a.transactionItemId != null ? itemById.get(a.transactionItemId) : undefined
          return Math.round(Number(a.discountAmount)) > (source?.discountAmount ?? 0)
        })
      if (discountAdded) {
        throw new TransactionEditError(
          'DISCOUNT_NOT_ALLOWED',
          'Koreksi tidak bisa menambah diskon. Diskon hanya diberikan lewat tombol Diskon di kasir.',
        )
      }

      // 7. Produk yang dipakai baris baru
      const newProductIds = Array.from(new Set(additions.map((a) => Number(a.productId))))
      const productRows =
        newProductIds.length > 0
          ? await tx
              .select({ id: products.id, name: products.name, sku: products.sku })
              .from(products)
              .where(inArray(products.id, newProductIds))
          : []
      const productById = new Map(productRows.map((p: any) => [p.id, p]))
      for (const id of newProductIds) {
        if (!productById.has(id)) {
          throw new TransactionEditError('PRODUCT_NOT_FOUND', `Produk ID ${id} tidak ditemukan`)
        }
      }

      // 8. Kunci baris stok semua produk yang tersentuh (anti race, sama seperti void)
      const touchedProductIds = Array.from(
        new Set(
          [
            ...removals.map((r) => r.productId),
            ...updates.map((u) => u.existing.productId),
            ...newProductIds,
          ].filter((id): id is number => id != null),
        ),
      )
      if (touchedProductIds.length > 0) {
        await tx
          .select({ id: productStocks.id })
          .from(productStocks)
          .where(
            and(
              inArray(productStocks.productId, touchedProductIds),
              eq(productStocks.branchId, branchId),
            ),
          )
          .for('update')
      }

      const snapshotBefore = {
        revision: trx.revision,
        totalAmount: trx.totalAmount,
        discountAmount: trx.discountAmount,
        payableAmount: trx.payableAmount,
        paidAmount: trx.paidAmount,
        changeAmount: trx.changeAmount,
        items: activeItems.map((i) => ({
          id: i.id,
          productId: i.productId,
          productName: i.productName,
          uomId: i.uomId,
          qty: i.qty,
          unitPrice: i.unitPrice,
          discountAmount: i.discountAmount,
          totalPrice: i.totalPrice,
          cogs: i.cogs,
        })),
      }

      // Item yang qty-nya dinaikkan/ditambah lewat koreksi ini melebihi stok (oversell) —
      // dicatat ke audit log & ledger shortfall, sama seperti oversell dari penjualan biasa.
      // Dulu jalur ini diam-diam menyerap shortfall ke cogs tanpa jejak sama sekali.
      const oversellItems: { productId: number; productName: string | null; sku: string | null; qtyShortBase: number }[] = []

      // 9. Item dihapus → stok kembali penuh. Baris TIDAK dihapus: `original_qty`-nya
      //    yang menahan baris SALE_OUT asli di buku besar stok.
      for (const item of removals) {
        if (item.productId != null && item.qty > 0) {
          await returnStockForQty(
            tx,
            txId,
            branchId,
            item.productId,
            item.uomId,
            item.qty,
            item.cogs ?? 0,
          )
        }
        await tx
          .update(transactionItems)
          .set({
            originalQty: item.originalQty ?? item.qty,
            originalCogs: item.originalCogs ?? item.cogs ?? 0,
            qty: 0,
            totalPrice: 0,
            discountAmount: 0,
            cogs: 0,
            isRemoved: true,
          })
          .where(eq(transactionItems.id, item.id))
      }

      // 10. Item yang qty/harganya berubah
      for (const { existing, input } of updates) {
        const newQty = Math.round(Number(input.qty))
        let newCogs = existing.cogs ?? 0

        if (existing.productId != null && newQty !== existing.qty) {
          if (newQty > existing.qty) {
            const result = await StockService.deductStock(
              tx,
              branchId,
              existing.productId,
              existing.uomId,
              newQty - existing.qty,
              true,
            )
            newCogs = (existing.cogs ?? 0) + Math.round(Number(result.totalCogs))

            const qtyShortBase = Number(result.shortfallQty ?? 0)
            if (qtyShortBase > 0) {
              oversellItems.push({
                productId: existing.productId,
                productName: existing.productName,
                sku: existing.productSku,
                qtyShortBase,
              })
              await tx.insert(stockShortfalls).values({
                productId: existing.productId,
                branchId,
                qtyShort: qtyShortBase,
                qtyRemaining: qtyShortBase,
                costPricePerUnit: result.shortfallCostPricePerUnit ?? 0,
                sourceType: 'TRX_EDIT',
                sourceTransactionId: txId,
                sourceTransactionItemId: existing.id,
              })
            }
          } else if (existing.qty > 0) {
            const costPerUom = new Big(existing.cogs ?? 0).div(existing.qty)
            const returnQty = existing.qty - newQty
            await returnStockForQty(
              tx,
              txId,
              branchId,
              existing.productId,
              existing.uomId,
              returnQty,
              Math.round(costPerUom.times(returnQty).toNumber()),
            )
            newCogs = Math.round(costPerUom.times(newQty).toNumber())
          }
        }

        await tx
          .update(transactionItems)
          .set({
            originalQty: existing.originalQty ?? existing.qty,
            originalCogs: existing.originalCogs ?? existing.cogs ?? 0,
            qty: newQty,
            unitPrice: Math.round(Number(input.unitPrice)),
            totalPrice: lineNet(newQty, input.unitPrice, input.discountAmount),
            discountAmount: Math.round(Number(input.discountAmount)),
            priceTier: input.priceTier,
            cogs: newCogs,
          })
          .where(eq(transactionItems.id, existing.id))
      }

      // 11. Item baru (termasuk hasil ganti produk/satuan) → potong stok FIFO.
      //     `originalQty: 0` menandai "tidak ada penjualan di jam nota terbit", sehingga
      //     buku besar hanya memunculkannya sebagai EDIT_OUT di jam koreksi.
      for (const input of additions) {
        const qty = Math.round(Number(input.qty))
        const product: any = productById.get(Number(input.productId))
        const result = await StockService.deductStock(
          tx,
          branchId,
          Number(input.productId),
          Number(input.uomId),
          qty,
          true,
        )
        const [insertedItem] = await tx.insert(transactionItems).values({
          transactionId: txId,
          productId: Number(input.productId),
          productName: product.name,
          productSku: product.sku,
          uomId: Number(input.uomId),
          qty,
          unitPrice: Math.round(Number(input.unitPrice)),
          totalPrice: lineNet(qty, input.unitPrice, input.discountAmount),
          discountAmount: Math.round(Number(input.discountAmount)),
          priceTier: input.priceTier,
          cogs: Math.round(Number(result.totalCogs)),
          originalQty: 0,
          originalCogs: 0,
          isRemoved: false,
        }).returning({ id: transactionItems.id })

        const qtyShortBase = Number(result.shortfallQty ?? 0)
        if (qtyShortBase > 0) {
          oversellItems.push({
            productId: Number(input.productId),
            productName: product.name,
            sku: product.sku ?? null,
            qtyShortBase,
          })
          await tx.insert(stockShortfalls).values({
            productId: Number(input.productId),
            branchId,
            qtyShort: qtyShortBase,
            qtyRemaining: qtyShortBase,
            costPricePerUnit: result.shortfallCostPricePerUnit ?? 0,
            sourceType: 'TRX_EDIT',
            sourceTransactionId: txId,
            sourceTransactionItemId: insertedItem.id,
          })
        }
      }

      if (oversellItems.length > 0) {
        await tx.insert(auditLogs).values({
          branchId,
          userId: actorUserId,
          action: 'OVERSELL',
          tableName: 'transactions',
          recordId: String(txId),
          newData: JSON.stringify({
            trxNumber: trx.trxNumber,
            reason,
            items: oversellItems,
          }),
        })
      }

      // 12. Hitung ulang total header. Diskon tingkat nota (bagian diskon header yang
      //     tidak berasal dari item) dipertahankan apa adanya — di luar cakupan koreksi.
      //     Cara tulis kepala nota ikut dipertahankan (lihat `noteHeaderDiscount`): nota kasir
      //     menyimpan jumlah baris sesudah potongan baris, Penjualan Grosir sebelum potongan.
      const { headerOnly: headerOnlyDiscount, netHeader } = noteHeaderDiscount(trx, activeItems)

      const newGrossAmount = params.items.reduce(
        (sum, i) => sum + lineGross(Math.round(Number(i.qty)), Number(i.unitPrice)),
        0,
      )
      const newItemDiscountTotal = params.items.reduce(
        (sum, i) => sum + Math.round(Number(i.discountAmount)),
        0,
      )
      const newLinesNet = params.items.reduce(
        (sum, i) => sum + lineNet(Math.round(Number(i.qty)), Number(i.unitPrice), Number(i.discountAmount)),
        0,
      )
      const newTotalAmount = netHeader ? newLinesNet : newGrossAmount
      const newDiscountAmount = netHeader ? headerOnlyDiscount : newItemDiscountTotal + headerOnlyDiscount
      const newPayableAmount = Math.max(0, newTotalAmount - newDiscountAmount)

      // 13. Pembayaran ditulis ulang sesuai penyelesaian baru di kasir.
      //     Baris hutang BUKAN uang riil — dia baris penyeimbang yang nilainya selalu
      //     "sisa tagihan yang belum dibayar tunai/transfer". Nominal lama dari kasir tidak
      //     boleh dipakai apa adanya: kalau total nota turun karena koreksi, baris hutang
      //     harus ikut turun. Kalau tidak, piutang pelanggan tertinggal di angka lama.
      const paymentMethodIds = Array.from(
        new Set(params.payments.map((p) => Number(p.paymentMethodId))),
      )
      const methodRows =
        paymentMethodIds.length > 0
          ? await tx
              .select({ id: paymentMethods.id, type: paymentMethods.type })
              .from(paymentMethods)
              .where(inArray(paymentMethods.id, paymentMethodIds))
          : []
      const typeById = new Map(methodRows.map((m: any) => [m.id, m.type]))

      const rawPayments = params.payments.map((p) => ({
        paymentMethodId: Number(p.paymentMethodId),
        amount: Math.round(Number(p.amount)),
        referenceNumber: p.referenceNumber || null,
        isDebt: typeById.get(Number(p.paymentMethodId)) === 'DEBT',
      }))

      const nonDebtPaid = rawPayments
        .filter((p) => !p.isDebt)
        .reduce((sum, p) => sum + p.amount, 0)
      const hasDebtLine = rawPayments.some((p) => p.isDebt)

      // Tanpa baris hutang: uang tunai/transfer wajib menutup tagihan hasil koreksi.
      // Dengan baris hutang: kekurangannya jadi hutang, jadi tidak pernah "kurang bayar".
      if (!hasDebtLine && nonDebtPaid < newPayableAmount) {
        throw new TransactionEditError(
          'PAYMENT_INSUFFICIENT',
          'Total pembayaran kurang dari nominal transaksi hasil koreksi',
        )
      }

      const newDebtAmount = hasDebtLine ? Math.max(0, newPayableAmount - nonDebtPaid) : 0
      const totalPaid = nonDebtPaid + newDebtAmount

      // Baris hutang pertama menampung `newDebtAmount`; baris hutang berikutnya (praktis
      // tidak pernah ada) dinolkan. Baris hutang yang jadi 0 dibuang — tagihannya sudah
      // tertutup uang riil.
      let debtAssigned = false
      const persistedPayments = rawPayments
        .map((p) => {
          if (!p.isDebt) return p
          if (debtAssigned) return { ...p, amount: 0 }
          debtAssigned = true
          return { ...p, amount: newDebtAmount }
        })
        .filter((p) => !(p.isDebt && p.amount === 0))

      await tx.delete(transactionPayments).where(eq(transactionPayments.transactionId, txId))
      if (persistedPayments.length > 0) {
        await tx.insert(transactionPayments).values(
          persistedPayments.map((p) => ({
            transactionId: txId,
            paymentMethodId: p.paymentMethodId,
            amount: p.amount,
            referenceNumber: p.referenceNumber,
          })),
        )
      }

      // 14. Sesuaikan hutang pelanggan
      const customerId = params.customerId ?? trx.customerId ?? null
      const existingDebt = activeDebts[0]
      // Deposit Pelanggan 4b: bagian nota lama yang dibayar deposit kembali utuh ke saldo dulu; nilai hutang
      // baru lalu dibayar ulang dari saldo di bawah (sama seperti nota baru).
      if (existingDebt && existingDebt.depositAppliedAmount > 0 && existingDebt.branchId != null) {
        await restoreDepositInTx(tx, {
          debtId: existingDebt.id,
          customerId: existingDebt.customerId,
          branchId: existingDebt.branchId,
          amount: existingDebt.depositAppliedAmount,
          userId: actorUserId,
          note: `Kembali dari koreksi nota ${trx.trxNumber}`,
        })
      }
      if (newDebtAmount > 0) {
        if (!customerId) {
          throw new TransactionEditError(
            'CUSTOMER_REQUIRED_FOR_DEBT',
            'Pelanggan wajib dipilih untuk transaksi dengan pembayaran hutang',
          )
        }
        if (existingDebt) {
          await tx
            .update(customerDebts)
            .set({
              totalAmount: newDebtAmount,
              remainingAmount: newDebtAmount,
              depositAppliedAmount: 0,
              status: 'UNPAID',
            })
            .where(eq(customerDebts.id, existingDebt.id))
        } else {
          const parsedDue = params.dueAt ? new Date(params.dueAt) : null
          await tx.insert(customerDebts).values({
            customerId,
            transactionId: txId,
            branchId,
            totalAmount: newDebtAmount,
            paidAmount: 0,
            remainingAmount: newDebtAmount,
            status: 'UNPAID',
            dueAt: parsedDue && !Number.isNaN(parsedDue.getTime()) ? parsedDue : null,
            createdBy: actorUserId,
          })
        }
      } else if (existingDebt) {
        await tx
          .update(customerDebts)
          .set({ status: 'VOIDED', remainingAmount: 0, depositAppliedAmount: 0 })
          .where(eq(customerDebts.id, existingDebt.id))
      }
      // Saldo yang kembali/tersisa langsung membayar nota terbuka cabang itu (termasuk nota ini bila masih
      // berhutang) — deposit dan piutang tidak hidup bersamaan.
      const depositPairs = new Map<string, { customerId: number; branchId: number }>()
      const debtOwnerId = existingDebt ? existingDebt.customerId : customerId
      const debtBranchId = existingDebt ? existingDebt.branchId : branchId
      if (newDebtAmount > 0 && debtOwnerId && debtBranchId != null) {
        depositPairs.set(`${debtOwnerId}:${debtBranchId}`, { customerId: debtOwnerId, branchId: debtBranchId })
      }
      if (existingDebt && existingDebt.depositAppliedAmount > 0 && existingDebt.branchId != null) {
        depositPairs.set(`${existingDebt.customerId}:${existingDebt.branchId}`, {
          customerId: existingDebt.customerId,
          branchId: existingDebt.branchId,
        })
      }
      for (const pair of depositPairs.values()) {
        await applyDepositToOpenDebtsInTx(tx, { ...pair, userId: actorUserId, note: `Dipakai untuk nota ${trx.trxNumber}` })
      }

      // 15. Header
      const newRevision = trx.revision + 1
      const newChangeAmount = Math.max(0, totalPaid - newPayableAmount)

      await tx
        .update(transactions)
        .set({
          totalAmount: newTotalAmount,
          discountAmount: newDiscountAmount,
          payableAmount: newPayableAmount,
          paidAmount: totalPaid,
          changeAmount: newChangeAmount,
          customerId,
          revision: newRevision,
          updatedAt: new Date(),
        })
        .where(eq(transactions.id, txId))

      // 16. Riwayat koreksi + audit log
      const itemsAfter = await tx
        .select({
          id: transactionItems.id,
          productId: transactionItems.productId,
          productName: transactionItems.productName,
          uomId: transactionItems.uomId,
          qty: transactionItems.qty,
          unitPrice: transactionItems.unitPrice,
          discountAmount: transactionItems.discountAmount,
          totalPrice: transactionItems.totalPrice,
          cogs: transactionItems.cogs,
          isRemoved: transactionItems.isRemoved,
        })
        .from(transactionItems)
        .where(eq(transactionItems.transactionId, txId))

      const snapshotAfter = {
        revision: newRevision,
        totalAmount: newTotalAmount,
        discountAmount: newDiscountAmount,
        payableAmount: newPayableAmount,
        paidAmount: totalPaid,
        changeAmount: newChangeAmount,
        items: itemsAfter.filter((i: any) => !i.isRemoved),
      }

      await tx.insert(transactionEdits).values({
        transactionId: txId,
        revision: newRevision,
        branchId,
        shiftId: trx.shiftId,
        editedById: actorUserId,
        approvedById: approvedById ?? null,
        reason,
        beforeData: snapshotBefore,
        afterData: snapshotAfter,
      })

      await tx.insert(auditLogs).values({
        branchId,
        userId: actorUserId,
        action: 'EDIT_TRANSACTION',
        tableName: 'transactions',
        recordId: String(txId),
        newData: JSON.stringify({
          trxNumber: trx.trxNumber,
          revision: newRevision,
          reason,
          approvedById: approvedById ?? null,
          payableBefore: trx.payableAmount,
          payableAfter: newPayableAmount,
        }),
      })

      return {
        trxNumber: trx.trxNumber,
        revision: newRevision,
        payableAmount: newPayableAmount,
        paidAmount: totalPaid,
        changeAmount: newChangeAmount,
      }
    })
  }
}
