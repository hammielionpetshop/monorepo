import type { Sql } from 'postgres';
import { attachHrisLink } from './hris-accounts';
import { audit, databaseNow, failure, lockAccounts } from './sessions';
export { legacyLoginDisabled } from './sessions';
import type { AuthResult } from './sessions';

/*
 * Email login baku `@hammielion.com` + sakelar "matikan login lama" (keputusan owner 2026-12-02).
 * Dipanggil pemanggil tepercaya (route HRIS sesudah `can()` lolos). Email ini hanya nama login: tidak pernah dikirimi surat.
 */

const LOGIN_EMAIL_PATTERN = /^[a-z]{2,40}[0-9]*@hammielion[.]com$/;

function positiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/**
 * Alamat yang sudah dipakai (email lama dan email login baru) — untuk menyusun usulan unik. Huruf kecil semua.
 * Username tidak pernah berisi @, jadi tidak bisa sama dengan alamat lengkap.
 */
export async function takenLoginIdentities(sql: Sql): Promise<Set<string>> {
  const rows = await sql`select email as v from auth.accounts where email is not null
    union select login_email from auth.accounts where login_email is not null`;
  return new Set(rows.map((row) => String(row.v)));
}

export type LoginIdentity = {
  accountId: number; username: string | null; email: string | null; loginEmail: string | null; legacyLoginExempt: boolean;
  isActive: boolean; hasBackofficeLink: boolean; hasHrisLink: boolean;
};

/** Identitas login satu akun (untuk layar formulir & halaman periksa). */
export async function loginIdentity(sql: Sql, accountId: number): Promise<LoginIdentity | null> {
  if (!positiveId(accountId)) return null;
  const [row] = await sql`select a.id, a.username, a.email, a.login_email, a.legacy_login_exempt, a.is_active,
      exists (select 1 from auth.account_links l where l.account_id = a.id and l.app_code = 'backoffice' and l.revoked_at is null) as bo,
      exists (select 1 from auth.account_links l where l.account_id = a.id and l.app_code = 'hris' and l.revoked_at is null) as hris
    from auth.accounts a where a.id = ${accountId}`;
  if (!row) return null;
  return {
    accountId: row.id, username: row.username, email: row.email, loginEmail: row.login_email, legacyLoginExempt: row.legacy_login_exempt,
    isActive: row.is_active, hasBackofficeLink: row.bo, hasHrisLink: row.hris,
  };
}

/** Banyak identitas sekaligus (halaman periksa). */
export async function loginIdentities(sql: Sql, accountIds: number[]): Promise<Map<number, LoginIdentity>> {
  const ids = accountIds.filter(positiveId);
  const result = new Map<number, LoginIdentity>();
  if (!ids.length) return result;
  const rows = await sql`select a.id, a.username, a.email, a.login_email, a.legacy_login_exempt, a.is_active,
      exists (select 1 from auth.account_links l where l.account_id = a.id and l.app_code = 'backoffice' and l.revoked_at is null) as bo,
      exists (select 1 from auth.account_links l where l.account_id = a.id and l.app_code = 'hris' and l.revoked_at is null) as hris
    from auth.accounts a where a.id in ${sql(ids)}`;
  for (const row of rows) {
    result.set(row.id, {
      accountId: row.id, username: row.username, email: row.email, loginEmail: row.login_email, legacyLoginExempt: row.legacy_login_exempt,
      isActive: row.is_active, hasBackofficeLink: row.bo, hasHrisLink: row.hris,
    });
  }
  return result;
}

/**
 * Persetujuan formulir: dalam SATU transaksi auth, akun ditautkan ke karyawan HRIS dan email login barunya berlaku.
 * Email harus belum dipakai akun lain sebagai username/email/email login. Aman diulang (tautan & email sama → tidak berubah).
 */
export async function approveLoginEmail(sql: Sql, input: {
  accountId: number; employeeId: number; loginEmail: string; actorAccountId: number;
}): Promise<AuthResult<{ changed: boolean }>> {
  if (!positiveId(input.accountId) || !positiveId(input.employeeId) || !positiveId(input.actorAccountId)
    || typeof input.loginEmail !== 'string' || !LOGIN_EMAIL_PATTERN.test(input.loginEmail)) {
    return failure('INVALID_REQUEST');
  }
  if (input.accountId === input.actorAccountId) return failure('SELF_FORBIDDEN');
  return await sql.begin(async (tx) => {
    // Kunci global pendek: dua persetujuan bersamaan tidak boleh memakai email yang sama.
    await tx`select pg_advisory_xact_lock(hashtext('auth.login_email'))`;
    await lockAccounts(tx, [input.accountId]);
    const [account] = await tx`select id, is_active, login_email from auth.accounts where id = ${input.accountId}`;
    if (!account || !account.is_active) return failure('NOT_FOUND');
    const clash = await tx`select id from auth.accounts where id <> ${input.accountId}
      and (username = ${input.loginEmail} or email = ${input.loginEmail} or login_email = ${input.loginEmail})`;
    if (clash.length) return failure('EMAIL_TAKEN');
    const link = await attachHrisLink(tx, input.accountId, input.employeeId);
    if (!link.ok) return failure(link.code);
    const now = await databaseNow(tx);
    const emailChanged = account.login_email !== input.loginEmail;
    if (emailChanged) {
      await tx`update auth.accounts set login_email = ${input.loginEmail}, updated_at = ${now.toISOString()} where id = ${input.accountId}`;
      await audit(tx, input.accountId, input.actorAccountId, 'LOGIN_EMAIL_APPROVED',
        { before: account.login_email ?? null, after: input.loginEmail, employeeId: input.employeeId },
        'Email login baru disetujui dari formulir data karyawan HRIS.');
    }
    if (link.changed) {
      await audit(tx, input.accountId, input.actorAccountId, 'LINK_CREATED',
        { appCode: 'hris', localUserId: input.employeeId, beforeLinked: false, afterLinked: true },
        'Akun ditautkan ke karyawan HRIS saat formulir data karyawan disetujui.');
    }
    return { ok: true, changed: emailChanged || link.changed };
  });
}

export type LoginPolicy = { legacyLoginDisabled: boolean; changedAt: string | null; changedByAccountId: number | null };

export async function getLoginPolicy(sql: Sql): Promise<LoginPolicy> {
  const [row] = await sql`select legacy_login_disabled, changed_at, changed_by_account_id from auth.login_policy where id = 1`;
  return {
    legacyLoginDisabled: !!row?.legacy_login_disabled,
    changedAt: row?.changed_at ? new Date(row.changed_at).toISOString() : null,
    changedByAccountId: row?.changed_by_account_id ?? null,
  };
}

export type NotReadyAccount = { accountId: number; username: string | null; email: string | null };

/**
 * Akun aktif yang AKAN TERTOLAK bila sakelar dinyalakan: punya tautan aktif, tidak dikecualikan, belum punya email
 * login baru. Ditampilkan ke owner sebelum konfirmasi.
 */
export async function accountsWithoutLoginEmail(sql: Sql): Promise<NotReadyAccount[]> {
  const rows = await sql`select a.id, a.username, a.email from auth.accounts a
    where a.is_active and not a.legacy_login_exempt and a.login_email is null
      and exists (select 1 from auth.account_links l where l.account_id = a.id and l.revoked_at is null)
    order by coalesce(a.username, a.email)`;
  return rows.map((row) => ({ accountId: row.id, username: row.username, email: row.email }));
}

/** Akun yang dikecualikan (tetap boleh login lama). */
export async function legacyLoginExemptAccounts(sql: Sql): Promise<NotReadyAccount[]> {
  const rows = await sql`select id, username, email from auth.accounts where legacy_login_exempt and is_active
    order by coalesce(username, email)`;
  return rows.map((row) => ({ accountId: row.id, username: row.username, email: row.email }));
}

/**
 * Menyalakan/mematikan sakelar. Pemanggil sudah memastikan pelaku Pemilik/GM. Menyalakan ditolak bila pelaku sendiri
 * akan terkunci (belum punya email login baru dan tidak dikecualikan). Tidak mencabut sesi yang sedang berjalan.
 */
export async function setLegacyLoginDisabled(sql: Sql, input: {
  disabled: boolean; actorAccountId: number;
}): Promise<AuthResult<{ changed: boolean }>> {
  if (typeof input.disabled !== 'boolean' || !positiveId(input.actorAccountId)) return failure('INVALID_REQUEST');
  return await sql.begin(async (tx) => {
    const [policy] = await tx`select legacy_login_disabled from auth.login_policy where id = 1 for update`;
    if (!policy) return failure('NOT_FOUND');
    if (input.disabled) {
      const [actor] = await tx`select login_email, legacy_login_exempt from auth.accounts where id = ${input.actorAccountId}`;
      if (!actor || (!actor.login_email && !actor.legacy_login_exempt)) return failure('SELF_LOCKOUT');
    }
    if (policy.legacy_login_disabled === input.disabled) return { ok: true, changed: false };
    const now = await databaseNow(tx);
    await tx`update auth.login_policy set legacy_login_disabled = ${input.disabled}, changed_at = ${now.toISOString()},
      changed_by_account_id = ${input.actorAccountId} where id = 1`;
    await audit(tx, input.actorAccountId, input.actorAccountId, 'LOGIN_POLICY_CHANGED',
      { beforeLegacyLoginDisabled: policy.legacy_login_disabled, afterLegacyLoginDisabled: input.disabled },
      input.disabled ? 'Login dengan username/email lama dimatikan.' : 'Login dengan username/email lama diizinkan lagi.');
    return { ok: true, changed: true };
  });
}
