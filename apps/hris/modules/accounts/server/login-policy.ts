import {
  accountsWithoutLoginEmail, getLoginPolicy, legacyLoginExemptAccounts, setLegacyLoginDisabled,
  type LoginPolicy, type NotReadyAccount,
} from '@petshop/auth';
import { getAuthSql } from '@/lib/auth';
import { can, getOrgLookup, type Actor, type ServiceResult } from '@/modules/access';

/*
 * Sakelar "Matikan login dengan email lama" (keputusan owner 2026-12-02). Hanya jabatan Pemilik dan GM
 * (lebih sempit dari "berhak penuh": Finance/Marketing yang sementara setara GM tidak ikut).
 */

const fail = (status: 400 | 403 | 409, error: string) => ({ ok: false as const, status, error });
const SWITCH_POSITIONS = ['pemilik', 'gm'];

async function maySwitch(actor: Actor | null): Promise<boolean> {
  if (!actor || !can(actor, 'login_policy.manage') || actor.positionId == null) return false;
  const org = await getOrgLookup();
  const position = org.positions.find((p) => p.id === actor.positionId);
  return !!position && SWITCH_POSITIONS.includes(position.name.trim().toLowerCase());
}

export type LoginPolicyScreenData = { policy: LoginPolicy; notReady: NotReadyAccount[]; exempt: NotReadyAccount[] };

export async function loginPolicyScreen(actor: Actor | null): Promise<LoginPolicyScreenData | null> {
  if (!(await maySwitch(actor))) return null;
  const sql = getAuthSql();
  const [policy, notReady, exempt] = await Promise.all([getLoginPolicy(sql), accountsWithoutLoginEmail(sql), legacyLoginExemptAccounts(sql)]);
  return { policy, notReady, exempt };
}

/** Menyalakan wajib konfirmasi daftar yang akan tertolak (jumlahnya harus sama dengan yang dilihat owner). */
export async function switchLegacyLogin(actor: Actor | null, input: { disabled: boolean; confirmedNotReady?: number })
  : Promise<ServiceResult<{ changed: boolean }>> {
  if (!actor || !(await maySwitch(actor))) return fail(403, 'Hanya Pemilik dan GM yang bisa mengubah sakelar ini.');
  const sql = getAuthSql();
  if (input.disabled) {
    const notReady = await accountsWithoutLoginEmail(sql);
    if (input.confirmedNotReady !== notReady.length) {
      return fail(409, 'Daftar akun yang belum siap berubah. Muat ulang halaman dan periksa lagi sebelum menyalakan.');
    }
  }
  const result = await setLegacyLoginDisabled(sql, { disabled: input.disabled, actorAccountId: actor.accountId });
  if (!result.ok) return fail(result.code === 'SELF_LOCKOUT' ? 409 : 400, result.error);
  return { ok: true, data: { changed: result.changed } };
}
