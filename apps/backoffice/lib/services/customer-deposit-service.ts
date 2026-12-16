import { db, customerDebts, customerDepositEntries, debtPayments, eq, and, asc, inArray, notInArray, ne, isNull, isNotNull, sql } from '../db'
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
      | 'BALANCE_USED'
      | 'INSUFFICIENT_BALANCE',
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
 * Batalkan satu Isi Deposit atau satu Pengembalian Deposit (Owner/GM, beralasan) — misalnya salah input.
 * Isi Deposit hanya bila saldonya belum terpakai (saldo cabang itu harus masih ≥ nominal baris).
 * Pengembalian yang dibatalkan menambah saldo lagi, jadi saldo langsung dipakai untuk nota terbuka (aturan 4b).
 * Uangnya otomatis keluar/masuk lagi dari hitungan laci/verifikasi karena pembaca uang mengabaikan baris batal.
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
  if (!entry || entry.customerId !== input.customerId || (entry.kind !== 'TOPUP' && entry.kind !== 'REFUND')) {
    throw new CustomerDepositError('ENTRY_NOT_FOUND', 'Catatan isi/pengembalian deposit tidak ditemukan')
  }
  // Sisa uang driver yang jadi deposit: uangnya di Finance / laci lewat penerimaan UD, jadi batalnya juga lewat sana.
  const [driverReceipt] = (await tx.execute(sql`
    SELECT r.receipt_number FROM petshop.driver_money_receipt_lines l JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
    WHERE l.deposit_entry_id = ${entry.id} AND l.released_at IS NULL AND r.status = 'ACTIVE' LIMIT 1`)) as Record<string, unknown>[]
  if (driverReceipt) {
    throw new CustomerDepositError('INVALID_METHOD', `Deposit ini dari Uang Driver ${String(driverReceipt.receipt_number)}. Batalkan lewat Shift › Setoran › tab Uang Driver (Owner/GM).`)
  }
  await lockCustomerDeposit(tx, entry.customerId, entry.branchId)
  const [fresh] = await tx
    .select({ voidedAt: customerDepositEntries.voidedAt })
    .from(customerDepositEntries)
    .where(eq(customerDepositEntries.id, entry.id))
    .for('update')
  if (fresh?.voidedAt) throw new CustomerDepositError('ALREADY_VOIDED', 'Catatan deposit ini sudah dibatalkan')

  const balance = await customerDepositBalance(tx, entry.customerId, entry.branchId)
  if (entry.kind === 'REFUND') {
    await tx
      .update(customerDepositEntries)
      .set({ voidedAt: new Date(), voidedBy: input.userId, voidReason: reason })
      .where(eq(customerDepositEntries.id, entry.id))
    // Saldo kembali (amount REFUND negatif) → langsung lunasi nota terbuka cabang itu bila ada.
    const used = await applyDepositToOpenDebtsInTx(tx, {
      customerId: entry.customerId,
      branchId: entry.branchId,
      userId: input.userId,
      note: 'Dipakai sesudah pengembalian deposit dibatalkan',
    })
    return { entryId: entry.id, amount: entry.amount, balance: used.balance, appliedToDebts: used.applied }
  }
  if (balance < entry.amount) {
    throw new CustomerDepositError('BALANCE_USED', 'Saldo deposit ini sudah terpakai, tidak bisa dibatalkan')
  }

  await tx
    .update(customerDepositEntries)
    .set({ voidedAt: new Date(), voidedBy: input.userId, voidReason: reason })
    .where(eq(customerDepositEntries.id, entry.id))

  return { entryId: entry.id, amount: entry.amount, balance: balance - entry.amount, appliedToDebts: 0 }
}

// ---------------------------------------------------------------------------------------------------------
// Tahap 4c — pengembalian deposit ke pelanggan (migrasi 0084).
// Keputusan owner 5 Des: hanya Owner/GM, alasan wajib, boleh sebagian (maks. saldo cabang itu), tunai dari laci
// shift berjalan atau non-tunai dari rekening toko, hanya di Back Office. Baris REFUND (amount < 0) = uang nyata
// keluar: semua pembaca uang yang menjumlah TOPUP juga menjumlah REFUND sehingga hasilnya bersih.
// ---------------------------------------------------------------------------------------------------------

export const DEPOSIT_REFUND_ROLES = ['OWNER', 'GM']

export type RefundInput = {
  customerId: number
  branchId: number
  amount: number
  paymentMethodId: number
  /** Tipe metode bayar (CASH, BANK_TRANSFER, …). DEBT ditolak. */
  methodType: string
  /** Shift asal uang (tunai wajib — uang keluar dari laci; non-tunai bila ada shift terbuka). */
  shiftId: number | null
  reason: string
  proofPhotoUrl?: string | null
  userId: number
}

/** Kembalikan sebagian/seluruh saldo deposit pelanggan di satu cabang (baris REFUND). */
export async function refundCustomerDepositInTx(tx: Tx, input: RefundInput) {
  const amount = Math.round(input.amount)
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new CustomerDepositError('INVALID_AMOUNT', 'Nominal harus lebih dari 0')
  }
  if (input.methodType === 'DEBT') {
    throw new CustomerDepositError('INVALID_METHOD', 'Pengembalian deposit tidak bisa memakai metode Hutang')
  }
  if (input.methodType === 'CASH' && input.shiftId == null) {
    throw new CustomerDepositError('INVALID_METHOD', 'Uang tunai harus tercatat di shift kasir')
  }
  const reason = input.reason.trim()
  if (!reason) throw new CustomerDepositError('INVALID_AMOUNT', 'Alasan pengembalian wajib diisi')

  await lockCustomerDeposit(tx, input.customerId, input.branchId)
  const balance = await customerDepositBalance(tx, input.customerId, input.branchId)
  if (amount > balance) {
    throw new CustomerDepositError(
      'INSUFFICIENT_BALANCE',
      `Nominal melebihi saldo deposit (saldo Rp ${balance.toLocaleString('id-ID')})`,
    )
  }

  const [entry] = await tx
    .insert(customerDepositEntries)
    .values({
      customerId: input.customerId,
      branchId: input.branchId,
      kind: 'REFUND',
      amount: -amount,
      paymentMethodId: input.paymentMethodId,
      shiftId: input.shiftId,
      proofPhotoUrl: input.methodType === 'CASH' ? null : input.proofPhotoUrl ?? null,
      note: reason,
      createdBy: input.userId,
    })
    .returning({ id: customerDepositEntries.id })

  return { entryId: entry.id, refunded: amount, balance: balance - amount }
}

// ---------------------------------------------------------------------------------------------------------
// Tahap 4b — saldo deposit dipakai otomatis untuk nota piutang (migrasi 0083).
//
// Pemakaian tidak menyentuh debt_payments (tidak ada uang bergerak; uangnya sudah dihitung saat Isi Deposit):
// baris USE (−) di buku deposit + customer_debts.deposit_applied_amount. Bila nota itu diretur/void/diedit,
// bagian deposit kembali lewat baris RESTORE (+). Sesudah saldo bertambah, saldo langsung dipakai lagi untuk
// nota terbuka lain di cabang itu, supaya deposit dan piutang tidak pernah hidup bersamaan (keputusan owner).
// ---------------------------------------------------------------------------------------------------------

/** Status nota sesudah sebagian/seluruhnya tertutup uang atau deposit. */
export function debtStatusAfterCover(remainingAmount: number, paidAmount: number, depositAppliedAmount: number) {
  if (remainingAmount <= 0) return 'PAID' as const
  return paidAmount > 0 || depositAppliedAmount > 0 ? ('PARTIAL' as const) : ('UNPAID' as const)
}

export type DepositUseResult = {
  /** Total saldo yang terpakai pada panggilan ini. */
  applied: number
  byDebt: Array<{ debtId: number; amount: number }>
  balance: number
}

/**
 * Pakai saldo deposit pelanggan di satu cabang untuk nota piutang terbuka cabang itu, tertua lebih dulu.
 * Aman dipanggil kapan saja (saldo 0 = tidak melakukan apa-apa). Dipanggil sesudah nota piutang lahir
 * (kasir, edit nota, hutang manual) dan sesudah saldo bertambah kembali (RESTORE, batal pemutihan).
 */
export async function applyDepositToOpenDebtsInTx(
  tx: Tx,
  input: { customerId: number; branchId: number; userId: number | null; note?: string | null },
): Promise<DepositUseResult> {
  await lockCustomerDeposit(tx, input.customerId, input.branchId)
  const balance = await customerDepositBalance(tx, input.customerId, input.branchId)
  if (balance <= 0) return { applied: 0, byDebt: [], balance }

  const open = await tx
    .select({
      id: customerDebts.id,
      createdAt: customerDebts.createdAt,
      totalAmount: customerDebts.totalAmount,
      paidAmount: customerDebts.paidAmount,
      remainingAmount: customerDebts.remainingAmount,
      depositAppliedAmount: customerDebts.depositAppliedAmount,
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

  // Pembagiannya sama dengan pelunasan (tertua dulu, tidak melebihi sisa); bedanya yang bertambah
  // deposit_applied_amount, bukan paid_amount.
  const { alokasi } = alokasiPembayaranHutang(open, balance)
  const byDebt: DepositUseResult['byDebt'] = []
  for (const a of alokasi) {
    const debt = open.find((d) => d.id === a.debtId)!
    await tx.insert(customerDepositEntries).values({
      customerId: input.customerId,
      branchId: input.branchId,
      kind: 'USE',
      amount: -a.bayar,
      debtId: a.debtId,
      note: input.note ?? 'Dipakai untuk nota piutang',
      createdBy: input.userId,
    })
    await tx
      .update(customerDebts)
      .set({
        depositAppliedAmount: debt.depositAppliedAmount + a.bayar,
        remainingAmount: a.remainingAmountBaru,
        status: a.statusBaru,
      })
      .where(eq(customerDebts.id, a.debtId))
    byDebt.push({ debtId: a.debtId, amount: a.bayar })
  }
  const applied = byDebt.reduce((n, b) => n + b.amount, 0)
  return { applied, byDebt, balance: balance - applied }
}

/**
 * Kembalikan bagian deposit sebuah nota ke saldo (baris RESTORE). Pemanggil yang mengubah kolom
 * customer_debts (deposit_applied_amount/total/remaining/status) karena tiap jalur (retur, void, edit)
 * punya aturan angkanya sendiri; sesudahnya pemanggil memanggil applyDepositToOpenDebtsInTx.
 */
export async function restoreDepositInTx(
  tx: Tx,
  input: {
    debtId: number
    customerId: number
    branchId: number
    amount: number
    userId: number | null
    note: string
    returnId?: string | null
  },
) {
  const amount = Math.round(input.amount)
  if (amount <= 0) return
  await lockCustomerDeposit(tx, input.customerId, input.branchId)
  await tx.insert(customerDepositEntries).values({
    customerId: input.customerId,
    branchId: input.branchId,
    kind: 'RESTORE',
    amount,
    debtId: input.debtId,
    returnId: input.returnId ?? null,
    note: input.note.slice(0, 255),
    createdBy: input.userId,
  })
}

/**
 * Pembatalan retur: bagian yang dulu kembali ke deposit ditarik lagi dari saldo SEBATAS saldo yang masih ada
 * (baris USE ke nota yang sama). Kekurangannya kembali jadi sisa piutang — saldo mungkin sudah terpakai
 * untuk nota lain sejak retur itu. Mengembalikan jumlah yang berhasil ditarik dari deposit.
 */
export async function reapplyDepositForDebtInTx(
  tx: Tx,
  input: { debtId: number; customerId: number; branchId: number; amount: number; userId: number | null; note: string },
): Promise<number> {
  const wanted = Math.round(input.amount)
  if (wanted <= 0) return 0
  await lockCustomerDeposit(tx, input.customerId, input.branchId)
  const balance = await customerDepositBalance(tx, input.customerId, input.branchId)
  const take = Math.min(wanted, Math.max(0, balance))
  if (take <= 0) return 0
  await tx.insert(customerDepositEntries).values({
    customerId: input.customerId,
    branchId: input.branchId,
    kind: 'USE',
    amount: -take,
    debtId: input.debtId,
    note: input.note.slice(0, 255),
    createdBy: input.userId,
  })
  return take
}

/** Jumlah RESTORE yang tercatat untuk satu retur (aktif) — dipakai saat retur dibatalkan. */
export async function restoredDepositForReturn(tx: Tx, returnId: string): Promise<number> {
  const [row] = await tx
    .select({ total: sql<number>`CAST(COALESCE(SUM(${customerDepositEntries.amount}), 0) AS INTEGER)` })
    .from(customerDepositEntries)
    .where(and(
      eq(customerDepositEntries.returnId, returnId),
      eq(customerDepositEntries.kind, 'RESTORE'),
      isNull(customerDepositEntries.voidedAt),
    ))
  return Number(row?.total ?? 0)
}

/**
 * Kunci saldo deposit pelanggan yang piutangnya lahir dari transaksi ini, SEBELUM baris piutang dikunci —
 * urutan kunci sama dengan Isi Deposit (deposit dulu, lalu nota) supaya void/retur/edit tidak saling
 * menunggu dengan Isi Deposit yang berjalan bersamaan.
 */
export async function lockDepositForTransactionInTx(tx: Tx, transactionId: number) {
  const rows = await tx
    .selectDistinct({ customerId: customerDebts.customerId, branchId: customerDebts.branchId })
    .from(customerDebts)
    .where(and(
      eq(customerDebts.transactionId, transactionId),
      ne(customerDebts.status, 'VOIDED'),
      isNotNull(customerDebts.branchId),
    ))
  for (const r of rows) await lockCustomerDeposit(tx, r.customerId, r.branchId!)
}

/**
 * Bagian deposit satu nota + saldo pelanggan sekarang di cabang nota — untuk struk kasir
 * ("Dibayar dari deposit" + "Sisa deposit"). null = nota ini tidak memakai deposit.
 */
export async function transactionDepositInfo(
  executor: Executor,
  transactionId: number,
): Promise<{ applied: number; balance: number } | null> {
  const [row] = await executor
    .select({
      applied: sql<number>`CAST(COALESCE(SUM(${customerDebts.depositAppliedAmount}), 0) AS INTEGER)`,
      customerId: sql<number | null>`MIN(${customerDebts.customerId})`,
      branchId: sql<number | null>`MIN(${customerDebts.branchId})`,
    })
    .from(customerDebts)
    .where(and(eq(customerDebts.transactionId, transactionId), ne(customerDebts.status, 'VOIDED')))
  const applied = Number(row?.applied ?? 0)
  if (applied <= 0 || row?.customerId == null || row.branchId == null) return null
  return { applied, balance: await customerDepositBalance(executor, Number(row.customerId), Number(row.branchId)) }
}
