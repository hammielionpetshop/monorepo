import { describe, expect, it } from 'vitest';
import {
  canReadVersion, changeSummaryProblem, changedParts, nextRecipients, noteAccess, noteMark, publishProblem, resolveRecipients, sameTarget, withdrawProblem,
  type NoteInput,
} from './meetings';

const base: NoteInput = { title: 'Rapat mingguan', metOn: '2026-11-30', body: 'Isi', target: { kind: 'ALL' }, fileIds: [], followUps: [] };
const people = [
  { employeeId: 1, branchId: 10, positionId: 100, manager: false },
  { employeeId: 2, branchId: 10, positionId: 200, manager: false },
  { employeeId: 3, branchId: 20, positionId: 100, manager: false },
  { employeeId: 4, branchId: 20, positionId: 300, manager: true },
];

describe('isian catatan', () => {
  it('lengkap boleh terbit; tanggal depan, judul pendek, isi kosong, sasaran kosong ditolak', () => {
    expect(publishProblem(base, '2026-11-30')).toBeNull();
    expect(publishProblem({ ...base, metOn: '2026-12-01' }, '2026-11-30')).toMatch(/setelah hari ini/);
    expect(publishProblem({ ...base, metOn: '2026-02-30' }, '2026-11-30')).toMatch(/tidak valid/);
    expect(publishProblem({ ...base, title: ' ab ' }, '2026-11-30')).toMatch(/Judul/);
    expect(publishProblem({ ...base, body: ' \n ' }, '2026-11-30')).toMatch(/Isi/);
    expect(publishProblem({ ...base, body: 'a'.repeat(10_001) }, '2026-11-30')).toMatch(/10000/);
    expect(publishProblem({ ...base, target: { kind: 'GROUP', branchIds: [], positionIds: [] } }, '2026-11-30')).toMatch(/cabang atau jabatan/);
    expect(publishProblem({ ...base, target: { kind: 'PEOPLE', employeeIds: [] } }, '2026-11-30')).toMatch(/satu orang/);
  });
  it('lampiran paling banyak 5 dan tidak dobel', () => {
    expect(publishProblem({ ...base, fileIds: ['a', 'b', 'c', 'd', 'e'] }, '2026-11-30')).toBeNull();
    expect(publishProblem({ ...base, fileIds: ['a', 'b', 'c', 'd', 'e', 'f'] }, '2026-11-30')).toMatch(/paling banyak 5/);
    expect(publishProblem({ ...base, fileIds: ['a', 'a'] }, '2026-11-30')).toMatch(/dobel/);
  });
  it('alasan ubah dan tarik dibatasi', () => {
    expect(changeSummaryProblem('  abc ')).not.toBeNull();
    expect(changeSummaryProblem('Jam diubah')).toBeNull();
    expect(withdrawProblem('x')).not.toBeNull();
    expect(withdrawProblem('Salah terbit')).toBeNull();
  });
});

describe('sasaran', () => {
  it('semua, irisan cabang + jabatan, orang, khusus', () => {
    expect(resolveRecipients({ kind: 'ALL' }, people)).toEqual([1, 2, 3, 4]);
    expect(resolveRecipients({ kind: 'GROUP', branchIds: [10], positionIds: [100] }, people)).toEqual([1]);
    expect(resolveRecipients({ kind: 'GROUP', branchIds: [], positionIds: [100] }, people)).toEqual([1, 3]);
    expect(resolveRecipients({ kind: 'PEOPLE', employeeIds: [3, 99, 3] }, people)).toEqual([3]);
    expect(resolveRecipients({ kind: 'OFFICE' }, people)).toEqual([4]);
  });
  it('urutan daftar tidak dianggap perubahan', () => {
    expect(sameTarget({ kind: 'PEOPLE', employeeIds: [2, 1] }, { kind: 'PEOPLE', employeeIds: [1, 2, 2] })).toBe(true);
    expect(sameTarget({ kind: 'ALL' }, { kind: 'OFFICE' })).toBe(false);
  });
});

describe('versi', () => {
  it('bagian yang berubah; tanpa perubahan = kosong', () => {
    expect(changedParts(base, { ...base, body: 'Isi\r\n' }, 0)).toEqual([]);
    expect(changedParts(base, { ...base, title: 'Lain', body: 'Baru', target: { kind: 'OFFICE' }, fileIds: ['a'], metOn: '2026-11-29' }, 1))
      .toEqual(['Judul', 'Tanggal', 'Isi', 'Lampiran', 'Sasaran', 'Tindak lanjut']);
  });
  it('yang keluar lalu masuk lagi hanya melihat sejak ia masuk lagi', () => {
    const v1 = nextRecipients(new Map(), [1, 2], 1);
    const v2 = nextRecipients(new Map(v1.map((r) => [r.employeeId, r.since])), [2], 2);
    const v3 = nextRecipients(new Map(v2.map((r) => [r.employeeId, r.since])), [1, 2], 3);
    expect(v3).toEqual([{ employeeId: 1, since: 3 }, { employeeId: 2, since: 1 }]);
  });
});

describe('hak lihat', () => {
  const open = { manager: false, status: 'PUBLISHED' as const, latestVersion: 3, since: 2 };
  it('penerima melihat versi sejak ia sasaran; bukan penerima tidak', () => {
    expect([1, 2, 3, 4].map((v) => canReadVersion(open, v))).toEqual([false, true, true, false]);
    expect(noteAccess({ ...open, since: null })).toBeNull();
    expect(canReadVersion({ ...open, since: null }, 3)).toBe(false);
  });
  it('pengelola melihat semua; draf dan buangan hanya pengelola; ditarik hanya kepalanya', () => {
    expect(canReadVersion({ ...open, manager: true, since: null }, 1)).toBe(true);
    expect(noteAccess({ ...open, status: 'DRAFT' })).toBeNull();
    expect(noteAccess({ ...open, status: 'DISCARDED' })).toBeNull();
    expect(noteAccess({ ...open, status: 'WITHDRAWN' })).toBe('HEADER');
    expect(canReadVersion({ ...open, status: 'WITHDRAWN' }, 3)).toBe(false);
  });
  it('tanda Baru / Diubah', () => {
    expect(noteMark(2, [])).toBe('NEW');
    expect(noteMark(2, [1])).toBe('CHANGED');
    expect(noteMark(2, [1, 2])).toBeNull();
  });
});
