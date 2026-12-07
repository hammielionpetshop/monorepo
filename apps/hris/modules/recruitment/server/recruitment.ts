import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { jobApplications, jobPosting } from '@petshop/hris-db/schema/recruitment';
import { db } from '@/lib/db';
import { can, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { hireSubmissionStates, todayWib, type HireSubmissionState } from '@/modules/employees';
import { saveRegistrationPhoto } from '@/modules/files';
import {
  APPLICANT_STATUS_TEXT, APPLICATION_STATUSES, cleanApplication, cleanPosting, cleanText, interviewInstant, isIsoDate,
  genderMismatch, genderNotice, MAX_BULK_APPLICATIONS, normalizeWhatsapp, postingOpen,
  type ApplicationStatus, type Experience, type GenderPreference, type Posting,
} from '../rules/applications';
import { newTestToken, reissueTestToken, testIncomplete, testResultsByApplication, type TestResult } from './math-test';

/*
 * Pelamar Kerja (permintaan owner 2026-12-07). Halaman lamaran & cek status tanpa masuk (link/QR umum);
 * daftar pelamar dan pengaturan lowongan hanya Owner/GM (tindakan `recruitment.manage`, ownerOnly).
 */

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });
const NO_ACCESS = 'Hanya Owner/GM yang bisa mengatur pelamar kerja.';

/** Batas lamaran berstatus Baru yang belum ditinjau; mencegah banjir lamaran palsu karena link umum. */
export const MAX_NEW_APPLICATIONS = 500;
const SUBMITS_PER_HOUR = 5;
const STATUS_CHECKS_PER_HOUR = 10;
const attempts = new Map<string, number[]>();

function throttled(key: string, limit: number, now = Date.now()): boolean {
  const hourAgo = now - 60 * 60 * 1000;
  const recent = (attempts.get(key) ?? []).filter((t) => t > hourAgo);
  if (recent.length >= limit) {
    attempts.set(key, recent);
    return true;
  }
  recent.push(now);
  attempts.set(key, recent);
  if (attempts.size > 5000) attempts.clear();
  return false;
}

/** Hanya untuk tes. */
export function resetRecruitmentThrottle(): void {
  attempts.clear();
}

const mayManage = (actor: Actor | null): actor is Actor => !!actor && can(actor, 'recruitment.manage');

function postingFromRow(row: typeof jobPosting.$inferSelect | undefined): Posting {
  return {
    opensOn: row?.opensOn ?? null,
    closesOn: row?.closesOn ?? null,
    positions: row?.positions ?? [],
    operatingHours: row?.operatingHours ?? '',
    trainingMonths: row?.trainingMonths ?? 0,
    trainingWages: row?.trainingWages ?? [],
    trainingBonus: row?.trainingBonus ?? 0,
    notes: row?.notes ?? '',
    genderPreference: (row?.genderPreference ?? 'ALL') as GenderPreference,
  };
}

async function loadPosting(): Promise<Posting> {
  const [row] = await db.select().from(jobPosting).where(eq(jobPosting.id, 1));
  return postingFromRow(row);
}

/** Halaman umum: isi penjelasan + apakah lowongan dibuka hari ini. */
export async function publicPosting(): Promise<{ posting: Posting; open: boolean; today: string }> {
  const posting = await loadPosting();
  const today = todayWib();
  return { posting, open: postingOpen(posting, today), today };
}

export async function postingSettings(actor: Actor | null): Promise<ServiceResult<{ posting: Posting; open: boolean; updatedAt: string | null }>> {
  if (!mayManage(actor)) return fail(403, NO_ACCESS);
  const [row] = await db.select().from(jobPosting).where(eq(jobPosting.id, 1));
  const posting = postingFromRow(row);
  return { ok: true, data: { posting, open: postingOpen(posting, todayWib()), updatedAt: row?.updatedAt.toISOString() ?? null } };
}

export async function savePosting(actor: Actor | null, input: Record<string, unknown>): Promise<ServiceResult<{ posting: Posting }>> {
  if (!mayManage(actor)) return fail(403, NO_ACCESS);
  const cleaned = cleanPosting(input);
  if (!cleaned.ok) return fail(400, cleaned.error);
  const next = cleaned.value;
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(jobPosting).where(eq(jobPosting.id, 1)).for('update');
    const values = { ...next, updatedByAccountId: actor.accountId, updatedAt: new Date() };
    await tx.insert(jobPosting).values({ id: 1, ...values }).onConflictDoUpdate({ target: jobPosting.id, set: values });
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'job_posting', entityId: 1, action: 'update',
      before: before ? postingFromRow(before) : null, after: next,
    });
  });
  return { ok: true, data: { posting: next } };
}

/** Kirim lamaran (tanpa sesi). Urutan: lowongan dibuka → isian → batas perangkat → antrean → lamaran ganda → foto. */
export async function submitApplication(input: {
  data: Record<string, unknown>; photo: File | null; clientKey: string;
}): Promise<ServiceResult<{ name: string; testToken: string; genderNotice: string | null }>> {
  const { posting, open, today } = await publicPosting();
  if (!open) return fail(409, 'Lowongan sedang tutup. Lamaran tidak bisa dikirim.');
  const cleaned = cleanApplication(input.data, posting.positions, today);
  if (!cleaned.ok) return fail(400, cleaned.error);
  const values = cleaned.value;
  if (!input.photo) return fail(400, 'Foto diri wajib dilampirkan.');
  // Dihitung sesudah isian lolos: salah isi yang dibetulkan pelamar tidak menghabiskan jatah kiriman.
  if (throttled(`submit|${input.clientKey}`, SUBMITS_PER_HOUR)) return fail(409, 'Terlalu banyak kiriman dari HP ini. Coba lagi 1 jam lagi.');

  const [waiting] = await db.select({ n: sql<number>`count(*)::int` }).from(jobApplications).where(eq(jobApplications.status, 'NEW'));
  if ((waiting?.n ?? 0) >= MAX_NEW_APPLICATIONS) return fail(409, 'Antrean lamaran sedang penuh. Coba lagi beberapa hari lagi.');
  const [running] = await db.select({ id: jobApplications.id }).from(jobApplications)
    .where(and(eq(jobApplications.phone, values.phone), inArray(jobApplications.status, ['NEW', 'INTERVIEW']))).limit(1);
  if (running) {
    return fail(409, 'Nomor WhatsApp ini sudah punya lamaran yang sedang diproses. Pilih "Cek status lamaran" untuk melihatnya.');
  }

  const saved = await saveRegistrationPhoto(input.photo);
  if (!saved.ok) return saved;
  const test = newTestToken();
  await db.transaction(async (tx) => {
    const [row] = await tx.insert(jobApplications).values({
      ...values, photoFileId: saved.data.id, postingSnapshot: posting, testTokenHash: test.hash, testTokenIssuedAt: new Date(),
    }).returning({ id: jobApplications.id });
    await recordAudit(tx, {
      // Pelamar tidak punya akun: dicatat sebagai proses "lamaran-publik".
      actorAccountId: null, jobName: 'lamaran-publik', entity: 'job_application', entityId: row.id, action: 'submit',
      before: null, after: { position: values.position, status: 'NEW' },
    });
  });
  return { ok: true, data: { name: values.name, testToken: test.token, genderNotice: genderNotice(posting.genderPreference, values.gender) } };
}

export type ApplicantStatusView = {
  name: string;
  position: string;
  status: ApplicationStatus;
  statusText: string;
  submittedAt: string;
  interviewAt: string | null;
  interviewPlace: string | null;
  applicantNote: string | null;
  /** Ada bila tes belum lengkap dan lamaran masih Baru: kunci untuk tombol Lanjutkan tes. */
  testToken: string | null;
};

/**
 * Cek status (tanpa sesi): nomor WA lengkap + tanggal lahir (keputusan owner 2026-12-07). Lamaran terbaru yang cocok.
 * Hanya status, jadwal interview, dan catatan untuk pelamar yang ditampilkan; alamat, foto, pengalaman tidak.
 * Pesan gagal sama untuk "nomor tidak ada" dan "tanggal lahir salah", supaya tidak bisa dipakai menebak.
 */
export async function checkApplicationStatus(input: {
  phone: unknown; birthDate: unknown; clientKey: string;
}): Promise<ServiceResult<ApplicantStatusView>> {
  if (throttled(`status|${input.clientKey}`, STATUS_CHECKS_PER_HOUR)) return fail(409, 'Terlalu banyak percobaan dari HP ini. Coba lagi 1 jam lagi.');
  const phone = normalizeWhatsapp(input.phone);
  if (!phone || !isIsoDate(input.birthDate)) return fail(404, 'Data tidak cocok. Periksa nomor WhatsApp dan tanggal lahir.');
  const [row] = await db.select().from(jobApplications)
    .where(and(eq(jobApplications.phone, phone), eq(jobApplications.birthDate, input.birthDate)))
    .orderBy(desc(jobApplications.submittedAt)).limit(1);
  if (!row) return fail(404, 'Data tidak cocok. Periksa nomor WhatsApp dan tanggal lahir.');
  const interview = row.status === 'INTERVIEW';
  const testToken = row.status === 'NEW' && (await testIncomplete(row.id)) ? await reissueTestToken(row.id) : null;
  return {
    ok: true,
    data: {
      name: row.name, position: row.position, status: row.status, statusText: APPLICANT_STATUS_TEXT[row.status],
      submittedAt: row.submittedAt.toISOString(),
      interviewAt: interview && row.interviewAt ? row.interviewAt.toISOString() : null,
      interviewPlace: interview ? row.interviewPlace : null,
      applicantNote: row.applicantNote,
      testToken,
    },
  };
}

export type ApplicationRow = {
  id: number;
  status: ApplicationStatus;
  name: string;
  birthPlace: string;
  birthDate: string;
  gender: 'MALE' | 'FEMALE';
  religion: string;
  maritalStatus: string;
  education: string;
  phone: string;
  address: string;
  position: string;
  photoFileId: string;
  noExperience: boolean;
  experiences: Experience[];
  postingSnapshot: Posting;
  interviewAt: string | null;
  interviewPlace: string | null;
  applicantNote: string | null;
  internalNote: string | null;
  submittedAt: string;
  statusChangedAt: string | null;
  /** Jenis kelamin pelamar tidak sesuai lowongan yang ia baca. */
  genderMismatch: boolean;
  /** Lamaran lain dengan nomor WA yang sama. */
  otherApplications: number;
  /** Tes matematika per bagian yang sudah dimulai (kosong = belum tes). */
  tests: TestResult[];
  /** Link pribadi data karyawan yang masih berlaku (pelamar Diterima); null = belum dibuat, kedaluwarsa, atau sudah dipakai. */
  hireLinkExpiresAt: string | null;
  /** Formulir data karyawan yang dikirim lewat link itu; null = belum mengisi. */
  hireSubmission: HireSubmissionState | null;
};

export async function listApplications(actor: Actor | null): Promise<ServiceResult<ApplicationRow[]>> {
  if (!mayManage(actor)) return fail(403, NO_ACCESS);
  const [rows, tests] = await Promise.all([
    db.select().from(jobApplications).orderBy(desc(jobApplications.submittedAt)), testResultsByApplication(),
  ]);
  const hires = await hireSubmissionStates(rows.filter((r) => r.status === 'ACCEPTED').map((r) => r.id));
  const now = Date.now();
  const perPhone = new Map<string, number>();
  for (const row of rows) perPhone.set(row.phone, (perPhone.get(row.phone) ?? 0) + 1);
  return {
    ok: true,
    data: rows.map((row) => ({
      id: row.id, status: row.status, name: row.name, birthPlace: row.birthPlace, birthDate: row.birthDate, gender: row.gender,
      religion: row.religion, maritalStatus: row.maritalStatus, education: row.education, phone: row.phone, address: row.address,
      position: row.position, photoFileId: row.photoFileId, noExperience: row.noExperience,
      experiences: (Array.isArray(row.experiences) ? row.experiences : []) as Experience[],
      postingSnapshot: row.postingSnapshot as Posting,
      interviewAt: row.interviewAt?.toISOString() ?? null, interviewPlace: row.interviewPlace,
      applicantNote: row.applicantNote, internalNote: row.internalNote,
      submittedAt: row.submittedAt.toISOString(), statusChangedAt: row.statusChangedAt?.toISOString() ?? null,
      genderMismatch: genderMismatch((row.postingSnapshot as Posting).genderPreference, row.gender),
      otherApplications: (perPhone.get(row.phone) ?? 1) - 1,
      tests: tests.get(row.id) ?? [],
      hireLinkExpiresAt: row.hireTokenExpiresAt && row.hireTokenExpiresAt.getTime() > now ? row.hireTokenExpiresAt.toISOString() : null,
      hireSubmission: hires.get(row.id) ?? null,
    })),
  };
}

/** Ubah status/jadwal/catatan satu lamaran. Dipanggil interview wajib tanggal, jam, dan tempat. */
export async function updateApplication(actor: Actor | null, input: {
  id: number; status: unknown; interviewDate?: unknown; interviewTime?: unknown; interviewPlace?: unknown;
  applicantNote?: unknown; internalNote?: unknown;
}): Promise<ServiceResult<{ id: number }>> {
  if (!mayManage(actor)) return fail(403, NO_ACCESS);
  if (!APPLICATION_STATUSES.includes(input.status as ApplicationStatus)) return fail(400, 'Status tidak dikenal.');
  const status = input.status as ApplicationStatus;
  let interviewAt: Date | null = null;
  let interviewPlace: string | null = null;
  if (status === 'INTERVIEW') {
    interviewAt = interviewInstant(input.interviewDate, input.interviewTime);
    if (!interviewAt) return fail(400, 'Tanggal dan jam interview wajib diisi.');
    interviewPlace = cleanText(input.interviewPlace, 200);
    if (!interviewPlace) return fail(400, 'Tempat interview wajib diisi.');
  }
  const applicantNote = typeof input.applicantNote === 'string' ? input.applicantNote.trim().slice(0, 1000) || null : null;
  const internalNote = typeof input.internalNote === 'string' ? input.internalNote.trim().slice(0, 2000) || null : null;

  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(jobApplications).where(eq(jobApplications.id, input.id)).for('update');
    if (!before) return fail(404, 'Lamaran tidak ditemukan.');
    const statusChanged = before.status !== status;
    // Jadwal lama disimpan bila status bukan interview, supaya riwayatnya tetap terlihat Owner/GM.
    const next = {
      status, applicantNote, internalNote,
      interviewAt: status === 'INTERVIEW' ? interviewAt : before.interviewAt,
      interviewPlace: status === 'INTERVIEW' ? interviewPlace : before.interviewPlace,
      updatedAt: new Date(),
      ...(statusChanged ? { statusChangedAt: new Date(), statusChangedByAccountId: actor.accountId } : {}),
    };
    await tx.update(jobApplications).set(next).where(eq(jobApplications.id, input.id));
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'job_application', entityId: input.id, action: statusChanged ? 'status' : 'update',
      before: {
        status: before.status, interviewAt: before.interviewAt?.toISOString() ?? null, interviewPlace: before.interviewPlace,
        applicantNote: before.applicantNote, internalNote: before.internalNote,
      },
      after: { status, interviewAt: next.interviewAt?.toISOString() ?? null, interviewPlace: next.interviewPlace, applicantNote, internalNote },
    });
    return { ok: true as const, data: { id: input.id } };
  });
}

/**
 * Kotak centang (owner 2026-12-07): beberapa lamaran sekaligus dipanggil interview (satu jadwal untuk semua) atau ditolak.
 * Panggil interview hanya dari Baru; Tolak dari Baru atau Dipanggil interview. Catatan tiap lamaran tidak diubah.
 * Semua atau tidak sama sekali: bila satu lamaran statusnya sudah berubah, tidak ada yang disimpan.
 */
export async function bulkUpdateApplications(actor: Actor | null, input: {
  ids: unknown; status: unknown; interviewDate?: unknown; interviewTime?: unknown; interviewPlace?: unknown;
}): Promise<ServiceResult<{ ids: number[] }>> {
  if (!mayManage(actor)) return fail(403, NO_ACCESS);
  const ids = Array.isArray(input.ids) ? [...new Set(input.ids.filter((id): id is number => Number.isInteger(id) && id > 0))] : [];
  if (!ids.length) return fail(400, 'Belum ada pelamar yang dicentang.');
  if (ids.length > MAX_BULK_APPLICATIONS) return fail(400, `Paling banyak ${MAX_BULK_APPLICATIONS} pelamar sekaligus.`);
  if (input.status !== 'INTERVIEW' && input.status !== 'REJECTED') return fail(400, 'Status tidak dikenal.');
  const status: ApplicationStatus = input.status;
  const allowedFrom: ApplicationStatus[] = status === 'INTERVIEW' ? ['NEW'] : ['NEW', 'INTERVIEW'];
  let interviewAt: Date | null = null;
  let interviewPlace: string | null = null;
  if (status === 'INTERVIEW') {
    interviewAt = interviewInstant(input.interviewDate, input.interviewTime);
    if (!interviewAt) return fail(400, 'Tanggal dan jam interview wajib diisi.');
    interviewPlace = cleanText(input.interviewPlace, 200);
    if (!interviewPlace) return fail(400, 'Tempat interview wajib diisi.');
  }

  return db.transaction(async (tx) => {
    const before = await tx.select().from(jobApplications).where(inArray(jobApplications.id, ids)).for('update');
    if (before.length !== ids.length) return fail(404, 'Ada lamaran yang tidak ditemukan. Muat ulang halaman.');
    const wrong = before.filter((row) => !allowedFrom.includes(row.status));
    if (wrong.length) {
      return fail(409, `Status ${wrong.map((row) => row.name).join(', ')} sudah berubah. Muat ulang halaman lalu centang lagi.`);
    }
    const now = new Date();
    for (const row of before) {
      const next = {
        status,
        interviewAt: status === 'INTERVIEW' ? interviewAt : row.interviewAt,
        interviewPlace: status === 'INTERVIEW' ? interviewPlace : row.interviewPlace,
        updatedAt: now, statusChangedAt: now, statusChangedByAccountId: actor.accountId,
      };
      await tx.update(jobApplications).set(next).where(eq(jobApplications.id, row.id));
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'job_application', entityId: row.id, action: 'status',
        before: { status: row.status, interviewAt: row.interviewAt?.toISOString() ?? null, interviewPlace: row.interviewPlace, bulk: true },
        after: { status, interviewAt: next.interviewAt?.toISOString() ?? null, interviewPlace: next.interviewPlace, bulk: true },
      });
    }
    return { ok: true as const, data: { ids } };
  });
}

/** Foto lamaran hanya untuk Owner/GM. */
export async function applicationPhotoAllowed(actor: Actor | null, fileId: string): Promise<boolean> {
  if (!mayManage(actor)) return false;
  const [row] = await db.select({ id: jobApplications.id }).from(jobApplications).where(eq(jobApplications.photoFileId, fileId)).limit(1);
  return !!row;
}

/** Angka di menu: lamaran Baru yang belum ditinjau. */
export async function newApplicationCount(actor: Actor | null): Promise<number> {
  if (!mayManage(actor)) return 0;
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(jobApplications).where(eq(jobApplications.status, 'NEW'));
  return row?.n ?? 0;
}
