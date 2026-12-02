import { and, asc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { approveLoginEmail, loginIdentities, takenLoginIdentities, type LoginIdentity } from '@petshop/auth';
import { employees, onboardingSubmissions, placements } from '@petshop/hris-db/schema/employees';
import { getAuthSql } from '@/lib/auth';
import { db } from '@/lib/db';
import { can, getOrgLookup, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { saveOnboardingPhoto } from '@/modules/files';
import { isIsoDate, todayWib } from '../rules/dates';
import { cleanPersonFields, type PersonField } from '../rules/fields';
import { WORK_STATUSES, type WorkStatus } from '../rules/history';
import {
  ONBOARDING_FIELD_LABELS, firstMissingField, formatPersonName, proposeLoginEmail, type OnboardingField, type OnboardingStatus,
} from '../rules/onboarding';
import { isUniqueViolation } from './employees';

/*
 * Formulir data karyawan wajib + email login baru @hammielion.com (keputusan owner 2026-12-02).
 * Karyawan mengisi lewat sesi pusat yang BELUM bertaut HRIS; Owner/GM menyetujui → data karyawan, penempatan,
 * tautan HRIS, dan email login baru dibuat. Email itu hanya nama login: tidak ada email yang dikirim.
 */

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });

const PERSON_PART: readonly PersonField[] = [
  'birthPlace', 'birthDate', 'gender', 'religion', 'maritalStatus', 'dependents', 'education', 'nationalId', 'phone', 'address',
  'emergencyContactName', 'emergencyContactPhone', 'emergencyContactRelation', 'bankName', 'bankAccountNumber', 'bankAccountHolder',
];

type CleanValues = Record<OnboardingField, string | number> & { branchId: number };

/** Memeriksa isian formulir: semua wajib, nama dirapikan, aturan kolom sama dengan data karyawan. */
async function cleanSubmission(input: Record<string, unknown>): Promise<{ ok: true; values: CleanValues } | { ok: false; error: string }> {
  const name = formatPersonName(input.name);
  if (!name) return { ok: false, error: 'Nama lengkap wajib diisi (2–100 karakter).' };
  const dependents = typeof input.dependents === 'string' && input.dependents.trim() !== '' ? Number(input.dependents) : input.dependents;
  const fields = cleanPersonFields({ ...input, dependents }, PERSON_PART);
  if (!fields.ok) return fields;
  const values = { name, ...fields.values } as Record<string, unknown>;
  const missing = firstMissingField(values as Partial<Record<OnboardingField, unknown>>);
  if (missing) return { ok: false, error: `${ONBOARDING_FIELD_LABELS[missing]} wajib diisi.` };
  if (String(values.birthDate) >= todayWib()) return { ok: false, error: 'Tanggal lahir tidak valid.' };
  const branchId = Number(input.branchId);
  const org = await getOrgLookup();
  if (!org.branches.some((b) => b.id === branchId && b.active)) return { ok: false, error: 'Pilih cabang penempatan.' };
  return { ok: true, values: { ...(values as Record<OnboardingField, string | number>), branchId } };
}

/** NIK/HP sudah dipakai karyawan lain atau formulir lain (mis. satu orang dengan dua akun). */
async function duplicateProblem(values: CleanValues, exceptId: number | null): Promise<string | null> {
  const [employee] = await db.select({ nik: employees.nationalId, phone: employees.phone }).from(employees)
    .where(or(eq(employees.nationalId, String(values.nationalId)), eq(employees.phone, String(values.phone)))).limit(1);
  const [submission] = await db.select({ nik: onboardingSubmissions.nationalId, phone: onboardingSubmissions.phone })
    .from(onboardingSubmissions)
    .where(and(
      or(eq(onboardingSubmissions.nationalId, String(values.nationalId)), eq(onboardingSubmissions.phone, String(values.phone))),
      exceptId ? ne(onboardingSubmissions.id, exceptId) : undefined,
    )).limit(1);
  const hit = employee ?? submission;
  if (!hit) return null;
  return hit.nik === values.nationalId
    ? 'NIK ini sudah terdaftar. Bila Anda punya dua akun, cukup isi dari salah satu; hubungi HR.'
    : 'Nomor HP ini sudah terdaftar atas nama orang lain. Hubungi HR.';
}

/** Usulan email unik dari nama; memperhitungkan akun pusat dan formulir lain yang belum disetujui. */
async function proposalFor(name: string, exceptId: number | null): Promise<string | null> {
  const taken = await takenLoginIdentities(getAuthSql());
  const rows = await db.select({ email: onboardingSubmissions.proposedLoginEmail, id: onboardingSubmissions.id }).from(onboardingSubmissions);
  for (const row of rows) if (row.id !== exceptId) taken.add(row.email);
  return proposeLoginEmail(name, (email) => taken.has(email));
}

export type OwnOnboarding = {
  id: number; status: OnboardingStatus; name: string; proposedLoginEmail: string; submittedAt: string;
};

/** Formulir milik akun ini (null = belum mengisi). */
export async function ownOnboarding(accountId: number): Promise<OwnOnboarding | null> {
  const [row] = await db.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.accountId, accountId));
  if (!row) return null;
  return {
    id: row.id, status: row.status, name: row.name, proposedLoginEmail: row.proposedLoginEmail,
    submittedAt: row.submittedAt.toISOString(),
  };
}

/**
 * Kirim formulir (sekali). Pemanggil sudah memastikan sesi pusat sah dan akun wajib mengisi (`mayOnboardHris`).
 * Foto wajah wajib (galeri boleh); TANPA foto rekening (keputusan owner).
 */
export async function submitOnboarding(accountId: number, input: Record<string, unknown>, photo: File | null)
  : Promise<ServiceResult<{ proposedLoginEmail: string; name: string }>> {
  if (await ownOnboarding(accountId)) return fail(409, 'Formulir sudah dikirim. Tunggu persetujuan Owner/GM.');
  const cleaned = await cleanSubmission(input);
  if (!cleaned.ok) return fail(400, cleaned.error);
  const duplicate = await duplicateProblem(cleaned.values, null);
  if (duplicate) return fail(409, duplicate);
  if (!photo) return fail(400, 'Foto karyawan (wajah) wajib dilampirkan.');
  const saved = await saveOnboardingPhoto(accountId, photo);
  if (!saved.ok) return saved;
  // Dua kali coba: bila dua orang bernama sama mengirim bersamaan, yang kedua mendapat angka berikutnya.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const email = await proposalFor(String(cleaned.values.name), null);
    if (!email) return fail(400, 'Nama harus berisi huruf supaya email login bisa dibuat.');
    try {
      return await db.transaction(async (tx) => {
        const [row] = await tx.insert(onboardingSubmissions).values({
          ...valuesForRow(cleaned.values), accountId, photoFileId: saved.data.id, proposedLoginEmail: email, updatedByAccountId: accountId,
        }).returning();
        await recordAudit(tx, {
          actorAccountId: accountId, entity: 'onboarding', entityId: row.id, action: 'submit',
          after: { ...row, bankAccountNumber: '(disamarkan)' },
        });
        return { ok: true as const, data: { proposedLoginEmail: email, name: row.name } };
      });
    } catch (error) {
      if (isUniqueViolation(error, 'onboarding_submissions_login_email_unique') && attempt === 0) continue;
      if (isUniqueViolation(error, 'onboarding_submissions_account_unique')) return fail(409, 'Formulir sudah dikirim.');
      if (isUniqueViolation(error, 'onboarding_submissions_national_id_unique')) return fail(409, 'NIK ini sudah terdaftar. Hubungi HR.');
      if (isUniqueViolation(error, 'onboarding_submissions_phone_unique')) return fail(409, 'Nomor HP ini sudah terdaftar. Hubungi HR.');
      throw error;
    }
  }
  return fail(409, 'Email login bentrok, silakan kirim ulang.');
}

function valuesForRow(values: CleanValues) {
  return {
    name: String(values.name), birthPlace: String(values.birthPlace), birthDate: String(values.birthDate),
    gender: values.gender as 'MALE' | 'FEMALE', religion: String(values.religion), maritalStatus: String(values.maritalStatus),
    dependents: Number(values.dependents), education: String(values.education), nationalId: String(values.nationalId),
    phone: String(values.phone), address: String(values.address), emergencyContactName: String(values.emergencyContactName),
    emergencyContactPhone: String(values.emergencyContactPhone), emergencyContactRelation: String(values.emergencyContactRelation),
    bankName: String(values.bankName), bankAccountNumber: String(values.bankAccountNumber),
    bankAccountHolder: String(values.bankAccountHolder), branchId: values.branchId,
  };
}

export type OnboardingRow = typeof onboardingSubmissions.$inferSelect & {
  branchName: string; identity: LoginIdentity | null;
  /** Disetujui tetapi tautan/email di akun pusat belum lengkap (gagal di tengah) → tombol "Selesaikan". */
  needsCompletion: boolean;
};

const mayReview = (actor: Actor | null) => !!actor && (can(actor, 'onboarding.decide') || can(actor, 'onboarding.correct'));

/** Halaman periksa: antrean menunggu + diperbaiki HR, lalu yang sudah disetujui. */
export async function listOnboarding(actor: Actor | null): Promise<ServiceResult<OnboardingRow[]>> {
  if (!mayReview(actor)) return fail(403, 'Anda tidak berhak melihat formulir data karyawan.');
  const rows = await db.select().from(onboardingSubmissions).orderBy(asc(onboardingSubmissions.submittedAt));
  const org = await getOrgLookup();
  const identities = await loginIdentities(getAuthSql(), rows.map((r) => r.accountId));
  const order: Record<OnboardingStatus, number> = { PENDING: 0, NEEDS_FIX: 1, APPROVED: 2 };
  return {
    ok: true,
    data: rows.map((row) => {
      const identity = identities.get(row.accountId) ?? null;
      return {
        ...row,
        branchName: org.branches.find((b) => b.id === row.branchId)?.name ?? '—',
        identity,
        needsCompletion: row.status === 'APPROVED' && !!identity && (!identity.hasHrisLink || identity.loginEmail !== row.proposedLoginEmail),
      };
    }).sort((a, b) => order[a.status] - order[b.status]),
  };
}

export type ApproveInput = { positionId: number; workStatus: WorkStatus; joinedOn: string; branchId: number };

/**
 * Setuju (Owner/GM, dan jabatan berhak penuh lain): data karyawan + penempatan awal dibuat, formulir jadi DISETUJUI,
 * lalu di akun pusat tautan HRIS + email login baru berlaku. Bila langkah akun pusat gagal, semuanya dibatalkan.
 */
export async function approveOnboarding(actor: Actor | null, id: number, input: ApproveInput)
  : Promise<ServiceResult<{ employeeId: number; loginEmail: string }>> {
  if (!actor || !can(actor, 'onboarding.decide')) return fail(403, 'Hanya Owner/GM yang bisa menyetujui formulir.');
  if (!isIsoDate(input.joinedOn) || input.joinedOn > todayWib()) return fail(400, 'Tanggal masuk wajib diisi dan tidak boleh di masa depan.');
  if (!WORK_STATUSES.includes(input.workStatus)) return fail(400, 'Pilih status kerja.');
  const org = await getOrgLookup();
  const branch = org.branches.find((b) => b.id === Number(input.branchId));
  const position = org.positions.find((p) => p.id === Number(input.positionId));
  if (!branch?.active) return fail(400, 'Pilih cabang yang aktif.');
  if (!position?.active) return fail(400, 'Pilih jabatan.');
  const auth = getAuthSql();
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.id, id)).for('update');
      if (!row) return fail(404, 'Formulir tidak ditemukan.');
      if (row.accountId === actor.accountId) return fail(403, 'Formulir sendiri tidak bisa disetujui sendiri.');
      if (row.status !== 'PENDING') return fail(409, row.status === 'APPROVED' ? 'Formulir sudah disetujui.' : 'Formulir sedang diperbaiki HR.');
      const [created] = await tx.insert(employees).values({
        name: row.name, birthPlace: row.birthPlace, birthDate: row.birthDate, gender: row.gender, religion: row.religion,
        maritalStatus: row.maritalStatus, dependents: row.dependents, education: row.education, nationalId: row.nationalId,
        phone: row.phone, address: row.address, emergencyContactName: row.emergencyContactName,
        emergencyContactPhone: row.emergencyContactPhone, emergencyContactRelation: row.emergencyContactRelation,
        bankName: row.bankName, bankAccountNumber: row.bankAccountNumber, bankAccountHolder: row.bankAccountHolder,
        photoFileId: row.photoFileId, code: sql`hris.next_employee_code()`, joinedOn: input.joinedOn, source: 'HRIS',
        createdByAccountId: actor.accountId,
      }).returning();
      const [placement] = await tx.insert(placements).values({
        employeeId: created.id, kind: 'INITIAL', branchId: branch.id, positionId: position.id, workStatus: input.workStatus,
        effectiveFrom: input.joinedOn, reason: 'Formulir data karyawan disetujui.', createdByAccountId: actor.accountId,
      }).returning();
      const now = new Date();
      await tx.update(onboardingSubmissions).set({
        status: 'APPROVED', employeeId: created.id, decidedByAccountId: actor.accountId, decidedAt: now, branchId: branch.id,
        updatedByAccountId: actor.accountId, updatedAt: now,
      }).where(eq(onboardingSubmissions.id, id));
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'onboarding', entityId: id, action: 'approve',
        after: { employeeId: created.id, code: created.code, placement, loginEmail: row.proposedLoginEmail },
      });
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'employee', entityId: created.id, action: 'create',
        after: { employee: { ...created, bankAccountNumber: '(disamarkan)' }, placement, source: 'onboarding' },
      });
      // Langkah akun pusat di akhir: gagal (mis. email keburu dipakai) → lempar supaya data karyawan ikut batal.
      const linked = await approveLoginEmail(auth, {
        accountId: row.accountId, employeeId: created.id, loginEmail: row.proposedLoginEmail, actorAccountId: actor.accountId,
      });
      if (!linked.ok) throw new ApprovalAuthError(linked.code, linked.error);
      return { ok: true as const, data: { employeeId: created.id, loginEmail: row.proposedLoginEmail } };
    });
  } catch (error) {
    if (error instanceof ApprovalAuthError) {
      return error.code === 'EMAIL_TAKEN'
        ? fail(409, 'Email usulan ternyata sudah dipakai akun lain. Minta HR memperbaiki nama/email lewat "Tandai salah".')
        : fail(409, `Akun pusat menolak: ${error.message}`);
    }
    if (isUniqueViolation(error, 'employees_phone_unique')) return fail(409, 'Nomor HP sudah dipakai karyawan lain.');
    if (isUniqueViolation(error, 'employees_national_id_unique')) return fail(409, 'NIK sudah dipakai karyawan lain.');
    throw error;
  }
}

class ApprovalAuthError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

/**
 * Pengaman langka: data HRIS sudah tersimpan tetapi akun pusat belum (mis. putus koneksi di antara dua langkah).
 * Mengulang langkah akun pusat; aman diulang.
 */
export async function completeOnboarding(actor: Actor | null, id: number): Promise<ServiceResult<{ loginEmail: string }>> {
  if (!actor || !can(actor, 'onboarding.decide')) return fail(403, 'Hanya Owner/GM yang bisa menyelesaikan persetujuan.');
  const [row] = await db.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.id, id));
  if (!row || row.status !== 'APPROVED' || !row.employeeId) return fail(404, 'Formulir disetujui tidak ditemukan.');
  const linked = await approveLoginEmail(getAuthSql(), {
    accountId: row.accountId, employeeId: row.employeeId, loginEmail: row.proposedLoginEmail, actorAccountId: actor.accountId,
  });
  if (!linked.ok) return fail(409, linked.error);
  return { ok: true, data: { loginEmail: row.proposedLoginEmail } };
}

/** "Salah" → HR yang memperbaiki (keputusan owner). Catatan wajib supaya HR tahu apa yang salah. */
export async function markOnboardingNeedsFix(actor: Actor | null, id: number, note: unknown): Promise<ServiceResult<{ id: number }>> {
  if (!actor || !can(actor, 'onboarding.decide')) return fail(403, 'Hanya Owner/GM yang bisa menandai formulir salah.');
  const text = typeof note === 'string' ? note.trim().replace(/\s+/g, ' ').slice(0, 500) : '';
  if (text.length < 5) return fail(400, 'Tulis apa yang salah (paling sedikit 5 huruf) supaya HR bisa memperbaiki.');
  return await db.transaction(async (tx) => {
    const [row] = await tx.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.id, id)).for('update');
    if (!row) return fail(404, 'Formulir tidak ditemukan.');
    if (row.status !== 'PENDING') return fail(409, 'Hanya formulir yang menunggu persetujuan yang bisa ditandai salah.');
    await tx.update(onboardingSubmissions).set({ status: 'NEEDS_FIX', fixNote: text, updatedByAccountId: actor.accountId, updatedAt: new Date() })
      .where(eq(onboardingSubmissions.id, id));
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'onboarding', entityId: id, action: 'needs_fix', reason: text });
    return { ok: true as const, data: { id } };
  });
}

/**
 * HR memperbaiki isian (formulir menunggu atau ditandai salah), lalu formulir kembali "Menunggu persetujuan".
 * Nama berubah → usulan email dihitung ulang. HR memberi tahu karyawannya sendiri.
 */
export async function correctOnboarding(actor: Actor | null, id: number, input: Record<string, unknown>, photo: File | null)
  : Promise<ServiceResult<{ proposedLoginEmail: string }>> {
  if (!actor || !(can(actor, 'onboarding.correct') || can(actor, 'onboarding.decide'))) {
    return fail(403, 'Anda tidak berhak memperbaiki formulir data karyawan.');
  }
  const [current] = await db.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.id, id));
  if (!current) return fail(404, 'Formulir tidak ditemukan.');
  if (current.status === 'APPROVED') return fail(409, 'Formulir sudah disetujui; ubah lewat data karyawan.');
  const cleaned = await cleanSubmission(input);
  if (!cleaned.ok) return fail(400, cleaned.error);
  const duplicate = await duplicateProblem(cleaned.values, id);
  if (duplicate) return fail(409, duplicate);
  let photoFileId = current.photoFileId;
  if (photo) {
    const saved = await saveOnboardingPhoto(actor.accountId, photo);
    if (!saved.ok) return saved;
    photoFileId = saved.data.id;
  }
  const email = cleaned.values.name === current.name ? current.proposedLoginEmail : await proposalFor(String(cleaned.values.name), id);
  if (!email) return fail(400, 'Nama harus berisi huruf supaya email login bisa dibuat.');
  try {
    return await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.id, id)).for('update');
      if (!locked || locked.status === 'APPROVED') return fail(409, 'Formulir sudah disetujui.');
      const [after] = await tx.update(onboardingSubmissions).set({
        ...valuesForRow(cleaned.values), photoFileId, proposedLoginEmail: email, status: 'PENDING', fixNote: null,
        updatedByAccountId: actor.accountId, updatedAt: new Date(),
      }).where(eq(onboardingSubmissions.id, id)).returning();
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'onboarding', entityId: id, action: 'correct',
        before: { ...locked, bankAccountNumber: '(disamarkan)' }, after: { ...after, bankAccountNumber: '(disamarkan)' },
      });
      return { ok: true as const, data: { proposedLoginEmail: email } };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'onboarding_submissions_login_email_unique')) return fail(409, 'Email usulan bentrok, coba simpan lagi.');
    if (isUniqueViolation(error, 'onboarding_submissions_national_id_unique')) return fail(409, 'NIK sudah terdaftar di formulir lain.');
    if (isUniqueViolation(error, 'onboarding_submissions_phone_unique')) return fail(409, 'Nomor HP sudah terdaftar di formulir lain.');
    throw error;
  }
}

/** Pop-up sesudah disetujui: email login yang berlaku, bila belum ditutup karyawannya. */
export async function approvedEmailNotice(accountId: number): Promise<string | null> {
  const [row] = await db.select({ email: onboardingSubmissions.proposedLoginEmail }).from(onboardingSubmissions)
    .where(and(eq(onboardingSubmissions.accountId, accountId), eq(onboardingSubmissions.status, 'APPROVED'),
      sql`${onboardingSubmissions.approvedNoticeSeenAt} is null`));
  return row?.email ?? null;
}

export async function markEmailNoticeSeen(accountId: number): Promise<void> {
  await db.update(onboardingSubmissions).set({ approvedNoticeSeenAt: new Date() })
    .where(and(eq(onboardingSubmissions.accountId, accountId), eq(onboardingSubmissions.status, 'APPROVED'),
      sql`${onboardingSubmissions.approvedNoticeSeenAt} is null`));
}

/** Jumlah menunggu (angka di menu). */
export async function pendingOnboardingCount(actor: Actor | null): Promise<number> {
  if (!actor || !mayReview(actor)) return 0;
  const status = can(actor, 'onboarding.decide') ? 'PENDING' : 'NEEDS_FIX';
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(onboardingSubmissions).where(eq(onboardingSubmissions.status, status));
  return row?.n ?? 0;
}

/** Foto formulir untuk route berkas: penyetuju/HR, atau pemilik formulirnya. */
export async function onboardingPhotoAllowed(actor: Actor | null, accountId: number, fileId: string): Promise<boolean> {
  const rows = await db.select({ accountId: onboardingSubmissions.accountId }).from(onboardingSubmissions)
    .where(inArray(onboardingSubmissions.photoFileId, [fileId]));
  if (!rows.length) return false;
  return mayReview(actor) || rows.some((row) => row.accountId === accountId);
}
