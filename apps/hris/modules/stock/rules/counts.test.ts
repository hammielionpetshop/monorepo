import { describe, expect, it } from 'vitest';
import { baseQtyOf, countDeadline } from './counts';

const units = [{ uomId: 2, name: 'Dus', ratio: 12 }, { uomId: 1, name: 'Pcs', ratio: 1 }];

describe('hitung SO: satuan', () => {
  it('2 Dus + 3 Pcs = 27 pcs; 0 boleh', () => {
    const r = baseQtyOf([{ uomId: 2, qty: 2 }, { uomId: 1, qty: 3 }], units);
    expect(r.ok && r.qtyBase).toBe(27);
    expect(r.ok && r.lines.map((l) => l.uomName)).toEqual(['Dus', 'Pcs']);
    const zero = baseQtyOf([{ uomId: 1, qty: 0 }], units);
    expect(zero.ok && zero.qtyBase).toBe(0);
  });

  it('menolak satuan asing, ganda, pecahan, negatif, dan isian kosong', () => {
    expect(baseQtyOf([{ uomId: 9, qty: 1 }], units).ok).toBe(false);
    expect(baseQtyOf([{ uomId: 1, qty: 1 }, { uomId: 1, qty: 2 }], units).ok).toBe(false);
    expect(baseQtyOf([{ uomId: 1, qty: 1.5 }], units).ok).toBe(false);
    expect(baseQtyOf([{ uomId: 1, qty: -1 }], units).ok).toBe(false);
    expect(baseQtyOf([], units).ok).toBe(false);
    expect(baseQtyOf([{ uomId: 1, qty: 1 }], []).ok).toBe(false);
  });

  it('batas hitung tanggal 25 akhir periode', () => {
    expect(countDeadline('2026-12-26')).toBe('2027-01-25');
    expect(countDeadline('2026-11-26')).toBe('2026-12-25');
  });
});
