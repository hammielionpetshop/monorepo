import { db, customerDebts, customerDepositEntries, debtPayments, eq, and, asc, inArray, notInArray, sql } from '../db'
import type { Tx } from '../stock-adjustment'
import { alokasiPembayaranHutang } from '../debt-payment-alloc'
import { findOpenShiftId, resolveShiftId } from './shift-resolver'

/**
 * Deposit Pelanggan Tahap 4a (spec docs/work/specs/2026-12-05-deposit-pelanggan-design.md).
 *
 * Saldo titipan per pelanggan PER CABANG = SUM(amount) baris `customer_deposit_entries` yang tidak dibatalkan.
 * Keputusan owner 5 Des: deposit dan piutang tidak hidup bersamaan di satu cabang — uang yang masuk lewat
 * "Isi Deposit" atau lebih bayar melunasi nota terbuka cabang itu dulu (tertua lebih dulu), baru sisanya
 * jadi saldo. Uang yang masuk deposit adalah uang nyata (baris TOPUP bermetode bayar + shift) sehingga ikut
 * laci kasir, verifikasi non-tunai, dan Finance.
 */

export const DEPOSIT_VOID_ROLES = ['OWNER', 'GM']

export class CustomerDepositError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_AMOUNT'
      | 'INVALID_METHOD'
      | 'ENTRY_NOT_FOUND'
      | 'ALREADY_VOIDED'
      | 'BALANCE_USED',
    message: string,
  ) {
    super(message)
    this.name = 'CustomerDepositError'
  }
}

type Executor = typeof db | Tx

/**
 * Shift penerima uang deposit, sama dengan pelunasan piutang: tunai wajib menempel ke shift (buka shift
 * BACKOFFICE bila cabang belum menjalankan shift); non-tunai hanya bila ada shift terbuka. Dipanggil SEBELUM
 * transaksi DB dibuka karena resolveShiftId membuka transaksinya sendiri.
 */
export async function resolveDepositShiftId(methodType: string, branchId: number, userId: number) {
  return methodType === 'CASH' ? await resolveShiftId(branchId, userId) : await findOpenShiftId(db, branchId)
}

/** Kunci saldo satu pelanggan di satu cabang — penjaga tunggal isi, pakai, dan batal deposit. */
export async function lockCustomerDeposit(tx: Tx, customerId: number, branchId: number) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('customer_deposit:' || ${customerId} || ':' || ${branchId}))`)
}

export async function customerDepositBalance(executor: Executor, customerId: number, branchId: number): Promise<number> {
  const [row] = await executor
    .select({ balance: sql<number>`CAST(COALESCE(SUM(${customerDepositEntries.amount}), 0) AS INTEGER)` })
    .from(customerDepositEntries)
    .where(and(
      eq(customerDepositEntries.customerId, customerId),
      eq(customerDepositEntries.branchId, branchId),
      sql`${customerDepositEntries.voidedAt} IS NULL`,
    ))
  return Number(row?.balance ?? 0)
}

/** Saldo deposit (> 0 saja) per pelanggan per cabang — untuk daftar Laporan Piutang. */
export async function listCustomerDepositBalances(
  executor: Executor,
  filter: { branchId?: number | null; customerIds?: number[] } = {},
): Promise<Array<{ customerId: number; branchId: number; balance: number }>> {
  if (filter.customerIds && filter.customerIds.length === 0) return []
  const rows = await executor
    .select({
      customerId: customerDepositEntries.customerId,
      branchId: customerDepositEntries.branchId,
      balance: sql<number>`CAST(SUM(${customerDepositEntries.amount}) AS INTEGER)`,
    })
    .from(customerDepositEntries)
    .where(and(
      sql`${customerDepositEntries.voidedAt} IS NULL`,
      filter.branchId != null ? eq(customerDepositEntries.branchId, filter.branchId) : undefined,
      filter.customerIds ? inArray(customerDepositEntries.customerId, filter.customerIds) : undefined,
    ))
    .groupBy(customerDepositEntries.customerId, customerDepositEntries.branchId)
    .having(sql`SUM(${customerDepositEntries.amount}) <> 0`)
  return rows.map((r) => ({ customerId: Number(r.customerId), branchId: Number(r.branchId), balance: Number(r.balance) }))
}

export type TopUpInput = {
  customerId: number
  branchId: number
  amount: number
  paymentMethodId: number
  /** Tipe metode bayar (CASH, BANK_TRANSFER, …). DEBT ditolak. */
  methodType: string
  /** Shift penerima uang (tunai wajib; non-tunai bila ada shift terbuka). */
  shiftId: number | null
  note?: string | null
  proofPhotoUrl?: string | null
  userId: number
}

export type TopUpResult = {
  /** Nota terbuka cabang itu yang ikut dilunasi lebih dulu. */
  paidDebts: Array<{ debtId: number; amount: number; status: 'PARTIAL' | 'PAID'; paymentId: number }>
  paidToDebts: number
  deposited: number
  entryId: number | null
  balance: number
}

/**
 * Terima uang untuk deposit. Dipanggil di dalam transaksi DB (tombol "Isi Deposit" atau kelebihan bayar
 * di layar Pelunasan Piutang). Urutan: nota terbuka pelanggan di cabang ini dari yang tertua, lalu sisanya
 * jadi saldo deposit (baris TOPUP).
 */
export async function topUpCustomerDepositInTx(tx: Tx, input: TopUpInput): Promise<TopUpResult> {
  const amount = Math.round(input.amount)
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new CustomerDepositError('INVALID_AMOUNT', 'Nominal harus lebih dari 0')
  }
  if (input.methodType === 'DEBT') {
    throw new CustomerDepositError('INVALID_METHOD', 'Deposit tidak bisa diisi dengan metode Hutang')
  }
  if (input.methodType === 'CASH' && input.shiftId == null) {
    // Penjaga: uang tunai harus menempel ke laci (pemanggil wajib resolveShiftId).
    throw new CustomerDepositError('INVALID_METHOD', 'Uang tunai harus tercatat di shift kasir')
  }

  await lockCustomerDeposit(tx, input.customerId, input.branchId)

  const open = await tx
    .select({
      id: customerDebts.id,
      createdAt: customerDebts.createdAt,
      totalAmount: customerDebts.totalAmount,
      paidAmount: customerDebts.paidAmount,
      remainingAmount: customerDebts.remainingAmount,
      status: customerDebts.status,
    })
    .from(customerDebts)
    .where(and(
      eq(customerDebts.customerId, input.customerId),
      eq(customerDebts.branchId, input.branchId),
      notInArray(customerDebts.status, ['PAID', 'VOIDED']),
    ))
    .orderBy(asc(customerDebts.createdAt), asc(customerDebts.id))
    .for('update')

  const note = input.note?.trim() || null
  const proofPhotoUrl = input.methodType === 'CASH' ? null : input.proofPhotoUrl ?? null
  const { alokasi, sisaTakTeralokasi } = alokasiPembayaranHutang(open, amount)

  const paidDebts: TopUpResult['paidDebts'] = []
  for (const a of alokasi) {
    const [payment] = await tx
      .insert(debtPayments)
      .values({
        debtId: a.debtId,
        branchId: input.branchId,
        shiftId: input.shiftId,
        amount: a.bayar,
        paymentMethodId: input.paymentMethodId,
        note: note ?? 'Dari isi deposit',
        proofPhotoUrl,
        createdBy: input.userId,
      })
      .returning({ id: debtPayments.id })
    await tx
      .update(customerDebts)
      .set({ paidAmount: a.paidAmountBaru, remainingAmount: a.remainingAmountBaru, status: a.statusBaru })
      .where(eq(customerDebts.id, a.debtId))
    paidDebts.push({ debtId: a.debtId, amount: a.bayar, status: a.statusBaru, paymentId: payment.id })
  }

  let entryId: number | null = null
  if (sisaTakTeralokasi > 0) {
    const [entry] = await tx
      .insert(customerDepositEntries)
      .values({
        customerId: input.customerId,
        branchId: input.branchId,
        kind: 'TOPUP',
        amount: sisaTakTeralokasi,
        paymentMethodId: input.paymentMethodId,
        shiftId: input.shiftId,
        proofPhotoUrl,
        note,
        createdBy: input.userId,
      })
      .returning({ id: customerDepositEntries.id })
    entryId = entry.id
  }

  return {
    paidDebts,
    paidToDebts: amount - sisaTakTeralokasi,
    deposited: sisaTakTeralokasi,
    entryId,
    balance: await customerDepositBalance(tx, input.customerId, input.branchId),
  }
}

/**
 * Batalkan satu Isi Deposit (Owner/GM, beralasan) — misalnya salah input. Hanya bila saldonya belum terpakai:
 * saldo cabang itu harus masih ≥ nominal baris. Uangnya otomatis keluar dari hitungan laci/verifikasi.
 */
export async function voidCustomerDepositTopUpInTx(
  tx: Tx,
  input: { customerId: number; entryId: number; reason: string; userId: number },
) {
  const reason = input.reason.trim()
  const [entry] = await tx
    .select()
    .from(customerDepositEntries)
    .where(eq(customerDepositEntries.id, input.entryId))
    .limit(1)
  if (!entry || entry.customerId !== input.customerId || entry.kind !== 'TOPUP') {
    throw new CustomerDepositError('ENTRY_NOT_FOUND', 'Catatan isi deposit tidak ditemukan')
  }
  await lockCustomerDeposit(tx, entry.customerId, entry.branchId)
  const [fresh] = await tx
    .select({ voidedAt: customerDepositEntries.voidedAt })
    .from(customerDepositEntries)
    .where(eq(customerDepositEntries.id, entry.id))
    .for('update')
  if (fresh?.voidedAt) throw new CustomerDepositError('ALREADY_VOIDED', 'Isi deposit ini sudah dibatalkan')

  const balance = await customerDepositBalance(tx, entry.customerId, entry.branchId)
  if (balance < entry.amount) {
    throw new CustomerDepositError('BALANCE_USED', 'Saldo deposit ini sudah terpakai, tidak bisa dibatalkan')
  }

  await tx
    .update(customerDepositEntries)
    .set({ voidedAt: new Date(), voidedBy: input.userId, voidReason: reason })
    .where(eq(customerDepositEntries.id, entry.id))

  return { entryId: entry.id, amount: entry.amount, balance: balance - entry.amount }
}
