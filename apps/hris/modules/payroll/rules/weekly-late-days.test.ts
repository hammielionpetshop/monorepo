import { describe, expect, it } from 'vitest';
import { lateDaysOf, lateDaysShort, lateDaysText, type LateDaySlip } from './weekly-late-days';

const week = { start: '2026-12-08', end: '2026-12-14' };
const paid = ['2026-12-08', '2026-12-09', '2026-12-11', '2026-12-12', '2026-12-14'];
const run = (over: Partial<Parameters<typeof lateDaysOf>[0]> = {}) => lateDaysOf({
  week, presentDates: [...paid, '2026-12-10'], paidDates: paid, rateOf: () => 50_000, slipOf: () => undefined, settledUpTo: () => null, ...over,
});
const slip = (over: Partial<LateDaySlip>): LateDaySlip => ({ closed: false, everClosed: false, noted: new Set(), ...over });

describe('hari Hadir di luar uang mingguan yang sudah dibayar', () => {
  it('dibetulkan sesudah dibayar: ikut gaji bulanan, kalimatnya menyebut tanggal dan uangnya', () => {
    const [g] = run();
    expect(g).toEqual({ periodStart: '2026-11-26', kind: 'MONTHLY', dates: ['2026-12-10'], amount: 50_000, settledUpTo: null });
    expect(lateDaysText(g, '2027-01-01')).toBe('Kerja 10 Des 2026 (1 hari) baru tercatat Hadir sesudah uang minggu ini dibayar. Uangnya Rp50.000 tidak hilang: ikut gaji bulanan tanggal 1 Januari 2027.');
    expect(lateDaysShort(g)).toBe('1 hari lagi (10 Des 2026) Rp50.000 ikut gaji bulanan');
  });

  it('tidak ada yang tertinggal, tanpa tarif, atau sesudah nonaktif: kosong', () => {
    expect(run({ presentDates: paid })).toEqual([]);
    expect(run({ rateOf: () => 0 })).toEqual([]);
    expect(run({ stopBefore: '2026-12-10' })).toEqual([]);
  });

  it('slip bulanan sudah ditutup: yang tercatat ikut slip itu dipisah dari yang dibetulkan sesudahnya', () => {
    expect(run({ slipOf: () => slip({ closed: true, everClosed: true, noted: new Set(['2026-12-10']) }) })[0].kind).toBe('IN_SLIP');
    const [g] = run({ slipOf: () => slip({ closed: true, everClosed: true }) });
    expect(g.kind).toBe('NEXT_SLIP');
    expect(lateDaysText(g, '2027-01-01')).toContain('slip gaji bulanan berikutnya');
    expect(lateDaysText(g, '2027-01-01')).not.toContain('Rp');
  });

  it('slip dibuka kembali dan masa pelunasan tidak disebut baru dibetulkan', () => {
    expect(run({ slipOf: () => slip({ everClosed: true }) })[0].kind).toBe('IN_SLIP');
    expect(run({ settledUpTo: () => '2026-12-10' })[0]).toMatchObject({ kind: 'SETTLED', settledUpTo: '2026-12-10' });
    expect(run({ settledUpTo: () => '2026-12-09' })[0].kind).toBe('MONTHLY');
  });

  it('minggu yang melewati tanggal 25/26 dipisah per periode dengan tarifnya', () => {
    const rows = run({
      week: { start: '2026-12-22', end: '2026-12-28' }, presentDates: ['2026-12-25', '2026-12-26', '2026-12-27'], paidDates: [],
      rateOf: (p) => (p === '2026-11-26' ? 50_000 : 60_000),
    });
    expect(rows.map((g) => [g.periodStart, g.dates.length, g.amount])).toEqual([['2026-11-26', 1, 50_000], ['2026-12-26', 2, 120_000]]);
  });
});
