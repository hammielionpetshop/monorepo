import { describe, expect, it } from 'vitest';
import { MULTIPLIERS, SECTION_RULES, expectedAnswer, generatePool, gradeAnswers, tierAt } from './math-test';

const rand = (n: number) => Math.floor(Math.random() * n);
const digits = (n: number) => String(n).length;

describe('tes kecepatan matematika', () => {
  it('total waktu 3 menit: 70 + 70 + 40 detik', () => {
    expect(SECTION_RULES.ADD.seconds + SECTION_RULES.SUBTRACT.seconds + SECTION_RULES.MULTIPLY.seconds).toBe(180);
  });

  it('tingkat menurut detik: 0–20 mudah, 20–45 sedang, 45–70 sulit', () => {
    expect(tierAt('ADD', 0)).toBe(0);
    expect(tierAt('ADD', 19_999)).toBe(0);
    expect(tierAt('ADD', 20_000)).toBe(1);
    expect(tierAt('ADD', 45_000)).toBe(2);
    expect(tierAt('MULTIPLY', 39_000)).toBe(0);
  });

  it('penambahan: tingkat 1 satu angka, tingkat 2 dua angka + satu angka, tingkat 3 dua angka + dua angka', () => {
    const pool = generatePool('ADD', rand);
    expect(pool).toHaveLength(3);
    for (const q of pool[0]) expect([digits(q.a), digits(q.b)]).toEqual([1, 1]);
    for (const q of pool[1]) expect([digits(q.a), digits(q.b)].sort()).toEqual([1, 2]);
    for (const q of pool[2]) expect([digits(q.a), digits(q.b)]).toEqual([2, 2]);
  });

  it('pengurangan tidak pernah minus atau nol, dan bertingkat sama', () => {
    const pool = generatePool('SUBTRACT', rand);
    for (const tier of pool) for (const q of tier) expect(expectedAnswer('SUBTRACT', q)).toBeGreaterThan(0);
    for (const q of pool[0]) expect([digits(q.a), digits(q.b)]).toEqual([1, 1]);
    for (const q of pool[2]) expect([digits(q.a), digits(q.b)]).toEqual([2, 2]);
  });

  it('perkalian: angka 2–9 dikali 5, 6, 7, 8, atau 9', () => {
    const [list] = generatePool('MULTIPLY', rand);
    for (const q of list) {
      expect(MULTIPLIERS.includes(q.a) || MULTIPLIERS.includes(q.b)).toBe(true);
      expect(Math.min(q.a, q.b)).toBeGreaterThanOrEqual(2);
      expect(Math.max(q.a, q.b)).toBeLessThanOrEqual(9);
    }
  });

  it('soal cukup banyak untuk orang tercepat (lebih dari 1 soal per detik)', () => {
    const pool = generatePool('ADD', rand);
    expect(pool[0].length).toBeGreaterThan(20);
    expect(pool.flat().length).toBeGreaterThan(70);
  });

  it('penilaian: buang jawaban lewat waktu, ganda, soal tak ada, dan tingkat yang belum waktunya', () => {
    const pool = [[{ a: 2, b: 3 }, { a: 4, b: 4 }], [{ a: 12, b: 5 }], [{ a: 20, b: 30 }]];
    const graded = gradeAnswers('ADD', pool, [
      { tier: 0, index: 0, value: 5, ms: 1000 },
      { tier: 0, index: 0, value: 5, ms: 1500 }, // ganda
      { tier: 0, index: 1, value: 9, ms: 3000 }, // salah
      { tier: 1, index: 0, value: 17, ms: 5000 }, // tingkat 2 sebelum detik 20
      { tier: 1, index: 0, value: 17, ms: 21_000 },
      { tier: 2, index: 0, value: 50, ms: 71_000 }, // lewat waktu
      { tier: 0, index: 9, value: 1, ms: 2000 }, // soal tak ada
    ]);
    expect(graded.map((a) => [a.tier, a.index, a.correct])).toEqual([[0, 0, true], [0, 1, false], [1, 0, true]]);
  });
});
