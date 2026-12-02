import { sql } from 'drizzle-orm';
import { boolean, check, integer, smallint, timestamp } from 'drizzle-orm/pg-core';
import { authSchema } from './accounts';

/**
 * Sakelar login satu baris (keputusan owner 2026-12-02). `legacy_login_disabled` = tolak masuk password dengan
 * username/email lama; yang berlaku hanya email login baru yang disetujui (kecuali akun `legacy_login_exempt`).
 * Login PIN kasir tidak terpengaruh.
 */
export const loginPolicy = authSchema.table('login_policy', {
  id: smallint('id').primaryKey(),
  legacyLoginDisabled: boolean('legacy_login_disabled').default(false).notNull(),
  changedByAccountId: integer('changed_by_account_id'),
  changedAt: timestamp('changed_at', { withTimezone: true }),
}, () => [
  check('login_policy_single_row', sql`id = 1`),
]);
