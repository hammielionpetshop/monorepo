import {
  db, shifts, shiftExpenses, shiftLateExpenses, shiftCashierBreakdown, expenseCategories, users, branches, auditLogs,
  shiftCashierSessions, eq, and, desc, inArray,
} from '@/lib/db'
import { alias } from 'drizzle-orm/pg-core'
import type { JWTPayload } from '@petshop/shared'
import { checkPayslipLock } from '@/lib/hris-payslip-lock'
import {
  LATE_EXPENSE_DECIDER_ROLES, LATE_EXPENSE_MAX_AMOUNT, applyLateExpense, applyLateExpenseToBreakdown,
  lateExpenseShiftProblem, wibDateOf,
} from './shift-late-expense-rules'

/**
 * Pengeluaran Susulan (multi laci Tahap 0, spec docs/work/specs/2026-12-04-multi-laci-design.md).
 * Ajuan: OWNER/GM/MANAGER/FINANCE (hak `shift.late_expense.request`). Keputusan & pembatalan: OWNER/GM.
 * Angka minus di Laporan Minus Kasir dan HRIS Kurang Kas mengikuti `shifts.total_closing_cash_expected`.
 */
export class LateExpenseError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message)
    this.name = 'LateExpenseError'
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Actor = Pick<JWTPayload, 'userId' | 'role' | 'branchId' | 'branchScope'>

export interface LateExpenseView {
  id: number
  shiftId: number
  shiftNumber: number
  branchId: number
  branchName: string | null
  shiftClosedAt: string | null
  cashierId: number
  cashierName: string | null
  categoryName: string | null
  amount: number
  note: string
  proofImage: string | null
  status: string
  requestedBy: number
  requestedByName: string | null
  requestedAt: string
  decidedByName: string | null
  decidedAt: string | null
  decisionReason: string | null
  cancelledByName: string | null
  cancelledAt: string | null
  cancelReason: string | null
}

const cashier = alias(users, 'cashier')
const requester = alias(users, 'requester')
const decider = alias(users, 'decider')
const canceller = alias(users, 'canceller')

function cleanText(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function inScope(actor: Actor, branchId: number) {
  return actor.branchScope === 'ALL' || actor.branchId === branchId
}

function assertDecider(actor: Actor) {
  if (!LATE_EXPENSE_DECIDER_ROLES.includes(actor.role)) {
    throw new LateExpenseError('Hanya Owner/GM yang boleh memutuskan Pengeluaran Susulan', 403)
  }
}

async function audit(tx: Tx, actor: Actor, branchId: number, action: string, recordId: number, oldData: unknown, newData: unknown) {
  await tx.insert(auditLogs).values({
    branchId,
    userId: actor.userId,
    action,
    tableName: 'shift_late_expenses',
    recordId: String(recordId),
    oldData: oldData == null ? null : JSON.stringify(oldData),
    newData: newData == null ? null : JSON.stringify(newData),
  })
}

export async function listLateExpenses(filter: { shiftId?: number; pendingOnly?: boolean }, actor: Actor): Promise<LateExpenseView[]> {
  const conditions = []
  if (filter.shiftId) conditions.push(eq(shiftLateExpenses.shiftId, filter.shiftId))
  if (filter.pendingOnly) conditions.push(eq(shiftLateExpenses.status, 'PENDING'))
  if (actor.branchScope !== 'ALL') conditions.push(eq(shifts.branchId, actor.branchId))
  const rows = await db
    .select({
      row: shiftLateExpenses,
      shiftNumber: shifts.shiftNumber,
      branchId: shifts.branchId,
      branchName: branches.name,
      closedAt: shifts.closedAt,
      forceClosedAt: shifts.forceClosedAt,
      cashierName: cashier.name,
      categoryName: expenseCategories.name,
      requestedByName: requester.name,
      decidedByName: decider.name,
      cancelledByName: canceller.name,
    })
    .from(shiftLateExpenses)
    .innerJoin(shifts, eq(shiftLateExpenses.shiftId, shifts.id))
    .leftJoin(branches, eq(shifts.branchId, branches.id))
    .leftJoin(cashier, eq(shiftLateExpenses.cashierId, cashier.id))
    .leftJoin(expenseCategories, eq(shiftLateExpenses.categoryId, expenseCategories.id))
    .leftJoin(requester, eq(shiftLateExpenses.requestedBy, requester.id))
    .leftJoin(decider, eq(shiftLateExpenses.decidedBy, decider.id))
    .leftJoin(canceller, eq(shiftLateExpenses.cancelledBy, canceller.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(shiftLateExpenses.requestedAt))
    .limit(200)
  return rows.map((r) => ({
    id: r.row.id,
    shiftId: r.row.shiftId,
    shiftNumber: r.shiftNumber,
    branchId: r.branchId,
    branchName: r.branchName,
    shiftClosedAt: (r.closedAt ?? r.forceClosedAt)?.toISOString() ?? null,
    cashierId: r.row.cashierId,
    cashierName: r.cashierName,
    categoryName: r.categoryName ?? r.row.categoryCustom,
    amount: r.row.amount,
    note: r.row.note,
    proofImage: r.row.proofImage,
    status: r.row.status,
    requestedBy: r.row.requestedBy,
    requestedByName: r.requestedByName,
    requestedAt: r.row.requestedAt.toISOString(),
    decidedByName: r.decidedByName,
    decidedAt: r.row.decidedAt?.toISOString() ?? null,
    decisionReason: r.row.decisionReason,
    cancelledByName: r.cancelledByName,
    cancelledAt: r.row.cancelledAt?.toISOString() ?? null,
    cancelReason: r.row.cancelReason,
  }))
}

/** Batas slip gaji HRIS untuk shift ini (kasir di rincian shift + kasir pelaku). Melempar bila terkunci/gagal. */
async function assertPayslipOpen(shift: { id: number; closedAt: Date | null; forceClosedAt: Date | null; openedAt: Date }, extraCashierId?: number) {
  const breakdown = await db
    .select({ cashierId: shiftCashierBreakdown.cashierId })
    .from(shiftCashierBreakdown)
    .where(eq(shiftCashierBreakdown.shiftId, shift.id))
  const ids = new Set(breakdown.map((b) => b.cashierId))
  if (extraCashierId) ids.add(extraCashierId)
  const closedOn = wibDateOf(shift.closedAt ?? shift.forceClosedAt ?? shift.openedAt)
  const result = await checkPayslipLock({ closedOn, posUserIds: [...ids] })
  if (!result.ok) throw new LateExpenseError(result.error, 503)
  if (result.locked) {
    const who = result.names.length ? ` (${result.names.join(', ')})` : ''
    throw new LateExpenseError(
      `Slip gaji periode shift ini sudah ditutup di HRIS${who}. Gunakan Keberatan Potongan di HRIS.`,
      409,
    )
  }
}

export interface RequestInput {
  cashierId: number
  categoryId: number | null
  categoryCustom: string | null
  amount: number
  note: string
  proofImage: string | null
}

export function parseRequestInput(body: unknown): RequestInput | string {
  const b = (body ?? {}) as Record<string, unknown>
  const cashierId = Number(b.cashierId)
  const amount = Number(b.amount)
  const categoryId = b.categoryId == null || b.categoryId === '' ? null : Number(b.categoryId)
  const categoryCustom = cleanText(b.categoryCustom, 100) || null
  const note = cleanText(b.note)
  const proofImage = cleanText(b.proofImage, 300) || null
  if (!Number.isInteger(cashierId) || cashierId <= 0) return 'Pilih kasir yang mengeluarkan uang'
  if (!Number.isInteger(amount) || amount <= 0 || amount > LATE_EXPENSE_MAX_AMOUNT) return 'Jumlah harus angka bulat lebih dari 0'
  if (categoryId != null && (!Number.isInteger(categoryId) || categoryId <= 0)) return 'Kategori tidak valid'
  if (categoryId == null && !categoryCustom) return 'Pilih kategori atau tulis kategori lain'
  if (note.length < 5) return 'Tulis keterangan kenapa pengeluaran ini baru dicatat (minimal 5 huruf)'
  return { cashierId, categoryId, categoryCustom, amount, note, proofImage }
}

async function loadShift(runner: Pick<typeof db, 'select'>, shiftId: number) {
  const [shift] = await runner.select().from(shifts).where(eq(shifts.id, shiftId)).limit(1)
  if (!shift) throw new LateExpenseError('Shift tidak ditemukan', 404)
  return shift
}

export async function requestLateExpense(actor: Actor, shiftId: number, input: RequestInput) {
  const shift = await loadShift(db, shiftId)
  if (!inScope(actor, shift.branchId)) throw new LateExpenseError('Shift ini di luar cabang Anda', 403)
  const problem = lateExpenseShiftProblem({
    origin: shift.origin,
    status: shift.status,
    totalClosingCashExpected: shift.totalClosingCashExpected == null ? null : Number(shift.totalClosingCashExpected),
  })
  if (problem) throw new LateExpenseError(problem, 409)
  if (input.categoryId != null) {
    const [cat] = await db.select({ id: expenseCategories.id }).from(expenseCategories).where(eq(expenseCategories.id, input.categoryId)).limit(1)
    if (!cat) throw new LateExpenseError('Kategori tidak ditemukan', 404)
  }
  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, input.cashierId)).limit(1)
  if (!person) throw new LateExpenseError('Kasir tidak ditemukan', 404)
  await assertPayslipOpen(shift, input.cashierId)

  return await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(shiftLateExpenses)
      .values({ shiftId, ...input, status: 'PENDING', requestedBy: actor.userId })
      .returning()
    await audit(tx, actor, shift.branchId, 'SHIFT_LATE_EXPENSE_REQUEST', created.id, null, { shiftId, ...input })
    return created
  })
}

async function lockRow(tx: Tx, id: number) {
  const [row] = await tx.select().from(shiftLateExpenses).where(eq(shiftLateExpenses.id, id)).for('update')
  if (!row) throw new LateExpenseError('Pengajuan tidak ditemukan', 404)
  return row
}

async function lockShift(tx: Tx, shiftId: number) {
  const [shift] = await tx.select().from(shifts).where(eq(shifts.id, shiftId)).for('update')
  if (!shift) throw new LateExpenseError('Shift tidak ditemukan', 404)
  return shift
}

/** Ubah kas sistem shift + rincian kasir sebesar `delta` (positif = pengeluaran ditambah). */
async function shiftCash(tx: Tx, shift: typeof shifts.$inferSelect, cashierId: number, delta: number) {
  const next = applyLateExpense({
    origin: shift.origin,
    status: shift.status,
    totalClosingCashReal: shift.totalClosingCashReal == null ? null : Number(shift.totalClosingCashReal),
    totalClosingCashExpected: shift.totalClosingCashExpected == null ? null : Number(shift.totalClosingCashExpected),
    totalVariance: shift.totalVariance == null ? null : Number(shift.totalVariance),
    settledCashExpected: shift.settledCashExpected == null ? null : Number(shift.settledCashExpected),
  }, delta)
  await tx.update(shifts).set(next).where(eq(shifts.id, shift.id))

  const [row] = await tx
    .select()
    .from(shiftCashierBreakdown)
    .where(and(eq(shiftCashierBreakdown.shiftId, shift.id), eq(shiftCashierBreakdown.cashierId, cashierId)))
    .for('update')
  if (row) {
    await tx.update(shiftCashierBreakdown)
      .set(applyLateExpenseToBreakdown({ totalExpenses: Number(row.totalExpenses), expectedCash: row.expectedCash == null ? null : Number(row.expectedCash) }, delta))
      .where(eq(shiftCashierBreakdown.id, row.id))
  } else {
    // Kasir tanpa penjualan di shift itu: baris rincian baru, porsi uang tunainya 0 (tidak mengubah pembagian minus).
    await tx.insert(shiftCashierBreakdown).values({ shiftId: shift.id, cashierId, totalExpenses: delta, expectedCash: -delta, modalShare: 0 })
  }
  return {
    before: { totalClosingCashExpected: shift.totalClosingCashExpected, totalVariance: shift.totalVariance },
    after: { totalClosingCashExpected: next.totalClosingCashExpected, totalVariance: next.totalVariance },
  }
}

export async function decideLateExpense(actor: Actor, id: number, decision: { approve: boolean; reason: string }) {
  assertDecider(actor)
  const reason = cleanText(decision.reason)
  if (!decision.approve && reason.length < 3) throw new LateExpenseError('Tulis alasan penolakan')

  const [peek] = await db.select().from(shiftLateExpenses).where(eq(shiftLateExpenses.id, id)).limit(1)
  if (!peek) throw new LateExpenseError('Pengajuan tidak ditemukan', 404)
  const peekShift = await loadShift(db, peek.shiftId)
  if (!inScope(actor, peekShift.branchId)) throw new LateExpenseError('Shift ini di luar cabang Anda', 403)
  if (decision.approve) await assertPayslipOpen(peekShift, peek.cashierId)

  return await db.transaction(async (tx) => {
    const row = await lockRow(tx, id)
    if (row.status !== 'PENDING') throw new LateExpenseError('Pengajuan ini sudah diputuskan', 409)
    const now = new Date()
    if (!decision.approve) {
      await tx.update(shiftLateExpenses)
        .set({ status: 'REJECTED', decidedBy: actor.userId, decidedAt: now, decisionReason: reason })
        .where(eq(shiftLateExpenses.id, id))
      await audit(tx, actor, peekShift.branchId, 'SHIFT_LATE_EXPENSE_REJECT', id, { status: 'PENDING' }, { status: 'REJECTED', reason })
      return { status: 'REJECTED' as const }
    }
    const shift = await lockShift(tx, row.shiftId)
    const problem = lateExpenseShiftProblem({
      origin: shift.origin,
      status: shift.status,
      totalClosingCashExpected: shift.totalClosingCashExpected == null ? null : Number(shift.totalClosingCashExpected),
    })
    if (problem) throw new LateExpenseError(problem, 409)

    // Tanggal pengeluaran = waktu tutup shift, supaya laporan per tanggal menaruhnya di hari shift itu.
    const [expense] = await tx.insert(shiftExpenses).values({
      shiftId: shift.id,
      cashierId: row.cashierId,
      categoryId: row.categoryId,
      categoryCustom: row.categoryCustom,
      amount: row.amount,
      note: `[Susulan] ${row.note}`,
      proofImage: row.proofImage,
      lateExpenseId: row.id,
      createdAt: shift.closedAt ?? shift.forceClosedAt ?? now,
    }).returning({ id: shiftExpenses.id })
    const cash = await shiftCash(tx, shift, row.cashierId, row.amount)
    await tx.update(shiftLateExpenses)
      .set({ status: 'APPROVED', decidedBy: actor.userId, decidedAt: now, decisionReason: reason || null, shiftExpenseId: expense.id })
      .where(eq(shiftLateExpenses.id, id))
    await audit(tx, actor, shift.branchId, 'SHIFT_LATE_EXPENSE_APPROVE', id,
      { status: 'PENDING', shift: cash.before },
      { status: 'APPROVED', shiftExpenseId: expense.id, amount: row.amount, shift: cash.after })
    return { status: 'APPROVED' as const, ...cash.after }
  })
}

/**
 * Batal beralasan. Masih menunggu: pengaju sendiri atau Owner/GM. Sudah disetujui: hanya Owner/GM, dan
 * kas sistem shift dikembalikan (baris pengeluaran susulannya dihapus; datanya tetap di pengajuan & Audit Log).
 */
export async function cancelLateExpense(actor: Actor, id: number, reasonInput: unknown) {
  const reason = cleanText(reasonInput)
  if (reason.length < 3) throw new LateExpenseError('Tulis alasan pembatalan')
  const [peek] = await db.select().from(shiftLateExpenses).where(eq(shiftLateExpenses.id, id)).limit(1)
  if (!peek) throw new LateExpenseError('Pengajuan tidak ditemukan', 404)
  const peekShift = await loadShift(db, peek.shiftId)
  if (!inScope(actor, peekShift.branchId)) throw new LateExpenseError('Shift ini di luar cabang Anda', 403)
  const isDecider = LATE_EXPENSE_DECIDER_ROLES.includes(actor.role)
  if (peek.status === 'APPROVED') {
    assertDecider(actor)
    await assertPayslipOpen(peekShift, peek.cashierId)
  } else if (peek.status === 'PENDING') {
    if (!isDecider && peek.requestedBy !== actor.userId) throw new LateExpenseError('Hanya pengaju atau Owner/GM yang boleh membatalkan', 403)
  } else {
    throw new LateExpenseError('Pengajuan ini sudah ditolak atau dibatalkan', 409)
  }

  return await db.transaction(async (tx) => {
    const row = await lockRow(tx, id)
    if (row.status !== peek.status) throw new LateExpenseError('Status pengajuan berubah; muat ulang halaman', 409)
    const now = new Date()
    let cash: Awaited<ReturnType<typeof shiftCash>> | null = null
    if (row.status === 'APPROVED' && row.shiftExpenseId) {
      const shift = await lockShift(tx, row.shiftId)
      cash = await shiftCash(tx, shift, row.cashierId, -row.amount)
      await tx.update(shiftLateExpenses)
        .set({ status: 'CANCELLED', shiftExpenseId: null, cancelledBy: actor.userId, cancelledAt: now, cancelReason: reason })
        .where(eq(shiftLateExpenses.id, id))
      await tx.delete(shiftExpenses).where(and(eq(shiftExpenses.id, row.shiftExpenseId), eq(shiftExpenses.lateExpenseId, row.id)))
    } else {
      await tx.update(shiftLateExpenses)
        .set({ status: 'CANCELLED', cancelledBy: actor.userId, cancelledAt: now, cancelReason: reason })
        .where(eq(shiftLateExpenses.id, id))
    }
    await audit(tx, actor, peekShift.branchId, 'SHIFT_LATE_EXPENSE_CANCEL', id,
      { status: row.status, shiftExpenseId: row.shiftExpenseId, shift: cash?.before ?? null },
      { status: 'CANCELLED', reason, shift: cash?.after ?? null })
    return { status: 'CANCELLED' as const }
  })
}

/** Kasir yang bisa dipilih sebagai pelaku: kasir di rincian atau sesi shift itu. */
export async function shiftCashierOptions(shiftId: number) {
  const [fromBreakdown, fromSessions] = await Promise.all([
    db.select({ id: shiftCashierBreakdown.cashierId }).from(shiftCashierBreakdown).where(eq(shiftCashierBreakdown.shiftId, shiftId)),
    db.select({ id: shiftCashierSessions.cashierId }).from(shiftCashierSessions).where(eq(shiftCashierSessions.shiftId, shiftId)),
  ])
  const ids = [...new Set([...fromBreakdown, ...fromSessions].map((r) => r.id))]
  if (ids.length === 0) return []
  return await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids)).orderBy(users.name)
}
