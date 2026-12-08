import { serial, integer, timestamp, date, text, boolean, jsonb, varchar, bigint, uniqueIndex, index, unique } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { petshop } from './_schema';
import { users } from './users';
import { branches } from './branches';
import { products } from './products';
import { suppliers } from './master';

/**
 * Posisi Akhir Bulan (spec docs/work/specs/2026-12-08-posisi-akhir-bulan-design.md): salinan angka yang tidak bisa
 * dihitung ulang untuk tanggal lampau. AUTOMATIC dicatat Back Office tiap tanggal 1 pukul 00.05 WIB, MANUAL oleh
 * Owner/GM dengan alasan. Tidak diubah/dihapus (trigger migrasi 0086).
 */
export const monthEndPositions = petshop.table('month_end_positions', {
  id: serial('id').primaryKey(),
  positionDate: date('position_date').notNull(),
  /** AUTOMATIC | MANUAL */
  kind: varchar('kind', { length: 10 }).notNull(),
  takenAt: timestamp('taken_at').defaultNow().notNull(),
  takenBy: integer('taken_by').references(() => users.id),
  isLate: boolean('is_late').default(false).notNull(),
  reason: text('reason'),
  summary: jsonb('summary').notNull(),
}, (t) => [
  uniqueIndex('month_end_positions_auto_unique').on(t.positionDate).where(sql`${t.kind} = 'AUTOMATIC'`),
  index('month_end_positions_date_idx').on(t.positionDate),
]);

export const monthEndPositionStocks = petshop.table('month_end_position_stocks', {
  id: serial('id').primaryKey(),
  positionId: integer('position_id').references(() => monthEndPositions.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  productId: integer('product_id').references(() => products.id).notNull(),
  branchName: varchar('branch_name', { length: 100 }).notNull(),
  productName: varchar('product_name', { length: 255 }).notNull(),
  sku: varchar('sku', { length: 100 }),
  baseUomCode: varchar('base_uom_code', { length: 20 }),
  productActive: boolean('product_active').notNull(),
  qtyBase: bigint('qty_base', { mode: 'number' }).notNull(),
  value: bigint('value', { mode: 'number' }).notNull(),
  qtyZeroCost: bigint('qty_zero_cost', { mode: 'number' }).default(0).notNull(),
  /** Jumlah dalam satuan besar saat dicatat, mis. "66 BAL 5 PCS" (migrasi 0087). Kosong = catatan sebelum 0087. */
  qtyDisplay: varchar('qty_display', { length: 160 }),
}, (t) => [
  unique('month_end_position_stocks_unique').on(t.positionId, t.branchId, t.productId),
]);

/** Pembatalan catatan MANUAL (migrasi 0087): catatan asli tetap ada, ditandai Dibatalkan. Tidak diubah/dihapus. */
export const monthEndPositionCancellations = petshop.table('month_end_position_cancellations', {
  id: serial('id').primaryKey(),
  positionId: integer('position_id').references(() => monthEndPositions.id).notNull(),
  cancelledAt: timestamp('cancelled_at').defaultNow().notNull(),
  cancelledBy: integer('cancelled_by').references(() => users.id).notNull(),
  reason: text('reason').notNull(),
}, (t) => [
  unique('month_end_position_cancellations_unique').on(t.positionId),
]);

/**
 * Asal sisa stok per cabang × produk saat Posisi dicatat (migrasi 0088): supplier / kiriman cabang / tanpa asal.
 * Catatan sebelum 0088 tidak punya baris di sini. Tidak diubah/dihapus.
 */
export const monthEndPositionStockSources = petshop.table('month_end_position_stock_sources', {
  id: serial('id').primaryKey(),
  positionId: integer('position_id').references(() => monthEndPositions.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  productId: integer('product_id').references(() => products.id).notNull(),
  /** SUPPLIER | BRANCH | UNKNOWN */
  sourceKind: varchar('source_kind', { length: 10 }).notNull(),
  supplierId: integer('supplier_id').references(() => suppliers.id),
  supplierName: varchar('supplier_name', { length: 100 }),
  sourceBranchId: integer('source_branch_id').references(() => branches.id),
  sourceBranchName: varchar('source_branch_name', { length: 100 }),
  qtyBase: bigint('qty_base', { mode: 'number' }).notNull(),
  value: bigint('value', { mode: 'number' }).notNull(),
  qtyDisplay: varchar('qty_display', { length: 160 }),
}, (t) => [
  index('month_end_position_stock_sources_line_idx').on(t.positionId, t.branchId, t.productId),
]);
