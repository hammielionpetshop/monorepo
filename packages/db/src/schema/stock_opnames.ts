import { sql } from 'drizzle-orm';
import { serial, varchar, integer, timestamp, text, boolean, jsonb, index, date, uniqueIndex, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { petshop } from './_schema';
import { branches } from './branches';
import { users } from './users';
import { products } from './products';
import { unitsOfMeasure } from './master';
import { shifts } from './shifts';

export const stockOpnames = petshop.table('stock_opnames', {
  id: serial('id').primaryKey(),
  soNumber: varchar('so_number', { length: 50 }).notNull().unique(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  shiftId: integer('shift_id').references(() => shifts.id),
  type: varchar('type', { length: 20 }).notNull(), // DAILY, FULL
  method: varchar('method', { length: 20 }), // BEST_SELLER, SOLD_TODAY, BY_CATEGORY, MANUAL
  // DRAFT: dibuat dari backoffice, masih dihitung di POS — belum bisa disetujui.
  // PENDING: hitungan sudah masuk, menunggu persetujuan. SO Harian langsung PENDING
  // karena dibuat bersama itemnya.
  status: varchar('status', { length: 20 }).default('PENDING').notNull(), // DRAFT, PENDING, APPROVED, REJECTED
  // Dokumen "Hitung Ulang": SO Besar verifikasi yang tertaut ke SO induk yang sudah
  // disetujui. NULL = SO biasa. Terisi = dokumen hitung ulang; nilainya dikecualikan
  // dari ringkasan nilai selisih di laporan supaya tidak terjumlah sebagai kehilangan
  // baru. Lihat docs/work/specs/2026-10-21-so-hitung-ulang-design.md.
  recountOfSoId: integer('recount_of_so_id').references((): AnyPgColumn => stockOpnames.id),
  // SO Bulanan (Penjaga Produk, spec 2026-12-03-penjaga-produk-so-bulanan-design.md): SO Besar per periode gaji
  // (tanggal 26 awal periode) yang dihitung karyawan lewat HRIS. NULL = SO biasa. Tidak ikut aturan "satu SO aktif
  // per cabang" dan tidak tampil di layar SO Besar POS.
  periodStart: date('period_start', { mode: 'string' }),
  categoryScope: jsonb('category_scope'), // array of category IDs for FULL SO
  assignedUserIds: jsonb('assigned_user_ids'), // array of user IDs
  skipReason: text('skip_reason'),
  isSkipped: boolean('is_skipped').default(false).notNull(),
  createdById: integer('created_by_id').references(() => users.id).notNull(),
  approvedById: integer('approved_by_id').references(() => users.id),
  approvedAt: timestamp('approved_at'),
  rejectedById: integer('rejected_by_id').references(() => users.id),
  rejectedAt: timestamp('rejected_at'),
  rejectionNote: text('rejection_note'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
}, (t) => [
  // Badge "stock opname menunggu" + daftar opname per cabang. Lihat alasan urutan kolom
  // di `purchase_orders.ts`.
  index('idx_stock_opnames_status_branch').on(t.status, t.branchId),
  // Menemukan dokumen hitung ulang milik sebuah SO induk (ditautkan dari detail laporan).
  index('idx_stock_opnames_recount_of').on(t.recountOfSoId).where(sql`${t.recountOfSoId} is not null`),
  // Satu SO Bulanan per cabang per periode.
  uniqueIndex('uq_stock_opnames_branch_period').on(t.branchId, t.periodStart).where(sql`${t.periodStart} is not null`),
]);

export const stockOpnameItems = petshop.table('stock_opname_items', {
  id: serial('id').primaryKey(),
  soId: integer('so_id').references(() => stockOpnames.id).notNull(),
  productId: integer('product_id').references(() => products.id).notNull(),
  uomId: integer('uom_id').references(() => unitsOfMeasure.id).notNull(),
  systemQty: integer('system_qty').notNull(),
  physicalQty: integer('physical_qty').notNull(),
  varianceQty: integer('variance_qty').notNull(),
  varianceCostValue: integer('variance_cost_value'), // |varianceQty| × FIFO cost
  varianceCategory: varchar('variance_category', { length: 20 }), // EXPIRED, RUSAK, HILANG, SALAH_INPUT
  varianceReason: text('variance_reason'),
  isRecounted: boolean('is_recounted').default(false).notNull(),
  recountPhysicalQty: integer('recount_physical_qty'),
  // Kolom di bawah cuma berarti untuk item milik SO Besar (stockOpnames.type = 'FULL').
  // SO Harian tetap disetujui satu header sekaligus, jadi NULL di sana.
  //
  // MATCHED = varianceQty 0, selesai otomatis tanpa keputusan admin.
  // PENDING = ada selisih, menunggu keputusan admin (boleh dihitung ulang dulu).
  // APPROVED/REJECTED = admin sudah memutuskan per item ini.
  itemStatus: varchar('item_status', { length: 20 }),
  decisionNote: text('decision_note'), // alasan reject per-item, beda dari varianceReason (alasan selisihnya)
  decidedById: integer('decided_by_id').references(() => users.id),
  decidedAt: timestamp('decided_at'),
  // recountSystemQty diambil dari snapshot BARU saat hitung ulang — bukan systemQty
  // awal, karena stok bisa sudah bergerak (penjualan) sejak hitungan pertama.
  recountSystemQty: integer('recount_system_qty'),
  recountVarianceQty: integer('recount_variance_qty'),
  recountedById: integer('recounted_by_id').references(() => users.id),
  recountedAt: timestamp('recounted_at'),
  // SO Bulanan: penghitung dari HRIS (karyawan bisa tanpa akun kasir, jadi bukan FK ke users) dan jam hitungnya.
  countedByHrisEmployeeId: integer('counted_by_hris_employee_id'),
  countedByName: varchar('counted_by_name', { length: 150 }),
  countedAt: timestamp('counted_at'),
  // SO Bulanan — Hitung Ulang dari kantor (SO-3, maksimal 2 kali hitung): permintaan, tenggat, dan penghitung ke-2.
  recountRequestedAt: timestamp('recount_requested_at'),
  recountRequestedById: integer('recount_requested_by_id').references(() => users.id),
  recountRequestNote: text('recount_request_note'),
  recountDueOn: date('recount_due_on', { mode: 'string' }),
  recountedByHrisEmployeeId: integer('recounted_by_hris_employee_id'),
  recountedByName: varchar('recounted_by_name', { length: 150 }),
  // SO Bulanan — Hitung Kantor disaksikan (verifikasi kantor Tahap 2a): angka kantor sendiri yang langsung menyetujui
  // barang. Bila terisi, selisih kantor ini yang membetulkan stok & jadi dasar tanggungan; hitungan penjaga tetap utuh.
  officeCountedAt: timestamp('office_counted_at'),
  officeCountedById: integer('office_counted_by_id').references(() => users.id),
  officeSystemQty: integer('office_system_qty'),
  officePhysicalQty: integer('office_physical_qty'),
  officeVarianceQty: integer('office_variance_qty'),
  officeWitnesses: varchar('office_witnesses', { length: 500 }),
  officeNote: text('office_note'),
}, (t) => [
  // Antrean item selisih yang masih menunggu keputusan admin, dipakai review
  // per-item SO Besar dan badge "SO Besar ada pending" — lihat idx di
  // stockOpnames di atas untuk alasan pola index-parsial serupa.
  index('idx_stock_opname_items_pending').on(t.soId).where(sql`${t.itemStatus} = 'PENDING'`),
]);
