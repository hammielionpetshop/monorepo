import Big from 'big.js'
import {
  db, supplierPayables, supplierPayablePayments, supplierCreditEntries, purchaseOrders, auditLogs, eq, and,
} from '@/lib/db'
import { closedMonthMessage } from '@/lib/db-errors'
import { PAYMENT_METHOD_RETUR, PAYMENT_METHOD_RETUR_BATAL, PAYMENT_METHOD_SALDO } from './supplier-return-service'

// Batalkan pembayaran Hutang Supplier (spec docs/work/specs/2026-12-30-batal-bayar-supplier-design.md).
// Pembayaran ditandai Batal (tidak dihapus) dan tidak dihitung lagi oleh Back Office maupun Finance;
// pembayaran dari Saldo Supplier mengembalikan saldonya.

export class SupplierPaymentCancelError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message)
    this.name = 'SupplierPaymentCancelError'
  }
}

export interface CancelSupplierPaymentInput {
  payableId: number
  paymentId: number
  reason: string
  userId: number
  /** null = semua cabang (Owner/GM); selain itu tagihan harus milik cabang ini. */
  branchId: number | null
}

export async function cancelSupplierPayment(input: CancelSupplierPaymentInput) {
  const reason = input.reason.trim()
  if (reason.length < 5) throw new SupplierPaymentCancelError('Alasan pembatalan wajib diisi (minimal 5 huruf)')

  try {
    return await db.transaction(async (tx) => {
      // Baris tagihan dikunci dulu: bayar, retur, dan pembatalan lain untuk tagihan ini menunggu.
      const [payable] = await tx
        .select()
        .from(supplierPayables)
        .where(eq(supplierPayables.id, input.payableId))
        .for('update')
      if (!payable) throw new SupplierPaymentCancelError('Hutang supplier tidak ditemukan', 404)
      const [po] = await tx
        .select({ poNumber: purchaseOrders.poNumber, branchId: purchaseOrders.branchId })
        .from(purchaseOrders)
        .where(eq(purchaseOrders.id, payable.poId))
      if (!po) throw new SupplierPaymentCancelError('PO tagihan ini tidak ditemukan', 404)
      if (input.branchId !== null && po.branchId !== input.branchId) {
        throw new SupplierPaymentCancelError('Akses ditolak. Hutang ini milik cabang lain.', 403)
      }
      if (payable.status === 'WAIVED') {
        throw new SupplierPaymentCancelError('Hutang yang sudah dihapuskan tidak bisa dibatalkan pembayarannya', 409)
      }

      const [payment] = await tx
        .select()
        .from(supplierPayablePayments)
        .where(and(eq(supplierPayablePayments.id, input.paymentId), eq(supplierPayablePayments.payableId, payable.id)))
      if (!payment) throw new SupplierPaymentCancelError('Pembayaran tidak ditemukan', 404)
      if (payment.cancelledAt) throw new SupplierPaymentCancelError('Pembayaran ini sudah dibatalkan', 409)
      if (payment.method === PAYMENT_METHOD_RETUR || payment.method === PAYMENT_METHOD_RETUR_BATAL) {
        throw new SupplierPaymentCancelError('Potongan retur tidak dibatalkan di sini. Batalkan dokumen returnya di menu Retur Barang.', 409)
      }

      const newPaid = new Big(payable.paidAmount).minus(payment.amount).toNumber()
      if (payment.amount <= 0 || newPaid < 0) {
        throw new SupplierPaymentCancelError('Jumlah dibayar tidak cocok dengan riwayatnya. Hubungi admin.', 409)
      }
      const newStatus = newPaid === 0 ? 'UNPAID' : newPaid >= payable.totalAmount ? 'PAID' : 'PARTIAL'

      const now = new Date()
      await tx
        .update(supplierPayablePayments)
        .set({ cancelledAt: now, cancelledById: input.userId, cancelReason: reason })
        .where(eq(supplierPayablePayments.id, payment.id))
      await tx
        .update(supplierPayables)
        .set({ paidAmount: newPaid, status: newStatus })
        .where(eq(supplierPayables.id, payable.id))

      const creditReturned = payment.method === PAYMENT_METHOD_SALDO ? payment.amount : 0
      if (creditReturned > 0) {
        await tx.insert(supplierCreditEntries).values({
          supplierId: payable.supplierId,
          amount: creditReturned,
          sourceType: 'BATAL_PAKAI',
          payablePaymentId: payment.id,
          note: `Batal dipakai untuk tagihan ${po.poNumber}`,
          createdById: input.userId,
          createdAt: now,
        })
      }

      await tx.insert(auditLogs).values({
        branchId: po.branchId,
        userId: input.userId,
        action: 'SUPPLIER_PAYMENT_CANCELLED',
        tableName: 'supplier_payable_payments',
        recordId: String(payment.id),
        oldData: JSON.stringify({ status: payable.status, paidAmount: payable.paidAmount }),
        newData: JSON.stringify({
          payableId: payable.id,
          poNumber: po.poNumber,
          amount: payment.amount,
          method: payment.method,
          moneyPlaceId: payment.moneyPlaceId,
          paidAt: payment.paidAt.toISOString(),
          reason,
          status: newStatus,
          paidAmount: newPaid,
        }),
      })

      return { status: newStatus, paidAmount: newPaid, remaining: Math.max(payable.totalAmount - newPaid, 0), creditReturned }
    })
  } catch (error) {
    if (closedMonthMessage(error)) {
      throw new SupplierPaymentCancelError(
        'Bulan tanggal bayar ini sudah dikunci di web Finance, jadi pembayarannya tidak bisa dibatalkan lagi.', 409,
      )
    }
    throw error
  }
}
