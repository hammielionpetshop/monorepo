import { and, eq } from 'drizzle-orm';
import { guideViews } from '@petshop/hris-db/schema/guides';
import { db } from '@/lib/db';
import { SETTINGS_GUIDES } from '../rules/settings-guides';

/** Buku Panduan Pengaturan: apakah akun ini sudah pernah menutup pop-up "pertama kali buka" halaman itu. */
export async function guideSeen(accountId: number, guideKey: string): Promise<boolean> {
  const [row] = await db.select({ key: guideViews.guideKey }).from(guideViews)
    .where(and(eq(guideViews.accountId, accountId), eq(guideViews.guideKey, guideKey))).limit(1);
  return Boolean(row);
}

/** Tandai sudah dibaca; kunci harus panduan yang terdaftar. Mengulang tidak apa-apa. */
export async function markGuideSeen(accountId: number, guideKey: string): Promise<boolean> {
  if (!Object.hasOwn(SETTINGS_GUIDES, guideKey)) return false;
  await db.insert(guideViews).values({ accountId, guideKey }).onConflictDoNothing();
  return true;
}
