import { createHash, randomBytes, randomInt } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { jobApplicationTests, jobApplications } from '@petshop/hris-db/schema/recruitment';
import { db } from '@/lib/db';
import type { ServiceResult } from '@/modules/access';
import {
  SECTION_RULES, SUBMIT_GRACE_SECONDS, TEST_SECTIONS, TEST_TOKEN_HOURS, generatePool, gradeAnswers,
  type Answer, type GradedAnswer, type QuestionPool, type TestSection,
} from '../rules/math-test';

/*
 * Tes kecepatan matematika dasar sesudah melamar (keputusan owner 2026-12-07). Pelamar tidak punya akun:
 * kunci acak (hanya hash yang disimpan) diberikan saat lamaran terkirim, dan diberikan ulang lewat Cek status
 * selama tes belum lengkap dan lamaran masih Baru. Urutan Penambahan → Pengurangan → Perkalian; bagian yang sudah
 * dimulai tidak bisa diulang. Supaya tidak ada yang terputus (owner 2026-12-07): jawaban disimpan berkala; bagian yang
 * terputus dan waktunya sudah habis ditutup sistem, dinilai dari jawaban tersimpan, lalu tes lanjut ke bagian berikutnya.
 */

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });
const TOKEN_GONE = 'Tes tidak bisa dibuka dari sini. Buka "Cek status lamaran" untuk melanjutkan tes.';

export function newTestToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString('base64url');
  return { token, hash: hashToken(token) };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Kunci baru untuk melanjutkan tes (kunci lama tidak berlaku lagi). */
export async function reissueTestToken(applicationId: number): Promise<string> {
  const test = newTestToken();
  await db.update(jobApplications).set({ testTokenHash: test.hash, testTokenIssuedAt: new Date() }).where(eq(jobApplications.id, applicationId));
  return test.token;
}

async function applicationForToken(token: unknown) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const [row] = await db.select({ id: jobApplications.id, issuedAt: jobApplications.testTokenIssuedAt, submittedAt: jobApplications.submittedAt })
    .from(jobApplications).where(eq(jobApplications.testTokenHash, hashToken(token)));
  if (!row || Date.now() - (row.issuedAt ?? row.submittedAt).getTime() > TEST_TOKEN_HOURS * 3600_000) return null;
  return row;
}

const isSection = (value: unknown): value is TestSection => TEST_SECTIONS.includes(value as TestSection);
const deadline = (row: { startedAt: Date; seconds: number }) => row.startedAt.getTime() + (row.seconds + SUBMIT_GRACE_SECONDS) * 1000;

/** Tutup bagian yang terputus dan waktunya sudah habis: dinilai dari jawaban yang sempat tersimpan. */
async function closeExpired(applicationId: number): Promise<void> {
  await db.update(jobApplicationTests).set({ finishedAt: new Date(), interrupted: true })
    .where(and(
      eq(jobApplicationTests.applicationId, applicationId), isNull(jobApplicationTests.finishedAt),
      sql`${jobApplicationTests.startedAt} + make_interval(secs => ${jobApplicationTests.seconds} + ${SUBMIT_GRACE_SECONDS}) < now()`,
    ));
}

async function sectionsOf(applicationId: number) {
  return db.select().from(jobApplicationTests).where(eq(jobApplicationTests.applicationId, applicationId));
}

/** Tes belum lengkap = belum semua bagian selesai (untuk tombol Lanjutkan tes di Cek status). */
export async function testIncomplete(applicationId: number): Promise<boolean> {
  await closeExpired(applicationId);
  const rows = await sectionsOf(applicationId);
  return TEST_SECTIONS.some((section) => !rows.some((row) => row.section === section && row.finishedAt));
}

export type NextTestStep = { done: true } | { done: false; section: TestSection; seconds: number; resumeLeftSeconds: number | null };

/** Bagian berikutnya yang harus dikerjakan; bagian yang sedang berjalan (dimuat ulang) dilanjutkan dengan sisa waktunya. */
export async function nextTestStep(input: { token: unknown }): Promise<ServiceResult<NextTestStep>> {
  const application = await applicationForToken(input.token);
  if (!application) return fail(403, TOKEN_GONE);
  await closeExpired(application.id);
  const rows = await sectionsOf(application.id);
  for (const section of TEST_SECTIONS) {
    const row = rows.find((r) => r.section === section);
    if (row?.finishedAt) continue;
    const left = row ? Math.max(0, Math.floor((row.startedAt.getTime() + row.seconds * 1000 - Date.now()) / 1000)) : null;
    return { ok: true, data: { done: false, section, seconds: SECTION_RULES[section].seconds, resumeLeftSeconds: left } };
  }
  return { ok: true, data: { done: true } };
}

export type StartedSection = {
  section: TestSection; seconds: number; tierUntil: number[]; pool: QuestionPool; elapsedMs: number; saved: GradedAnswer[];
};

/** Mulai (atau lanjutkan) satu bagian: soal dibuat server dan dikirim sekaligus; waktu mulai dicatat server. */
export async function startTestSection(input: { token: unknown; section: unknown }): Promise<ServiceResult<StartedSection>> {
  const application = await applicationForToken(input.token);
  if (!application) return fail(403, TOKEN_GONE);
  if (!isSection(input.section)) return fail(400, 'Bagian tes tidak dikenal.');
  const section = input.section;
  await closeExpired(application.id);
  const rows = await sectionsOf(application.id);
  const rule = SECTION_RULES[section];
  const existing = rows.find((row) => row.section === section);
  if (existing) {
    if (existing.finishedAt) return fail(409, 'Bagian ini sudah dikerjakan. Tes hanya satu kali.');
    return {
      ok: true,
      data: {
        section, seconds: existing.seconds, tierUntil: rule.tierUntil, pool: existing.questions as QuestionPool,
        elapsedMs: Math.max(0, Date.now() - existing.startedAt.getTime()), saved: (existing.answers ?? []) as GradedAnswer[],
      },
    };
  }
  const order = TEST_SECTIONS.indexOf(section);
  if (TEST_SECTIONS.slice(0, order).some((before) => !rows.some((row) => row.section === before && row.finishedAt))) {
    return fail(409, 'Kerjakan bagian tes sesuai urutan.');
  }
  const pool = generatePool(section, (n) => randomInt(n));
  const inserted = await db.insert(jobApplicationTests)
    .values({ applicationId: application.id, section, seconds: rule.seconds, questions: pool })
    .onConflictDoNothing().returning({ id: jobApplicationTests.id });
  if (!inserted.length) return fail(409, 'Bagian ini sudah dimulai di HP lain.');
  return { ok: true, data: { section, seconds: rule.seconds, tierUntil: rule.tierUntil, pool, elapsedMs: 0, saved: [] } };
}

function parseAnswers(raw: unknown): Answer[] {
  const list = Array.isArray(raw) ? raw.slice(0, 1000) : [];
  return list.map((a) => {
    const v = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
    return { tier: Number(v.tier), index: Number(v.index), value: Number(v.value), ms: Number(v.ms) };
  });
}

/**
 * Simpan jawaban (berkala, `finish` = bagian selesai). Kiriman yang tiba lewat batas waktu tidak dinilai; bagian ditutup
 * dengan jawaban yang sudah tersimpan sebelumnya.
 */
export async function saveTestAnswers(input: { token: unknown; section: unknown; answers: unknown; finish: boolean })
  : Promise<ServiceResult<{ section: TestSection }>> {
  const application = await applicationForToken(input.token);
  if (!application) return fail(403, TOKEN_GONE);
  if (!isSection(input.section)) return fail(400, 'Bagian tes tidak dikenal.');
  const section = input.section;
  const [row] = await db.select().from(jobApplicationTests)
    .where(and(eq(jobApplicationTests.applicationId, application.id), eq(jobApplicationTests.section, section)));
  if (!row) return fail(404, 'Bagian ini belum dimulai.');
  if (row.finishedAt) return input.finish ? { ok: true, data: { section } } : fail(409, 'Bagian ini sudah selesai.');
  const late = Date.now() > deadline(row);
  const graded = late ? null : gradeAnswers(section, row.questions as QuestionPool, parseAnswers(input.answers));
  // Kiriman berkala tidak boleh mengurangi jawaban yang sudah tersimpan (mis. kiriman lama tiba belakangan).
  const keep = graded && graded.length >= row.answered;
  await db.update(jobApplicationTests).set({
    ...(keep ? { answers: graded, answered: graded.length, correct: graded.filter((a) => a.correct).length } : {}),
    ...(input.finish || late ? { finishedAt: new Date(), interrupted: late } : {}),
  }).where(and(eq(jobApplicationTests.id, row.id), isNull(jobApplicationTests.finishedAt)));
  return { ok: true, data: { section } };
}

export type TestResult = {
  section: TestSection;
  seconds: number;
  finished: boolean;
  interrupted: boolean;
  answered: number;
  correct: number;
  answers: GradedAnswer[];
};

/** Hasil tes per lamaran, untuk daftar pelamar (pemanggil sudah memeriksa hak Owner/GM). */
export async function testResultsByApplication(): Promise<Map<number, TestResult[]>> {
  const rows = await db.select().from(jobApplicationTests);
  const map = new Map<number, TestResult[]>();
  for (const row of rows) {
    const expired = !row.finishedAt && Date.now() > deadline(row);
    const list = map.get(row.applicationId) ?? [];
    list.push({
      section: row.section, seconds: row.seconds, finished: !!row.finishedAt || expired, interrupted: row.interrupted || expired,
      answered: row.answered, correct: row.correct, answers: (Array.isArray(row.answers) ? row.answers : []) as GradedAnswer[],
    });
    map.set(row.applicationId, list);
  }
  for (const list of map.values()) list.sort((x, y) => TEST_SECTIONS.indexOf(x.section) - TEST_SECTIONS.indexOf(y.section));
  return map;
}
