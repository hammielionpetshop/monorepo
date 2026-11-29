import { describe, expect, it } from 'vitest';
import { compareLines, correctionProblem, finalizeOpensAt, finalizeProblem, finalizeWindowOpen, flagReasons } from './finalize';

describe('Jendela Tetapkan (spec F4-3 §6, §9 no.9)', () => {
  it('aktif mulai tanggal 29 pukul 00.00 WIB sesudah periode berakhir', () => {
    expect(finalizeOpensAt('2026-11-26', 29).toISOString()).toBe('2026-12-28T17:00:00.000Z');
    expect(finalizeWindowOpen('2026-10-26', '2026-11-26', 29, new Date('2026-11-28T16:59:59Z'), false)).toBe(false);
    expect(finalizeWindowOpen('2026-10-26', '2026-11-26', 29, new Date('2026-11-28T17:00:00Z'), false)).toBe(true);
  });

  it('periode berjalan hanya di mode uji staging; periode depan tidak pernah', () => {
    const now = new Date('2026-11-29T05:00:00Z');
    expect(finalizeWindowOpen('2026-11-26', '2026-11-26', 29, now, false)).toBe(false);
    expect(finalizeWindowOpen('2026-11-26', '2026-11-26', 29, now, true)).toBe(true);
    expect(finalizeWindowOpen('2026-12-26', '2026-11-26', 29, now, true)).toBe(false);
  });
});

describe('Rapor bertanda (KIN-81)', () => {
  it('laporan bertanda, absen menunggu, hari belum ditentukan → keluar dari "semua yang siap"', () => {
    expect(flagReasons({ reports: 0, attendance: 0, undetermined: 0 })).toEqual([]);
    const reasons = flagReasons({ reports: 2, attendance: 1, undetermined: 3 });
    expect(reasons).toHaveLength(3);
    expect(reasons[0]).toContain('2 laporan');
    expect(reasons[2]).toContain('3 hari belum ditentukan');
  });
});

describe('Hak Tetapkan (KIN-49)', () => {
  const base = { actorPersonId: 1, actorFullAccess: false, canBranch: true, targetIsFinalizer: false };
  it('tidak untuk rapor sendiri', () => {
    expect(finalizeProblem(1, base)).toContain('sendiri');
    expect(finalizeProblem(1, { ...base, actorFullAccess: true })).toContain('sendiri');
  });
  it('rapor pemegang hak Tetapkan (HR) hanya oleh Pemilik/GM', () => {
    expect(finalizeProblem(2, { ...base, targetIsFinalizer: true })).toContain('Pemilik/GM');
    expect(finalizeProblem(2, { ...base, targetIsFinalizer: true, actorFullAccess: true })).toBeNull();
  });
  it('di luar cabang ditolak', () => {
    expect(finalizeProblem(2, { ...base, canBranch: false })).toContain('cabang');
    expect(finalizeProblem(2, base)).toBeNull();
  });
});

describe('Catatan Koreksi (KIN-10)', () => {
  it('sebab wajib, alasan ≥ 15 huruf', () => {
    expect(correctionProblem('', 'alasan yang cukup panjang')).toContain('sebab');
    expect(correctionProblem('OTHER', '  pendek  ')).toContain('15');
    expect(correctionProblem('ATTENDANCE', 'Absen 3 Des dibetulkan HR')).toBeNull();
  });
  it('sebelum → sesudah menandai yang berubah', () => {
    const diff = compareLines(
      [{ code: 'ATTENDANCE', name: 'Kehadiran', percent: 90 }, { code: 'PUNCTUAL', name: 'Tepat waktu', percent: null }],
      [{ code: 'ATTENDANCE', name: 'Kehadiran', percent: 95 }, { code: 'PUNCTUAL', name: 'Tepat waktu', percent: null }],
    );
    expect(diff).toEqual([
      { code: 'ATTENDANCE', name: 'Kehadiran', before: 90, after: 95, changed: true },
      { code: 'PUNCTUAL', name: 'Tepat waktu', before: null, after: null, changed: false },
    ]);
  });
});
