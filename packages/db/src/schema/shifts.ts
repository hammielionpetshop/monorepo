import { serial, integer, timestamp, varchar, text, jsonb, boolean, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { petshop } from './_schema';
import { branches } from './branches';
import { users } from './users';
import { moneyPlaces } from './money_places';
import { expenseCategories } from './master';

export const shifts = petshop.table('shifts', {
  id: serial('id').primaryKey(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  /**
   * Laci kasir shift ini (money_places DRAWER cabang yang sama). Boleh tidak diisi saat insert: trigger
   * `shifts_drawer_guard` (migrasi 0079) mengisi laci slot 1 cabangnya. `.default` hanya agar opsional di TS.
   */
  moneyPlaceId: integer('money_place_id').references(() => moneyPlaces.id).notNull().default(sql`NULL`),
  openedById: integer('opened_by_id').references(() => users.id).notNull(),
  shiftNumber: integer('shift_number').notNull(),
  assignedCashiers: jsonb('assigned_cashiers').notNull(), // number[] — user IDs
  openingCash: integer('opening_cash').notNull(),
  targetEndTime: timestamp('target_end_time'),
  status: varchar('status', { length: 20 }).default('OPEN').notNull(), // OPEN | CLOSED | FORCE_CLOSED
  origin: varchar('origin', { length: 20 }).default('POS').notNull(), // POS | BACKOFFICE
  openedAt: timestamp('opened_at').defaultNow().notNull(),
  // Settlement:
  closedById: integer('closed_by_id').references(() => users.id),
  closedAt: timestamp('closed_at'),
  totalClosingCashReal: integer('total_closing_cash_real'),
  totalClosingCashExpected: integer('total_closing_cash_expected'),
  totalVariance: integer('total_variance'),
  settlementNotes: text('settlement_notes'),
  // Force close:
  forceClosedById: integer('force_closed_by_id').references(() => users.id),
  forceClosedAt: timestamp('force_closed_at'),
  // Verifikasi setoran oleh finance (uang yang benar-benar diterima):
  depositReceivedCash: integer('deposit_received_cash'),
  depositVariance: integer('deposit_variance'),
  depositVerifiedById: integer('deposit_verified_by_id').references(() => users.id),
  depositVerifiedAt: timestamp('deposit_verified_at'),
  depositNotes: text('deposit_notes'),
  /** Kas sistem saat settle; diisi saat Pengeluaran Susulan pertama disetujui (migrasi 0078). */
  settledCashExpected: integer('settled_cash_expected'),
}, (t) => [
  index('idx_shifts_branch_status').on(t.branchId, t.status),
  uniqueIndex('uq_shifts_open_per_drawer').on(t.moneyPlaceId).where(sql`${t.status} = 'OPEN'`),
  index('idx_shifts_money_place').on(t.moneyPlaceId, t.openedAt),
]);

export const shiftCashierBreakdown = petshop.table('shift_cashier_breakdown', {
  id: serial('id').primaryKey(),
  shiftId: integer('shift_id').references(() => shifts.id).notNull(),
  cashierId: integer('cashier_id').references(() => users.id).notNull(),
  totalSalesCash: integer('total_sales_cash').default(0).notNull(),
  totalSalesQris: integer('total_sales_qris').default(0).notNull(),
  totalSalesDebit: integer('total_sales_debit').default(0).notNull(),
  totalSalesCredit: integer('total_sales_credit').default(0).notNull(),
  totalSalesDebt: integer('total_sales_debt').default(0).notNull(),
  totalSales: integer('total_sales').default(0).notNull(),
  totalTransactions: integer('total_transactions').default(0).notNull(),
  totalExpenses: integer('total_expenses').default(0).notNull(),
  modalShare: integer('modal_share'),
  expectedCash: integer('expected_cash'),
  realCash: integer('real_cash'),
  variance: integer('variance'),
  isVarianceFlagged: boolean('is_variance_flagged').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => {
  return {
    shiftCashierIdx: uniqueIndex('shift_cashier_idx').on(table.shiftId, table.cashierId),
  };
});

export const shiftExpenses = petshop.table('shift_expenses', {
  id: serial('id').primaryKey(),
  shiftId: integer('shift_id').references(() => shifts.id).notNull(),
  cashierId: integer('cashier_id').references(() => users.id).notNull(),
  categoryId: integer('category_id').references(() => expenseCategories.id), // nullable
  categoryCustom: varchar('category_custom', { length: 100 }),
  amount: integer('amount').notNull(),
  note: text('note').notNull(),
  proofImage: text('proof_image'),
  /** Terisi bila baris ini hasil Pengeluaran Susulan yang disetujui (migrasi 0078). */
  lateExpenseId: integer('late_expense_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_shift_expenses_shift').on(t.shiftId),
]);

/**
 * Pengeluaran Susulan (multi laci Tahap 0, spec 2026-12-04-multi-laci-design.md): pengeluaran yang lupa
 * dicatat untuk shift yang sudah tutup. Disetujui OWNER/GM → baris `shift_expenses` + kas sistem shift
 * dikurangi. Tidak pernah dihapus (trigger migrasi 0078); salah = batal beralasan.
 */
export const shiftLateExpenses = petshop.table('shift_late_expenses', {
  id: serial('id').primaryKey(),
  shiftId: integer('shift_id').references(() => shifts.id).notNull(),
  cashierId: integer('cashier_id').references(() => users.id).notNull(),
  categoryId: integer('category_id').references(() => expenseCategories.id),
  categoryCustom: varchar('category_custom', { length: 100 }),
  amount: integer('amount').notNull(),
  note: text('note').notNull(),
  proofImage: text('proof_image'),
  /** PENDING | APPROVED | REJECTED | CANCELLED */
  status: varchar('status', { length: 12 }).default('PENDING').notNull(),
  requestedBy: integer('requested_by').references(() => users.id).notNull(),
  requestedAt: timestamp('requested_at').defaultNow().notNull(),
  decidedBy: integer('decided_by').references(() => users.id),
  decidedAt: timestamp('decided_at'),
  decisionReason: text('decision_reason'),
  shiftExpenseId: integer('shift_expense_id').references(() => shiftExpenses.id),
  cancelledBy: integer('cancelled_by').references(() => users.id),
  cancelledAt: timestamp('cancelled_at'),
  cancelReason: text('cancel_reason'),
}, (t) => [
  index('idx_shift_late_expenses_shift').on(t.shiftId),
]);

export const shiftCashierSessions = petshop.table('shift_cashier_sessions', {
  id: serial('id').primaryKey(),
  shiftId: integer('shift_id').references(() => shifts.id).notNull(),
  cashierId: integer('cashier_id').references(() => users.id).notNull(),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
  stoppedAt: timestamp('stopped_at'),
  status: varchar('status', { length: 20 }).default('ACTIVE').notNull(), // ACTIVE | STOPPED
});
