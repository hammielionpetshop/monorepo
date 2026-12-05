import { db, customerDebts, customerDebtWriteOffs, customerDepositEntries, customers, branches, transactions, and, eq, isNull, notInArray, desc, sql } from '@/lib/db'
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
      depositAppliedAmount: customerDebts.depositAppliedAmount,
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

/** Kunci kelompok per pelanggan per cabang — sama dengan `CustomerReceivableGroup.key`. */
export function groupKey(customerId: number, branchId: number | null): string {
  return `${customerId}:${branchId ?? 'NONE'}`
}

/** Akumulasi diputihkan satu pelanggan di satu cabang. */
export interface WrittenOffGroup {
  key: string
  customerId: number
  customerName: string
  customerCode: string | null
  branchId: number | null
  branchName: string | null
  total: number
}

/**
 * Akumulasi piutang yang diputihkan per pelanggan per cabang (Tahap 3): pemutihan aktif dikurangi
 * potongan retur aktif. `branch` sama artinya dengan `loadReceivableRows`.
 */
export async function loadWrittenOffTotals(filter: { branch?: number | null }): Promise<WrittenOffGroup[]> {
  const branchCond =
    filter.branch === undefined
      ? undefined
      : filter.branch === null
        ? isNull(customerDebtWriteOffs.branchId)
        : eq(customerDebtWriteOffs.branchId, filter.branch)
  const rows = await db
    .select({
      customerId: customerDebtWriteOffs.customerId,
      customerName: customers.name,
      customerCode: customers.code,
      branchId: customerDebtWriteOffs.branchId,
      branchName: branches.name,
      total: sql<string>`COALESCE(SUM(${customerDebtWriteOffs.amount}), 0)`,
    })
    .from(customerDebtWriteOffs)
    .innerJoin(customers, eq(customers.id, customerDebtWriteOffs.customerId))
    .leftJoin(branches, eq(branches.id, customerDebtWriteOffs.branchId))
    .where(and(isNull(customerDebtWriteOffs.voidedAt), branchCond))
    .groupBy(customerDebtWriteOffs.customerId, customers.name, customers.code, customerDebtWriteOffs.branchId, branches.name)
  return rows
    .map((r) => ({ ...r, key: groupKey(r.customerId, r.branchId), total: Number(r.total) }))
    .filter((r) => r.total > 0)
}

/**
 * Saldo Deposit Pelanggan (Tahap 4a) per pelanggan per cabang, hanya yang > 0. Deposit selalu bercabang,
 * jadi filter `branch: null` (piutang lama tanpa cabang) tidak pernah punya deposit.
 */
export async function loadDepositTotals(filter: { branch?: number | null }): Promise<WrittenOffGroup[]> {
  if (filter.branch === null) return []
  const rows = await db
    .select({
      customerId: customerDepositEntries.customerId,
      customerName: customers.name,
      customerCode: customers.code,
      branchId: customerDepositEntries.branchId,
      branchName: branches.name,
      total: sql<string>`COALESCE(SUM(${customerDepositEntries.amount}), 0)`,
    })
    .from(customerDepositEntries)
    .innerJoin(customers, eq(customers.id, customerDepositEntries.customerId))
    .leftJoin(branches, eq(branches.id, customerDepositEntries.branchId))
    .where(and(
      isNull(customerDepositEntries.voidedAt),
      filter.branch === undefined ? undefined : eq(customerDepositEntries.branchId, filter.branch),
    ))
    .groupBy(customerDepositEntries.customerId, customers.name, customers.code, customerDepositEntries.branchId, branches.name)
  return rows
    .map((r) => ({ ...r, key: groupKey(r.customerId, r.branchId), total: Number(r.total) }))
    .filter((r) => r.total > 0)
}
