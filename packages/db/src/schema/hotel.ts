import { sql } from 'drizzle-orm';
import { serial, varchar, integer, timestamp, boolean, date, text, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { petshop } from './_schema';
import { customers } from './master';
import { users } from './users';
import { branches } from './branches';
import { products } from './products';
import { transactions, transactionItems } from './transactions';
import { groomers, pets } from './grooming';

// Hotel Kucing (migrasi 0100, docs/work/specs/2026-12-22-hotel-kucing-design.md). Satu baris = satu
// kucing yang menginap. Uangnya tetap di nota, yang baru dibuat saat kucing keluar. Tidak ada hapus.
//   MENGINAP → SELESAI (nota tersimpan) atau DIBATALKAN (beralasan)
//   SELESAI → PERLU_NOTA (notanya dibatalkan; hari & tanggal keluar terkunci) → SELESAI / DIBATALKAN
//   SELESAI ↔ DIRETUR (seluruh hari hotelnya diretur / returnya dibatalkan)
export const hotelStays = petshop.table('hotel_stays', {
  id: serial('id').primaryKey(),
  branchId: integer('branch_id').references(() => branches.id).notNull(),
  customerId: integer('customer_id').references(() => customers.id).notNull(),
  petId: integer('pet_id').references(() => pets.id).notNull(),
  productId: integer('product_id').references(() => products.id).notNull(),
  status: varchar('status', { length: 20 }).default('MENGINAP').notNull(),
  checkedInAt: timestamp('checked_in_at').defaultNow().notNull(),
  checkedInById: integer('checked_in_by_id').references(() => users.id),
  // Terisi bila tanggal masuk diisi mundur.
  backdateReason: text('backdate_reason'),
  plannedOutOn: date('planned_out_on').notNull(),
  condition: text('condition').notNull(),
  // PEMILIK (dibawa pemilik, catatan wajib) | TOKO (dijual terpisah di nota keluar).
  foodSource: varchar('food_source', { length: 10 }).notNull(),
  foodNote: text('food_note'),
  groomingRequested: boolean('grooming_requested').default(false).notNull(),
  groomingProductId: integer('grooming_product_id').references(() => products.id),
  checkedOutAt: timestamp('checked_out_at'),
  checkedOutById: integer('checked_out_by_id').references(() => users.id),
  billedDays: integer('billed_days'),
  transactionId: integer('transaction_id').references(() => transactions.id),
  transactionItemId: integer('transaction_item_id').references(() => transactionItems.id),
  cancelledAt: timestamp('cancelled_at'),
  cancelledById: integer('cancelled_by_id').references(() => users.id),
  cancelReason: text('cancel_reason'),
  ticketPrintCount: integer('ticket_print_count').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_hotel_stays_branch_status').on(t.branchId, t.status, t.checkedInAt),
  index('idx_hotel_stays_transaction').on(t.transactionId),
  uniqueIndex('uq_hotel_stays_transaction_item').on(t.transactionItemId),
  uniqueIndex('uq_hotel_stays_pet_active').on(t.petId).where(sql`status = 'MENGINAP'`),
]);

// Grooming yang dikerjakan selama menginap. `grooming_orders` (dan bonusnya) baru lahir bersama nota keluar.
export const hotelStayGroomings = petshop.table('hotel_stay_groomings', {
  id: serial('id').primaryKey(),
  hotelStayId: integer('hotel_stay_id').references(() => hotelStays.id).notNull(),
  productId: integer('product_id').references(() => products.id).notNull(),
  groomerId: integer('groomer_id').references(() => groomers.id).notNull(),
  condition: text('condition').notNull(),
  status: varchar('status', { length: 20 }).default('TERCATAT').notNull(), // TERCATAT | DIBATALKAN
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  recordedById: integer('recorded_by_id').references(() => users.id),
  ticketPrintCount: integer('ticket_print_count').default(0).notNull(),
  cancelledAt: timestamp('cancelled_at'),
  cancelledById: integer('cancelled_by_id').references(() => users.id),
  cancelReason: text('cancel_reason'),
}, (t) => [
  index('idx_hotel_stay_groomings_stay').on(t.hotelStayId),
]);
