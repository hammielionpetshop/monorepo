import { describe, expect, it } from 'vitest';
import { afterOffice, isSoBaseline, lateProducts, netSo, settleSo, signedValue, type SoRow } from './so-variance';

let nextId = 1;
const row = (guardId: number | null, varianceQty: number, costValue: number, extra: Partial<SoRow> = {}): SoRow => ({
  itemId: nextId++, productName: `Barang ${nextId}`, sku: null, uomName: 'pcs', varianceQty, costValue, decidedOn: '2026-12-10',
  guardId, guardName: guardId == null ? null : `Orang ${guardId}`, guardTraining: false, guardOwner: false, ...extra,
});
const holder = (employeeId: number, weight: number, days: number) => ({ employeeId, name: `Orang ${employeeId}`, weight, days });

describe('netSo', () => {
  it('contoh spec §10.2: minus 30.000 + 5.000, plus 12.000 → potongan 23.000', () => {
    expect(netSo([row(1, -2, 30_000), row(1, 1, 12_000), row(1, -1, 5_000)])).toEqual({ plus: 12_000, minus: 35_000, net: 23_000 });
  });

  it('plus lebih besar dari minus → Rp0 (plus hangus)', () => {
    expect(netSo([row(1, 3, 50_000), row(1, -1, 10_000)]).net).toBe(0);
  });

  it('selisih nol tidak dihitung, nilai selalu dianggap tanpa tanda', () => {
    expect(signedValue({ varianceQty: 0, costValue: 9_000 })).toBe(0);
    expect(signedValue({ varianceQty: -2, costValue: -9_000 })).toBe(-9_000);
    expect(netSo([])).toEqual({ plus: 0, minus: 0, net: 0 });
  });
});

describe('afterOffice', () => {
  it('contoh spec §10.2: 23.000 dengan kantor 20% → 18.400', () => {
    expect(afterOffice(23_000, 20)).toBe(18_400);
  });
  it('pembulatan ,5 ke atas; 0% dan 100%', () => {
    expect(afterOffice(1_001, 50)).toBe(501);
    expect(afterOffice(1_000, 0)).toBe(1_000);
    expect(afterOffice(1_000, 100)).toBe(0);
  });
});

describe('settleSo Per penjaga', () => {
  it('tiap penjaga menanggung netto barangnya sendiri; plus orang lain tidak menolong', () => {
    const result = settleSo({
      mode: 'PER_GUARD', officePercent: 0, periodDays: 30, holders: [],
      rows: [row(1, -2, 30_000), row(1, 1, 12_000), row(2, 5, 100_000), row(3, -1, 7_000)],
    });
    expect(result.people.map((p) => [p.employeeId, p.amount])).toEqual([[1, 18_000], [3, 7_000], [2, 0]]);
    expect(result.office).toEqual({ unheldMinus: 0, share: 0 });
  });

  it('persen kantor dipotong dulu; sisanya ke kantor', () => {
    const result = settleSo({ mode: 'PER_GUARD', officePercent: 20, periodDays: 30, holders: [], rows: [row(1, -2, 30_000), row(1, 1, 12_000), row(1, -1, 5_000)] });
    expect(result.people[0].amount).toBe(18_400);
    expect(result.office.share).toBe(4_600);
  });

  it('U4 Training, tanpa penjaga, Pemilik/GM: minus ke kantor, plus tidak mengurangi siapa pun', () => {
    const result = settleSo({
      mode: 'PER_GUARD', officePercent: 0, periodDays: 30, holders: [],
      rows: [
        row(1, -1, 10_000, { guardTraining: true }), row(1, 4, 40_000, { guardTraining: true }),
        row(null, -1, 3_000), row(9, -1, 2_000, { guardOwner: true }), row(1, -1, 6_000),
      ],
    });
    expect(result.people).toHaveLength(1);
    expect(result.people[0]).toMatchObject({ employeeId: 1, minus: 6_000, plus: 0, amount: 6_000 });
    expect(result.people[0].rows).toHaveLength(1);
    expect(result.officeRows).toHaveLength(4);
    expect(result.office.unheldMinus).toBe(15_000);
  });
});

describe('settleSo Dibagi rata', () => {
  it('netto cabang dibagi GAJ-77 (bobot × hari), persen kantor ikut', () => {
    const result = settleSo({
      mode: 'SHARED', officePercent: 40, periodDays: 30, holders: [holder(1, 2, 30), holder(2, 1, 30), holder(3, 1, 10), holder(4, 1, 20)],
      rows: [row(1, -10, 1_200_000), row(2, 1, 200_000)],
    });
    expect(result.people.map((p) => p.amount)).toEqual([240_000, 120_000, 80_000, 40_000]);
    expect(result.people.every((p) => p.net === 1_000_000)).toBe(true);
    expect(result.office.share).toBe(520_000);
  });

  it('netto plus → tidak ada potongan', () => {
    const result = settleSo({ mode: 'SHARED', officePercent: 0, periodDays: 30, holders: [holder(1, 1, 30)], rows: [row(1, 2, 9_000), row(1, -1, 1_000)] });
    expect(result.people.map((p) => p.amount)).toEqual([0]);
  });

  it('barang training tidak masuk netto cabang', () => {
    const result = settleSo({
      mode: 'SHARED', officePercent: 0, periodDays: 30, holders: [holder(1, 1, 30)],
      rows: [row(2, -1, 50_000, { guardTraining: true }), row(1, -1, 10_000)],
    });
    expect(result.people[0].amount).toBe(10_000);
    expect(result.office.unheldMinus).toBe(50_000);
  });
});

describe('lateProducts (U5)', () => {
  it('belum terkirim tepat waktu atau hitung ulang belum dikirim = terlambat', () => {
    expect(lateProducts({ guarded: [1, 2, 3, 4], countedInTime: new Set([1, 2, 4]), openRecounts: new Set([4]) })).toEqual([3, 4]);
    expect(lateProducts({ guarded: [1], countedInTime: new Set([1]), openRecounts: new Set() })).toEqual([]);
  });
});

describe('isSoBaseline (SO Dasar, owner 2026-12-07)', () => {
  it('periode 26 Nov 2026 = SO Dasar, tanpa potongan', () => {
    expect(isSoBaseline('2026-11-26')).toBe(true);
  });
  it('periode berikutnya dan sebelumnya bukan SO Dasar', () => {
    expect(isSoBaseline('2026-12-26')).toBe(false);
    expect(isSoBaseline('2026-10-26')).toBe(false);
  });
});
