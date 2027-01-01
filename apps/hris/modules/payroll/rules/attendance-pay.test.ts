import { describe, expect, it } from 'vitest';
import {
  attendancePay, dayAmount, dayOffGrantOn, earlyLeaveAmount, escalationAt, escalationSeries, proratedBase, sickLetterAt, waiverKey, type PayDay, type PayInput, type PayRules,
} from './attendance-pay';

// Angka HRIS lama yang berlaku sejak 26 September 2026 (spec L4b §3.1).
const OLD_RULES: PayRules = {
  divisor: 26, lateRate: 1000, overtimeRate: 10000,
  permitSick: { start: 1, step: 0, max: 2 }, sudden: { start: 1, step: 0, max: 2 }, alpha: { start: 1, step: 0, max: 2 },
  sickLetter: { day1: 0, day2to3: 0.5, day4plus: 1 }, training: 1, compensation: 1,
  fines: { IN: 15000, OUT: 5000, RETURN: 5000, surcharge: 5000, dayOffMissing: 10000 },
};
const RISING: PayRules = {
  ...OLD_RULES,
  permitSick: { start: 1.5, step: 0.2, max: 2 }, sudden: { start: 1.25, step: 0.25, max: 2 }, alpha: { start: 1.5, step: 0.5, max: 3 },
};

const PERIOD = { start: '2026-10-26', end: '2026-11-25' };
const day = (workDate: string, over: Partial<PayDay> = {}): PayDay => ({ workDate, status: 'PRESENT', lateMinutes: null, absence: null, tags: [], ...over });

function input(over: Partial<PayInput> = {}): PayInput {
  return {
    monthly: 2_600_000, period: PERIOD, workedFrom: PERIOD.start, workedUntil: PERIOD.end,
    ownerPosition: false, training: false, compensationApplies: true, tracked: true, days: [],
    lateTolerance: () => 5, lateExplained: new Set(), overtime: [], forgot: [], dayOffMissing: false, workRequests: [],
    waived: new Map(), rules: RISING, ...over,
  };
}
const line = (result: ReturnType<typeof attendancePay>, key: string) => result.lines.find((l) => l.key === key);

describe('tangga pengali seperti HRIS lama (start, step, max)', () => {
  it('naik tiap hari lalu mentok', () => {
    expect(escalationSeries({ start: 1.5, step: 0.2, max: 2 })).toEqual([1.5, 1.7, 1.9, 2]);
    expect(escalationAt({ start: 1.5, step: 0.2, max: 2 }, 9)).toBe(2);
  });
  it('step 0 = rata, tidak naik', () => {
    expect(escalationSeries({ start: 1, step: 0, max: 2 })).toEqual([1]);
    expect(escalationAt({ start: 1, step: 0, max: 2 }, 5)).toBe(1);
  });
  it('sakit dengan surat: 0 · 0,5 · 0,5 · 1', () => {
    expect([1, 2, 3, 4, 7].map((n) => sickLetterAt(OLD_RULES.sickLetter, n))).toEqual([0, 0.5, 0.5, 1, 1]);
  });
});

describe('rupiah per hari dan prorata', () => {
  it('pembulatan per hari ,5 ke atas (contoh Rp390.385)', () => {
    expect(dayAmount(2_900_000, 1.5, 26) + dayAmount(2_900_000, 2, 26)).toBe(390_385);
    expect(dayAmount(2_600_000, 1, 26)).toBe(100_000);
  });
  it('masuk tanggal 11 November di periode 31 hari', () => {
    expect(proratedBase(3_100_000, PERIOD, '2026-11-11', PERIOD.end)).toBe(1_500_000);
    expect(proratedBase(3_100_000, PERIOD, PERIOD.start, PERIOD.end)).toBe(3_100_000);
  });
});

describe('jatah libur pemberian periode 26 Nov 2026', () => {
  const absent = (date: string, absence: string | null = null) => day(date, absence ? { status: absence.startsWith('SICK') ? 'SICK' : 'PERMIT', absence } : { status: 'ALPHA' });
  const run = (days: PayDay[], over: Partial<PayInput> = {}) => attendancePay(input({ days, rules: OLD_RULES, dayOffGrant: 4, monthly: 1_800_000, ...over }));

  it('hanya periode itu', () => {
    expect(['2026-10-26', '2026-11-26', '2026-12-26'].map(dayOffGrantOn)).toEqual([null, 4, null]);
  });
  it('1 libur diajukan + 6 alpha: 3 ditutup jatah, 3 tetap dipotong', () => {
    const r = run([day('2026-11-20', { status: 'DAY_OFF' }), ...['01', '02', '03', '04', '05', '06'].map((d) => absent(`2026-11-${d}`))]);
    expect(r.grantedDaysOff).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
    expect(line(r, 'ALPHA')?.amount).toBe(207_693);
    expect(r.deductions).toBe(207_693);
  });
  it('hari kosong yang tidak dinilai dan libur yang diganti masuk memakai jatah', () => {
    const blank = ['01', '02', '03', '04'].map((d) => day(`2026-11-${d}`, { status: 'UNDETERMINED' }));
    expect(line(run([...blank, absent('2026-11-10')]), 'ALPHA')?.amount).toBe(69_231);
    const r = run([day('2026-11-20'), absent('2026-11-10')], { dayOffWorked: ['2026-11-20'], dayOffGrant: 1 });
    expect(r.grantedDaysOff).toEqual([]);
  });
  it('izin dan sakit ikut ditutup, potongan terbesar dulu; tanpa pemberian semua dipotong', () => {
    const days = [absent('2026-11-01', 'SICK_LETTER'), absent('2026-11-02', 'SICK_LETTER'), absent('2026-11-03', 'PERMIT_SUDDEN'), absent('2026-11-04', 'SICK')];
    const r = run(days, { dayOffGrant: 2 });
    expect(r.grantedDaysOff).toEqual(['2026-11-03', '2026-11-04']);
    expect(r.deductions).toBe(34_615);
    expect(run(days, { dayOffGrant: null }).deductions).toBe(34_615 + 2 * 69_231);
  });
});

describe('attendancePay', () => {
  it('telat: dalam toleransi 0, lebih dipotong seluruh menit; dijelaskan dan ditiadakan 0', () => {
    const result = attendancePay(input({
      days: [day('2026-10-27', { lateMinutes: 5 }), day('2026-10-28', { lateMinutes: 6 }), day('2026-10-29', { lateMinutes: 40 }), day('2026-10-30', { lateMinutes: 12 })],
      lateExplained: new Set(['2026-10-29']),
      waived: new Map([[waiverKey('LATE', '2026-10-30'), 'QR rusak']]),
    }));
    const late = line(result, 'LATE');
    expect(late?.amount).toBe(6000);
    expect(late?.details.map((d) => d.amount)).toEqual([0, 6000, 0, 0]);
    expect(late?.details[3].note).toContain('QR rusak');
  });

  it('tiga tangga terpisah; izin duka ikut tangga izin', () => {
    const result = attendancePay(input({
      days: [
        day('2026-10-27', { status: 'PERMIT', absence: 'PERMIT' }),
        day('2026-10-28', { status: 'ALPHA' }),
        day('2026-10-29', { status: 'PERMIT', absence: 'BEREAVEMENT' }),
        day('2026-10-30', { status: 'SICK', absence: 'SICK' }),
        day('2026-10-31', { status: 'PERMIT', absence: 'PERMIT_SUDDEN' }),
      ],
    }));
    expect(line(result, 'PERMIT_SICK')?.details.map((d) => d.text)).toEqual([
      'Hari ke-1 (izin), pengali 1,5×', 'Hari ke-2 (izin duka), pengali 1,7×', 'Hari ke-3 (sakit tanpa surat), pengali 1,9×',
    ]);
    expect(line(result, 'PERMIT_SICK')?.amount).toBe(150_000 + 170_000 + 190_000);
    expect(line(result, 'ALPHA')?.amount).toBe(150_000);
    expect(line(result, 'SUDDEN')?.amount).toBe(125_000);
  });

  it('sakit dengan surat per periode, cuti dan libur dibayar penuh', () => {
    const result = attendancePay(input({
      days: [
        day('2026-11-03', { status: 'SICK', absence: 'SICK_LETTER' }),
        day('2026-11-20', { status: 'SICK', absence: 'SICK_LETTER' }),
        day('2026-11-21', { status: 'SICK', absence: 'SICK_LETTER' }),
        day('2026-11-22', { status: 'LEAVE', absence: 'ANNUAL_LEAVE' }),
        day('2026-11-23', { status: 'DAY_OFF' }),
        day('2026-11-24', { status: 'CLOSED' }),
      ],
    }));
    expect(line(result, 'SICK_LETTER')?.amount).toBe(0 + 50_000 + 50_000);
    expect(result.paidFull).toEqual({ dayOff: 1, leave: 1, closed: 1 });
  });

  it('Training: rata pengali training, surat dokter tetap aturan surat', () => {
    const result = attendancePay(input({
      training: true,
      days: [day('2026-10-27', { status: 'ALPHA' }), day('2026-10-28', { status: 'ALPHA' }), day('2026-10-29', { status: 'ALPHA' }),
        day('2026-10-30', { status: 'SICK', absence: 'SICK_LETTER' }), day('2026-10-31', { status: 'SICK', absence: 'SICK_LETTER' })],
    }));
    expect(line(result, 'ALPHA')?.amount).toBe(300_000);
    expect(line(result, 'SICK_LETTER')?.amount).toBe(50_000);
  });

  it('belum ditentukan dan alpha yang penjelasannya menunggu tidak dipotong', () => {
    const result = attendancePay(input({
      days: [day('2026-10-27', { status: 'UNDETERMINED' }), day('2026-10-28', { status: 'ALPHA', tags: ['Penjelasan menunggu keputusan'] })],
    }));
    expect(result.deductions).toBe(0);
    expect(result.pending).toHaveLength(2);
  });

  it('lembur, kompensasi libur (hanya yang masuk), dan jabatan tanpa kompensasi', () => {
    const base = { overtime: [{ workDate: '2026-11-02', hours: 2 }], workRequests: [{ workDate: '2026-11-08', present: true }, { workDate: '2026-11-15', present: false }] };
    const result = attendancePay(input({ ...base, rules: OLD_RULES }));
    expect(line(result, 'OVERTIME')?.amount).toBe(20_000);
    expect(line(result, 'COMPENSATION')?.amount).toBe(100_000);
    expect(line(attendancePay(input({ ...base, compensationApplies: false })), 'COMPENSATION')).toBeUndefined();
  });

  it('gaji 2 jenis: masuk di hari libur yang dipilih dibayar walau tidak diminta, mulai 26 Nov 2026; satu hari sekali', () => {
    const dec = { start: '2026-11-26', end: '2026-12-25' };
    const r = attendancePay(input({
      period: dec, workedFrom: dec.start, workedUntil: dec.end, rules: OLD_RULES,
      workRequests: [{ workDate: '2026-12-06', present: true }], dayOffWorked: ['2026-12-06', '2026-12-20'],
    }));
    expect(line(r, 'COMPENSATION')?.details.map((d) => [d.workDate, d.amount])).toEqual([['2026-12-06', 100_000], ['2026-12-20', 100_000]]);
    expect(line(r, 'COMPENSATION')?.details[1].text).toContain('Masuk di hari libur yang dipilih');
    // Periode lama tidak berubah (tidak memicu Koreksi Periode Lalu).
    expect(line(attendancePay(input({ rules: OLD_RULES, dayOffWorked: ['2026-11-08'] })), 'COMPENSATION')).toBeUndefined();
    expect(line(attendancePay(input({ period: dec, workedFrom: dec.start, workedUntil: dec.end, compensationApplies: false, dayOffWorked: ['2026-12-06'] })), 'COMPENSATION')).toBeUndefined();
  });

  it('denda lupa absen: tambahan mulai kejadian ke-5 per jenis; ditiadakan tetap tampil; tidak memilih libur', () => {
    const forgot = [1, 2, 3, 4, 5].map((nth) => ({ eventId: nth, kind: 'OUT' as const, workDate: `2026-11-0${nth}`, nth }));
    const result = attendancePay(input({
      forgot: [...forgot, { eventId: 9, kind: 'IN', workDate: '2026-11-06', nth: 1 }],
      dayOffMissing: true,
      waived: new Map([[waiverKey('FINE', '2026-11-01', 'OUT'), 'Server bermasalah']]),
    }));
    const fine = line(result, 'FINE');
    expect(fine?.details.map((d) => d.amount)).toEqual([0, 5000, 5000, 5000, 10000, 15000, 10000]);
    expect(fine?.amount).toBe(50_000);
  });

  it('Pemilik dan orang tidak diabsen hanya mendapat gaji tetap', () => {
    const facts = { days: [day('2026-10-27', { status: 'ALPHA' })], overtime: [{ workDate: '2026-11-02', hours: 3 }] };
    for (const result of [attendancePay(input({ ...facts, ownerPosition: true })), attendancePay(input({ ...facts, tracked: false }))]) {
      expect(result.lines.map((l) => l.key)).toEqual(['BASE']);
      expect(result.estimate).toBe(2_600_000);
    }
  });

  it('perkiraan = gaji tetap + tambahan − potongan', () => {
    const result = attendancePay(input({ rules: OLD_RULES, days: [day('2026-10-27', { status: 'ALPHA' })], overtime: [{ workDate: '2026-11-02', hours: 1 }] }));
    expect(result.estimate).toBe(2_600_000 + 10_000 - 100_000);
  });
});

describe('pulang cepat per jam (owner 4 Des 2026)', () => {
  it('contoh owner: Rp2,6 jt ÷ 26 = Rp100.000/hari, shift 8 jam = Rp12.500/jam, kurang 2 jam = Rp25.000', () => {
    expect(earlyLeaveAmount(2_600_000, 26, 480, 1)).toBe(12_500);
    expect(earlyLeaveAmount(2_600_000, 26, 480, 2)).toBe(25_000);
    expect(earlyLeaveAmount(2_600_000, 26, 480, 0)).toBe(0);
  });
  it('Setujui = penuh, menunggu & potongan tetap = dipotong; Training ikut; di luar masa kerja diabaikan', () => {
    const facts = (decision: 'APPROVED' | 'PENDING' | 'CUT', workDate = '2026-11-02') => ({ workDate, minutes: 130, shortHours: 3, workMinutes: 480, decision });
    const result = attendancePay(input({
      training: true,
      earlyLeave: [facts('APPROVED', '2026-11-02'), facts('PENDING', '2026-11-03'), facts('CUT', '2026-11-04'), facts('CUT', '2026-10-20')],
    }));
    const early = line(result, 'EARLY_LEAVE')!;
    expect(early.details.map((d) => d.amount)).toEqual([0, 37_500, 37_500]);
    expect(early.details.map((d) => d.note)).toEqual(['Disetujui HR: dihitung penuh', 'Menunggu keputusan HR', null]);
    expect(early.details[0].full).toBe(37_500);
    expect(early.details[2].text).toBe('Pulang cepat 2 jam 10 menit: kurang 3 dari 8 jam kerja × Rp12.500/jam');
    expect(early.amount).toBe(75_000);
    expect(result.deductions).toBe(75_000);
  });
  it('jabatan Pemilik tidak dipotong', () => {
    const result = attendancePay(input({ ownerPosition: true, earlyLeave: [{ workDate: '2026-11-02', minutes: 120, shortHours: 2, workMinutes: 480, decision: 'CUT' }] }));
    expect(line(result, 'EARLY_LEAVE')).toBeUndefined();
  });
});

describe('denda libur dadakan dan monopoli (owner 8 Des 2026)', () => {
  const rules: PayRules = { ...RISING, fines: { ...RISING.fines, dayOffSudden: 5000, dayOffMonopoly: 0 } };

  it('satu denda per libur dadakan, bisa ditiadakan', () => {
    const result = attendancePay(input({
      rules: { ...rules, fines: { ...rules.fines, dayOffClose: 5000 } }, dayOffSudden: ['2026-10-30', '2026-11-10'], dayOffClose: [{ workDate: '2026-10-30', text: 'dekat dengan libur 29 Okt' }],
      waived: new Map([[waiverKey('FINE', '2026-11-10', 'DAY_OFF_SUDDEN'), 'Anak sakit']]),
    }));
    const fine = line(result, 'FINE')!;
    expect(fine.details.map((d) => [d.workDate, d.amount, d.waive?.fineKind])).toEqual([
      ['2026-10-30', 5000, 'DAY_OFF_SUDDEN'], ['2026-10-30', 5000, 'DAY_OFF_CLOSE'], ['2026-11-10', 0, 'DAY_OFF_SUDDEN'],
    ]);
    expect(fine.amount).toBe(10000);
  });

  it('nominal Rp0 (monopoli sekarang, dadakan sebelum 26 Des) tidak tampil di slip', () => {
    const result = attendancePay(input({
      rules: { ...rules, fines: { ...rules.fines, dayOffSudden: 0 } },
      dayOffSudden: ['2026-10-30'], dayOffMonopoly: [{ workDate: '2026-11-06', text: 'Jumat dua minggu berturut-turut' }],
    }));
    expect(line(result, 'FINE')?.details ?? []).toEqual([]);
  });

  it('monopoli didenda bila nominalnya diisi', () => {
    const result = attendancePay(input({
      rules: { ...rules, fines: { ...rules.fines, dayOffMonopoly: 2000 } },
      dayOffMonopoly: [{ workDate: '2026-11-06', text: 'Jumat dua minggu berturut-turut' }],
    }));
    expect(line(result, 'FINE')!.details[0]).toMatchObject({ amount: 2000, waive: { kind: 'FINE', fineKind: 'DAY_OFF_MONOPOLY' } });
  });
});
