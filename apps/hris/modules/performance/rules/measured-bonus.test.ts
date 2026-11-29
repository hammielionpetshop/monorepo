import { describe, expect, it } from 'vitest';
import {
  earliestFrom, evaluateDays, evaluatePeriod, evaluateStreak, isUnfavorable, passes, priorStreak, ruleProblem, ruleSentence, versionOn,
  type RuleInput, type RuleVersion,
} from './measured-bonus';
import { shiftPeriod } from './measures';

const v = (over: Partial<RuleVersion> = {}): RuleVersion => ({
  id: 1, ruleId: 1, metricCode: 'CASH_DAY', comparator: 'LTE', threshold: 5000, span: 'DAY', streakPeriods: null,
  amount: 10000, fund: 'OFFICE', positionIds: [3], branchId: null, fromDate: '2026-11-26', ...over,
});

describe('versi aturan', () => {
  it('memilih from_date terbesar ≤ tanggal, sama tanggal = id terbesar, berhenti = tidak berlaku', () => {
    const list = [v({ id: 1, fromDate: '2026-11-26' }), v({ id: 2, fromDate: '2026-12-05' }), v({ id: 3, fromDate: '2026-12-05' })];
    expect(versionOn(list, '2026-11-30', null)?.id).toBe(1);
    expect(versionOn(list, '2026-12-05', null)?.id).toBe(3);
    expect(versionOn(list, '2026-11-25', null)).toBeNull();
    expect(versionOn(list, '2026-12-10', '2026-12-10')).toBeNull();
  });
});

describe('pembanding', () => {
  it('≤ < = ≥', () => {
    expect(passes(5000, 'LTE', 5000)).toBe(true);
    expect(passes(5000, 'LT', 5000)).toBe(false);
    expect(passes(0, 'EQ', 0)).toBe(true);
    expect(passes(95, 'GTE', 95.5)).toBe(false);
  });
});

describe('per hari (KIN-60)', () => {
  it('hari tanpa data tidak gagal dan tidak terpenuhi; penerima dari jabatan + cabang hari itu', () => {
    const r = evaluateDays([v()], null, [
      { date: '2026-11-26', positionId: 3, branchId: 1, value: 0 },
      { date: '2026-11-27', positionId: 3, branchId: 1, value: null },
      { date: '2026-11-28', positionId: 3, branchId: 1, value: 7000 },
      { date: '2026-11-29', positionId: 9, branchId: 1, value: 0 },
    ]);
    expect(r.status).toBe('MET');
    expect(r.days.map((d) => d.date)).toEqual(['2026-11-26', '2026-11-28']);
    expect(r.amount).toBe(10000);
    expect(r.sentence).toBe('1 dari 2 hari terpenuhi — Rp10.000');
  });
  it('versi berganti di tengah periode: nominal hari itu dari versi hari itu', () => {
    const r = evaluateDays([v({ id: 1 }), v({ id: 2, fromDate: '2026-11-28', amount: 20000 })], null, [
      { date: '2026-11-27', positionId: 3, branchId: 1, value: 0 },
      { date: '2026-11-28', positionId: 3, branchId: 1, value: 0 },
    ]);
    expect(r.amount).toBe(30000);
  });
  it('cabang khusus: hari di cabang lain bukan penerima', () => {
    const r = evaluateDays([v({ branchId: 2 })], null, [{ date: '2026-11-27', positionId: 3, branchId: 1, value: 0 }]);
    expect(r.status).toBe('NOT_ELIGIBLE');
  });
});

describe('per periode', () => {
  const ver = v({ metricCode: 'LATE_DAYS', comparator: 'EQ', threshold: 0, span: 'PERIOD', amount: 100000 });
  it('periode tidak penuh tidak dinilai', () => {
    expect(evaluatePeriod(ver, { full: false, positionId: 3, branchId: 1, value: 0 }).status).toBe('NOT_ELIGIBLE');
  });
  it('belum ada data tidak terpenuhi', () => {
    expect(evaluatePeriod(ver, { full: true, positionId: 3, branchId: 1, value: null }).status).toBe('NO_DATA');
  });
  it('terpenuhi dan tidak', () => {
    expect(evaluatePeriod(ver, { full: true, positionId: 3, branchId: 1, value: 0 }).amount).toBe(100000);
    const no = evaluatePeriod(ver, { full: true, positionId: 3, branchId: 1, value: 2 });
    expect(no.status).toBe('NOT_MET');
    expect(no.sentence).toBe('Belum terpenuhi: 2 hari (syarat = 0 hari)');
  });
});

describe('berturut-turut (KIN-61)', () => {
  const ver = v({ metricCode: 'ABSENCE_DAYS', comparator: 'EQ', threshold: 0, span: 'STREAK', streakPeriods: 3, amount: 150000 });
  const prev = (s: string) => shiftPeriod(s, -1);
  const fact = { full: true, positionId: 3, branchId: 1, value: 0 };
  it('bonus di periode ke-3, lalu mulai dari nol', () => {
    expect(evaluateStreak(ver, fact, 0).amount).toBe(0);
    expect(evaluateStreak(ver, fact, 2).amount).toBe(150000);
    const history = [
      { periodStart: '2026-10-26', met: true, awarded: true },
      { periodStart: '2026-09-26', met: true, awarded: false },
    ];
    expect(priorStreak(history, '2026-11-26', prev)).toBe(0);
    expect(priorStreak([{ periodStart: '2026-10-26', met: true, awarded: false }, { periodStart: '2026-09-26', met: true, awarded: false }], '2026-11-26', prev)).toBe(2);
  });
  it('periode tidak penuh atau tidak tercatat memutus', () => {
    expect(priorStreak([{ periodStart: '2026-09-26', met: true, awarded: false }], '2026-11-26', prev)).toBe(0);
    expect(evaluateStreak(ver, { ...fact, full: false }, 2).amount).toBe(0);
  });
  it('pindah ke tempat yang termasuk penerima tidak memutus; ke luar penerima tidak dinilai', () => {
    const both = v({ ...ver, positionIds: [3, 4] });
    expect(evaluateStreak(both, { ...fact, positionId: 4, branchId: 2 }, 2).amount).toBe(150000);
    expect(evaluateStreak(ver, { ...fact, positionId: 4 }, 2).status).toBe('NOT_ELIGIBLE');
  });
});

describe('isian aturan (KIN-59)', () => {
  const ok: RuleInput = {
    name: 'Kasir teliti harian', metricCode: 'CASH_DAY', comparator: 'LTE', threshold: 5000, span: 'DAY', streakPeriods: null,
    amount: 10000, fund: 'OFFICE', positionIds: [3], branchId: null, reason: 'Mendorong kasir teliti tiap hari',
  };
  it('lolos', () => expect(ruleProblem(ok, new Set([1]))).toBeNull());
  it('rentang tidak cocok dengan angka ditolak', () => {
    expect(ruleProblem({ ...ok, span: 'PERIOD' }, new Set())).toMatch(/hanya bisa dinilai per hari/);
  });
  it('GM/Pemilik bukan penerima', () => {
    expect(ruleProblem({ ...ok, positionIds: [1] }, new Set([1]))).toMatch(/Pemilik dan GM/);
  });
  it('sumber dana wajib, persen ≤ 100, berturut-turut butuh jumlah periode', () => {
    expect(ruleProblem({ ...ok, fund: '' }, new Set())).toMatch(/sumber dana/);
    expect(ruleProblem({ ...ok, metricCode: 'PCT_DISPLAY', span: 'PERIOD', comparator: 'GTE', threshold: 120 }, new Set())).toMatch(/100/);
    expect(ruleProblem({ ...ok, metricCode: 'LATE_DAYS', span: 'STREAK' }, new Set())).toMatch(/berturut-turut 2 sampai 12/);
  });
  it('kalimat aturan', () => {
    expect(ruleSentence(v())).toBe('Selisih kasir hari itu ≤ Rp5.000 → Rp10.000 per hari terpenuhi');
  });
});

describe('kapan berlaku (§9 no.8)', () => {
  const base = v();
  it('baru / naik = besok; turun / diperketat / penerima dikurangi = 7 hari', () => {
    expect(isUnfavorable(null, base)).toBe(false);
    expect(isUnfavorable(base, { ...base, amount: 15000, threshold: 6000 })).toBe(false);
    expect(isUnfavorable(base, { ...base, amount: 5000 })).toBe(true);
    expect(isUnfavorable(base, { ...base, threshold: 3000 })).toBe(true);
    expect(isUnfavorable({ ...base, comparator: 'GTE', threshold: 90 }, { ...base, comparator: 'GTE', threshold: 95 })).toBe(true);
    expect(isUnfavorable({ ...base, positionIds: [3, 4] }, base)).toBe(true);
    expect(isUnfavorable(base, { ...base, branchId: 2 })).toBe(true);
    expect(earliestFrom('2026-11-29', false)).toBe('2026-11-30');
    expect(earliestFrom('2026-11-29', true)).toBe('2026-12-06');
  });
});

describe('penerima', () => {
  it('bukan penerima ditandai recipient false; periode tidak penuh tetap penerima', () => {
    const ver = v({ metricCode: 'LATE_DAYS', comparator: 'EQ', threshold: 0, span: 'PERIOD' });
    expect(evaluatePeriod(ver, { full: true, positionId: 9, branchId: 1, value: 0 }).recipient).toBe(false);
    expect(evaluatePeriod(ver, { full: false, positionId: 3, branchId: 1, value: 0 }).recipient).toBe(true);
    expect(evaluateDays([v()], null, [{ date: '2026-11-27', positionId: 9, branchId: 1, value: 0 }]).recipient).toBe(false);
  });
});
