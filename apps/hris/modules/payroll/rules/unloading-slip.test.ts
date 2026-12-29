import { describe, expect, it } from 'vitest';
import { buildUnloadingSlip, type SlipInput } from './unloading-slip';

const base: SlipInput = {
  status: 'ACTIVE', totalPay: 20_000, cancelReason: null,
  shares: [{ key: 'E1', name: 'Budi', casual: false, amount: 10_000 }, { key: 'C1', name: 'Budi', casual: true, amount: 10_000 }],
  plan: [{ key: 'E1', offset: 3000, received: 7000 }, { key: 'C1', offset: 0, received: 10_000 }],
  payments: [], topUps: [], overpayments: [],
};
const payment = { topUp: false, moneyDate: '2026-11-07', by: 'Fina', source: 'Kas Gudang', amount: 17_000, lines: base.plan };

describe('buildUnloadingSlip', () => {
  it('belum dibayar: potongan menempel ke orangnya walau namanya kembar, uang tunai = rencana bayar', () => {
    const slip = buildUnloadingSlip(base);
    expect(slip.state.label).toBe('BELUM DIBAYAR');
    expect(slip.people.map((p) => [p.key, p.offset, p.received])).toEqual([['E1', 3000, 7000], ['C1', 0, 10_000]]);
    expect(slip.people.reduce((s, p) => s + p.share, 0)).toBe(base.totalPay);
    expect(slip.cash).toEqual({ paid: false, amount: 17_000 });
    expect(slip.payment).toBeNull();
  });

  it('sudah dibayar: memakai catatan pembayaran, bukan rencana', () => {
    const slip = buildUnloadingSlip({ ...base, status: 'PAID', plan: [], payments: [payment] });
    expect(slip.state.label).toBe('SUDAH DIBAYAR');
    expect(slip.people[0]).toMatchObject({ offset: 3000, received: 7000 });
    expect(slip.cash).toEqual({ paid: true, amount: 17_000 });
    expect(slip.payment).toEqual({ moneyDate: '2026-11-07', by: 'Fina', source: 'Kas Gudang' });
  });

  it('susulan: yang dibayar menambah uang diterima, yang dibatalkan tidak tampil', () => {
    const line = [{ name: 'Budi', amount: 1000 }];
    const slip = buildUnloadingSlip({
      ...base, status: 'PAID', plan: [],
      payments: [payment, { ...payment, topUp: true, moneyDate: '2026-11-08', amount: 1000, lines: [{ key: 'E1', offset: 0, received: 1000 }] }],
      topUps: [{ status: 'CANCELLED', lines: line }, { status: 'PAID', lines: line }, { status: 'WAITING', lines: line }],
    });
    expect(slip.topUps.map((t) => [t.paid, t.amount])).toEqual([[true, 1000], [false, 1000]]);
    expect(slip.people[0].received).toBe(8000);
    expect(slip.payment?.moneyDate).toBe('2026-11-07');
    expect(slip.cash?.amount).toBe(18_000);
  });

  it('menunggu, ditolak, ditarik: bagian tampil tanpa uang tunai', () => {
    for (const [status, isVoid] of [['PENDING', false], ['REJECTED', true], ['WITHDRAWN', true]] as const) {
      const slip = buildUnloadingSlip({ ...base, status, plan: [] });
      expect(slip.state.void).toBe(isVoid);
      expect(slip.cash).toBeNull();
      expect(slip.people[0]).toMatchObject({ offset: 0, received: 10_000 });
    }
  });

  it('dibatalkan sesudah dibayar: menyebut uangnya menjadi lebih bayar', () => {
    const slip = buildUnloadingSlip({ ...base, status: 'CANCELLED', cancelReason: 'Laporan dobel', plan: [], payments: [payment], overpayments: [{ name: 'Budi', remaining: 7000 }, { name: 'Asep', remaining: 0 }] });
    expect(slip.state.note).toBe('Alasan: Laporan dobel. Uang yang sudah diserahkan menjadi lebih bayar.');
    expect(slip.overpaid).toEqual([{ name: 'Budi', remaining: 7000 }]);
  });
});
