import { describe, expect, it } from 'vitest';
import { itemsProblem, lastCounter, newTaskProblem, splitHelpBonus, taskDone } from './help';

const range = (n: number, from = 1) => Array.from({ length: n }, (_, i) => i + from);

describe('Tugas Hitung Bantuan (SO-5)', () => {
  const base = {
    minItems: 20, guardProducts: new Set(range(30)), taken: new Set<number>(), counted: new Set<number>(), helperId: 2, guardId: 1, helpers: new Set([2, 3]),
  };

  it('tugas baru: minimal barang, helper cabang selain penjaga (G1, G2)', () => {
    expect(newTaskProblem({ ...base, productIds: range(20) })).toBeNull();
    expect(newTaskProblem({ ...base, productIds: range(19) })).toMatch(/paling sedikit 20/);
    // Barang dobel di isian tidak menambah jumlah.
    expect(newTaskProblem({ ...base, productIds: [...range(19), 1] })).toMatch(/dipilih 19/);
    expect(newTaskProblem({ ...base, productIds: range(20), helperId: 1 })).toMatch(/dirinya sendiri/);
    expect(newTaskProblem({ ...base, productIds: range(20), helperId: 9 })).toMatch(/ditempatkan di cabang ini/);
  });

  it('barang harus jagaan penjaga, belum di tugas lain, belum dihitung', () => {
    expect(newTaskProblem({ ...base, productIds: range(20, 20) })).toMatch(/bukan jagaan/);
    expect(itemsProblem([5], { ...base, taken: new Set([5]) })).toMatch(/tugas lain/);
    expect(itemsProblem([5], { ...base, counted: new Set([5]) })).toMatch(/sudah dihitung/);
    expect(itemsProblem([], base)).toMatch(/Pilih barang/);
    expect(itemsProblem([5], base)).toBeNull();
  });

  it('selesai hanya bila semua barang disetujui kantor', () => {
    expect(taskDone(['APPROVED', 'APPROVED'])).toBe(true);
    expect(taskDone(['APPROVED', 'PENDING'])).toBe(false);
    expect(taskDone(['APPROVED', undefined])).toBe(false);
    expect(taskDone([])).toBe(false);
  });

  it('bonus dibagi sebanding barang yang dihitung; sisa pembulatan ke yang terbanyak; total tetap (G5)', () => {
    expect(splitHelpBonus(30_000, new Map([[7, 20]]))).toEqual([{ employeeId: 7, items: 20, amount: 30_000 }]);
    expect(splitHelpBonus(30_000, new Map([[7, 9], [8, 11]]))).toEqual([{ employeeId: 8, items: 11, amount: 16_500 }, { employeeId: 7, items: 9, amount: 13_500 }]);
    const odd = splitHelpBonus(25_000, new Map([[1, 1], [2, 1], [3, 1]]));
    expect(odd.reduce((s, r) => s + r.amount, 0)).toBe(25_000);
    expect(odd[0]).toEqual({ employeeId: 1, items: 1, amount: 8_334 });
    expect(splitHelpBonus(0, new Map([[1, 5]]))).toEqual([{ employeeId: 1, items: 5, amount: 0 }]);
  });

  it('penghitung terakhir: hitung ulang terkirim menang', () => {
    expect(lastCounter({ employeeId: 1, status: 'SENT' }, { employeeId: 2, status: 'SENT' })).toBe(2);
    expect(lastCounter({ employeeId: 1, status: 'SENT' }, { employeeId: 2, status: 'FAILED' })).toBe(1);
    expect(lastCounter({ employeeId: 1, status: 'FAILED' }, undefined)).toBeNull();
  });
});
