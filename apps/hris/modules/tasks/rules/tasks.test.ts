import { describe, expect, it } from 'vitest';
import {
  afterAllowedAt, canReportTeam, datesBetween, photoAgeProblem, photoCountProblem, slotPeriodStart, slotsFor, summarize, taskActiveOn,
  taskProblem, versionOn, type DayFact, type DayStatus,
} from './tasks';

const days = (from: string, to: string, status: (date: string) => DayStatus | null, covered: (date: string) => boolean = () => true): DayFact[] =>
  datesBetween(from, to).map((date) => ({ date, covered: covered(date), status: status(date) }));

describe('fungsi jatah (KIN-74, WAJ-04)', () => {
  const period = '2026-11-26';

  it('harian: libur, cuti, izin, sakit, tutup bukan jatah; alpha tetap jatah', () => {
    const map: Record<string, DayStatus> = {
      '2026-11-26': 'PRESENT', '2026-11-27': 'DAY_OFF', '2026-11-28': 'LEAVE', '2026-11-29': 'PERMIT',
      '2026-11-30': 'SICK', '2026-12-01': 'CLOSED', '2026-12-02': 'ALPHA',
    };
    const slots = slotsFor('DAILY', days('2026-11-26', '2026-12-02', (d) => map[d]), []);
    expect(slots.map((s) => s.key)).toEqual(['2026-11-26', '2026-12-02']);
    expect(summarize(slots, period)).toMatchObject({ quota: 2, done: 0, estimate: false });
  });

  it('hari belum ditentukan dihitung jatah perkiraan; null (tidak terbaca) bukan jatah', () => {
    const slots = slotsFor('DAILY', [
      { date: '2026-11-26', covered: true, status: 'UNDETERMINED' },
      { date: '2026-11-27', covered: true, status: null },
    ], []);
    expect(summarize(slots, period)).toMatchObject({ quota: 1, estimate: true });
  });

  it('dikerjakan: dua laporan satu jatah dihitung satu; gugur dan dibatalkan tidak dihitung', () => {
    const slots = slotsFor('DAILY', days('2026-11-26', '2026-11-28', () => 'PRESENT'), [
      { workDate: '2026-11-26', status: 'DONE' }, { workDate: '2026-11-26', status: 'DONE' },
      { workDate: '2026-11-27', status: 'FALLEN' }, { workDate: '2026-11-28', status: 'CANCELLED' },
    ]);
    expect(summarize(slots, period)).toEqual({ quota: 3, done: 1, fallen: 1, cancelled: 1, estimate: false });
  });

  it('hari tidak terkena tugas (sebelum pindah) bukan jatah, laporannya juga tidak dihitung', () => {
    const slots = slotsFor('DAILY', days('2026-11-26', '2026-11-30', () => 'PRESENT', (d) => d >= '2026-11-28'), [
      { workDate: '2026-11-27', status: 'DONE' },
    ]);
    expect(summarize(slots, period)).toMatchObject({ quota: 3, done: 0 });
  });

  it('mingguan: satu jatah bila ada sedikitnya satu hari kerja; minggu terpotong ikut hari Minggunya', () => {
    // Senin 23 Nov – Minggu 29 Nov: Minggunya di periode 26 Nov.
    expect(slotPeriodStart('WEEKLY', '2026-11-23')).toBe('2026-11-26');
    // Senin 21 Des – Minggu 27 Des: Minggunya di periode 26 Des.
    expect(slotPeriodStart('WEEKLY', '2026-12-21')).toBe('2026-12-26');
    const slots = slotsFor('WEEKLY', days('2026-11-23', '2026-12-06', (d) => (d < '2026-11-30' ? 'DAY_OFF' : 'PRESENT')), [
      { workDate: '2026-12-02', status: 'DONE' },
    ]);
    expect(slots.map((s) => s.key)).toEqual(['2026-11-30']);
    expect(summarize(slots, period)).toMatchObject({ quota: 1, done: 1 });
  });

  it('per periode: satu jatah untuk seluruh periode', () => {
    const slots = slotsFor('PERIOD', days('2026-11-26', '2026-12-25', () => 'PRESENT'), [{ workDate: '2026-12-10', status: 'DONE' }]);
    expect(summarize(slots, period)).toMatchObject({ quota: 1, done: 1 });
  });

  it('tugas dihentikan mulai tanggal: periode sebelumnya tetap berjalan', () => {
    const task = { startsOn: '2026-11-01', stoppedFrom: '2026-11-20' };
    expect(taskActiveOn(task, '2026-11-19')).toBe(true);
    expect(taskActiveOn(task, '2026-11-20')).toBe(false);
    expect(taskActiveOn(task, '2026-10-31')).toBe(false);
  });
});

describe('penjaga foto (KIN-35, 75)', () => {
  const now = new Date('2026-11-29T09:00:00Z');
  it('foto lebih dari 2 menit sebelum dikirim ditolak', () => {
    expect(photoAgeProblem([{ takenAt: new Date(now.getTime() - 121_000), receivedAt: now }], 2)).toMatch(/lebih dari 2 menit/);
    expect(photoAgeProblem([{ takenAt: new Date(now.getTime() - 60_000), receivedAt: now }], 2)).toBeNull();
  });
  it('jam foto di masa depan ditolak', () => {
    expect(photoAgeProblem([{ takenAt: new Date(now.getTime() + 5 * 60_000), receivedAt: now }], 2)).toMatch(/jam HP/);
  });
  it('jumlah foto sesudah harus sama dengan sebelum, 1–4 foto', () => {
    expect(photoCountProblem(2, 3)).toMatch(/sama/);
    expect(photoCountProblem(0, null)).toMatch(/sedikitnya/);
    expect(photoCountProblem(5, null)).toMatch(/Paling banyak/);
    expect(photoCountProblem(3, 3)).toBeNull();
  });
  it('jarak sebelum ke sesudah 5 menit', () => {
    expect(afterAllowedAt(now, 5).toISOString()).toBe('2026-11-29T09:05:00.000Z');
  });
});

describe('isian tugas', () => {
  const base = { titleId: 1, kind: 'DAILY', mode: 'INDIVIDUAL', photoNeed: 'BEFORE_AFTER', startsOn: '2026-11-29', inReport: false, targets: [{ branchId: 1, positionId: 2 }], pics: [] };
  it('mulai paling cepat hari ini dan wajib punya sasaran', () => {
    expect(taskProblem({ ...base, startsOn: '2026-11-28' }, '2026-11-29')).toMatch(/hari ini/);
    expect(taskProblem({ ...base, targets: [] }, '2026-11-29')).toMatch(/sasaran|jabatan/);
    expect(taskProblem(base, '2026-11-29')).toBeNull();
  });
  it('tugas tim wajib satu PIC tiap cabang sasaran', () => {
    expect(taskProblem({ ...base, mode: 'TEAM' }, '2026-11-29')).toMatch(/PIC/);
    expect(taskProblem({ ...base, mode: 'TEAM', pics: [{ branchId: 1, employeeId: 9 }] }, '2026-11-29')).toBeNull();
    expect(taskProblem({ ...base, pics: [{ branchId: 1, employeeId: 9 }] }, '2026-11-29')).toMatch(/hanya untuk tugas tim/);
  });
  it('versi berlaku = versi terbaru dengan tanggal berlaku ≤ tanggal itu', () => {
    const versions = [{ version: 1, effectiveFrom: '2026-11-01' }, { version: 2, effectiveFrom: '2026-12-01' }];
    expect(versionOn(versions, '2026-11-30')?.version).toBe(1);
    expect(versionOn(versions, '2026-12-01')?.version).toBe(2);
  });
  it('tugas tim: anggota hanya boleh melapor bila PIC tidak hadir dan ia sudah absen masuk', () => {
    expect(canReportTeam({ isPic: true, picPresent: false, selfPresent: false })).toBe(true);
    expect(canReportTeam({ isPic: false, picPresent: true, selfPresent: true })).toBe(false);
    expect(canReportTeam({ isPic: false, picPresent: false, selfPresent: false })).toBe(false);
    expect(canReportTeam({ isPic: false, picPresent: false, selfPresent: true })).toBe(true);
  });
});
