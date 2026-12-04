import { db, customerDebts, customers, branches, transactions, and, eq, isNull, notInArray, desc, sql } from '@/lib/db'
import type { ReceivableRow } from '../_components/types'

/** Nilai parameter `branch` untuk hutang lama yang belum punya cabang. */
export const NO_BRANCH_PARAM = 'NONE'

/**
 * Nota piutang yang belum lunas. `branch` undefined = semua cabang (hanya untuk Owner/GM —
 * pemanggil yang mengunci cabang user biasa), `null` = hutang lama tanpa cabang.
 */
export async function loadReceivableRows(filter: { branch?: number | null; customerId?: number }): Promise<ReceivableRow[]> {
  const branchCond =
    filter.branch === undefined
      ? undefined
      : filter.branch === null
        ? isNull(customerDebts.branchId)
        : eq(customerDebts.branchId, filter.branch)

  return db
    .select({
      id: customerDebts.id,
      customerId: customerDebts.customerId,
      customerName: customers.name,
      customerCode: customers.code,
      trxNumber: transactions.trxNumber,
      trxCreatedAt: transactions.createdAt,
      branchId: customerDebts.branchId,
      branchName: branches.name,
      totalAmount: customerDebts.totalAmount,
      paidAmount: customerDebts.paidAmount,
      remainingAmount: customerDebts.remainingAmount,
      dueAt: customerDebts.dueAt,
      status: customerDebts.status,
      note: customerDebts.note,
      createdAt: customerDebts.createdAt,
      // Tagihan dari tab Grooming diberi tanda supaya terbedakan — uangnya tetap satu buku piutang.
      isGrooming: sql<boolean>`EXISTS (
        SELECT 1 FROM petshop.grooming_orders go WHERE go.transaction_id = ${customerDebts.transactionId}
      )`,
    })
    .from(customerDebts)
    .innerJoin(customers, eq(customerDebts.customerId, customers.id))
    .leftJoin(branches, eq(customerDebts.branchId, branches.id))
    .leftJoin(transactions, eq(customerDebts.transactionId, transactions.id))
    .where(
      and(
        notInArray(customerDebts.status, ['PAID', 'VOIDED']),
        branchCond,
        filter.customerId === undefined ? undefined : eq(customerDebts.customerId, filter.customerId)
      )
    )
    .orderBy(desc(customerDebts.createdAt))
}
