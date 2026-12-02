import { describe, expect, it } from 'vitest';
import { allowedDecisions, decisionProblem, decisionState, dhashFromGray, evaluateFlags, flagText, hammingHex, outsideShift, type FlagInput } from './guard';

const base = (over: Partial<FlagInput> = {}): FlagInput => ({
  report: { kind: 'RACK', id: 10 },
  photos: [{ sha256: 'aaa', dhash: '0000000000000000' }],
  candidates: [],
  location: { latitude: -6.2, longitude: 106.8 },
  distanceM: 20, radiusM: 100,
  sentMinutes: 10 * 60, shift: { start: '08:00', end: '17:00' },
  similarBits: 6, outsideShiftMinutes: 30,
  ...over,
});
const kinds = (input: FlagInput) => evaluateFlags(input).map((f) => f.kind);

describe('tanda janggal (spec F4-2 §6)', () => {
  it('laporan wajar tidak bertanda', () => {
    expect(kinds(base())).toEqual([]);
  });

  it('sha256 sama dengan laporan lain = Foto sama (tidak sekaligus "mirip")', () => {
    const flags = evaluateFlags(base({ candidates: [{ sha256: 'aaa', dhash: '0000000000000000', reportKind: 'TASK', reportId: 3, workDate: '2026-11-12', reporter: 'Budi' }] }));
    expect(flags.map((f) => f.kind)).toEqual(['SAME_PHOTO']);
    expect(flagText(flags[0].kind, flags[0].detail)).toBe('Foto sama dengan laporan 12 Nov Budi');
  });

  it('dHash berbeda ≤ 6 bit = mirip; 7 bit tidak', () => {
    const cand = (dhash: string) => [{ sha256: 'bbb', dhash, reportKind: 'RACK' as const, reportId: 4, workDate: '2026-11-12', reporter: 'Budi' }];
    expect(kinds(base({ candidates: cand('000000000000003f') }))).toEqual(['SIMILAR_PHOTO']);
    expect(kinds(base({ candidates: cand('000000000000007f') }))).toEqual([]);
  });

  it('foto sebelum–sesudah dalam satu laporan tidak dibandingkan', () => {
    const own = [{ sha256: 'aaa', dhash: '0000000000000000', reportKind: 'RACK' as const, reportId: 10, workDate: '2026-11-29', reporter: 'Saya' }];
    expect(kinds(base({ candidates: own }))).toEqual([]);
    // Nomor sama tapi jenis lain (laporan tugas #10) tetap dibandingkan.
    expect(kinds(base({ candidates: [{ ...own[0], reportKind: 'TASK' }] }))).toEqual(['SAME_PHOTO']);
  });

  it('foto lama tanpa sidik tidak dinilai mirip', () => {
    expect(kinds(base({ candidates: [{ sha256: 'bbb', dhash: null, reportKind: 'RACK', reportId: 4, workDate: '2026-11-12', reporter: 'B' }] }))).toEqual([]);
  });

  it('di luar radius, tanpa lokasi', () => {
    const out = evaluateFlags(base({ distanceM: 312.4 }));
    expect(out.map((f) => f.kind)).toEqual(['OUTSIDE_RADIUS']);
    expect(flagText(out[0].kind, out[0].detail)).toBe('312 m dari cabang (radius 100 m)');
    expect(kinds(base({ location: null, distanceM: null }))).toEqual(['NO_LOCATION']);
    // Cabang tanpa titik: radius tidak dinilai.
    expect(kinds(base({ distanceM: null }))).toEqual([]);
  });

  it('31 menit di luar shift bertanda, 30 menit tidak; tanpa shift = di luar jam shift', () => {
    expect(kinds(base({ sentMinutes: 17 * 60 + 31 }))).toEqual(['OUTSIDE_SHIFT']);
    expect(kinds(base({ sentMinutes: 17 * 60 + 30 }))).toEqual([]);
    expect(outsideShift(7 * 60 + 29, { start: '08:00', end: '17:00' }, 30)).toEqual({ minutes: 31, side: 'BEFORE' });
    expect(outsideShift(7 * 60 + 30, { start: '08:00', end: '17:00' }, 30)).toBeNull();
    expect(kinds(base({ shift: null }))).toEqual(['OUTSIDE_SHIFT']);
    const late = evaluateFlags(base({ sentMinutes: 17 * 60 + 47 }))[0];
    expect(flagText(late.kind, late.detail)).toBe('47 menit sesudah shift');
  });

  it('shift lewat tengah malam', () => {
    expect(outsideShift(2 * 60, { start: '22:00', end: '06:00' }, 30)).toBeNull();
    expect(outsideShift(23 * 60, { start: '22:00', end: '06:00' }, 30)).toBeNull();
    expect(outsideShift(7 * 60, { start: '22:00', end: '06:00' }, 30)).toEqual({ minutes: 60, side: 'AFTER' });
  });

  it('hamming dan dHash dari piksel abu-abu', () => {
    expect(hammingHex('ffffffffffffffff', '0000000000000000')).toBe(64);
    expect(hammingHex('0123456789abcdef', '0123456789abcdef')).toBe(0);
    const falling = Array.from({ length: 72 }, (_, i) => 255 - (i % 9) * 10);
    expect(dhashFromGray(falling)).toBe('ffffffffffffffff');
    expect(dhashFromGray(Array(72).fill(100))).toBe('0000000000000000');
  });
});

describe('keputusan Tidak sah (spec F4-2 §7)', () => {
  const head = { isReporter: false, canReview: true, canSet: false };
  const hr = { isReporter: false, canReview: true, canSet: true };

  it('keadaan = keputusan terakhir', () => {
    expect(decisionState([])).toBe('NONE');
    expect(decisionState(['PROPOSE_INVALID'])).toBe('PROPOSED');
    expect(decisionState(['PROPOSE_INVALID', 'INVALID'])).toBe('INVALID');
    expect(decisionState(['INVALID', 'REVOKE_INVALID'])).toBe('KEPT');
  });

  it('pelapor tidak bisa memutuskan laporannya sendiri, walau HR', () => {
    expect(allowedDecisions('NONE', { ...hr, isReporter: true })).toEqual([]);
    expect(decisionProblem('NONE', 'KEEP', { ...hr, isReporter: true }, null)).toMatch(/sendiri/);
  });

  it('kepala cabang hanya Biarkan sah / Usulkan; tidak bisa menetapkan', () => {
    expect(allowedDecisions('NONE', head)).toEqual(['KEEP', 'PROPOSE_INVALID']);
    expect(allowedDecisions('PROPOSED', head)).toEqual([]);
    expect(decisionProblem('NONE', 'INVALID', head, 'foto lama')).toMatch(/HR\/Pemilik\/GM/);
  });

  it('HR menetapkan langsung, menolak usulan, mencabut', () => {
    expect(allowedDecisions('NONE', hr)).toEqual(['KEEP', 'INVALID']);
    expect(allowedDecisions('PROPOSED', hr)).toEqual(['INVALID', 'REVOKE_INVALID']);
    expect(allowedDecisions('INVALID', hr)).toEqual(['REVOKE_INVALID']);
    expect(allowedDecisions('KEPT', hr)).toEqual(['INVALID']);
  });

  it('alasan wajib kecuali Biarkan sah', () => {
    expect(decisionProblem('NONE', 'KEEP', head, null)).toBeNull();
    expect(decisionProblem('NONE', 'PROPOSE_INVALID', head, ' ')).toMatch(/Alasan/);
    expect(decisionProblem('NONE', 'PROPOSE_INVALID', head, 'rak tidak dirapikan')).toBeNull();
  });
});
