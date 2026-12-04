import { serial, varchar, text, boolean, timestamp, smallint } from 'drizzle-orm/pg-core';
import { petshop } from './_schema';

export const branches = petshop.table('branches', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 20 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),
  receiptName: varchar('receipt_name', { length: 100 }).notNull().default('HAMMIELION'),
  address: text('address'),
  phone: varchar('phone', { length: 20 }),
  isActive: boolean('is_active').default(true).notNull(),
  /** Jumlah laci kasir (1 | 2) dan laci tujuan uang dari Backoffice (multi laci, migrasi 0079). */
  drawerCount: smallint('drawer_count').default(1).notNull(),
  backofficeDrawerSlot: smallint('backoffice_drawer_slot').default(1).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
});
