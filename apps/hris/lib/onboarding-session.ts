import { describeSession, mayOnboardHris, openAppAccess } from '@petshop/auth';
import { getAuthSql, readSessionToken } from './auth';

/**
 * Akun sesi formulir data karyawan (keputusan owner 2026-12-02): sesi pusat sah lewat password, tanpa tautan HRIS,
 * akun bertaut kasir dan tidak dikecualikan. Null = bukan sesi formulir.
 */
export async function onboardingAccountId(): Promise<number | null> {
  const token = await readSessionToken();
  if (!token) return null;
  const sql = getAuthSql();
  const session = await describeSession(sql, token);
  if (!session.ok || session.authMethod !== 'PASSWORD' || session.mustChangePassword) return null;
  return (await mayOnboardHris(sql, session.accountId)) ? session.accountId : null;
}

/** Akun dari sesi pusat sah apa pun (termasuk yang baru disetujui), untuk menandai pop-up dibaca dan foto formulir. */
export async function sessionAccountId(): Promise<number | null> {
  const token = await readSessionToken();
  if (!token) return null;
  const session = await describeSession(getAuthSql(), token);
  return session.ok ? session.accountId : null;
}

/**
 * Sesi formulir yang formulirnya baru disetujui: tautan HRIS sudah ada tetapi sesi ini belum punya akses HRIS.
 * Membuka akses untuk sesi yang sama (tanpa login ulang). True = akses terbuka.
 */
export async function reopenHrisAccess(): Promise<boolean> {
  const token = await readSessionToken();
  if (!token) return false;
  const sql = getAuthSql();
  const session = await describeSession(sql, token);
  if (!session.ok || session.authMethod !== 'PASSWORD' || !session.links.some((link) => link.appCode === 'hris')) return false;
  const opened = await openAppAccess(sql, token, 'hris');
  return opened.ok;
}
