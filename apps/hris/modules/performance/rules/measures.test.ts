import { describe, expect, it } from 'vitest';
import {
  attendanceMeasures, cashierMeasure, combine, earliestFromPeriod, groupFor, isPartialPeriod, longestPlace, periodLabel, salesMeasure,
  promoMeasure, slotMeasure, weightsProblem, type AttendanceDay, type MeasureResult,
} from './measures';

const day = (workDate: string, status: AttendanceDay['status'], absence: string | null = null, lateMinutes: number | null = null): AttendanceDay => ({
  workDate, status, absence, lateMinutes,
});

describe('Kehadiran & Tepat waktu (KIN-53)', () => {
  it('cuti, sakit bersurat, dan izin duka tidak mengurangi; izin, sakit tanpa surat, alpha mengurangi', () => {
    const days = [
      day('2026-11-26', 'PRESENT'), day('2026-11-27', 'PRESENT'), day('2026-11-28', 'LEAVE', 'ANNUAL_LEAVE'),
      day('2026-11-29', 'SICK', 'SICK_LETTER'), day('2026-11-30', 'PERMIT', 'BEREAVEMENT'), day('2026-12-01', 'PERMIT', 'PERMIT'),
      day('2026-12-02', 'SICK', 'SICK'), day('2026-12-03', 'ALPHA'),
    ];
    const { attendance } = attendanceMeasures(days, new Set(), 5);
    expect(attendance.raw.required).toBe(5);
    expect(attendance.percent).toBe(40);
    expect(attendance.sentence).toContain('hadir 2 dari 5 hari kerja wajib');
    expect(attendance.sentence).toContain('1 cuti, 1 sakit bersurat, 1 izin duka tidak dihitung');
  });

  it('libur dan hari tutup bukan hari kerja; belum ditentukan tidak dihitung', () => {
    const days = [day('2026-11-26', 'PRESENT'), day('2026-11-27', 'DAY_OFF'), day('2026-11-28', 'CLOSED'), day('2026-11-29', 'UNDETERMINED')];
    const { attendance } = attendanceMeasures(days, new Set(), 5);
    expect(attendance.percent).toBe(100);
    expect(attendance.sentence).toContain('1 hari belum ditentukan');
  });

  it('jabatan tidak diabsen QR = belum ada data', () => {
    const { attendance, punctual } = attendanceMeasures(null, new Set(), 5);
    expect(attendance.percent).toBeNull();
    expect(punctual.percent).toBeNull();
  });

  it('telat = lebih dari toleransi (5 menit tepat waktu, 6 menit telat); telat dimaafkan dihitung tepat waktu', () => {
    const days = [day('2026-11-26', 'PRESENT', null, 5), day('2026-11-27', 'PRESENT', null, 6), day('2026-11-28', 'PRESENT', null, 30), day('2026-11-29', 'PRESENT')];
    const { punctual } = attendanceMeasures(days, new Set(['2026-11-28']), 5);
    expect(punctual.percent).toBe(75);
    expect(punctual.raw).toMatchObject({ late: 1, lateMinutes: 6, excusedLate: 1 });
  });

  it('tanpa hari hadir, Tepat waktu belum ada data', () => {
    expect(attendanceMeasures([day('2026-11-26', 'ALPHA')], new Set(), 5).punctual.percent).toBeNull();
  });
});

describe('Tugas & rak (KIN-42, 43)', () => {
  it('jumlah dikerjakan ÷ jatah semua tugas', () => {
    const r = slotMeasure([{ name: 'A', quota: 20, done: 18, fallen: 1 }, { name: 'B', quota: 4, done: 4, fallen: 0 }], 'TASK');
    expect(r.percent).toBeCloseTo(91.666, 2);
    expect(r.sentence).toBe('tugas 22 dari 24 jatah dikerjakan; 1 gugur');
  });
  it('tanpa jatah = belum ada data', () => {
    expect(slotMeasure([], 'RACK').percent).toBeNull();
    expect(slotMeasure([{ name: 'A', quota: 0, done: 0, fallen: 0 }], 'TASK').percent).toBeNull();
  });
});

describe('Ketelitian kasir (KIN-54)', () => {
  it('minus dan lebih berselisih; Ditiadakan dan toleransi tanpa selisih; tak wajar keluar', () => {
    const r = cashierMeasure([
      { shiftId: 1, category: null, amount: 0, waived: false },
      { shiftId: 2, category: 'MINUS', amount: -5000, waived: false },
      { shiftId: 3, category: 'PLUS', amount: 2000, waived: false },
      { shiftId: 4, category: 'MINUS', amount: -10000, waived: true },
      { shiftId: 5, category: 'TOLERATED', amount: -500, waived: false },
      { shiftId: 6, category: 'ANOMALY', amount: 0, waived: false },
    ], true);
    expect(r.raw).toMatchObject({ shifts: 5, off: 2, minus: 5000, plus: 2000, anomaly: 1 });
    expect(r.percent).toBe(60);
  });
  it('belum ditautkan atau tanpa shift = belum ada data', () => {
    expect(cashierMeasure([], false).percent).toBeNull();
    expect(cashierMeasure([{ shiftId: 1, category: 'ANOMALY', amount: 0, waived: false }], true).percent).toBeNull();
  });
});

describe('Target omzet', () => {
  it('dibatasi 100 dan target kosong = belum ada data', () => {
    expect(salesMeasure(150, 100).percent).toBe(100);
    expect(salesMeasure(80, 100).percent).toBe(80);
    expect(salesMeasure(80, null).percent).toBeNull();
    expect(salesMeasure(null, 100).percent).toBeNull();
  });
});

describe('Bobot (KIN-06, 55)', () => {
  it('jumlah bukan 100 ditolak dengan menyebut selisihnya', () => {
    expect(weightsProblem([{ measureCode: 'ATTENDANCE', weight: 50 }, { measureCode: 'PUNCTUAL', weight: 40 }])).toBe('Jumlah bobot harus 100: kurang 10.');
    expect(weightsProblem([{ measureCode: 'ATTENDANCE', weight: 60 }, { measureCode: 'PUNCTUAL', weight: 45 }])).toBe('Jumlah bobot harus 100: lebih 5.');
    expect(weightsProblem([{ measureCode: 'ATTENDANCE', weight: 50 }, { measureCode: 'ATTENDANCE', weight: 50 }])).toContain('sekali');
    expect(weightsProblem([{ measureCode: 'ATTENDANCE', weight: 100 }])).toBeNull();
  });

  const result = (percent: number | null): MeasureResult => ({ percent, sentence: '', raw: {} });
  it('bobot ukuran tanpa data dibagi ulang sebanding', () => {
    const items = [{ measureCode: 'ATTENDANCE', weight: 50 }, { measureCode: 'PUNCTUAL', weight: 30 }, { measureCode: 'PROMO', weight: 20 }];
    const { lines, overall } = combine(items, new Map([['ATTENDANCE', result(80)], ['PUNCTUAL', result(100)], ['PROMO', result(null)]]));
    expect(lines[0].weightUsed).toBeCloseTo(62.5);
    expect(lines[1].weightUsed).toBeCloseTo(37.5);
    expect(lines[2].weightUsed).toBeNull();
    expect(overall).toBeCloseTo(87.5);
  });
  it('semua tanpa data = rapor tanpa angka', () => {
    expect(combine([{ measureCode: 'PROMO', weight: 100 }], new Map([['PROMO', result(null)]])).overall).toBeNull();
  });
});

describe('Kelompok kriteria & tempat (KIN-05, 55, 58)', () => {
  const groups = [
    { id: 1, positionId: 7, branchId: null, fromPeriod: '2026-11-26', stoppedFromPeriod: null },
    { id: 2, positionId: 7, branchId: 3, fromPeriod: '2026-12-26', stoppedFromPeriod: null },
    { id: 3, positionId: 8, branchId: 3, fromPeriod: '2026-11-26', stoppedFromPeriod: '2026-12-26' },
  ];
  it('yang khusus cabang menang; berlaku mulai periodenya; nonaktif mulai periode', () => {
    expect(groupFor(groups, 7, 3, '2026-11-26')?.id).toBe(1);
    expect(groupFor(groups, 7, 3, '2026-12-26')?.id).toBe(2);
    expect(groupFor(groups, 7, 4, '2026-12-26')?.id).toBe(1);
    expect(groupFor(groups, 8, 3, '2026-11-26')?.id).toBe(3);
    expect(groupFor(groups, 8, 3, '2026-12-26')).toBeNull();
    expect(groupFor(groups, 9, 3, '2026-11-26')).toBeNull();
  });
  it('kelompok pertama boleh periode berjalan, berikutnya mulai periode depan', () => {
    expect(earliestFromPeriod('2026-11-26', false)).toBe('2026-11-26');
    expect(earliestFromPeriod('2026-11-26', true)).toBe('2026-12-26');
  });
  it('tempat paling lama: terbanyak menang, sama lama = yang terakhir', () => {
    const a = (date: string) => ({ date, positionId: 1, branchId: 1 });
    const b = (date: string) => ({ date, positionId: 1, branchId: 2 });
    expect(longestPlace([a('2026-11-26'), a('2026-11-27'), b('2026-11-28')])?.branchId).toBe(1);
    expect(longestPlace([a('2026-11-26'), b('2026-11-27')])?.branchId).toBe(2);
  });
  it('periode tidak penuh bila masuk sesudah awal atau berhenti sebelum akhir', () => {
    expect(isPartialPeriod(['2026-11-26', '2026-11-27'], '2026-11-26', '2026-11-27')).toBe(false);
    expect(isPartialPeriod(['2026-11-27'], '2026-11-26', '2026-11-27')).toBe(true);
    expect(isPartialPeriod(['2026-11-26'], '2026-11-26', '2026-11-27')).toBe(true);
  });
  it('label periode', () => {
    expect(periodLabel('2026-11-26')).toBe('26 Nov – 25 Des 2026');
    expect(periodLabel('2026-12-26')).toBe('26 Des 2026 – 25 Jan 2027');
  });
});

describe('Penjualan promo (F4-5b)', () => {
  it('rata-rata per produk, tiap produk dibatasi 100', () => {
    const r = promoMeasure([{ name: 'A', approvedPcs: 140, targetPcs: 200 }, { name: 'B', approvedPcs: 300, targetPcs: 100 }]);
    expect(r.percent).toBe(85);
    expect(r.sentence).toBe('A 140 dari 200 pcs; B 300 dari 100 pcs');
  });
  it('cabang tanpa produk promo = belum ada data', () => {
    expect(promoMeasure([]).percent).toBeNull();
  });
});
