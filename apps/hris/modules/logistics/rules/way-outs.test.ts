import { describe, expect, it } from 'vitest';
import { cleanStep, cleanWayOutNote, trialActive, trialUntilProblem } from './way-outs';

describe('jalan keluar driver', () => {
  it('mode uji coba berlaku sampai tanggal akhir, termasuk hari itu', () => {
    expect(trialActive(null, '2026-12-10')).toBe(false);
    expect(trialActive('2026-12-10', '2026-12-10')).toBe(true);
    expect(trialActive('2026-12-09', '2026-12-10')).toBe(false);
  });

  it('tanggal akhir: hari ini sampai 60 hari lagi', () => {
    expect(trialUntilProblem('2026-12-10', '2026-12-10')).toBeNull();
    expect(trialUntilProblem('2027-02-08', '2026-12-10')).toBeNull();
    expect(trialUntilProblem('2027-02-09', '2026-12-10')).toMatch(/60 hari/);
    expect(trialUntilProblem('2026-12-09', '2026-12-10')).toMatch(/sebelum hari ini/);
    expect(trialUntilProblem('10-12-2026', '2026-12-10')).toMatch(/tidak valid/);
  });

  it('catatan awak 5–500 huruf, spasi dirapikan', () => {
    expect(cleanWayOutNote('  HP   mati  ')).toBe('HP mati');
    expect(cleanWayOutNote('oke')).toBeNull();
    expect(cleanWayOutNote('x'.repeat(501))).toBeNull();
    expect(cleanStep('')).toBe('Langkah trip');
  });
});
