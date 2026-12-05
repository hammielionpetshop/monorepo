import { describe, expect, it } from 'vitest';
import {
  datesText, forfeited, isStaffWeekStart, lastEndedWeek, payOpen, previousWeek, staffWeekOf, weekLabel, weekSegments, weeklyPayLines,
} from './weekly-pay';

describe('minggu uang mingguan staf', () => {
  it('26 Nov–7 Des digabung satu minggu, dibayar Selasa 8 Des', () => {
    expect(staffWeekOf('2026-11-26')).toEqual({ start: '2026-11-26', end: '2026-12-07', payDay: '2026-12-08' });
    expect(staffWeekOf('2026-12-03')).toEqual({ start: '2026-11-26', end: '2026-12-07', payDay: '2026-12-08' });
  });

  it('minggu biasa Selasa–Senin, dibayar Selasa sesudahnya', () => {
    expect(staffWeekOf('2026-12-08')).toEqual({ start: '2026-12-08', end: '2026-12-14', payDay: '2026-12-15' });
    expect(staffWeekOf('2026-12-14')).toEqual({ start: '2026-12-08', end: '2026-12-14', payDay: '2026-12-15' });
  });

  it('minggu terakhir yang selesai = yang dibayar Selasa ini', () => {
    expect(lastEndedWeek('2026-12-15').start).toBe('2026-12-08');
    expect(lastEndedWeek('2026-12-17').start).toBe('2026-12-08');
    expect(lastEndedWeek('2026-12-08').start).toBe('2026-11-26');
    expect(lastEndedWeek('2026-12-05').start).toBe('2026-11-26');
  });

  it('minggu sebelumnya berhenti di minggu pertama', () => {
    expect(previousWeek(staffWeekOf('2026-12-15'))?.start).toBe('2026-12-08');
    expect(previousWeek(staffWeekOf('2026-12-08'))?.start).toBe('2026-11-26');
    expect(previousWeek(staffWeekOf('2026-11-26'))).toBeNull();
  });

  it('kunci minggu hanya awal minggu yang sah', () => {
    expect(isStaffWeekStart('2026-11-26')).toBe(true);
    expect(isStaffWeekStart('2026-12-08')).toBe(true);
    expect(isStaffWeekStart('2026-12-01')).toBe(false);
    expect(isStaffWeekStart('2026-12-09')).toBe(false);
    expect(isStaffWeekStart('2026-11-24')).toBe(false);
  });

  it('Bayar aktif mulai hari bayar', () => {
    expect(payOpen(staffWeekOf('2026-12-08'), '2026-12-14')).toBe(false);
    expect(payOpen(staffWeekOf('2026-12-08'), '2026-12-15')).toBe(true);
  });

  it('label minggu', () => {
    expect(weekLabel(staffWeekOf('2026-11-26'))).toBe('26 Nov–7 Des 2026');
    expect(weekLabel(staffWeekOf('2026-12-29'))).toBe('29 Des 2026–4 Jan 2027');
  });
});

describe('rincian uang mingguan', () => {
  it('minggu yang melewati tanggal 25/26 terbelah per periode', () => {
    expect(weekSegments(staffWeekOf('2026-12-22'))).toEqual([
      { periodStart: '2026-11-26', from: '2026-12-22', to: '2026-12-25' },
      { periodStart: '2026-12-26', from: '2026-12-26', to: '2026-12-28' },
    ]);
  });

  it('hari Hadir × tarif periode masing-masing', () => {
    const rates: Record<string, number> = { '2026-11-26': 50_000, '2026-12-26': 45_000 };
    const result = weeklyPayLines(staffWeekOf('2026-12-22'), ['2026-12-22', '2026-12-24', '2026-12-26', '2026-12-28'], (p) => rates[p] ?? 0);
    expect(result.lines.map((l) => [l.dates.length, l.dailyRate, l.amount])).toEqual([[2, 50_000, 100_000], [2, 45_000, 90_000]]);
    expect(result).toMatchObject({ days: 4, amount: 190_000 });
  });

  it('minggu pertama 12 hari', () => {
    const dates = ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07'];
    expect(weeklyPayLines(staffWeekOf('2026-11-26'), dates, () => 40_000)).toMatchObject({ days: 10, amount: 400_000 });
  });

  it('hari di luar minggu tidak dihitung; berhenti dengan pemberitahuan dihitung sampai sehari sebelumnya', () => {
    const week = staffWeekOf('2026-12-08');
    expect(weeklyPayLines(week, ['2026-12-07', '2026-12-08', '2026-12-15'], () => 50_000).days).toBe(1);
    expect(weeklyPayLines(week, ['2026-12-08', '2026-12-09', '2026-12-10'], () => 50_000, '2026-12-10').amount).toBe(100_000);
  });

  it('kabur tanpa pemberitahuan = hangus; berhenti biasa tidak', () => {
    expect(forfeited({ kind: 'DEACTIVATE', withoutNotice: true })).toBe(true);
    expect(forfeited({ kind: 'DEACTIVATE', withoutNotice: false })).toBe(false);
    expect(forfeited({ kind: 'ACTIVATE' })).toBe(false);
    expect(forfeited(null)).toBe(false);
  });
});

describe('datesText: tanggal ringkas di slip', () => {
  it('tanggal berurutan digabung, lintas bulan ditulis jelas', () => {
    expect(datesText(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'])).toBe('22–25 Des 2026');
    expect(datesText(['2026-12-01', '2026-12-03', '2026-12-04'])).toBe('1, 3–4 Des 2026');
    expect(datesText(['2026-11-29', '2026-11-30', '2026-12-01'])).toBe('29 Nov–1 Des 2026');
    expect(datesText(['2026-11-26', '2026-12-02'])).toBe('26 Nov 2026, 2 Des 2026');
  });
});
