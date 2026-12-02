import { sql } from 'drizzle-orm';
import { check, index, integer, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { branches } from './access';
import { employees } from './employees';
import { hrisSchema } from './shared';

// Penjaga Produk (spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md §5, tahap SO-1).
// Tidak ada baris yang dihapus: penjagaan hanya ditutup (`ended_at`), mode cabang berupa riwayat (trigger di migrasi 0080).

/** Satu peristiwa pembagian: bagi otomatis, pindah manual, barang baru, karyawan masuk/keluar, ganti mode. */
export const productGuardBatches = hrisSchema.table(
  'product_guard_batches',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    /** AUTO_SPLIT / MANUAL / NEW_PRODUCT / JOINER / LEAVER / MODE. */
    kind: text('kind').notNull(),
    reason: text('reason').notNull(),
    productCount: integer('product_count').notNull(),
    /** Kosong = pekerjaan harian (`jobName` di audit). */
    createdByAccountId: integer('created_by_account_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('product_guard_batches_branch_idx').on(t.branchId, t.createdAt),
    check('product_guard_batches_kind', sql`${t.kind} in ('AUTO_SPLIT', 'MANUAL', 'NEW_PRODUCT', 'JOINER', 'LEAVER', 'MODE')`),
    check('product_guard_batches_reason', sql`btrim(${t.reason}) <> ''`),
    check('product_guard_batches_count', sql`${t.productCount} >= 0`),
  ],
);

/** Penjaga satu barang kasir di satu cabang. Aktif = `ended_at` kosong; paling banyak satu per cabang + barang. */
export const productGuards = hrisSchema.table(
  'product_guards',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    /** `petshop.products.id`, tanpa FK lintas schema. */
    posProductId: integer('pos_product_id').notNull(),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    batchId: integer('batch_id').notNull().references(() => productGuardBatches.id),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    endedBatchId: integer('ended_batch_id').references(() => productGuardBatches.id),
  },
  (t) => [
    uniqueIndex('product_guards_active_uq').on(t.branchId, t.posProductId).where(sql`${t.endedAt} is null`),
    index('product_guards_employee_idx').on(t.employeeId).where(sql`${t.endedAt} is null`),
    index('product_guards_product_idx').on(t.branchId, t.posProductId, t.startedAt),
    check('product_guards_end_pair', sql`(${t.endedAt} is null) = (${t.endedBatchId} is null)`),
  ],
);

/** Mode cabang (riwayat; yang berlaku = baris terbaru). Tanpa baris = ALL_STAFF. */
export const productGuardModes = hrisSchema.table(
  'product_guard_modes',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    /** ALL_STAFF = semua karyawan cabang; SINGLE = satu penanggung (gudang, K13). */
    mode: text('mode').notNull(),
    employeeId: integer('employee_id').references(() => employees.id),
    reason: text('reason').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('product_guard_modes_branch_idx').on(t.branchId, t.id),
    check('product_guard_modes_mode', sql`${t.mode} in ('ALL_STAFF', 'SINGLE')`),
    check('product_guard_modes_single', sql`(${t.mode} = 'SINGLE') = (${t.employeeId} is not null)`),
    check('product_guard_modes_reason', sql`btrim(${t.reason}) <> ''`),
  ],
);
