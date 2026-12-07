import { createHash, randomBytes, randomInt } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { jobApplicationTests, jobApplications } from '@petshop/hris-db/schema/recruitment';
import { db } from '@/lib/db';
import type { ServiceResult } from '@/modules/access';
import {
  SECTION_RULES, SUBMIT_GRACE_SECONDS, TEST_SECTIONS, TEST_TOKEN_HOURS, generatePool, gradeAnswers,
  type Answer, type GradedAnswer, type QuestionPool, type TestSection,
} from '../rules/math-test';

/*
 * Tes kecepatan matematika dasar sesudah melamar (keputusan owner 2026-12-07). Pelamar tidak punya akun:
 * lamaran yang terkirim mendapat kunci acak (hanya hash yang disimpan) untuk membuka tes, berlaku beberapa jam.
 * Satu kesempatan: bagian yang sudah dimulai tidak bisa diulang; urutan Penambahan → Pengurangan → Perkalian.
 */

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });

export function newTestToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString('base64url');
  return { token, hash: hashToken(token) };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

async function applicationForToken(token: unknown) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const [row] = await db.select({ id: jobApplications.id, submittedAt: jobApplications.submittedAt }).from(jobApplications)
    .where(eq(jobApplications.testTokenHash, hashToken(token)));
  if (!row || Date.now() - row.submittedAt.getTime() > TEST_TOKEN_HOURS * 3600_000) return null;
  return row;
}

const isSection = (value: unknown): value is TestSection => TEST_SECTIONS.includes(value as TestSection);

/** Mulai satu bagian: soal dibuat server dan dikirim sekaligus; waktu mulai dicatat server. */
export async function startTestSection(input: { token: unknown; section: unknown })
  : Promise<ServiceResult<{ section: TestSection; seconds: number; tierUntil: number[]; pool: QuestionPool }>> {
  const application = await applicationForToken(input.token);
  if (!application) return fail(403, 'Tes tidak bisa dibuka. Waktu tes sudah lewat atau halaman sudah dimuat ulang.');
  if (!isSection(input.section)) return fail(400, 'Bagian tes tidak dikenal.');
  const section = input.section;
  const done = await db.select({ section: jobApplicationTests.section }).from(jobApplicationTests)
    .where(eq(jobApplicationTests.applicationId, application.id));
  if (done.some((row) => row.section === section)) return fail(409, 'Bagian ini sudah dikerjakan. Tes hanya satu kali.');
  const order = TEST_SECTIONS.indexOf(section);
  if (TEST_SECTIONS.slice(0, order).some((before) => !done.some((row) => row.section === before))) {
    return fail(409, 'Kerjakan bagian tes sesuai urutan.');
  }
  const rule = SECTION_RULES[section];
  const pool = generatePool(section, (n) => randomInt(n));
  const inserted = await db.insert(jobApplicationTests)
    .values({ applicationId: application.id, section, seconds: rule.seconds, questions: pool })
    .onConflictDoNothing().returning({ id: jobApplicationTests.id });
  if (!inserted.length) return fail(409, 'Bagian ini sudah dikerjakan. Tes hanya satu kali.');
  return { ok: true, data: { section, seconds: rule.seconds, tierUntil: rule.tierUntil, pool } };
}

/** Selesai satu bagian: jawaban dinilai server. Kiriman yang tiba jauh lewat waktu tidak dinilai. */
export async function finishTestSection(input: { token: unknown; section: unknown; answers: unknown })
  : Promise<ServiceResult<{ section: TestSection }>> {
  const application = await applicationForToken(input.token);
  if (!application) return fail(403, 'Tes tidak bisa dibuka. Waktu tes sudah lewat atau halaman sudah dimuat ulang.');
  if (!isSection(input.section)) return fail(400, 'Bagian tes tidak dikenal.');
  const section = input.section;
  const [row] = await db.select().from(jobApplicationTests)
    .where(and(eq(jobApplicationTests.applicationId, application.id), eq(jobApplicationTests.section, section)));
  if (!row) return fail(404, 'Bagian ini belum dimulai.');
  if (row.finishedAt) return fail(409, 'Bagian ini sudah dikirim.');
  const raw = Array.isArray(input.answers) ? input.answers.slice(0, 1000) : [];
  const answers: Answer[] = raw.map((a) => {
    const v = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
    return { tier: Number(v.tier), index: Number(v.index), value: Number(v.value), ms: Number(v.ms) };
  });
  const late = Date.now() - row.startedAt.getTime() > (row.seconds + SUBMIT_GRACE_SECONDS) * 1000;
  const graded = late ? [] : gradeAnswers(section, row.questions as QuestionPool, answers);
  await db.update(jobApplicationTests).set({
    finishedAt: new Date(), answers: graded, answered: graded.length, correct: graded.filter((a) => a.correct).length,
  }).where(and(eq(jobApplicationTests.id, row.id), isNull(jobApplicationTests.finishedAt)));
  return { ok: true, data: { section } };
}

export type TestResult = {
  section: TestSection;
  seconds: number;
  finished: boolean;
  answered: number;
  correct: number;
  answers: GradedAnswer[];
};

/** Hasil tes per lamaran, untuk daftar pelamar (pemanggil sudah memeriksa hak Owner/GM). */
export async function testResultsByApplication(): Promise<Map<number, TestResult[]>> {
  const rows = await db.select().from(jobApplicationTests);
  const map = new Map<number, TestResult[]>();
  for (const row of rows) {
    const list = map.get(row.applicationId) ?? [];
    list.push({
      section: row.section, seconds: row.seconds, finished: !!row.finishedAt, answered: row.answered, correct: row.correct,
      answers: (Array.isArray(row.answers) ? row.answers : []) as GradedAnswer[],
    });
    map.set(row.applicationId, list);
  }
  for (const list of map.values()) list.sort((x, y) => TEST_SECTIONS.indexOf(x.section) - TEST_SECTIONS.indexOf(y.section));
  return map;
}
