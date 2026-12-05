import { serial, integer, timestamp, varchar, text, index, uuid } from 'drizzle-orm/pg-core';
import { returns } from './returns';
import { petshop } from './_schema';
import { customers, paymentMethods } from './master';
import { transactions } from './transactions';
import { branches } from './branches';
import { shifts } from './shifts';
import { users } from './users';

export const customerDebts = petshop.table('customer_debts', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').references(() => customers.id).notNull(),
  transactionId: integer('transaction_id').references(() => transactions.id),
  branchId: integer('branch_id').references(() => branches.id),
  totalAmount: integer('total_amount').notNull(),
  paidAmount: integer('paid_amount').default(0).notNull(),
  remainingAmount: integer('remaining_amount').notNull(),
  dueAt: timestamp('due_at'),
  status: varchar('status', { length: 20 }).default('UNPAID').notNull(), // UNPAID, PARTIAL, PAID
  // Bagian piutang yang diputihkan jadi beban (migrasi 0081). Invarian: remaining = total - paid - writtenOff.
  // Nota yang sisanya diputihkan berstatus 'PAID' (tertutup); bedakan dari lunas lewat kolom ini.
  writtenOffAmount: integer('written_off_amount').default(0).notNull(),
  // Bagian nota yang dibayar dari saldo Deposit Pelanggan (migrasi 0083, Tahap 4b) — bukan uang masuk baru.
  // Invarian lengkap: remaining = total - paid - writtenOff - depositApplied.
  depositAppliedAmount: integer('deposit_applied_amount').default(0).notNull(),
  note: varchar('note', { length: 255 }),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_customer_debts_customer').on(t.customerId),
  index('idx_customer_debts_transaction').on(t.transactionId),
  // Piutang belum lunas per cabang: badge navigasi + laporan piutang. Ini satu-satunya
  // tabel dalam kelompok badge yang bertambah tiap transaksi kredit, jadi yang paling
  // cepat membusuk tanpa indeks.
  index('idx_customer_debts_status_branch').on(t.status, t.branchId),
]);

export const debtPayments = petshop.table('debt_payments', {
  id: serial('id').primaryKey(),
  debtId: integer('debt_id').references(() => customerDebts.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id),
  // Pelunasan tunai menambah isi laci kasir, jadi wajib menempel ke shift agar ikut
  // dihitung saat settlement. Pelunasan non-tunai hanya menempel bila kebetulan ada
  // shift terbuka — tidak mempengaruhi kas fisik.
  shiftId: integer('shift_id').references(() => shifts.id),
  amount: integer('amount').notNull(),
  paymentMethodId: integer('payment_method_id').references(() => paymentMethods.id).notNull(),
  note: varchar('note', { length: 255 }),
  // Foto bukti transfer (opsional, non-tunai) — diunggah dari Back Office.
  proofPhotoUrl: text('proof_photo_url'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  voidedAt: timestamp('voided_at'),
  voidedBy: integer('voided_by').references(() => users.id),
  voidReason: varchar('void_reason', { length: 255 }),
}, (t) => [
  index('idx_debt_payments_debt').on(t.debtId),
  index('idx_debt_payments_shift').on(t.shiftId),
  index('idx_debt_payments_branch_created').on(t.branchId, t.createdAt),
]);

/**
 * Buku pemutihan piutang pelanggan (Tahap 3, spec docs/work/specs/2026-12-04-putihkan-piutang-design.md).
 * WRITE_OFF (amount > 0): Owner/GM memutihkan sisa nota jadi beban; bisa dibatalkan beralasan (voided_*).
 * RETURN (amount < 0): retur barang memotong bagian yang sudah diputihkan; ikut batal bila returnya dibatalkan.
 * Laba Rugi membaca baris ini menurut tanggal kejadian (dibuat = beban, dibatalkan = pengurang di bulan batal).
 */
export const customerDebtWriteOffs = petshop.table('customer_debt_write_offs', {
  id: serial('id').primaryKey(),
  debtId: integer('debt_id').references(() => customerDebts.id).notNull(),
  customerId: integer('customer_id').references(() => customers.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id),
  kind: varchar('kind', { length: 12 }).notNull(), // WRITE_OFF, RETURN
  amount: integer('amount').notNull(),
  reason: text('reason').notNull(),
  returnId: uuid('return_id').references(() => returns.id),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  voidedAt: timestamp('voided_at'),
  voidedBy: integer('voided_by').references(() => users.id),
  voidReason: text('void_reason'),
}, (t) => [
  index('idx_customer_debt_write_offs_debt').on(t.debtId),
  index('idx_customer_debt_write_offs_customer_branch').on(t.customerId, t.branchId),
  index('idx_customer_debt_write_offs_return').on(t.returnId),
]);

/**
 * Deposit Pelanggan (Tahap 4a, spec docs/work/specs/2026-12-05-deposit-pelanggan-design.md). Saldo titipan
 * per pelanggan per cabang = SUM(amount) baris yang tidak dibatalkan. TOPUP (amount > 0) = uang nyata masuk
 * (lebih bayar / isi deposit): ikut laci shift (tunai), verifikasi non-tunai, dan Finance. Nama tabel bukan
 * "deposit" saja karena kata itu dipakai setoran kasir. Tidak boleh dihapus; batal lewat voided_* beralasan.
 */
export const customerDepositEntries = petshop.table('customer_deposit_entries', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').references(() => customers.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  // TOPUP (+, uang masuk) · USE (−, dipakai nota piutang) · RESTORE (+, kembali dari retur/void/edit nota)
  // · REFUND (−, uang dikembalikan ke pelanggan, Tahap 4c — tunai keluar laci / non-tunai keluar rekening)
  kind: varchar('kind', { length: 12 }).notNull(),
  amount: integer('amount').notNull(),
  paymentMethodId: integer('payment_method_id').references(() => paymentMethods.id),
  debtId: integer('debt_id').references(() => customerDebts.id),
  returnId: uuid('return_id').references(() => returns.id),
  shiftId: integer('shift_id').references(() => shifts.id),
  proofPhotoUrl: text('proof_photo_url'),
  note: varchar('note', { length: 255 }),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  voidedAt: timestamp('voided_at'),
  voidedBy: integer('voided_by').references(() => users.id),
  voidReason: text('void_reason'),
}, (t) => [
  index('idx_customer_deposit_entries_customer_branch').on(t.customerId, t.branchId),
  index('idx_customer_deposit_entries_shift').on(t.shiftId),
  index('idx_customer_deposit_entries_branch_created').on(t.branchId, t.createdAt),
  index('idx_customer_deposit_entries_debt').on(t.debtId),
  index('idx_customer_deposit_entries_return').on(t.returnId),
]);
