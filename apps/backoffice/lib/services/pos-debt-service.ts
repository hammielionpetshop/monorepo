import {
  db,
  customers,
  customerDebts,
  debtPayments,
  paymentMethods,
  transactions,
  branches,
  users,
  eq,
  and,
  or,
  ilike,
  notInArray,
  asc,
  desc,
  sql,
  inArray,
} from '@/lib/db'
import type { DriverMoneyAnswerInput } from './driver-money-rules'
import { recordDriverMoneyAnswer, requireDriverMoneyAnswer } from './driver-money-marks'
import { alokasiPembayaranHutang } from '@/lib/debt-payment-alloc'
import { findCashierOpenShift } from '@/lib/services/pos-drawer-shift'
import { customerDepositBalance, listCustomerDepositBalances } from '@/lib/services/customer-deposit-service'

const STATUS_TIDAK_AKTIF = ['PAID', 'VOIDED']

// Kasir hanya mengurus piutang cabangnya sendiri. Piutang tanpa cabang (data lama) sengaja
// tidak ikut — dilunasi dari backoffice saja — karena tak jelas cabang mana yang berhak menagih.
const piutangAktif = (branchId: number, customerId?: number) =>
  and(
    eq(customerDebts.branchId, branchId),
    notInArray(customerDebts.status, STATUS_TIDAK_AKTIF),
    sql`${customerDebts.remainingAmount} > 0`,
    customerId !== undefined ? eq(customerDebts.customerId, customerId) : undefined,
  )

export interface PosDebtor {
  customerId: number
  name: string
  phone: string | null
  outstanding: number
  debtCount: number
  /** null = pelanggan tanpa piutang (muncul karena punya deposit atau hasil pencarian). */
  oldestAt: string | null
  /** Saldo Deposit Pelanggan di cabang ini (Tahap 4b). */
  deposit: number
}

export async function listDebtors(branchId: number, q: string, limit = 50): Promise<PosDebtor[]> {
  const cari = q.trim()
  const outstanding = sql<number>`SUM(${customerDebts.remainingAmount})::int`

  const rows = await db
    .select({
      customerId: customers.id,
      name: customers.name,
      phone: customers.phone,
      outstanding,
      debtCount: sql<number>`COUNT(*)::int`,
      oldestAt: sql<Date>`MIN(${customerDebts.createdAt})`.mapWith(customerDebts.createdAt),
    })
    .from(customerDebts)
    .innerJoin(customers, eq(customerDebts.customerId, customers.id))
    .where(
      and(
        piutangAktif(branchId),
        cari ? or(ilike(customers.name, `%${cari}%`), ilike(customers.phone, `%${cari}%`)) : undefined,
      ),
    )
    .groupBy(customers.id, customers.name, customers.phone)
    .orderBy(desc(outstanding))
    .limit(limit)

  const debtors: PosDebtor[] = rows.map((r) => ({
    customerId: r.customerId,
    name: r.name,
    phone: r.phone ?? null,
    outstanding: Number(r.outstanding),
    debtCount: Number(r.debtCount),
    oldestAt: new Date(r.oldestAt).toISOString(),
    deposit: 0,
  }))

  // Deposit Pelanggan 4b: pemegang saldo deposit cabang ini ikut tampil, dan pencarian juga menemukan
  // pelanggan tanpa piutang supaya kasir bisa Isi Deposit untuk siapa saja.
  const deposits = await listCustomerDepositBalances(db, { branchId })
  const depositById = new Map(deposits.filter((d) => d.balance > 0).map((d) => [d.customerId, d.balance]))
  for (const d of debtors) d.deposit = depositById.get(d.customerId) ?? 0

  const known = new Set(debtors.map((d) => d.customerId))
  const extraIds = [...depositById.keys()].filter((id) => !known.has(id))
  const nameFilter = cari ? or(ilike(customers.name, `%${cari}%`), ilike(customers.phone, `%${cari}%`)) : undefined
  const extra = extraIds.length > 0 || cari.length >= 2
    ? await db
        .select({ id: customers.id, name: customers.name, phone: customers.phone })
        .from(customers)
        .where(and(
          eq(customers.isInternalBranch, false),
          // Pencarian ≥ 2 huruf: semua pelanggan yang cocok. Tanpa itu: hanya pemegang deposit.
          cari.length >= 2 ? nameFilter : and(inArray(customers.id, extraIds), nameFilter),
        ))
        .orderBy(asc(customers.name))
        .limit(limit)
    : []
  for (const c of extra) {
    if (known.has(c.id)) continue
    const deposit = depositById.get(c.id) ?? 0
    debtors.push({ customerId: c.id, name: c.name, phone: c.phone ?? null, outstanding: 0, debtCount: 0, oldestAt: null, deposit })
    known.add(c.id)
  }
  return debtors.slice(0, limit)
}

export interface PosDebtRow {
  id: number
  createdAt: string
  dueAt: string | null
  trxNumber: string | null
  branchName: string | null
  totalAmount: number
  paidAmount: number
  /** Bagian nota yang dibayar dari deposit (Tahap 4b). */
  depositAppliedAmount: number
  remainingAmount: number
  status: string
  note: string | null
}

export interface PosDebtPaymentRow {
  id: number
  createdAt: string
  amount: number
  paymentMethodName: string
  branchName: string | null
  receivedByName: string | null
  trxNumber: string | null
  note: string | null
  voided: boolean
}

export interface PosCustomerDebtDetail {
  customer: { id: number; name: string; phone: string | null }
  outstanding: number
  /** Saldo Deposit Pelanggan di cabang ini. */
  depositBalance: number
  debts: PosDebtRow[]
  recentPayments: PosDebtPaymentRow[]
}

export async function getCustomerDebtDetail(
  branchId: number,
  customerId: number,
): Promise<PosCustomerDebtDetail | null> {
  const [customer] = await db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1)
  if (!customer) return null

  const [debtRows, paymentRows] = await Promise.all([
    db
      .select({
        id: customerDebts.id,
        createdAt: customerDebts.createdAt,
        dueAt: customerDebts.dueAt,
        trxNumber: transactions.trxNumber,
        branchName: branches.name,
        totalAmount: customerDebts.totalAmount,
        paidAmount: customerDebts.paidAmount,
        depositAppliedAmount: customerDebts.depositAppliedAmount,
        remainingAmount: customerDebts.remainingAmount,
        status: customerDebts.status,
        note: customerDebts.note,
      })
      .from(customerDebts)
      .leftJoin(transactions, eq(customerDebts.transactionId, transactions.id))
      .leftJoin(branches, eq(customerDebts.branchId, branches.id))
      .where(piutangAktif(branchId, customerId))
      .orderBy(asc(customerDebts.createdAt), asc(customerDebts.id)),
    db
      .select({
        id: debtPayments.id,
        createdAt: debtPayments.createdAt,
        amount: debtPayments.amount,
        paymentMethodName: paymentMethods.name,
        branchName: branches.name,
        receivedByName: users.name,
        trxNumber: transactions.trxNumber,
        note: debtPayments.note,
        voidedAt: debtPayments.voidedAt,
      })
      .from(debtPayments)
      .innerJoin(customerDebts, eq(debtPayments.debtId, customerDebts.id))
      .innerJoin(paymentMethods, eq(debtPayments.paymentMethodId, paymentMethods.id))
      .leftJoin(branches, eq(debtPayments.branchId, branches.id))
      .leftJoin(users, eq(debtPayments.createdBy, users.id))
      .leftJoin(transactions, eq(customerDebts.transactionId, transactions.id))
      .where(and(eq(customerDebts.customerId, customerId), eq(customerDebts.branchId, branchId)))
      .orderBy(desc(debtPayments.createdAt), desc(debtPayments.id))
      .limit(15),
  ])

  const debts: PosDebtRow[] = debtRows.map((d) => ({
    id: d.id,
    createdAt: d.createdAt.toISOString(),
    dueAt: d.dueAt ? d.dueAt.toISOString() : null,
    trxNumber: d.trxNumber ?? null,
    branchName: d.branchName ?? null,
    totalAmount: d.totalAmount,
    paidAmount: d.paidAmount,
    depositAppliedAmount: d.depositAppliedAmount,
    remainingAmount: d.remainingAmount,
    status: d.status,
    note: d.note ?? null,
  }))

  return {
    customer: { id: customer.id, name: customer.name, phone: customer.phone ?? null },
    outstanding: debts.reduce((n, d) => n + d.remainingAmount, 0),
    depositBalance: await customerDepositBalance(db, customerId, branchId),
    debts,
    recentPayments: paymentRows.map((p) => ({
      id: p.id,
      createdAt: p.createdAt.toISOString(),
      amount: p.amount,
      paymentMethodName: p.paymentMethodName,
      branchName: p.branchName ?? null,
      receivedByName: p.receivedByName ?? null,
      trxNumber: p.trxNumber ?? null,
      note: p.note ?? null,
      voided: p.voidedAt !== null,
    })),
  }
}

export interface PayAtPosInput {
  customerId: number
  amount: number
  paymentMethodId: number
  note: string | null
  branchId: number
  shiftId: number
  userId: number
  /**
   * Bila diisi, pelunasan HANYA untuk piutang nota ini (dipakai "Bayar & Ambil" grooming) —
   * tanpa ini uangnya dialokasikan ke piutang tertua pelanggan, yang bisa jadi nota lain.
   */
  transactionId?: number
  /** Jawaban "uangnya dari siapa" bila driver mencatat menerima uang nota ini. */
  driverMoney?: DriverMoneyAnswerInput
}

export interface PayAtPosResult {
  totalPaid: number
  settledCount: number
  touchedCount: number
  remainingOutstanding: number
  paymentIds: number[]
}

/**
 * Pelunasan dari kasir dialokasikan FIFO seperti pay-bulk backoffice, tapi hanya ke piutang
 * cabang kasir itu sendiri, dan menempel ke shift yang sedang berjalan supaya uang tunainya
 * ikut settlement.
 */
export async function payCustomerDebtsAtPos(input: PayAtPosInput): Promise<PayAtPosResult> {
  return db.transaction(async (trx) => {
    const locked = await trx
      .select({
        id: customerDebts.id,
        transactionId: customerDebts.transactionId,
        createdAt: customerDebts.createdAt,
        totalAmount: customerDebts.totalAmount,
        paidAmount: customerDebts.paidAmount,
        remainingAmount: customerDebts.remainingAmount,
        status: customerDebts.status,
      })
      .from(customerDebts)
      .where(and(
        piutangAktif(input.branchId, input.customerId),
        input.transactionId !== undefined ? eq(customerDebts.transactionId, input.transactionId) : undefined,
      ))
      .orderBy(asc(customerDebts.createdAt), asc(customerDebts.id))
      .for('update')

    const outstanding = locked.reduce((n, d) => n + d.remainingAmount, 0)
    if (locked.length === 0) throw new Error('NO_ACTIVE_DEBT')
    if (input.amount > outstanding) throw new Error('AMOUNT_EXCEEDS_REMAINING')

    const { alokasi } = alokasiPembayaranHutang(locked, input.amount)
    if (alokasi.length === 0) throw new Error('NO_ACTIVE_DEBT')
    const transactionOf = new Map(locked.map((d) => [d.id, d.transactionId]))
    const hits = await requireDriverMoneyAnswer(
      trx, input.customerId, alokasi.map((a) => ({ debtId: a.debtId, transactionId: transactionOf.get(a.debtId) ?? null, amount: a.bayar })), input.driverMoney,
    )

    const inserted = await trx
      .insert(debtPayments)
      .values(
        alokasi.map((a) => ({
          debtId: a.debtId,
          branchId: input.branchId,
          shiftId: input.shiftId,
          amount: a.bayar,
          paymentMethodId: input.paymentMethodId,
          note: input.note,
          createdBy: input.userId,
        })),
      )
      .returning({ id: debtPayments.id, debtId: debtPayments.debtId, amount: debtPayments.amount })
    await recordDriverMoneyAnswer(trx, hits, inserted, input.driverMoney, input)

    for (const a of alokasi) {
      await trx
        .update(customerDebts)
        .set({ paidAmount: a.paidAmountBaru, remainingAmount: a.remainingAmountBaru, status: a.statusBaru })
        .where(eq(customerDebts.id, a.debtId))
    }

    const totalPaid = alokasi.reduce((n, a) => n + a.bayar, 0)
    return {
      totalPaid,
      settledCount: alokasi.filter((a) => a.statusBaru === 'PAID').length,
      touchedCount: alokasi.length,
      remainingOutstanding: outstanding - totalPaid,
      paymentIds: inserted.map((p) => p.id),
    }
  })
}

export async function getPaymentMethodForDebt(paymentMethodId: number) {
  const [method] = await db
    .select({ id: paymentMethods.id, type: paymentMethods.type })
    .from(paymentMethods)
    .where(eq(paymentMethods.id, paymentMethodId))
    .limit(1)
  return method ?? null
}

export class PosShiftError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
    this.name = 'PosShiftError'
  }
}

/**
 * Uang yang diterima kasir (pelunasan piutang, Isi Deposit) masuk laci, jadi wajib ada shift terbuka di
 * cabang POS ini dan penerimanya kasir aktif di shift itu — sama seperti syarat mencatat transaksi.
 */
export async function requireCashierShiftForPos(branchId: number, userId: number): Promise<number> {
  // Multi laci: uang masuk laci (shift) tempat kasir ini bergabung.
  const { shift, isCashierInShift } = await findCashierOpenShift(db, branchId, userId)
  if (!shift) throw new PosShiftError(409, 'Belum ada shift aktif di cabang ini. Buka shift dulu.')
  if (!isCashierInShift) throw new PosShiftError(403, 'Anda belum bergabung di shift yang sedang berjalan')
  return shift.id
}
