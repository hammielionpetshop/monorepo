import { and, eq, ne } from 'drizzle-orm';
import { changeLoginEmail, findEmployeeAccount, loginIdentity, takenLoginIdentities } from '@petshop/auth';
import { employees, identityChanges, onboardingSubmissions } from '@petshop/hris-db/schema/employees';
import { getAuthSql } from '@/lib/auth';
import { db } from '@/lib/db';
import { recordAudit, type Actor, type Tx } from '@/modules/access';
import { formatLongDate } from '../rules/dates';
import {
  GENDER_LABELS, IDENTITY_FIELDS, IDENTITY_LABELS, cleanPersonFields, identityChangeSummary, maskAccountNumber,
  touchesBankAccount, type Gender, type IdentityField,
} from '../rules/fields';
import { LOGIN_EMAIL_RULE_TEXT, cleanLoginEmailInput } from '../rules/onboarding';
import { lockEmployee } from './data';

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

/**
 * Isi pengajuan: kolom identitas karyawan + `loginEmail` (email login @hammielion.com di akun pusat, foto profil
 * Tahap 4). `loginEmail` BUKAN kolom `employees`: diterapkan lewat `changeLoginEmail`, tidak ikut `update employees`.
 */
const LOGIN_EMAIL = 'loginEmail';
type ChangeKey = IdentityField | typeof LOGIN_EMAIL;
type Values = Partial<Record<ChangeKey, string | null>>;
const LABELS: Record<ChangeKey, string> = { ...IDENTITY_LABELS, loginEmail: 'Email login' };

function employeeKeys(values: Values): IdentityField[] {
  return (Object.keys(values) as ChangeKey[]).filter((key): key is IdentityField => key !== LOGIN_EMAIL);
}

function summary(keys: ChangeKey[]): string {
  const fields = keys.filter((key): key is IdentityField => key !== LOGIN_EMAIL);
  if (!keys.includes(LOGIN_EMAIL)) return identityChangeSummary(fields);
  if (!fields.length) return 'Ganti email login';
  return `${identityChangeSummary(fields)} dan email login`;
}

/** Email login akun yang sedang masuk (null = belum punya email login baku). */
async function currentLoginEmail(accountId: number): Promise<string | null> {
  return (await loginIdentity(getAuthSql(), accountId))?.loginEmail ?? null;
}

/** Sudah dipakai akun lain (email lama/email login) atau sedang diusulkan formulir data karyawan yang belum disetujui. */
async function loginEmailTaken(email: string): Promise<boolean> {
  if ((await takenLoginIdentities(getAuthSql())).has(email)) return true;
  const [pending] = await db.select({ id: onboardingSubmissions.id }).from(onboardingSubmissions)
    .where(and(eq(onboardingSubmissions.proposedLoginEmail, email), ne(onboardingSubmissions.status, 'APPROVED'))).limit(1);
  return !!pending;
}

const BANK_ATTACHMENT = 'Foto buku tabungan atau kartu ATM';

function display(field: ChangeKey, value: string | null, reveal: boolean): string | null {
  if (value == null || value === '') return null;
  if (field === 'gender') return GENDER_LABELS[value as Gender] ?? value;
  if (field === 'birthDate') return formatLongDate(value.slice(0, 10));
  if (field === 'bankAccountNumber' && !reveal) return maskAccountNumber(value);
  return value;
}

function pick(row: typeof employees.$inferSelect, fields: IdentityField[]): Values {
  return Object.fromEntries(fields.map((field) => [field, (row[field] as string | null) ?? null]));
}

async function load(executor: typeof db | Tx, requestId: number) {
  const [row] = await executor.select().from(identityChanges).where(eq(identityChanges.requestId, requestId));
  return row ? { ...row, before: row.before as Values, after: row.after as Values } : null;
}

/**
 * Isi khas pengajuan "Ubah data diri" (KAR-66, KAR-L12, spec L2f-1 §3.3). Bentuknya mengikuti `RequestHandler`
 * modul `requests`; dirangkai di `lib/request-handlers.ts`, jadi modul ini tidak mengimpor modul `requests`.
 */
export const identityChangeHandler = {
  /** Hanya untuk diri sendiri; hanya kolom yang benar-benar berubah yang disimpan. */
  async prepare(tx: Tx, actor: Actor, input: Record<string, unknown>) {
    const cleaned = cleanPersonFields(input, IDENTITY_FIELDS);
    if (!cleaned.ok) return fail(400, cleaned.error);
    if (!(await lockEmployee(tx, actor.personId))) return fail(404, 'Data karyawan Anda tidak ditemukan.');
    const [current] = await tx.select().from(employees).where(eq(employees.id, actor.personId));
    const after = cleaned.values as Values;
    const changed = IDENTITY_FIELDS.filter((field) => Object.hasOwn(after, field)
      && (after[field] ?? null) !== ((current[field] as string | null) ?? null));
    if (changed.includes('name') && !after.name) return fail(400, 'Nama wajib diisi (2–100 karakter).');
    const before: Values = pick(current, changed);
    const wanted = Object.fromEntries(changed.map((field) => [field, after[field] ?? null])) as Values;
    const keys: ChangeKey[] = [...changed];
    if (Object.hasOwn(input, LOGIN_EMAIL)) {
      const email = cleanLoginEmailInput(input[LOGIN_EMAIL]);
      if (!email) return fail(400, LOGIN_EMAIL_RULE_TEXT);
      const now = await currentLoginEmail(actor.accountId);
      if (email !== now) {
        if (await loginEmailTaken(email)) return fail(409, `${email} sudah dipakai orang lain. Coba tambahkan angka di belakang, misalnya ${email.replace('@', '2@')}.`);
        before.loginEmail = now;
        wanted.loginEmail = email;
        keys.push(LOGIN_EMAIL);
      }
    }
    if (!keys.length) return fail(400, 'Tidak ada data yang berubah.');
    return {
      ok: true as const,
      data: {
        subjectEmployeeId: actor.personId,
        summary: summary(keys),
        dedupeKey: `employee:${actor.personId}`,
        requiredAttachment: touchesBankAccount(changed) ? BANK_ATTACHMENT : null,
        save: async (inner: Tx, requestId: number) => {
          await inner.insert(identityChanges).values({ requestId, employeeId: actor.personId, before, after: wanted });
        },
      },
    };
  },

  /**
   * Setelah disetujui: data karyawan diganti, tercatat sebelum/sesudah. Bila datanya sudah diubah orang lain
   * sejak diajukan, persetujuan ditolak supaya perubahan itu tidak tertimpa diam-diam (spec §9 butir 4).
   */
  async apply(tx: Tx, actorAccountId: number, requestId: number) {
    const change = await load(tx, requestId);
    if (!change) return fail(404, 'Isi pengajuan tidak ditemukan.');
    if (change.appliedAt) return fail(409, 'Perubahan ini sudah diterapkan.');
    if (!(await lockEmployee(tx, change.employeeId))) return fail(404, 'Karyawan tidak ditemukan.');
    const [current] = await tx.select().from(employees).where(eq(employees.id, change.employeeId));
    const fields = employeeKeys(change.after);
    const stale = fields.filter((field) => ((current[field] as string | null) ?? null) !== (change.before[field] ?? null));
    if (stale.length) {
      return fail(409, 'Data sudah berubah sejak diajukan. Tolak pengajuan ini dan minta diajukan ulang.');
    }
    // Nama wajib terisi dan jenis kelamin sah sudah diperiksa saat diajukan (cleanPersonFields).
    if (fields.length) {
      const set = Object.fromEntries(fields.map((field) => [field, change.after[field] ?? null])) as Partial<typeof employees.$inferInsert>;
      await tx.update(employees).set({ ...set, updatedAt: new Date() }).where(eq(employees.id, change.employeeId));
    }
    await tx.update(identityChanges).set({ appliedAt: new Date() }).where(eq(identityChanges.requestId, requestId));
    await recordAudit(tx, {
      actorAccountId, entity: 'employee', entityId: change.employeeId, action: 'identity_change.apply',
      before: change.before, after: change.after, reason: `Pengajuan PJ-${requestId}`,
    });
    const newEmail = change.after.loginEmail;
    if (Object.hasOwn(change.after, LOGIN_EMAIL) && newEmail) {
      // Akun pusat di langkah terakhir: gagal → seluruh persetujuan dibatalkan (mesin pengajuan rollback). Bila akun pusat
      // sudah berganti tetapi simpan HRIS gagal sesudahnya, ACC ulang aman (email sudah sama → tidak diubah lagi).
      const auth = getAuthSql();
      const account = await findEmployeeAccount(auth, change.employeeId);
      if (!account) return fail(409, 'Karyawan ini belum punya akun masuk yang tertaut. Email login tidak bisa diganti.');
      const changed = await changeLoginEmail(auth, {
        accountId: account.accountId, employeeId: change.employeeId, loginEmail: newEmail,
        expectedCurrent: change.before.loginEmail ?? null, actorAccountId, reference: `PJ-${requestId}`,
      });
      if (!changed.ok) {
        if (changed.code === 'EMAIL_TAKEN') return fail(409, `${newEmail} keburu dipakai akun lain. Tolak pengajuan ini dan minta diajukan ulang dengan email lain.`);
        if (changed.code === 'LOGIN_EMAIL_STALE') return fail(409, 'Email login sudah berubah sejak diajukan. Tolak pengajuan ini dan minta diajukan ulang.');
        if (changed.code === 'SELF_FORBIDDEN') return fail(403, 'Email login sendiri tidak bisa disetujui sendiri.');
        return fail(409, `Akun pusat menolak: ${changed.error}`);
      }
      return { ok: true as const, effect: `${summary(Object.keys(change.after) as ChangeKey[])} sudah diganti. Masuk HRIS dan kasir sekarang memakai ${newEmail}; email lama tidak berlaku lagi.` };
    }
    return { ok: true as const, effect: `${summary(fields)} sudah diganti.` };
  },

  async effectPreview(requestId: number) {
    const change = await load(db, requestId);
    if (!change) return '';
    const parts = (Object.keys(change.after) as ChangeKey[])
      .map((field) => `${LABELS[field]} menjadi "${display(field, change.after[field] ?? null, true) ?? 'kosong'}"`);
    const note = Object.hasOwn(change.after, LOGIN_EMAIL) ? ' Email login lama langsung tidak bisa dipakai masuk.' : '';
    return `Data karyawan langsung diganti: ${parts.join(', ')}.${note}`;
  },

  async describe(requestId: number, reveal: boolean) {
    const change = await load(db, requestId);
    if (!change) return [];
    return (Object.keys(change.after) as ChangeKey[]).map((field) => ({
      label: LABELS[field],
      before: display(field, change.before[field] ?? null, reveal),
      after: display(field, change.after[field] ?? null, reveal),
    }));
  },

  async resubmitValues(requestId: number) {
    const change = await load(db, requestId);
    return change ? { ...change.after } : null;
  },
};

/** Nilai identitas sekarang (isian Ajukan perubahan) + email login; rekening utuh karena milik orang itu sendiri. */
export async function ownIdentityValues(actor: Actor | null): Promise<Record<ChangeKey, string | null> | null> {
  if (!actor) return null;
  const [row] = await db.select().from(employees).where(eq(employees.id, actor.personId));
  if (!row) return null;
  return { ...(pick(row, [...IDENTITY_FIELDS]) as Record<IdentityField, string | null>), loginEmail: await currentLoginEmail(actor.accountId) };
}

/** Email login akun yang sedang masuk, untuk Profil Saya. */
export async function ownLoginEmail(actor: Actor | null): Promise<string | null> {
  return actor ? await currentLoginEmail(actor.accountId) : null;
}

/**
 * Karyawan yang namanya baru saja diganti oleh pengajuan ini (sudah diterapkan), atau null bila pengajuan ini bukan
 * Ubah data diri yang mengganti nama. Dipakai app/ untuk mengikutkan nama di kasir (foto profil Tahap 3).
 */
export async function appliedNameChange(requestId: number): Promise<number | null> {
  const change = await load(db, requestId);
  return change?.appliedAt && Object.hasOwn(change.after, 'name') ? change.employeeId : null;
}
