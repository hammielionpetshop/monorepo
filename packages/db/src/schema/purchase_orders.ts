import { serial, varchar, integer, timestamp, boolean, text, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { petshop } from './_schema';
import { branches } from './branches';
import { suppliers, unitsOfMeasure } from './master';
import { products } from './products';
import { users } from './users';
import { moneyPlaces } from './money_places';

export const purchaseOrders = petshop.table('purchase_orders', {
  id: serial('id').primaryKey(),
  poNumber: varchar('po_number', { length: 50 }).notNull().unique(),
  poType: varchar('po_type', { length: 20 }).default('EXTERNAL').notNull(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  sourceBranchId: integer('source_branch_id').references(() => branches.id),
  supplierId: integer('supplier_id').references(() => suppliers.id),
  status: varchar('status', { length: 30 }).default('PENDING_APPROVAL').notNull(), // DRAFT, PENDING_APPROVAL, APPROVED, REJECTED, IN_TRANSIT, PARTIALLY_RECEIVED, FULLY_RECEIVED, CANCELLED
  // Total sesudah diskon = Σ baris − discount_amount (apps/backoffice/lib/po-discount.ts).
  totalAmount: integer('total_amount').notNull(),
  // Diskon rupiah atas total PO (migrasi 0073); persentasenya berlaku sama untuk semua barang.
  discountAmount: integer('discount_amount').default(0).notNull(),
  createdById: integer('created_by_id').references(() => users.id).notNull(),
  approvedById: integer('approved_by_id').references(() => users.id),
  approvedAt: timestamp('approved_at'),
  rejectedById: integer('rejected_by_id').references(() => users.id),
  rejectedAt: timestamp('rejected_at'),
  rejectionNote: text('rejection_note'),
  notes: text('notes'),
  targetDeliveryDate: timestamp('target_delivery_date'),
  invoiceNumber: varchar('invoice_number', { length: 100 }),
  invoiceUpdatedAt: timestamp('invoice_updated_at'),
  // PO "Barang kembali": harga PO = nilai sebenarnya (hutang, PDF), tapi modal Manajemen Harga
  // tidak disentuh dan HPP batch memakai modal cabang saat penerimaan disetujui.
  keepCurrentCost: boolean('keep_current_cost').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  // Badge navigasi menghitung PO menunggu approval tiap kali sidebar dimuat; daftar PO
  // menyaring dengan pasangan kolom yang sama. `status` di depan supaya OWNER/GM yang
  // melihat semua cabang tetap terlayani lewat prefix indeks.
  index('idx_purchase_orders_status_branch').on(t.status, t.branchId),
]);

export const purchaseOrderItems = petshop.table('purchase_order_items', {
  id: serial('id').primaryKey(),
  poId: integer('po_id').references(() => purchaseOrders.id).notNull(),
  productId: integer('product_id').references(() => products.id).notNull(),
  uomId: integer('uom_id').references(() => unitsOfMeasure.id).notNull(),
  qtyOrdered: integer('qty_ordered').notNull(),
  qtyReceived: integer('qty_received').default(0).notNull(),
  qtyDamaged: integer('qty_damaged').default(0).notNull(),
  unitCost: integer('unit_cost').notNull(),
  invoiceUnitCost: integer('invoice_unit_cost'),
  expiryDate: timestamp('expiry_date'),
  // Jumlah dari Laporan Bongkaran HRIS terakhir; pengisi form Terima Barang, bukan stok.
  qtyUnloaded: integer('qty_unloaded'),
});

// Tautan PO ↔ Laporan Bongkaran HRIS, satu baris per kiriman (versi laporan). Spec 2026-11-06.
export const purchaseOrderUnloadings = petshop.table('purchase_order_unloadings', {
  id: serial('id').primaryKey(),
  poId: integer('po_id').references(() => purchaseOrders.id),
  hrisReportId: integer('hris_report_id').notNull(),
  reportNumber: varchar('report_number', { length: 30 }).notNull(),
  reportVersion: integer('report_version').notNull(),
  kind: varchar('kind', { length: 10 }).notNull(), // DRAFT, MATCHED
  action: varchar('action', { length: 20 }).notNull(), // CREATED, REPLACED, MATCHED, CANCELLED, FLAGGED, NONE
  idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull().unique('uq_purchase_order_unloadings_key'),
  changedAfterApprovalAt: timestamp('changed_after_approval_at'),
  reviewedAt: timestamp('reviewed_at'),
  reviewedById: integer('reviewed_by_id').references(() => users.id),
  reviewNote: text('review_note'),
  createdById: integer('created_by_id').references(() => users.id).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_purchase_order_unloadings_report').on(t.hrisReportId, t.id),
  index('idx_purchase_order_unloadings_po').on(t.poId, t.id),
]);

export const purchaseOrderAttachments = petshop.table('purchase_order_attachments', {
  id: serial('id').primaryKey(),
  poId: integer('po_id').references(() => purchaseOrders.id).notNull(),
  url: text('url').notNull(),
  kind: varchar('kind', { length: 20 }).notNull(), // DELIVERY_NOTE, GOODS
  source: varchar('source', { length: 10 }).default('HRIS').notNull(),
  hrisReportId: integer('hris_report_id'),
  hrisFileId: varchar('hris_file_id', { length: 64 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('uq_purchase_order_attachments_file').on(t.poId, t.hrisFileId),
]);

export const poReceivingLogs = petshop.table('po_receiving_logs', {
  id: serial('id').primaryKey(),
  poId: integer('po_id').references(() => purchaseOrders.id).notNull(),
  receivedById: integer('received_by_id').references(() => users.id).notNull(),
  receivedAt: timestamp('received_at').defaultNow().notNull(),
  invoiceReceived: boolean('invoice_received').default(false).notNull(),
  photoUrls: text('photo_urls'), // JSON array of strings
  note: text('note'),
});

export const supplierPayables = petshop.table('supplier_payables', {
  id: serial('id').primaryKey(),
  poId: integer('po_id').references(() => purchaseOrders.id).notNull(),
  supplierId: integer('supplier_id').references(() => suppliers.id).notNull(),
  totalAmount: integer('total_amount').notNull(),
  paidAmount: integer('paid_amount').default(0).notNull(),
  dueAt: timestamp('due_at'),
  status: varchar('status', { length: 20 }).default('UNPAID').notNull(), // UNPAID, PARTIAL, PAID
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const poReceivingItems = petshop.table('po_receiving_items', {
  id: serial('id').primaryKey(),
  poItemId: integer('po_item_id').references(() => purchaseOrderItems.id).notNull(),
  logId: integer('log_id').references(() => poReceivingLogs.id).notNull(),
  qtyReceived: integer('qty_received').notNull(),
  qtyDamaged: integer('qty_damaged').default(0).notNull(),
  expiryDate: timestamp('expiry_date'),
  note: text('note'),
});

export const supplierPayablePayments = petshop.table('supplier_payable_payments', {
  id: serial('id').primaryKey(),
  payableId: integer('payable_id').references(() => supplierPayables.id).notNull(),
  amount: integer('amount').notNull(),
  method: varchar('method', { length: 20 }).notNull(), // CASH, TRANSFER, CEK
  referenceNumber: varchar('reference_number', { length: 100 }),
  note: text('note'),
  // Foto bukti transfer (opsional, non-tunai) — diunggah dari Back Office.
  proofPhotoUrl: text('proof_photo_url'),
  // F2-4a: Tempat Uang asal pembayaran. Kosong = pembayaran lama ("belum diketahui") atau metode tanpa uang.
  moneyPlaceId: integer('money_place_id').references(() => moneyPlaces.id),
  paidById: integer('paid_by_id').references(() => users.id).notNull(),
  paidAt: timestamp('paid_at').defaultNow().notNull(),
  // Dibatalkan Owner/GM (migrasi 0101): barisnya tetap ada, tetapi tidak dihitung lagi.
  cancelledAt: timestamp('cancelled_at'),
  cancelledById: integer('cancelled_by_id').references(() => users.id),
  cancelReason: text('cancel_reason'),
});
