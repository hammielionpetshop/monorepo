// Cocokkan Hutang Supplier — spec docs/work/specs/2026-12-09-cocokkan-hutang-design.md.
// Fitur ini hanya MEMBACA hutang & pembayaran; satu-satunya tulisan di luar tabel cocok adalah
// No. Faktur PO yang masih kosong (label, bukan uang), tercatat di audit log.
import { getSetting, setSetting } from '@/lib/app-settings'
import { loadPendingPriceEstimates } from '@/lib/po-pending-estimate'
import { todayWibDate } from '@/lib/payment-date'
import {
  db,
  supplierPayables,
  supplierPayablePayments,
  purchaseOrders,
  suppliers,
  branches,
  users,
  auditLogs,
  supplierReconciliations,
  supplierReconciliationItems,
  supplierReconciliationCancellations,
  eq,
  and,
  desc,
  inArray,
  isNull,
  sql,
} from '@/lib/db'
import {
  SUPPLIER_RECONCILE_SETTING,
  isValidDate,
  outstandingAsOf,
  reconcileStatus,
  type OutstandingLine,
  type PayableHistory,
} from './supplier-reconcile-calc'

export class SupplierReconcileError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Executor = typeof db | Tx

/** Saklar fitur (exit plan): kosong/selain 'false' = aktif. */
export async function isSupplierReconcileEnabled(): Promise<boolean> {
  return (await getSetting(SUPPLIER_RECONCILE_SETTING)) !== 'false'
}

export async function setSupplierReconcileEnabled(enabled: boolean, userId: number): Promise<void> {
  await setSetting(SUPPLIER_RECONCILE_SETTING, enabled ? 'true' : 'false', userId)
  await db.insert(auditLogs).values({
    userId,
    action: enabled ? 'SUPPLIER_RECONCILE_ENABLED' : 'SUPPLIER_RECONCILE_DISABLED',
    tableName: 'app_settings',
    recordId: SUPPLIER_RECONCILE_SETTING,
    newData: JSON.stringify({ enabled }),
  })
}

async function loadPayableHistory(ex: Executor, supplierId: number, branchId: number): Promise<PayableHistory[]> {
  const rows = await ex
    .select({
      id: supplierPayables.id,
      poId: supplierPayables.poId,
      poNumber: purchaseOrders.poNumber,
      invoiceNumber: purchaseOrders.invoiceNumber,
      createdAt: supplierPayables.createdAt,
      totalAmount: supplierPayables.totalAmount,
      status: supplierPayables.status,
    })
    .from(supplierPayables)
    .innerJoin(purchaseOrders, eq(supplierPayables.poId, purchaseOrders.id))
    .where(and(eq(supplierPayables.supplierId, supplierId), eq(purchaseOrders.branchId, branchId)))
  if (rows.length === 0) return []

  const ids = rows.map(r => r.id)
  const payments = await ex
    .select({ payableId: supplierPayablePayments.payableId, amount: supplierPayablePayments.amount, paidAt: supplierPayablePayments.paidAt })
    .from(supplierPayablePayments)
    .where(and(inArray(supplierPayablePayments.payableId, ids), isNull(supplierPayablePayments.cancelledAt)))
  const byPayable = new Map<number, { amount: number; paidAt: Date }[]>()
  for (const p of payments) {
    const list = byPayable.get(p.payableId) ?? []
    list.push({ amount: p.amount, paidAt: p.paidAt })
    byPayable.set(p.payableId, list)
  }

  const waivedIds = rows.filter(r => r.status === 'WAIVED').map(r => String(r.id))
  const waives = waivedIds.length === 0 ? [] : await ex
    .select({ recordId: auditLogs.recordId, createdAt: auditLogs.createdAt })
    .from(auditLogs)
    .where(and(eq(auditLogs.action, 'SUPPLIER_PAYABLE_WAIVED'), inArray(auditLogs.recordId, waivedIds)))
  const waivedAt = new Map(waives.map(w => [Number(w.recordId), w.createdAt]))

  const pending = await loadPendingPriceEstimates(rows.map(r => r.poId))

  return rows.map(r => ({
    id: r.id,
    poNumber: r.poNumber,
    invoiceNumber: r.invoiceNumber,
    createdAt: r.createdAt,
    totalAmount: r.totalAmount,
    status: r.status,
    waivedAt: waivedAt.get(r.id) ?? null,
    payments: byPayable.get(r.id) ?? [],
    pricePendingItems: pending.get(r.poId)?.pendingItems ?? 0,
  }))
}

export interface ReconcileSnapshot {
  asOfDate: string
  systemBalance: number
  lines: OutstandingLine[]
}

function checkDate(asOfDate: string): void {
  if (!isValidDate(asOfDate)) throw new SupplierReconcileError('Tanggal rekap tidak valid')
  if (asOfDate > todayWibDate()) throw new SupplierReconcileError('Tanggal rekap tidak boleh melewati hari ini')
}

export async function loadReconcileSnapshot(
  input: { supplierId: number; branchId: number; asOfDate: string },
  ex: Executor = db,
): Promise<ReconcileSnapshot> {
  checkDate(input.asOfDate)
  const lines = outstandingAsOf(await loadPayableHistory(ex, input.supplierId, input.branchId), input.asOfDate)
  return { asOfDate: input.asOfDate, systemBalance: lines.reduce((s, l) => s + l.outstanding, 0), lines }
}

export interface CreateReconcileInput {
  supplierId: number
  branchId: number
  asOfDate: string
  supplierBalance: number
  note?: string | null
  proofPhotoUrl?: string | null
  /** payableId yang dicentang "ada di rekap supplier"; kosong = centang tidak dipakai. */
  inRecapPayableIds?: number[]
  /** No. Faktur supplier untuk nota yang No. Fakturnya masih kosong. */
  invoiceNumbers?: { payableId: number; invoiceNumber: string }[]
  actorUserId: number
}

export async function createSupplierReconciliation(input: CreateReconcileInput) {
  if (!Number.isInteger(input.supplierBalance) || input.supplierBalance < 0) {
    throw new SupplierReconcileError('Saldo menurut supplier harus angka rupiah 0 atau lebih')
  }
  const note = input.note?.trim() || null

  return db.transaction(async (tx) => {
    const [pair] = await tx
      .select({ supplierName: suppliers.name, branchName: branches.name })
      .from(suppliers)
      .innerJoin(branches, eq(branches.id, input.branchId))
      .where(eq(suppliers.id, input.supplierId))
      .limit(1)
    if (!pair) throw new SupplierReconcileError('Supplier atau cabang tidak ditemukan', 404)

    // Dihitung ulang di server, bukan angka kiriman layar.
    const snapshot = await loadReconcileSnapshot(input, tx)
    const { difference, status } = reconcileStatus(snapshot.systemBalance, input.supplierBalance)
    if (status === 'DIFFERENT' && (!note || note.length < 5)) {
      throw new SupplierReconcileError('Masih ada selisih — catatan wajib diisi (minimal 5 huruf)')
    }

    const lineIds = new Set(snapshot.lines.map(l => l.payableId))
    const inRecap = new Set((input.inRecapPayableIds ?? []).filter(id => lineIds.has(id)))

    // No. Faktur: hanya untuk nota di daftar ini yang No. Fakturnya masih kosong (tidak menimpa).
    const invoiceByPayable = new Map<number, string>()
    for (const entry of input.invoiceNumbers ?? []) {
      const value = entry.invoiceNumber.trim()
      const line = snapshot.lines.find(l => l.payableId === entry.payableId)
      if (!value || !line || line.invoiceNumber) continue
      if (value.length > 100) throw new SupplierReconcileError('No. Faktur maksimal 100 karakter')
      invoiceByPayable.set(entry.payableId, value)
    }

    const [header] = await tx
      .insert(supplierReconciliations)
      .values({
        supplierId: input.supplierId,
        branchId: input.branchId,
        asOfDate: input.asOfDate,
        supplierBalance: input.supplierBalance,
        systemBalance: snapshot.systemBalance,
        difference,
        status,
        note,
        proofPhotoUrl: input.proofPhotoUrl?.trim() || null,
        checklistUsed: inRecap.size > 0,
        createdBy: input.actorUserId,
      })
      .returning({ id: supplierReconciliations.id })

    if (snapshot.lines.length > 0) {
      await tx.insert(supplierReconciliationItems).values(snapshot.lines.map(l => ({
        reconciliationId: header.id,
        payableId: l.payableId,
        poNumber: l.poNumber,
        invoiceNumber: invoiceByPayable.get(l.payableId) ?? l.invoiceNumber,
        outstanding: l.outstanding,
        inSupplierRecap: inRecap.has(l.payableId),
      })))
    }

    for (const [payableId, invoiceNumber] of invoiceByPayable) {
      const [po] = await tx
        .select({ id: purchaseOrders.id, poNumber: purchaseOrders.poNumber })
        .from(supplierPayables)
        .innerJoin(purchaseOrders, eq(purchaseOrders.id, supplierPayables.poId))
        .where(eq(supplierPayables.id, payableId))
        .limit(1)
      if (!po) continue
      const updated = await tx
        .update(purchaseOrders)
        .set({ invoiceNumber })
        .where(and(eq(purchaseOrders.id, po.id), sql`coalesce(btrim(${purchaseOrders.invoiceNumber}), '') = ''`))
        .returning({ id: purchaseOrders.id })
      if (updated.length === 0) continue
      await tx.insert(auditLogs).values({
        branchId: input.branchId,
        userId: input.actorUserId,
        action: 'PO_INVOICE_NUMBER_FILLED',
        tableName: 'purchase_orders',
        recordId: String(po.id),
        oldData: JSON.stringify({ invoiceNumber: null }),
        newData: JSON.stringify({ invoiceNumber, poNumber: po.poNumber, source: 'Cocokkan Hutang', reconciliationId: header.id }),
      })
    }

    await tx.insert(auditLogs).values({
      branchId: input.branchId,
      userId: input.actorUserId,
      action: 'SUPPLIER_RECONCILED',
      tableName: 'supplier_reconciliations',
      recordId: String(header.id),
      newData: JSON.stringify({
        supplier: pair.supplierName, branch: pair.branchName, asOfDate: input.asOfDate,
        systemBalance: snapshot.systemBalance, supplierBalance: input.supplierBalance, difference, status,
      }),
    })

    return { id: header.id, status, difference, systemBalance: snapshot.systemBalance }
  })
}

export async function cancelSupplierReconciliation(input: { id: number; reason: string; actorUserId: number; branchScope: 'ALL' | number }) {
  const reason = input.reason.trim()
  if (reason.length < 5) throw new SupplierReconcileError('Alasan wajib diisi (minimal 5 huruf)')
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: supplierReconciliations.id, branchId: supplierReconciliations.branchId, cancelledId: supplierReconciliationCancellations.id })
      .from(supplierReconciliations)
      .leftJoin(supplierReconciliationCancellations, eq(supplierReconciliationCancellations.reconciliationId, supplierReconciliations.id))
      .where(eq(supplierReconciliations.id, input.id))
      .limit(1)
    if (!row) throw new SupplierReconcileError('Catatan cocok tidak ditemukan', 404)
    if (input.branchScope !== 'ALL' && input.branchScope !== row.branchId) {
      throw new SupplierReconcileError('Akses ditolak. Catatan ini milik cabang lain.', 403)
    }
    if (row.cancelledId) throw new SupplierReconcileError('Catatan ini sudah dibatalkan', 409)
    await tx.insert(supplierReconciliationCancellations).values({ reconciliationId: row.id, cancelledBy: input.actorUserId, reason })
    await tx.insert(auditLogs).values({
      branchId: row.branchId,
      userId: input.actorUserId,
      action: 'SUPPLIER_RECONCILE_CANCELLED',
      tableName: 'supplier_reconciliations',
      recordId: String(row.id),
      newData: JSON.stringify({ reason }),
    })
  })
}

export interface ReconcileRecord {
  id: number
  asOfDate: string
  supplierBalance: number
  systemBalance: number
  difference: number
  status: 'MATCHED' | 'DIFFERENT'
  note: string | null
  proofPhotoUrl: string | null
  checklistUsed: boolean
  createdAt: string
  createdByName: string | null
  cancelled: { at: string; byName: string | null; reason: string } | null
  items: { payableId: number; poNumber: string; invoiceNumber: string | null; outstanding: number; inSupplierRecap: boolean }[]
}

/** Riwayat cocok satu supplier × cabang, terbaru dulu. */
export async function listSupplierReconciliations(supplierId: number, branchId: number): Promise<ReconcileRecord[]> {
  const cancelUser = sql<string | null>`(select u.name from petshop.users u where u.id = ${supplierReconciliationCancellations.cancelledBy})`
  const rows = await db
    .select({
      r: supplierReconciliations,
      createdByName: users.name,
      cancelledAt: supplierReconciliationCancellations.cancelledAt,
      cancelReason: supplierReconciliationCancellations.reason,
      cancelledByName: cancelUser,
    })
    .from(supplierReconciliations)
    .leftJoin(users, eq(users.id, supplierReconciliations.createdBy))
    .leftJoin(supplierReconciliationCancellations, eq(supplierReconciliationCancellations.reconciliationId, supplierReconciliations.id))
    .where(and(eq(supplierReconciliations.supplierId, supplierId), eq(supplierReconciliations.branchId, branchId)))
    .orderBy(desc(supplierReconciliations.createdAt), desc(supplierReconciliations.id))
  if (rows.length === 0) return []

  const items = await db
    .select()
    .from(supplierReconciliationItems)
    .where(inArray(supplierReconciliationItems.reconciliationId, rows.map(r => r.r.id)))
  const itemsBy = new Map<number, ReconcileRecord['items']>()
  for (const i of items) {
    const list = itemsBy.get(i.reconciliationId) ?? []
    list.push({ payableId: i.payableId, poNumber: i.poNumber, invoiceNumber: i.invoiceNumber, outstanding: i.outstanding, inSupplierRecap: i.inSupplierRecap })
    itemsBy.set(i.reconciliationId, list)
  }

  return rows.map(({ r, createdByName, cancelledAt, cancelReason, cancelledByName }) => ({
    id: r.id,
    asOfDate: r.asOfDate,
    supplierBalance: r.supplierBalance,
    systemBalance: r.systemBalance,
    difference: r.difference,
    status: r.status as 'MATCHED' | 'DIFFERENT',
    note: r.note,
    proofPhotoUrl: r.proofPhotoUrl,
    checklistUsed: r.checklistUsed,
    createdAt: r.createdAt.toISOString(),
    createdByName,
    cancelled: cancelledAt ? { at: cancelledAt.toISOString(), byName: cancelledByName, reason: cancelReason ?? '' } : null,
    items: itemsBy.get(r.id) ?? [],
  }))
}

export interface LatestReconcile {
  asOfDate: string
  status: 'MATCHED' | 'DIFFERENT'
  difference: number
}

/** Catatan cocok terakhir (yang tidak dibatalkan) per "supplierId:branchId" — untuk tanda di daftar. */
export async function latestReconcileByPair(): Promise<Map<string, LatestReconcile>> {
  const rows = await db
    .select({
      supplierId: supplierReconciliations.supplierId,
      branchId: supplierReconciliations.branchId,
      asOfDate: supplierReconciliations.asOfDate,
      status: supplierReconciliations.status,
      difference: supplierReconciliations.difference,
    })
    .from(supplierReconciliations)
    .leftJoin(supplierReconciliationCancellations, eq(supplierReconciliationCancellations.reconciliationId, supplierReconciliations.id))
    .where(sql`${supplierReconciliationCancellations.id} is null`)
    .orderBy(desc(supplierReconciliations.asOfDate), desc(supplierReconciliations.createdAt), desc(supplierReconciliations.id))
  const map = new Map<string, LatestReconcile>()
  for (const r of rows) {
    const key = `${r.supplierId}:${r.branchId}`
    if (!map.has(key)) map.set(key, { asOfDate: r.asOfDate, status: r.status as 'MATCHED' | 'DIFFERENT', difference: r.difference })
  }
  return map
}
