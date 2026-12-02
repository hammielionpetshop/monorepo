import { describe, expect, it } from 'vitest';
import {
  dailyReminderDue, dueAt, dueChangeProblem, dueReminder, onceSummary, onceTaskProblem, reviewProblem, slotEndingSoon, stageProblem, wibMinutes,
  workdaysSince, type OnceReportFact,
} from './once';

const at = (iso: string) => new Date(iso);
const report = (over: Partial<OnceReportFact> & Pick<OnceReportFact, 'id' | 'stage'>): OnceReportFact => ({
  status: 'DONE', workDate: '2026-12-01', doneAt: at('2026-12-01T03:00:00Z'), review: null, ...over,
});

describe('keadaan tugas sekali jalan (spec F4-1 §6)', () => {
  it('belum ada laporan akhir = OPEN; lewat tenggat ditandai', () => {
    const sum = onceSummary([report({ id: 1, stage: 'PROGRESS' })], '2026-11-30', '2026-12-01');
    expect(sum).toMatchObject({ state: 'OPEN', progressCount: 1, late: false, overdue: true });
  });

  it('laporan akhir tanpa keputusan = menunggu diperiksa; dibatalkan/gugur tidak dihitung', () => {
    const sum = onceSummary([
      report({ id: 1, stage: 'FINAL', status: 'CANCELLED' }), report({ id: 2, stage: 'FINAL', status: 'FALLEN' }), report({ id: 3, stage: 'FINAL' }),
    ], '2026-12-05', '2026-12-01');
    expect(sum).toMatchObject({ state: 'WAITING_REVIEW', latestFinalId: 3 });
  });

  it('terlambat dari laporan akhir pertama: revisi yang tepat waktu tidak menghapusnya', () => {
    const sum = onceSummary([
      report({ id: 1, stage: 'FINAL', workDate: '2026-12-02', doneAt: at('2026-12-02T03:00:00Z'), review: { decision: 'REVISION', note: 'kurang', at: at('2026-12-02T05:00:00Z') } }),
      report({ id: 2, stage: 'FINAL', workDate: '2026-12-03', doneAt: at('2026-12-03T03:00:00Z'), review: { decision: 'APPROVED', note: null, at: at('2026-12-03T05:00:00Z') } }),
    ], '2026-12-01', '2026-12-03');
    expect(sum).toMatchObject({ state: 'APPROVED', late: true, firstFinalDate: '2026-12-02' });
  });

  it('diminta revisi membawa catatannya; tenggat dimundurkan sesudah telat tidak menghapus telat', () => {
    const rows = [report({ id: 1, stage: 'FINAL', workDate: '2026-12-02', doneAt: at('2026-12-02T03:00:00Z'), review: { decision: 'REVISION', note: 'foto buram', at: at('2026-12-02T04:00:00Z') } })];
    const sum = onceSummary(rows, '2026-12-10', '2026-12-03', [{ oldDue: '2026-12-01', newDue: '2026-12-10', at: at('2026-12-03T01:00:00Z') }]);
    expect(sum).toMatchObject({ state: 'REVISION', revisionNote: 'foto buram', late: true });
  });

  it('tenggat dimundurkan sebelum laporan akhir: tidak terlambat', () => {
    const rows = [report({ id: 1, stage: 'FINAL', workDate: '2026-12-02', doneAt: at('2026-12-02T03:00:00Z') })];
    expect(onceSummary(rows, '2026-12-05', '2026-12-02', [{ oldDue: '2026-12-01', newDue: '2026-12-05', at: at('2026-11-30T01:00:00Z') }]).late).toBe(false);
  });

  it('dueAt mengembalikan nilai lama untuk perubahan sesudah saat itu', () => {
    const changes = [{ oldDue: '2026-12-01', newDue: '2026-12-05', at: at('2026-12-02T00:00:00Z') }, { oldDue: '2026-12-05', newDue: '2026-12-09', at: at('2026-12-04T00:00:00Z') }];
    expect(dueAt('2026-12-09', changes, at('2026-12-01T00:00:00Z'))).toBe('2026-12-01');
    expect(dueAt('2026-12-09', changes, at('2026-12-03T00:00:00Z'))).toBe('2026-12-05');
    expect(dueAt('2026-12-09', changes, at('2026-12-05T00:00:00Z'))).toBe('2026-12-09');
  });

  it('tahap: laporan akhir ditolak saat masih menunggu diperiksa dan sesudah disetujui; progres boleh sampai disetujui', () => {
    expect(stageProblem('WAITING_REVIEW', 'FINAL')).toMatch(/menunggu diperiksa/);
    expect(stageProblem('WAITING_REVIEW', 'PROGRESS')).toBeNull();
    expect(stageProblem('REVISION', 'FINAL')).toBeNull();
    expect(stageProblem('APPROVED', 'PROGRESS')).toMatch(/disetujui/);
  });
});

describe('Periksa Laporan Akhir (KIN-49)', () => {
  const base = { reviewerPersonId: 7, reporterId: 9, allowed: true, decision: 'APPROVED', note: null };
  it('pemeriksa bukan pelapornya sendiri, walau berhak', () => {
    expect(reviewProblem({ ...base, reviewerPersonId: 9 })).toMatch(/sendiri/);
  });
  it('tidak berhak ditolak; revisi wajib catatan', () => {
    expect(reviewProblem({ ...base, allowed: false })).toMatch(/tidak berhak/);
    expect(reviewProblem({ ...base, decision: 'REVISION', note: ' ' })).toMatch(/catatan revisi/);
    expect(reviewProblem({ ...base, decision: 'REVISION', note: 'ulang foto' })).toBeNull();
    expect(reviewProblem(base)).toBeNull();
  });
  it('hari kerja menunggu dihitung Senin–Sabtu', () => {
    // Jumat 4 Des → Rabu 9 Des: Sabtu, Senin, Selasa, Rabu = 4 (Minggu tidak dihitung).
    expect(workdaysSince('2026-12-04', '2026-12-09')).toBe(4);
    expect(workdaysSince('2026-12-04', '2026-12-04')).toBe(0);
  });
});

describe('isian tugas sekali jalan', () => {
  const input = { titleId: 1, mode: 'INDIVIDUAL', photoNeed: 'ONE', startsOn: '2026-12-01', dueDate: '2026-12-03', targets: [], people: [{ employeeId: 1, branchId: 1 }], pics: [] };
  it('tenggat tidak sebelum mulai; sasaran salah satu', () => {
    expect(onceTaskProblem(input, '2026-12-01')).toBeNull();
    expect(onceTaskProblem({ ...input, dueDate: '2026-11-30' }, '2026-12-01')).toMatch(/Tenggat/);
    expect(onceTaskProblem({ ...input, people: [] }, '2026-12-01')).toMatch(/sasaran/);
    expect(onceTaskProblem({ ...input, targets: [{ branchId: 1, positionId: 2 }] }, '2026-12-01')).toMatch(/salah satu/);
  });
  it('tugas tim memakai jabatan per cabang + PIC', () => {
    expect(onceTaskProblem({ ...input, mode: 'TEAM' }, '2026-12-01')).toMatch(/jabatan per cabang/);
    expect(onceTaskProblem({ ...input, mode: 'TEAM', people: [], targets: [{ branchId: 1, positionId: 2 }] }, '2026-12-01')).toMatch(/PIC/);
  });
  it('ubah tenggat wajib alasan dan tidak ke masa lalu', () => {
    const due = { oldDue: '2026-12-03', newDue: '2026-12-05', startsOn: '2026-12-01', reason: 'stok belum datang' };
    expect(dueChangeProblem(due, '2026-12-02')).toBeNull();
    expect(dueChangeProblem({ ...due, reason: '' }, '2026-12-02')).toMatch(/alasan/);
    expect(dueChangeProblem({ ...due, newDue: '2026-12-01' }, '2026-12-02')).toMatch(/hari ini/);
    expect(dueChangeProblem({ ...due, newDue: '2026-12-03' }, '2026-12-02')).toMatch(/sama/);
  });
});

describe('pengingat (spec F4-1 §7)', () => {
  it('harian mulai 2 jam sebelum jam pulang shift; tanpa shift tidak diingatkan', () => {
    const shift = { start: '08:00:00', end: '17:00:00' };
    expect(dailyReminderDue(14 * 60 + 59, shift)).toBe(false);
    expect(dailyReminderDue(15 * 60, shift)).toBe(true);
    expect(dailyReminderDue(16 * 60, null)).toBe(false);
  });
  it('mingguan/periode: hari terakhir jatah dan sehari sebelumnya', () => {
    expect(slotEndingSoon('2026-12-06', '2026-12-06')).toBe(true);
    expect(slotEndingSoon('2026-12-05', '2026-12-06')).toBe(true);
    expect(slotEndingSoon('2026-12-04', '2026-12-06')).toBe(false);
  });
  it('tenggat: H-1 dan hari H mulai 07.00 WIB', () => {
    expect(dueReminder('2026-12-02', '2026-12-03', 7 * 60)).toBe('TOMORROW');
    expect(dueReminder('2026-12-03', '2026-12-03', 8 * 60)).toBe('TODAY');
    expect(dueReminder('2026-12-03', '2026-12-03', 6 * 60 + 59)).toBeNull();
    expect(dueReminder('2026-12-01', '2026-12-03', 9 * 60)).toBeNull();
  });
  it('jam WIB dari waktu UTC', () => {
    expect(wibMinutes(new Date('2026-12-01T14:00:00Z'))).toBe(21 * 60);
  });
});
