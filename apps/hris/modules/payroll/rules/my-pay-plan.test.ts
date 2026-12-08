import { describe, expect, it } from 'vitest';
import { buildMonthPlan, shortDayText, type PlanInput } from './my-pay-plan';
import { staffWeekOf } from './weekly-pay';

// Tampilan Gaji Saya (owner 8 Des 2026): contoh kanvas "Opsi A + C" — gaji 1,8 jt, tarif 30 rb, hari ini 9 Des 2026.
const base = (over: Partial<PlanInput> = {}): PlanInput => ({
  periodStart: '2026-11-26', periodEnd: '2026-12-25', today: '2026-12-09', rate: 30_000,
  weeks: [
    { week: staffWeekOf('2026-11-26'), row: { state: 'PAID', stateLabel: 'Sudah diterima', days: 11, amount: 330_000, presentDates: [] } },
    { week: staffWeekOf('2026-12-08'), row: { state: 'RUNNING', stateLabel: 'Minggu berjalan', days: 1, amount: 30_000, presentDates: ['2026-12-08'] } },
    { week: staffWeekOf('2026-12-15'), row: null },
    { week: staffWeekOf('2026-12-22'), row: null },
  ],
  planned: new Set(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-15', '2026-12-16', '2026-12-22', '2026-12-23', '2026-12-26']),
  settlements: [], monthTotal: 1_805_000, monthEstimate: true, payDate: '2027-01-01', monthPaid: false,
  ...over,
});

describe('buildMonthPlan', () => {
  it('menyusun tiap Selasa + gaji bulanan; jumlah sebulan = diterima dalam sebulan', () => {
    const plan = buildMonthPlan(base());
    expect(plan.rows.map((r) => [r.dateText, r.amount, r.estimate])).toEqual([
      ['Sel, 8 Des', 330_000, false],
      ['Sel, 15 Des', 150_000, true], // 1 hadir + 4 rencana (9–12 Des)
      ['Sel, 22 Des', 60_000, true],
      ['Sel, 29 Des', 60_000, true], // hanya 22–25 Des (bagian periode ini); 26 Des milik periode berikut
      ['Jum, 1 Jan 2027', 1_805_000 - 600_000, true],
    ]);
    expect(plan.weekly).toEqual({ amount: 600_000, days: 20, estimate: true });
    expect(plan.rows.reduce((s, r) => s + (r.amount ?? 0), 0)).toBe(plan.total.amount);
    expect(plan.rows[0].title).toBe('Mingguan 26 Nov–7 Des');
    expect(plan.rows[3].title).toBe('Mingguan 22–25 Des');
  });

  it('tanpa rencana kerja: minggu mendatang dan gaji bulanan tanpa angka', () => {
    const plan = buildMonthPlan(base({ planned: null }));
    expect(plan.rows.find((r) => r.dateText === 'Sel, 22 Des')?.amount).toBeNull();
    expect(plan.weekly.amount).toBeNull();
    expect(plan.monthly.amount).toBeNull();
  });

  it('periode lewat: tidak ada perkiraan; pelunasan ikut dikurangkan', () => {
    const plan = buildMonthPlan(base({
      today: '2027-01-05', monthEstimate: false, planned: new Set(),
      weeks: [
        { week: staffWeekOf('2026-11-26'), row: { state: 'PAID', stateLabel: 'Sudah diterima', days: 11, amount: 330_000, presentDates: [] } },
        { week: staffWeekOf('2026-12-08'), row: { state: 'LATE', stateLabel: 'Belum dibayar', days: 5, amount: 150_000, presentDates: [] } },
      ],
      settlements: [{ label: 'Pelunasan gaji', amount: 100_000, date: '2026-12-10' }],
    }));
    expect(plan.rows.every((r) => !r.estimate)).toBe(true);
    expect(plan.monthly.amount).toBe(1_805_000 - 330_000 - 150_000 - 100_000);
    expect(plan.rows.find((r) => r.kind === 'SETTLEMENT')?.status).toBe('DONE');
  });

  it('tanggal pendek', () => {
    expect(shortDayText('2026-12-15', 2026)).toBe('Sel, 15 Des');
    expect(shortDayText('2027-01-01', 2026)).toBe('Jum, 1 Jan 2027');
  });
});
