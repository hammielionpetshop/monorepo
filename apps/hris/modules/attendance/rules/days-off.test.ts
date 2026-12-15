import { describe, expect, it } from 'vitest';
import {
  DAY_OFF_MARKS_FROM, acceptDates, branchCap, closeDates, closeFines, dateBlock, markDueAfter, marksCount, monopolyOf, newcomerGraceEnds, periodRange, proratedQuota, swapAnswerBy, windowOf, windowPhase,
  replacementChooseBy, type PickContext,
} from './days-off';
import { dayStatus } from './review';

const RULES = { windowOpenDay: 10, windowCloseDay: 25 };
const P = '2026-10-26'; // periode 26 Okt – 25 Nov

function context(patch: Partial<PickContext> = {}): PickContext {
  return {
    periodStart: P, today: '2026-10-20', earliest: '2026-10-20', otherDates: [], replacementDates: [], closedDates: new Set(),
    takenByOthers: new Map(), caps: new Map(), rules: { weekendMax: 1 }, ...patch,
  };
}

describe('jendela memilih libur (KEH-132, W29)', () => {
  it('dibuka tanggal 10, ditutup tanggal 25 bulan awal periode', () => {
    expect(windowOf(P, RULES)).toEqual({ opens: '2026-10-10', closes: '2026-10-25' });
    expect(windowPhase(P, '2026-10-09', RULES)).toBe('BEFORE');
    expect(windowPhase(P, '2026-10-25', RULES)).toBe('OPEN');
    expect(windowPhase(P, '2026-10-26', RULES)).toBe('LATE');
    expect(windowPhase(P, '2026-11-26', RULES)).toBe('OVER');
  });
  it('periode berakhir tanggal 25 bulan berikutnya', () => {
    expect(periodRange(P)).toEqual({ start: '2026-10-26', end: '2026-11-25' });
    expect(periodRange('2026-12-26')).toEqual({ start: '2026-12-26', end: '2027-01-25' });
  });
});

describe('libur berdekatan dan akhir pekan (owner 15 Des 2026)', () => {
  it('2 hari berturut-turut boleh, hari ketiga ditolak (juga di tengah dan dengan libur pengganti)', () => {
    expect(dateBlock('2026-11-10', context({ otherDates: ['2026-11-09'] }))).toBeNull();
    expect(dateBlock('2026-11-11', context({ otherDates: ['2026-11-09', '2026-11-10'] }))).toBe('THREE_IN_ROW');
    expect(dateBlock('2026-11-10', context({ otherDates: ['2026-11-09', '2026-11-11'] }))).toBe('THREE_IN_ROW');
    expect(dateBlock('2026-11-11', context({ otherDates: ['2026-11-10'], replacementDates: ['2026-11-12'] }))).toBe('THREE_IN_ROW');
  });
  it('tanggal yang pernah diajukan sakit tidak bisa jadi libur', () => {
    expect(dateBlock('2026-11-10', context({ sickDates: new Set(['2026-11-10']) }))).toBe('SICK_CLAIMED');
  });
  it('jarak kurang dari 5 hari ditandai sekali per pasangan, juga lintas periode', () => {
    expect(closeDates(['2026-11-09', '2026-11-10', '2026-11-15'], [], 5)).toEqual([{ date: '2026-11-10', with: '2026-11-09' }]);
    expect(closeDates(['2026-10-27'], ['2026-10-24'], 5)).toEqual([{ date: '2026-10-27', with: '2026-10-24' }]);
    expect(closeDates(['2026-11-14'], ['2026-11-09'], 5)).toEqual([]);
  });
  it('denda: mulai 26 Des, batal bila pasangannya tidak ada lagi, dua-duanya bertanda = satu denda', () => {
    const pick = (date: string, flagged: boolean) => ({ date, flagged });
    expect(closeFines([pick('2026-12-28', false), pick('2026-12-29', true)], 5)).toEqual([{ date: '2026-12-29', with: '2026-12-28' }]);
    expect(closeFines([pick('2026-12-28', true), pick('2026-12-29', true)], 5)).toHaveLength(1);
    expect(closeFines([pick('2026-12-28', true), pick('2026-12-29', false)], 5)).toEqual([{ date: '2026-12-28', with: '2026-12-29' }]);
    expect(closeFines([pick('2026-12-29', true)], 5)).toEqual([]);
    expect(closeFines([pick('2026-12-20', false), pick('2026-12-21', true)], 5)).toEqual([]);
  });
  it('Sabtu dan Minggu dihitung terpisah: maks 1 Sabtu + 1 Minggu per periode (owner 8 Des 2026)', () => {
    const ctx = context({ otherDates: ['2026-10-31'] }); // Sabtu
    expect(dateBlock('2026-11-14', ctx)).toBe('SATURDAY_USED');
    expect(dateBlock('2026-11-08', ctx)).toBeNull(); // Minggu masih boleh
    expect(dateBlock('2026-11-11', ctx)).toBeNull();
    const both = context({ otherDates: ['2026-10-31', '2026-11-08'] });
    expect(dateBlock('2026-11-22', both)).toBe('SUNDAY_USED');
    expect(dateBlock('2026-11-21', both)).toBe('SATURDAY_USED');
  });
  it('Sabtu dan Minggu di minggu yang sama boleh (kena denda berdekatan)', () => {
    expect(dateBlock('2026-11-01', context({ otherDates: ['2026-10-31'] }))).toBeNull();
  });
  it('akhir pekan periode tetangga tidak memakai jatah periode ini', () => {
    expect(dateBlock('2026-11-07', context({ otherDates: ['2026-10-17'] }))).toBeNull();
  });
});

describe('batas cabang (KEH-34)', () => {
  it('cabang 2 orang = 1, cabang 1 orang tetap boleh, cabang besar = pengaturan', () => {
    expect(branchCap(2, 1)).toBe(1);
    expect(branchCap(2, 2)).toBe(1);
    expect(branchCap(2, 3)).toBe(2);
    expect(branchCap(2, 10)).toBe(2);
  });
  it('tanggal penuh ditolak', () => {
    const ctx = context({ takenByOthers: new Map([['2026-11-03', 2]]), caps: new Map([['2026-11-03', 2]]) });
    expect(dateBlock('2026-11-03', ctx)).toBe('FULL');
  });
});

describe('tanggal lain', () => {
  it('sudah lewat, terlalu dekat (jalur terlambat), hari tutup, di luar periode, sudah libur', () => {
    const ctx = context({ today: '2026-11-02', earliest: '2026-11-04', closedDates: new Set(['2026-11-10']), replacementDates: ['2026-11-20'] });
    expect(dateBlock('2026-11-01', ctx)).toBe('PAST');
    expect(dateBlock('2026-11-03', ctx)).toBe('TOO_SOON');
    expect(dateBlock('2026-11-04', ctx)).toBeNull();
    expect(dateBlock('2026-11-10', ctx)).toBe('CLOSED');
    expect(dateBlock('2026-11-26', ctx)).toBe('OUTSIDE');
    expect(dateBlock('2026-11-20', ctx)).toBe('MINE');
  });
});

describe('simpan sebagian', () => {
  it('menerima berurutan; yang melanggar disebut, sisanya tetap', () => {
    const { accepted, rejected } = acceptDates(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-10', '2026-11-16', '2026-11-22'], context(), 4);
    expect(accepted).toEqual(['2026-11-02', '2026-11-03', '2026-11-10', '2026-11-16']);
    expect(rejected).toEqual([{ date: '2026-11-04', block: 'THREE_IN_ROW' }, { date: '2026-11-22', block: 'QUOTA' }]);
  });
  it('lebih dari jatah ditolak sebagai jatah penuh', () => {
    const { accepted, rejected } = acceptDates(['2026-11-02', '2026-11-10'], context(), 1);
    expect(accepted).toEqual(['2026-11-02']);
    expect(rejected).toEqual([{ date: '2026-11-10', block: 'QUOTA' }]);
  });
});

describe('jatah sebanding (GAJ-06)', () => {
  it('masuk 16 Nov pada periode 31 hari: 4 × 10/31 = 1,3 → 1', () => {
    expect(proratedQuota(4, P, '2026-11-16')).toBe(1);
  });
  it('masuk tanggal 11 pada periode 30 hari: 2 hari', () => {
    expect(proratedQuota(4, '2026-11-26', '2026-12-11')).toBe(2);
  });
  it('masuk sebelum periode: jatah penuh; sesudah periode: 0', () => {
    expect(proratedQuota(4, P, '2026-01-01')).toBe(4);
    expect(proratedQuota(4, P, '2026-12-01')).toBe(0);
  });
});

describe('tanda tidak memilih libur (KEH-135, 140)', () => {
  it('orang lama dinilai pada penutupan jendela', () => {
    expect(markDueAfter(P, '2026-01-01', 3, '2026-10-25')).toBe('2026-10-25');
  });
  it('orang baru sesudah jendela tutup: 3 hari pertama tanpa tanda (kejadian 96)', () => {
    expect(newcomerGraceEnds(P, '2026-11-10', 3, '2026-10-25')).toBe('2026-11-12');
    expect(markDueAfter(P, '2026-11-10', 3, '2026-10-25')).toBe('2026-11-12');
  });
});

describe('batas tukar dan pengganti', () => {
  it('H-2 dari tanggal yang lebih dekat (W32)', () => {
    expect(swapAnswerBy('2026-11-12', '2026-11-14', 2)).toBe('2026-11-10');
    expect(swapAnswerBy('2026-11-14', '2026-11-12', 2)).toBe('2026-11-10');
  });
  it('libur pengganti 14 hari (W33)', () => {
    expect(replacementChooseBy('2026-11-08', 14)).toBe('2026-11-22');
  });
});

describe('status hari (KEH-81)', () => {
  it('absen menang, lalu hari tutup, lalu libur terjadwal', () => {
    expect(dayStatus(true, true, true)).toBe('PRESENT');
    expect(dayStatus(false, true, true)).toBe('CLOSED');
    expect(dayStatus(false, false, true)).toBe('DAY_OFF');
    expect(dayStatus(false, false, false)).toBe('UNDETERMINED');
  });
});

describe('tanda tidak memilih libur (owner 8 Des 2026)', () => {
  it('baru dihitung mulai periode 26 Des 2026; periode 26 Nov diabaikan', () => {
    expect(DAY_OFF_MARKS_FROM).toBe('2026-12-26');
    expect(marksCount('2026-11-26')).toBe(false);
    expect(marksCount('2026-12-26')).toBe(true);
    expect(marksCount('2027-01-26')).toBe(true);
  });
});

describe('peringatan monopoli libur (owner 8 Des 2026, hanya peringatan)', () => {
  it('A: hari yang sama dua minggu berturut-turut, juga lintas periode', () => {
    expect(monopolyOf('2026-11-13', ['2026-11-06']).map((hit) => hit.kind)).toEqual(['SAME_WEEKDAY']);
    expect(monopolyOf('2026-11-13', ['2026-11-20'])[0].with).toBe('2026-11-20');
    expect(monopolyOf('2026-10-27', ['2026-10-20']).map((hit) => hit.kind)).toEqual(['SAME_WEEKDAY']);
    expect(monopolyOf('2026-11-13', ['2026-11-27'])).toEqual([]);
  });
  it('B: Sabtu (atau Minggu) yang sama di periode sebelum/sesudahnya', () => {
    expect(monopolyOf('2026-11-14', ['2026-12-05']).map((hit) => hit.kind)).toEqual(['SAME_WEEKEND']);
    expect(monopolyOf('2026-11-14', ['2026-10-17']).map((hit) => hit.kind)).toEqual(['SAME_WEEKEND']);
    expect(monopolyOf('2026-11-14', ['2026-11-29'])).toEqual([]); // Minggu periode berikut ≠ Sabtu
    expect(monopolyOf('2026-11-14', ['2027-01-02'])).toEqual([]); // dua periode sesudahnya
  });
  it('tanggal itu sendiri tidak dihitung', () => {
    expect(monopolyOf('2026-11-14', ['2026-11-14'])).toEqual([]);
  });
});
