import { and, asc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { approveLoginEmail, createRegistrantAccount, loginIdentities, takenLoginIdentities, type LoginIdentity } from '@petshop/auth';
import { employees, onboardingSubmissions, placements } from '@petshop/hris-db/schema/employees';
import { getAuthSql } from '@/lib/auth';
import { db } from '@/lib/db';
import { can, getOrgLookup, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { saveOnboardingPhoto, saveRegistrationPhoto } from '@/modules/files';
import { isIsoDate, todayWib } from '../rules/dates';
import { cleanPersonFields, type PersonField } from '../rules/fields';
import { WORK_STATUSES, type WorkStatus } from '../rules/history';
import {
  ONBOARDING_FIELD_LABELS, firstMissingField, formatPersonName, proposeLoginEmail, type ApplicantSnapshot, type OnboardingField,
  type OnboardingStatus,
} from '../rules/onboarding';
import { isUniqueViolation } from './employees';

/*
 * Formulir data karyawan wajib + email login baru @hammielion.com (keputusan owner 2026-12-02).
 * Karyawan mengisi lewat sesi pusat yang BELUM bertaut HRIS; Owner/GM menyetujui → data karyawan, penempatan,
 * tautan HRIS, dan email login baru dibuat. Email itu hanya nama login: tidak ada email yang dikirim.
 */

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });

/** Baris formulir tanpa hash password pendaftar (untuk layar dan riwayat). */
function withoutHash<T extends { registrationPasswordHash: string | null }>(row: T): Omit<T, 'registrationPasswordHash'> {
  const copy: Partial<T> = { ...row };
  delete copy.registrationPasswordHash;
  return copy as Omit<T, 'registrationPasswordHash'>;
}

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
  // Tanggal mulai bekerja diperiksa tersendiri di bawah (format tanggal), jadi dilewati di sini.
  const missing = firstMissingField({ ...values, joinedOn: 'diperiksa-di-bawah' } as Partial<Record<OnboardingField, unknown>>);
  if (missing) return { ok: false, error: `${ONBOARDING_FIELD_LABELS[missing]} wajib diisi.` };
  if (String(values.birthDate) >= todayWib()) return { ok: false, error: 'Tanggal lahir tidak valid.' };
  const joinedOn = typeof input.joinedOn === 'string' ? input.joinedOn.trim() : '';
  if (!isIsoDate(joinedOn)) return { ok: false, error: `${ONBOARDING_FIELD_LABELS.joinedOn} wajib diisi.` };
  if (joinedOn > todayWib()) return { ok: false, error: 'Tanggal mulai bekerja tidak boleh di masa depan.' };
  if (joinedOn <= String(values.birthDate)) return { ok: false, error: 'Tanggal mulai bekerja harus sesudah tanggal lahir.' };
  values.joinedOn = joinedOn;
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
  return await insertSubmission({ accountId, passwordHash: null, photoFileId: saved.data.id, values: cleaned.values });
}

/** Pelamar kerja Diterima yang mengisi lewat link pribadinya (owner 2026-12-07). Foto lamaran dipakai bila tidak diganti. */
export type HireApplicant = { jobApplicationId: number; snapshot: ApplicantSnapshot; photoFileId: string };

/**
 * Pendaftaran lewat link (karyawan tanpa akun kasir, atau pelamar Diterima lewat link pribadinya). Pemanggil sudah
 * memeriksa link berlaku dan batas percobaan. Akun pusat BELUM dibuat: password di-hash dan disimpan sampai Owner/GM menyetujui.
 */
export async function submitRegistrationForm(
  input: Record<string, unknown>, passwordHash: string, photo: File | null, applicant: HireApplicant | null = null,
): Promise<ServiceResult<{ proposedLoginEmail: string; name: string }>> {
  const cleaned = await cleanSubmission(input);
  if (!cleaned.ok) return fail(400, cleaned.error);
  const duplicate = await duplicateProblem(cleaned.values, null);
  if (duplicate) return fail(409, duplicate);
  let photoFileId = applicant?.photoFileId ?? null;
  if (photo) {
    const saved = await saveRegistrationPhoto(photo);
    if (!saved.ok) return saved;
    photoFileId = saved.data.id;
  }
  if (!photoFileId) return fail(400, 'Foto karyawan (wajah) wajib dilampirkan.');
  return await insertSubmission({ accountId: null, passwordHash, photoFileId, values: cleaned.values, applicant });
}

async function insertSubmission(input: {
  accountId: number | null; passwordHash: string | null; photoFileId: string; values: CleanValues; applicant?: HireApplicant | null;
}): Promise<ServiceResult<{ proposedLoginEmail: string; name: string }>> {
  // Dua kali coba: bila dua orang bernama sama mengirim bersamaan, yang kedua mendapat angka berikutnya.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const email = await proposalFor(String(input.values.name), null);
    if (!email) return fail(400, 'Nama harus berisi huruf supaya email login bisa dibuat.');
    try {
      return await db.transaction(async (tx) => {
        const [row] = await tx.insert(onboardingSubmissions).values({
          ...valuesForRow(input.values), accountId: input.accountId, viaRegistration: input.accountId == null,
          registrationPasswordHash: input.passwordHash, photoFileId: input.photoFileId, proposedLoginEmail: email,
          jobApplicationId: input.applicant?.jobApplicationId ?? null, applicantSnapshot: input.applicant?.snapshot ?? null,
          updatedByAccountId: input.accountId,
        }).returning();
        const shown = withoutHash(row);
        await recordAudit(tx, {
          // Pendaftar lewat link belum punya akun: dicatat sebagai proses "pendaftaran-publik"/"pendaftaran-pelamar".
          actorAccountId: input.accountId,
          jobName: input.accountId != null ? undefined : input.applicant ? 'pendaftaran-pelamar' : 'pendaftaran-publik',
          entity: 'onboarding', entityId: row.id, action: input.accountId == null ? 'register' : 'submit',
          after: { ...shown, bankAccountNumber: '(disamarkan)' },
        });
        return { ok: true as const, data: { proposedLoginEmail: email, name: row.name } };
      });
    } catch (error) {
      if (isUniqueViolation(error, 'onboarding_submissions_login_email_unique') && attempt === 0) continue;
      if (isUniqueViolation(error, 'onboarding_submissions_account_unique')) return fail(409, 'Formulir sudah dikirim.');
      if (isUniqueViolation(error, 'onboarding_submissions_job_application_unique')) {
        return fail(409, 'Data karyawan dari link ini sudah terkirim. Tunggu persetujuan Owner/GM.');
      }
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
    bankAccountHolder: String(values.bankAccountHolder), branchId: values.branchId, joinedOn: String(values.joinedOn),
  };
}

export type OnboardingRow = Omit<typeof onboardingSubmissions.$inferSelect, 'registrationPasswordHash'> & {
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
  const identities = await loginIdentities(getAuthSql(), rows.flatMap((r) => (r.accountId == null ? [] : [r.accountId])));
  const order: Record<OnboardingStatus, number> = { PENDING: 0, NEEDS_FIX: 1, APPROVED: 2 };
  return {
    ok: true,
    data: rows.map((full) => {
      const row = withoutHash(full);
      const identity = row.accountId == null ? null : identities.get(row.accountId) ?? null;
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
  // Pendaftar lewat link: akun pusat dibuat dulu (belum bisa dipakai masuk), id-nya disimpan supaya dipakai ulang
  // bila langkah berikutnya gagal. Email login + tautan HRIS dipasang di transaksi di bawah.
  const [pending] = await db.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.id, id));
  if (!pending) return fail(404, 'Formulir tidak ditemukan.');
  if (pending.status !== 'PENDING') {
    return fail(409, pending.status === 'APPROVED' ? 'Formulir sudah disetujui.' : 'Formulir sedang diperbaiki HR.');
  }
  if (pending.accountId == null) {
    if (!pending.registrationPasswordHash) return fail(409, 'Data pendaftar tidak lengkap. Tolak pendaftaran ini dan minta daftar ulang.');
    const made = await createRegistrantAccount(auth, { passwordHash: pending.registrationPasswordHash, actorAccountId: actor.accountId });
    if (!made.ok) return fail(409, `Akun pusat menolak: ${made.error}`);
    await db.update(onboardingSubmissions).set({ accountId: made.accountId })
      .where(and(eq(onboardingSubmissions.id, id), isNull(onboardingSubmissions.accountId)));
  }
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.id, id)).for('update');
      if (!row) return fail(404, 'Formulir tidak ditemukan.');
      if (row.accountId == null) return fail(409, 'Akun pendaftar belum siap, coba setujui lagi.');
      const accountId = row.accountId;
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
        after: { employeeId: created.id, code: created.code, placement, loginEmail: row.proposedLoginEmail, viaRegistration: row.viaRegistration },
      });
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'employee', entityId: created.id, action: 'create',
        after: { employee: { ...created, bankAccountNumber: '(disamarkan)' }, placement, source: 'onboarding' },
      });
      // Langkah akun pusat di akhir: gagal (mis. email keburu dipakai) → lempar supaya data karyawan ikut batal.
      const linked = await approveLoginEmail(auth, {
        accountId, employeeId: created.id, loginEmail: row.proposedLoginEmail, actorAccountId: actor.accountId,
      });
      if (!linked.ok) throw new ApprovalAuthError(linked.code, linked.error);
      // Password sudah ada di akun pusat: salinan hash di HRIS tidak diperlukan lagi.
      if (row.registrationPasswordHash) {
        await tx.update(onboardingSubmissions).set({ registrationPasswordHash: null }).where(eq(onboardingSubmissions.id, id));
      }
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
  if (!row || row.status !== 'APPROVED' || !row.employeeId || row.accountId == null) return fail(404, 'Formulir disetujui tidak ditemukan.');
  const linked = await approveLoginEmail(getAuthSql(), {
    accountId: row.accountId, employeeId: row.employeeId, loginEmail: row.proposedLoginEmail, actorAccountId: actor.accountId,
  });
  if (!linked.ok) return fail(409, linked.error);
  return { ok: true, data: { loginEmail: row.proposedLoginEmail } };
}

/**
 * Tolak pendaftaran lewat link (mis. bukan karyawan, daftar ganda). Hanya pendaftar yang belum disetujui; datanya dihapus,
 * isinya tetap tersimpan di riwayat (rekening disamarkan). Formulir dari akun kasir tidak ditolak, cukup "Tandai salah".
 */
export async function rejectRegistration(actor: Actor | null, id: number, reason: unknown): Promise<ServiceResult<{ id: number }>> {
  if (!actor || !can(actor, 'onboarding.decide')) return fail(403, 'Hanya Owner/GM yang bisa menolak pendaftaran.');
  const text = typeof reason === 'string' ? reason.trim().replace(/\s+/g, ' ').slice(0, 500) : '';
  if (text.length < 5) return fail(400, 'Tulis alasan penolakan (paling sedikit 5 huruf).');
  return await db.transaction(async (tx) => {
    const [row] = await tx.select().from(onboardingSubmissions).where(eq(onboardingSubmissions.id, id)).for('update');
    if (!row) return fail(404, 'Pendaftaran tidak ditemukan.');
    if (!row.viaRegistration) return fail(409, 'Formulir dari akun kasir tidak bisa ditolak; gunakan "Tandai salah".');
    if (row.status === 'APPROVED') return fail(409, 'Pendaftaran sudah disetujui.');
    await tx.delete(onboardingSubmissions).where(eq(onboardingSubmissions.id, id));
    const shown = withoutHash(row);
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'onboarding', entityId: id, action: 'reject_registration', reason: text,
      before: { ...shown, bankAccountNumber: '(disamarkan)' },
    });
    return { ok: true as const, data: { id } };
  });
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
        before: { ...locked, registrationPasswordHash: undefined, bankAccountNumber: '(disamarkan)' },
        after: { ...after, registrationPasswordHash: undefined, bankAccountNumber: '(disamarkan)' },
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

/** Keadaan formulir data karyawan per lamaran (untuk daftar Pelamar Kerja). Lamaran tanpa formulir tidak ada di peta. */
export type HireSubmissionState = { status: OnboardingStatus; employeeCode: string | null };

export async function hireSubmissionStates(applicationIds: readonly number[]): Promise<Map<number, HireSubmissionState>> {
  const map = new Map<number, HireSubmissionState>();
  if (!applicationIds.length) return map;
  const rows = await db.select({
    applicationId: onboardingSubmissions.jobApplicationId, status: onboardingSubmissions.status, code: employees.code,
  }).from(onboardingSubmissions)
    .leftJoin(employees, eq(employees.id, onboardingSubmissions.employeeId))
    .where(inArray(onboardingSubmissions.jobApplicationId, [...applicationIds]));
  for (const row of rows) if (row.applicationId != null) map.set(row.applicationId, { status: row.status, employeeCode: row.code ?? null });
  return map;
}
