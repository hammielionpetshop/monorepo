import { serial, integer, timestamp, date, text, boolean, varchar, bigint, index, unique } from 'drizzle-orm/pg-core';
import { petshop } from './_schema';
import { users } from './users';
import { branches } from './branches';
import { suppliers } from './master';
import { supplierPayables } from './purchase_orders';

/**
 * Cocokkan Hutang Supplier (spec docs/work/specs/2026-12-09-cocokkan-hutang-design.md, migrasi 0089):
 * sisa hutang menurut sistem dibandingkan dengan rekap dari supplier per supplier × cabang per tanggal.
 * Hanya catatan — tidak mengubah hutang/pembayaran. Tidak bisa diubah/dihapus (trigger); salah = Batalkan.
 */
export const supplierReconciliations = petshop.table('supplier_reconciliations', {
  id: serial('id').primaryKey(),
  supplierId: integer('supplier_id').references(() => suppliers.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  asOfDate: date('as_of_date').notNull(),
  supplierBalance: bigint('supplier_balance', { mode: 'number' }).notNull(),
  systemBalance: bigint('system_balance', { mode: 'number' }).notNull(),
  /** sistem − supplier; positif = sistem lebih besar. */
  difference: bigint('difference', { mode: 'number' }).notNull(),
  /** MATCHED | DIFFERENT */
  status: varchar('status', { length: 10 }).notNull(),
  note: text('note'),
  proofPhotoUrl: text('proof_photo_url'),
  checklistUsed: boolean('checklist_used').default(false).notNull(),
  createdBy: integer('created_by').references(() => users.id).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('supplier_reconciliations_pair_idx').on(t.supplierId, t.branchId, t.asOfDate),
]);

export const supplierReconciliationItems = petshop.table('supplier_reconciliation_items', {
  id: serial('id').primaryKey(),
  reconciliationId: integer('reconciliation_id').references(() => supplierReconciliations.id).notNull(),
  payableId: integer('payable_id').references(() => supplierPayables.id).notNull(),
  poNumber: varchar('po_number', { length: 100 }).notNull(),
  invoiceNumber: varchar('invoice_number', { length: 100 }),
  outstanding: bigint('outstanding', { mode: 'number' }).notNull(),
  inSupplierRecap: boolean('in_supplier_recap').default(false).notNull(),
}, (t) => [
  unique('supplier_reconciliation_items_unique').on(t.reconciliationId, t.payableId),
]);

export const supplierReconciliationCancellations = petshop.table('supplier_reconciliation_cancellations', {
  id: serial('id').primaryKey(),
  reconciliationId: integer('reconciliation_id').references(() => supplierReconciliations.id).notNull(),
  cancelledAt: timestamp('cancelled_at').defaultNow().notNull(),
  cancelledBy: integer('cancelled_by').references(() => users.id).notNull(),
  reason: text('reason').notNull(),
}, (t) => [
  unique('supplier_reconciliation_cancellations_unique').on(t.reconciliationId),
]);
