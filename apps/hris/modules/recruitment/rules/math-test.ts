/**
 * Tes kecepatan matematika dasar sesudah melamar (keputusan owner 2026-12-07). Fungsi murni.
 * Diukur: berapa soal yang bisa dijawab dalam waktu bagian. Total 3 menit, diatur sistem (bukan pengaturan):
 * - Penambahan 70 detik dan Pengurangan 70 detik, bertingkat menurut waktu:
 *   detik 0–20 satu angka ± satu angka, 20–45 dua angka ± satu angka, 45–70 dua angka ± dua angka. Pengurangan tidak minus.
 * - Perkalian dasar 40 detik: angka 2–9 × 5/6/7/8/9, tanpa tingkat.
 * Tanpa pembagian dan soal cerita. Pelamar tidak melihat nilai; tidak ada gugur otomatis.
 */

export const TEST_SECTIONS = ['ADD', 'SUBTRACT', 'MULTIPLY'] as const;
export type TestSection = (typeof TEST_SECTIONS)[number];

export type SectionRule = { label: string; symbol: string; seconds: number; tierUntil: number[] };

export const SECTION_RULES: Record<TestSection, SectionRule> = {
  ADD: { label: 'Penambahan', symbol: '+', seconds: 70, tierUntil: [20, 45, 70] },
  SUBTRACT: { label: 'Pengurangan', symbol: '−', seconds: 70, tierUntil: [20, 45, 70] },
  MULTIPLY: { label: 'Perkalian', symbol: '×', seconds: 40, tierUntil: [40] },
};

export const MULTIPLIERS = [5, 6, 7, 8, 9];
/** Jawaban yang tiba sedikit lewat waktu (jaringan) masih diterima bila dijawab di dalam waktu. */
export const SUBMIT_GRACE_SECONDS = 20;
/** Kunci tes berlaku sejak lamaran terkirim. */
export const TEST_TOKEN_HOURS = 2;
/** Soal per tingkat: lebih dari yang sanggup dijawab orang (± 1 soal per detik). */
const POOL_PER_SECOND = 2;

export type Question = { a: number; b: number };
/** Soal satu bagian, dikelompokkan per tingkat (urut). */
export type QuestionPool = Question[][];
export type Answer = { tier: number; index: number; value: number; ms: number };
export type GradedAnswer = Answer & { a: number; b: number; expected: number; correct: boolean };

export function tierAt(section: TestSection, ms: number): number {
  const until = SECTION_RULES[section].tierUntil;
  const tier = until.findIndex((end) => ms < end * 1000);
  return tier === -1 ? until.length - 1 : tier;
}

export function expectedAnswer(section: TestSection, q: Question): number {
  if (section === 'ADD') return q.a + q.b;
  if (section === 'SUBTRACT') return q.a - q.b;
  return q.a * q.b;
}

/** `rand(n)` = bilangan bulat acak 0..n-1 (server memakai sumber acak kriptografis). */
type Rand = (n: number) => number;
const between = (rand: Rand, lo: number, hi: number) => lo + rand(hi - lo + 1);

function makeQuestion(section: TestSection, tier: number, rand: Rand): Question {
  if (section === 'MULTIPLY') {
    const a = between(rand, 2, 9);
    const m = MULTIPLIERS[rand(MULTIPLIERS.length)];
    return rand(2) === 0 ? { a, b: m } : { a: m, b: a };
  }
  if (section === 'ADD') {
    if (tier === 0) return { a: between(rand, 1, 9), b: between(rand, 1, 9) };
    if (tier === 1) return rand(2) === 0 ? { a: between(rand, 10, 99), b: between(rand, 1, 9) } : { a: between(rand, 1, 9), b: between(rand, 10, 99) };
    return { a: between(rand, 10, 99), b: between(rand, 10, 99) };
  }
  if (tier === 0) {
    const a = between(rand, 2, 9);
    return { a, b: between(rand, 1, a - 1) };
  }
  if (tier === 1) return { a: between(rand, 10, 99), b: between(rand, 1, 9) };
  const a = between(rand, 20, 99);
  return { a, b: between(rand, 10, a - 1) };
}

/** Soal satu bagian. Soal yang sama tidak muncul berturut-turut. */
export function generatePool(section: TestSection, rand: Rand): QuestionPool {
  const until = SECTION_RULES[section].tierUntil;
  return until.map((end, tier) => {
    const seconds = end - (tier === 0 ? 0 : until[tier - 1]);
    const list: Question[] = [];
    while (list.length < seconds * POOL_PER_SECOND) {
      const q = makeQuestion(section, tier, rand);
      const last = list[list.length - 1];
      if (!last || last.a !== q.a || last.b !== q.b) list.push(q);
    }
    return list;
  });
}

/**
 * Menilai jawaban satu bagian. Yang dibuang: soal yang tidak ada, jawaban ganda untuk soal yang sama,
 * jawaban di luar waktu bagian, dan jawaban yang tingkatnya tidak cocok dengan detiknya.
 */
export function gradeAnswers(section: TestSection, pool: QuestionPool, answers: readonly Answer[]): GradedAnswer[] {
  const limitMs = SECTION_RULES[section].seconds * 1000;
  const seen = new Set<string>();
  const graded: GradedAnswer[] = [];
  for (const answer of answers) {
    const { tier, index, value, ms } = answer;
    if (![tier, index, value, ms].every(Number.isSafeInteger) || ms < 0 || ms > limitMs) continue;
    const q = pool[tier]?.[index];
    if (!q || tierAt(section, ms) < tier) continue;
    const key = `${tier}:${index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const expected = expectedAnswer(section, q);
    graded.push({ tier, index, value, ms, a: q.a, b: q.b, expected, correct: value === expected });
  }
  return graded.sort((x, y) => x.ms - y.ms);
}
