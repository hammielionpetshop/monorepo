import type { JWTPayload } from '@petshop/shared'
import { scopeFilter } from '@/lib/authz'
import { supplierDueDate } from '@/lib/supplier-due-date'
import { loadPendingPriceEstimates } from '@/lib/po-pending-estimate'
import { PAYMENT_METHOD_SALDO, SYSTEM_PAYMENT_METHODS, supplierCreditBalances } from '@/lib/services/supplier-return-service'
import {
  db,
  supplierPayables,
  supplierPayablePayments,
  purchaseOrders,
  suppliers,
  branches,
  users,
  moneyPlaces,
  auditLogs,
  eq,
  and,
  asc,
  desc,
  inArray,
} from '@/lib/db'
import { alias } from 'drizzle-orm/pg-core'
import type { SupplierCredit, SupplierPayable, SupplierPayment } from '../_components/types'

/**
 * Data halaman Hutang Supplier: semua tagihan dalam lingkup cabang user + saldo supplier.
 * `only` = layar kerja satu supplier di satu cabang (lingkup cabang user tetap berlaku).
 */
export async function loadSupplierPayables(
  payload: JWTPayload,
  only?: { supplierId: number; branchId: number },
): Promise<{ payables: SupplierPayable[]; supplierCredits: SupplierCredit[] }> {
  const rows = await db
    .select({
      id: supplierPayables.id,
      poId: supplierPayables.poId,
      poNumber: purchaseOrders.poNumber,
      invoiceNumber: purchaseOrders.invoiceNumber,
      supplierId: supplierPayables.supplierId,
      supplierName: suppliers.name,
      branchId: purchaseOrders.branchId,
      branchName: branches.name,
      totalAmount: supplierPayables.totalAmount,
      paidAmount: supplierPayables.paidAmount,
      status: supplierPayables.status,
      createdAt: supplierPayables.createdAt,
      dueAt: supplierPayables.dueAt,
      paymentTermDays: suppliers.paymentTermDays,
    })
    .from(supplierPayables)
    .innerJoin(purchaseOrders, eq(supplierPayables.poId, purchaseOrders.id))
    .leftJoin(suppliers, eq(supplierPayables.supplierId, suppliers.id))
    .leftJoin(branches, eq(purchaseOrders.branchId, branches.id))
    .where(and(
      scopeFilter(payload, purchaseOrders.branchId),
      only ? eq(supplierPayables.supplierId, only.supplierId) : undefined,
      only ? eq(purchaseOrders.branchId, only.branchId) : undefined,
    ))
    .orderBy(desc(supplierPayables.createdAt), desc(supplierPayables.id))

  const ids = rows.map(r => r.id)
  const canceller = alias(users, 'supplier_payment_canceller')
  const waivedPayables = new Set(rows.filter(r => r.status === 'WAIVED').map(r => r.id))
  const paymentRows = ids.length === 0 ? [] : await db
    .select({
      id: supplierPayablePayments.id,
      payableId: supplierPayablePayments.payableId,
      amount: supplierPayablePayments.amount,
      method: supplierPayablePayments.method,
      referenceNumber: supplierPayablePayments.referenceNumber,
      note: supplierPayablePayments.note,
      proofPhotoUrl: supplierPayablePayments.proofPhotoUrl,
      paidAt: supplierPayablePayments.paidAt,
      paidByName: users.name,
      moneyPlaceName: moneyPlaces.name,
      cancelledAt: supplierPayablePayments.cancelledAt,
      cancelledByName: canceller.name,
      cancelReason: supplierPayablePayments.cancelReason,
    })
    .from(supplierPayablePayments)
    .leftJoin(users, eq(supplierPayablePayments.paidById, users.id))
    .leftJoin(canceller, eq(supplierPayablePayments.cancelledById, canceller.id))
    .leftJoin(moneyPlaces, eq(supplierPayablePayments.moneyPlaceId, moneyPlaces.id))
    .where(inArray(supplierPayablePayments.payableId, ids))
    .orderBy(asc(supplierPayablePayments.paidAt), asc(supplierPayablePayments.id))

  const paymentsByPayable = new Map<number, SupplierPayment[]>()
  for (const p of paymentRows) {
    const list = paymentsByPayable.get(p.payableId) ?? []
    list.push({
      id: p.id,
      amount: p.amount,
      method: p.method,
      referenceNumber: p.referenceNumber,
      note: p.note,
      proofPhotoUrl: p.proofPhotoUrl,
      paidAt: p.paidAt.toISOString(),
      paidByName: p.paidByName,
      moneyPlaceName: p.moneyPlaceName,
      noMoney: SYSTEM_PAYMENT_METHODS.includes(p.method.toUpperCase()),
      cancellable: !p.cancelledAt && !waivedPayables.has(p.payableId)
        && (p.method === PAYMENT_METHOD_SALDO || !SYSTEM_PAYMENT_METHODS.includes(p.method.toUpperCase())),
      cancelledAt: p.cancelledAt?.toISOString() ?? null,
      cancelledByName: p.cancelledByName,
      cancelReason: p.cancelReason,
    })
    paymentsByPayable.set(p.payableId, list)
  }

  const waivedIds = rows.filter(r => r.status === 'WAIVED').map(r => String(r.id))
  const waiveRows = waivedIds.length === 0 ? [] : await db
    .select({ recordId: auditLogs.recordId, newData: auditLogs.newData, userName: users.name })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id))
    .where(and(eq(auditLogs.action, 'SUPPLIER_PAYABLE_WAIVED'), inArray(auditLogs.recordId, waivedIds)))
  const waiveByPayable = new Map<number, { reason: string | null; byName: string | null }>()
  for (const w of waiveRows) {
    let reason: string | null = null
    try {
      reason = JSON.parse(w.newData ?? '{}').reason ?? null
    } catch {}
    waiveByPayable.set(Number(w.recordId), { reason, byName: w.userName })
  }

  const pendingByPo = await loadPendingPriceEstimates(rows.map(r => r.poId))

  const payables: SupplierPayable[] = rows.map(({ dueAt, ...r }) => {
    const pending = pendingByPo.get(r.poId)
    return {
      ...r,
      createdAt: r.createdAt.toISOString(),
      dueDate: supplierDueDate(r.createdAt, r.paymentTermDays, dueAt),
      pricePendingItems: pending?.pendingItems ?? 0,
      estimatedTotal: r.totalAmount + (pending?.extraEstimate ?? 0),
      payments: paymentsByPayable.get(r.id) ?? [],
      waiveReason: waiveByPayable.get(r.id)?.reason ?? null,
      waivedByName: waiveByPayable.get(r.id)?.byName ?? null,
    }
  })

  // Saldo supplier (kelebihan retur) — hanya yang masih tersisa.
  const balances = await supplierCreditBalances(db)
  const supplierNames = new Map(rows.map(r => [r.supplierId, r.supplierName]))
  const missingNames = [...balances.keys()].filter(id => !supplierNames.has(id))
  if (missingNames.length > 0) {
    const extra = await db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(inArray(suppliers.id, missingNames))
    for (const s of extra) supplierNames.set(s.id, s.name)
  }
  const supplierCredits = [...balances.entries()]
    .filter(([, balance]) => balance > 0)
    .map(([supplierId, balance]) => ({ supplierId, supplierName: supplierNames.get(supplierId) ?? '-', balance }))
    .sort((a, b) => b.balance - a.balance)


  return { payables, supplierCredits }
}
