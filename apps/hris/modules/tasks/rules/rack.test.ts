import { describe, expect, it } from 'vitest';
import { datesBetween } from './tasks';
import { perWeekReminderDue, rackProblem, rackSlotsFor, summarizeRack, type RackDay } from './rack';

const week = (from: string, to: string, status: RackDay['status'], schedule: RackDay['schedule'] = 'PER_WEEK', perWeek: number | null = 3): RackDay[] =>
  datesBetween(from, to).map((date) => ({ date, status, schedule, perWeek: schedule === 'PER_WEEK' ? perWeek : null }));

describe('jatah rak (spec F4-2 §3)', () => {
  it('tiap hari kerja: satu jatah per hari kerja; libur/cuti/izin/sakit/tutup bukan jatah, alpha jatah', () => {
    const days: RackDay[] = [
      { date: '2026-11-30', status: 'PRESENT', schedule: 'EVERY_WORKDAY', perWeek: null },
      { date: '2026-12-01', status: 'DAY_OFF', schedule: 'EVERY_WORKDAY', perWeek: null },
      { date: '2026-12-02', status: 'LEAVE', schedule: 'EVERY_WORKDAY', perWeek: null },
      { date: '2026-12-03', status: 'SICK', schedule: 'EVERY_WORKDAY', perWeek: null },
      { date: '2026-12-04', status: 'CLOSED', schedule: 'EVERY_WORKDAY', perWeek: null },
      { date: '2026-12-05', status: 'ALPHA', schedule: 'EVERY_WORKDAY', perWeek: null },
    ];
    const slots = rackSlotsFor(days, [{ workDate: '2026-11-30', status: 'DONE' }]);
    expect(summarizeRack(slots, '2026-11-26')).toMatchObject({ quota: 2, done: 1 });
  });

  it('dua laporan di satu hari dihitung satu', () => {
    const days = week('2026-11-30', '2026-11-30', 'PRESENT', 'EVERY_WORKDAY');
    const slots = rackSlotsFor(days, [{ workDate: '2026-11-30', status: 'DONE' }, { workDate: '2026-11-30', status: 'DONE' }]);
    expect(summarizeRack(slots, '2026-11-26')).toMatchObject({ quota: 1, done: 1 });
  });

  it('N kali seminggu dibatasi hari kerja minggu itu', () => {
    const days = [...week('2026-11-30', '2026-12-01', 'PRESENT'), ...week('2026-12-02', '2026-12-06', 'DAY_OFF')];
    expect(summarizeRack(rackSlotsFor(days, []), '2026-11-26').quota).toBe(2);
    const full = week('2026-11-30', '2026-12-05', 'PRESENT');
    expect(summarizeRack(rackSlotsFor(full, []), '2026-11-26').quota).toBe(3);
  });

  it('lebih dari N laporan tidak menambah; laporan di hari libur tidak dihitung', () => {
    const days = [...week('2026-11-30', '2026-12-04', 'PRESENT'), ...week('2026-12-05', '2026-12-05', 'DAY_OFF')];
    const reports = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'].map((workDate) => ({ workDate, status: 'DONE' as const }));
    expect(summarizeRack(rackSlotsFor(days, reports), '2026-11-26')).toMatchObject({ quota: 3, done: 3 });
    expect(summarizeRack(rackSlotsFor(days, reports.slice(3)), '2026-11-26')).toMatchObject({ quota: 3, done: 1 });
  });

  it('minggu terpotong pergantian periode ikut periode hari Minggunya', () => {
    // Senin 23 Nov – Minggu 29 Nov 2026: Minggu jatuh di periode 26 Nov – 25 Des.
    const slots = rackSlotsFor(week('2026-11-23', '2026-11-29', 'PRESENT'), []);
    expect(summarizeRack(slots, '2026-11-26').quota).toBe(3);
    expect(summarizeRack(slots, '2026-10-26').quota).toBe(0);
  });

  it('ganti penanggung jawab di tengah minggu: masing-masing min(N, hari kerjanya)', () => {
    const before = week('2026-11-30', '2026-12-01', 'PRESENT');
    const after = week('2026-12-02', '2026-12-05', 'PRESENT');
    expect(summarizeRack(rackSlotsFor(before, []), '2026-11-26').quota).toBe(2);
    expect(summarizeRack(rackSlotsFor(after, []), '2026-11-26').quota).toBe(3);
  });

  it('hari belum ditentukan = perkiraan; gugur dan dibatalkan tidak dihitung dirapikan', () => {
    const days = week('2026-11-30', '2026-11-30', 'UNDETERMINED', 'EVERY_WORKDAY');
    const slots = rackSlotsFor(days, [{ workDate: '2026-11-30', status: 'FALLEN' }, { workDate: '2026-11-30', status: 'CANCELLED' }]);
    expect(summarizeRack(slots, '2026-11-26')).toMatchObject({ quota: 1, done: 0, fallen: 1, cancelled: 1, estimate: true });
  });
});

describe('pengingat & isian rak', () => {
  it('N kali seminggu diingatkan bila sisa hari kerja tidak lebih dari sisa jatah', () => {
    expect(perWeekReminderDue({ quota: 3, done: 1, remainingWorkDays: 2 })).toBe(true);
    expect(perWeekReminderDue({ quota: 3, done: 1, remainingWorkDays: 3 })).toBe(false);
    expect(perWeekReminderDue({ quota: 3, done: 3, remainingWorkDays: 1 })).toBe(false);
  });

  it('isian rak divalidasi', () => {
    const base = { name: 'Rak Makanan Kucing', schedule: 'PER_WEEK', perWeek: 3, picEmployeeId: 1, effectiveFrom: '2026-11-30' };
    expect(rackProblem(base, '2026-11-30', true)).toBeNull();
    expect(rackProblem({ ...base, perWeek: 7 }, '2026-11-30', true)).toMatch(/1 sampai 6/);
    expect(rackProblem({ ...base, name: ' ' }, '2026-11-30', true)).toMatch(/Nama/);
    expect(rackProblem({ ...base, effectiveFrom: '2026-11-29' }, '2026-11-30', true)).toMatch(/hari ini/);
    expect(rackProblem({ ...base, schedule: 'EVERY_WORKDAY', perWeek: null }, '2026-11-30', false)).toBeNull();
  });
});
