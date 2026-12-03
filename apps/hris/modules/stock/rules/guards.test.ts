import { describe, expect, it } from 'vitest';
import { byCode, giveToLightest, joinerDueOn, joinerHandover, lightest, loadsOf, snakeSplit, type Keeper, type WeightedProduct } from './guards';

const people: Keeper[] = [
  { employeeId: 3, code: 'K003' }, { employeeId: 1, code: 'K001' }, { employeeId: 2, code: 'K002' },
];
const products = (weights: number[]): WeightedProduct[] => weights.map((weight, i) => ({ productId: i + 1, weight }));

describe('pola ular', () => {
  it('membagi A B C C B A urut bobot terbesar dan kode karyawan', () => {
    const split = snakeSplit(products([10, 60, 50, 40, 30, 20]), people);
    // urut bobot: p2 60, p3 50, p4 40, p5 30, p6 20, p1 10 → K001 K002 K003 K003 K002 K001
    expect([2, 3, 4, 5, 6, 1].map((id) => split.get(id))).toEqual([1, 2, 3, 3, 2, 1]);
  });

  it('jumlah barang per orang selisih paling banyak satu', () => {
    const split = snakeSplit(products(Array.from({ length: 23 }, (_, i) => (i * 37) % 101)), people);
    const counts = [1, 2, 3].map((id) => [...split.values()].filter((v) => v === id).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });

  it('satu orang mendapat semua; tanpa orang tidak ada pembagian', () => {
    expect([...snakeSplit(products([1, 2]), [people[0]]).values()]).toEqual([3, 3]);
    expect(snakeSplit(products([1, 2]), []).size).toBe(0);
  });

  it('seri bobot diurutkan id barang supaya hasil bisa diulang', () => {
    const a = snakeSplit(products([5, 5, 5]), people);
    const b = snakeSplit(products([5, 5, 5]).reverse(), people);
    expect([...a.entries()].sort()).toEqual([...b.entries()].sort());
  });
});

describe('teringan', () => {
  it('beban terkecil, lalu jumlah barang, lalu kode', () => {
    expect(lightest([
      { employeeId: 1, code: 'K001', weight: 10, count: 2 },
      { employeeId: 2, code: 'K002', weight: 10, count: 1 },
      { employeeId: 3, code: 'K003', weight: 20, count: 0 },
    ])?.employeeId).toBe(2);
    expect(lightest([])).toBeNull();
  });

  it('barang baru dibagi satu per satu dengan beban diperbarui', () => {
    const loads = [{ employeeId: 1, code: 'K001', weight: 100, count: 3 }, { employeeId: 2, code: 'K002', weight: 0, count: 0 }];
    const moves = giveToLightest(products([80, 50, 10]), loads);
    expect(moves.map((m) => m.toEmployeeId)).toEqual([2, 2, 1]);
    expect(loads[1].weight).toBe(0);
  });
});

describe('karyawan baru', () => {
  it('tiap orang lama menyerahkan kira-kira J/N barang dan beban orang baru mendekati rata-rata', () => {
    const old = people;
    const held = new Map<number, WeightedProduct[]>();
    let id = 1;
    for (const k of old) held.set(k.employeeId, Array.from({ length: 12 }, () => ({ productId: id, weight: (id++ * 13) % 50 + 1 })));
    const joiner: Keeper = { employeeId: 9, code: 'K009' };
    const moves = joinerHandover(held, old, [joiner]);
    for (const k of old) expect(moves.filter((m) => m.fromEmployeeId === k.employeeId)).toHaveLength(3);
    expect(moves.every((m) => m.toEmployeeId === 9)).toBe(true);
    const total = [...held.values()].flat().reduce((s, p) => s + p.weight, 0);
    const given = moves.reduce((s, m) => s + [...held.values()].flat().find((p) => p.productId === m.productId)!.weight, 0);
    expect(Math.abs(given - total / 4)).toBeLessThan(total / 10);
  });

  it('tanpa orang baru tidak ada perpindahan', () => {
    expect(joinerHandover(new Map(), people, [])).toEqual([]);
  });

  it('berlaku tanggal 26 berikutnya; masuk tanggal 26 langsung', () => {
    expect(joinerDueOn('2026-12-10')).toBe('2026-12-26');
    expect(joinerDueOn('2026-12-27')).toBe('2027-01-26');
    expect(joinerDueOn('2026-12-26')).toBe('2026-12-26');
    expect(joinerDueOn('2026-12-31')).toBe('2027-01-26');
  });

  it('beban dihitung dari barang yang dipegang', () => {
    const held = new Map([[1, products([5, 7])]]);
    expect(loadsOf(people, held).find((l) => l.employeeId === 1)).toMatchObject({ weight: 12, count: 2 });
    expect(loadsOf(people, held).find((l) => l.employeeId === 2)).toMatchObject({ weight: 0, count: 0 });
  });
});

describe('dua putaran: barang laku lalu jarang laku (owner 2026-12-03)', () => {
  const mixed = (moving: number, slow: number): WeightedProduct[] => [
    ...Array.from({ length: moving }, (_, i) => ({ productId: i + 1, weight: 1000 - i, moving: true })),
    // barang jarang laku sengaja bernilai stok besar: tetap masuk putaran 2, tidak bercampur dengan barang laku
    ...Array.from({ length: slow }, (_, i) => ({ productId: 1000 + i, weight: 5000 - i, moving: false })),
  ];
  const tally = (split: Map<number, number>, list: WeightedProduct[], pick: (p: WeightedProduct) => boolean) => {
    const c = new Map<number, number>();
    for (const p of list.filter(pick)) c.set(split.get(p.productId)!, (c.get(split.get(p.productId)!) ?? 0) + 1);
    return people.map((k) => c.get(k.employeeId) ?? 0);
  };
  const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

  it('100 laku + 100 jarang laku: tiap orang dapat bagian rata dari keduanya', () => {
    const list = mixed(100, 100);
    const split = snakeSplit(list, people);
    expect(spread(tally(split, list, (p) => !!p.moving))).toBeLessThanOrEqual(1);
    expect(spread(tally(split, list, (p) => !p.moving))).toBeLessThanOrEqual(1);
    expect(spread(tally(split, list, () => true))).toBeLessThanOrEqual(1);
  });

  it('berbagai jumlah tetap rata per kelompok dan total', () => {
    for (let m = 0; m <= 20; m++) for (let s = 0; s <= 20; s++) {
      const list = mixed(m, s);
      const split = snakeSplit(list, people);
      expect(spread(tally(split, list, (p) => !!p.moving))).toBeLessThanOrEqual(1);
      expect(spread(tally(split, list, (p) => !p.moving))).toBeLessThanOrEqual(1);
      expect(spread(tally(split, list, () => true))).toBeLessThanOrEqual(1);
    }
  });

  it('sisa putaran 2 jatuh ke orang yang barang lakunya paling sedikit', () => {
    // 4 laku ke 3 orang: A B C C → A,B dapat 1; satu barang jarang laku ke A (paling sedikit, kode terkecil)
    const list = mixed(4, 1);
    const split = snakeSplit(list, people);
    expect(split.get(1000)).toBe([...people].sort(byCode)[0].employeeId);
  });

  it('rata untuk 1 sampai 7 orang', () => {
    for (let n = 1; n <= 7; n++) {
      const team: Keeper[] = Array.from({ length: n }, (_, i) => ({ employeeId: 50 + i, code: `K${String(50 + i)}` }));
      for (let m = 0; m <= 25; m++) for (let s = 0; s <= 25; s++) {
        const list = mixed(m, s);
        const split = snakeSplit(list, team);
        const count = (pick: (p: WeightedProduct) => boolean) => team.map((k) => list.filter((p) => pick(p) && split.get(p.productId) === k.employeeId).length);
        expect(spread(count((p) => !!p.moving))).toBeLessThanOrEqual(1);
        expect(spread(count((p) => !p.moving))).toBeLessThanOrEqual(1);
        expect(spread(count(() => true))).toBeLessThanOrEqual(1);
      }
    }
  });
});
