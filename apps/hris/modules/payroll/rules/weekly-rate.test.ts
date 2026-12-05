import { describe, expect, it } from 'vitest';
import { linesFromTotal, maxDailyRate, rateOn, totalProblem, weeklyRateProblem } from './weekly-rate';

describe('tarif harian uang mingguan', () => {
  it('batas tarif = gaji total ÷ pembagi, dibulatkan ke bawah', () => {
    expect(maxDailyRate(2_000_000, 26)).toBe(76_923);
    expect(maxDailyRate(2_600_000, 26)).toBe(100_000);
    expect(maxDailyRate(0, 26)).toBe(0);
  });
  it('0 = tidak menerima uang mingguan, boleh walau gaji belum diisi', () => {
    expect(weeklyRateProblem(0, null, 26)).toBeNull();
  });
  it('tarif wajar diterima, melebihi gaji harian ditolak', () => {
    expect(weeklyRateProblem(50_000, 2_000_000, 26)).toBeNull();
    expect(weeklyRateProblem(76_923, 2_000_000, 26)).toBeNull();
    expect(weeklyRateProblem(76_924, 2_000_000, 26)).toMatch(/paling besar 76\.923/);
  });
  it('tarif tanpa gaji total, pecahan, atau minus ditolak', () => {
    expect(weeklyRateProblem(50_000, null, 26)).toMatch(/gaji total dulu/);
    expect(weeklyRateProblem(50_000.5, 2_000_000, 26)).toMatch(/bulat/);
    expect(weeklyRateProblem(-1, 2_000_000, 26)).toMatch(/minus/);
  });
  it('gaji total harus bulat dan lebih dari 0', () => {
    expect(totalProblem(2_000_000)).toBeNull();
    expect(totalProblem(0)).toMatch(/lebih dari 0/);
    expect(totalProblem('2000000')).toMatch(/bulat/);
  });
});

describe('gaji total menjadi paket gaji', () => {
  it('belum punya gaji → komponen aktif pertama', () => {
    expect(linesFromTotal(null, 2_000_000, 1)).toEqual([{ componentTypeId: 1, amount: 2_000_000 }]);
  });
  it('satu komponen → komponennya dipertahankan', () => {
    expect(linesFromTotal([{ componentTypeId: 3, amount: 1_500_000 }], 2_000_000, 1)).toEqual([{ componentTypeId: 3, amount: 2_000_000 }]);
  });
  it('beberapa komponen → tidak diubah di sini', () => {
    expect(linesFromTotal([{ componentTypeId: 1, amount: 1_500_000 }, { componentTypeId: 2, amount: 500_000 }], 2_000_000, 1)).toBeNull();
  });
});

describe('tarif yang berlaku', () => {
  const rows = [
    { effectiveFrom: '2026-11-26', cancelled: false, rate: 50_000 },
    { effectiveFrom: '2026-12-26', cancelled: false, rate: 45_000 },
    { effectiveFrom: '2027-01-26', cancelled: true, rate: 40_000 },
  ];
  it('yang terbaru sebelum tanggal itu, yang batal dilewati', () => {
    expect(rateOn(rows, '2026-12-05')?.rate).toBe(50_000);
    expect(rateOn(rows, '2027-02-01')?.rate).toBe(45_000);
    expect(rateOn(rows, '2026-11-01')).toBeNull();
  });
});
