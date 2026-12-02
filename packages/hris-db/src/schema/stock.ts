import { sql } from 'drizzle-orm';
import { check, date, index, integer, jsonb, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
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

/** SO Bulanan yang dibuka kantor untuk satu cabang + periode (SO-2); dokumennya di kasir (`petshop.stock_opnames`). */
export const stockCountPeriods = hrisSchema.table(
  'stock_count_periods',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    /** Tanggal 26 awal periode gaji. */
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    kasirSoId: integer('kasir_so_id').notNull(),
    soNumber: text('so_number').notNull(),
    openedByAccountId: integer('opened_by_account_id').notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('stock_count_periods_branch_period_uq').on(t.branchId, t.periodStart),
    check('stock_count_periods_period', sql`extract(day from ${t.periodStart}) = 26`),
  ],
);

/**
 * Hitungan buta satu barang oleh penjaganya (SO-2). Disimpan dulu di HRIS lalu dikirim ke kasir; gagal kirim boleh
 * dikirim ulang dengan angka yang sama. Tidak menyimpan angka stok sistem.
 */
export const stockCounts = hrisSchema.table(
  'stock_counts',
  {
    id: serial('id').primaryKey(),
    periodId: integer('period_id').notNull().references(() => stockCountPeriods.id),
    posProductId: integer('pos_product_id').notNull(),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    /** Isian per satuan: [{ uomId, uomName, ratio, qty }]. */
    lines: jsonb('lines').notNull(),
    qtyBase: integer('qty_base').notNull(),
    /** SENDING / SENT / FAILED. */
    status: text('status').notNull(),
    error: text('error'),
    kasirItemId: integer('kasir_item_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('stock_counts_period_product_uq').on(t.periodId, t.posProductId),
    index('stock_counts_employee_idx').on(t.employeeId, t.periodId),
    check('stock_counts_status', sql`${t.status} in ('SENDING', 'SENT', 'FAILED')`),
    check('stock_counts_qty', sql`${t.qtyBase} >= 0`),
    check('stock_counts_sent', sql`(${t.status} = 'SENT') = (${t.sentAt} is not null)`),
  ],
);

/**
 * Hitungan ke-2 satu barang SO Bulanan (Penjaga Produk SO-3, K7): hanya bila kantor meminta Hitung Ulang di Back Office.
 * Maksimal satu per hitungan pertama — hitungan ke-2 adalah yang terakhir. Pola kirim sama dengan `stock_counts`.
 */
export const stockRecounts = hrisSchema.table(
  'stock_recounts',
  {
    id: serial('id').primaryKey(),
    countId: integer('count_id').notNull().references(() => stockCounts.id),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    lines: jsonb('lines').notNull(),
    qtyBase: integer('qty_base').notNull(),
    /** SENDING / SENT / FAILED. */
    status: text('status').notNull(),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('stock_recounts_count_uq').on(t.countId),
    check('stock_recounts_status', sql`${t.status} in ('SENDING', 'SENT', 'FAILED')`),
    check('stock_recounts_qty', sql`${t.qtyBase} >= 0`),
    check('stock_recounts_sent', sql`(${t.status} = 'SENT') = (${t.sentAt} is not null)`),
  ],
);
