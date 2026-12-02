import { describe, expect, it } from 'vitest';
import {
  achievementOf, achievementPercent, bonusFor, confirmHold, decisionProblem, earliestPeriod, normalizeReceiptNo, productState, rateProblem, receiptFlags, receiptPcs, reportWindow, reportable,
  versionFor, versionProblem, workdaysSince, type LoadedProduct, type ReceiptLine,
} from './promo';

const product = (over: Partial<LoadedProduct> = {}): LoadedProduct => ({
  id: 1, posProductId: 77, name: 'Royal Canin 2 kg',
  versions: [{ id: 1, fromPeriod: '2026-10-26', active: true, positionIds: [5, 6], targets: [{ branchId: 10, targetPcs: 20 }] }],
  rates: [{ id: 1, fromPeriod: '2026-10-26', rateMet: 5000, rateUnmet: 2500 }],
  ...over,
});

const line = (over: Partial<ReceiptLine> = {}): ReceiptLine => ({
  transactionId: 9, kasirBranchId: 3, saleOn: '2026-11-14', status: 'COMPLETED', productId: 77, qtyBase: 2, returnedBase: 0, ...over,
});

describe('batas lapor (KIN-21, 67)', () => {
  it('biasa sampai hari ke-3, sesudahnya Telat', () => {
    expect(reportWindow('2026-11-14', '2026-11-17', 3)).toMatchObject({ ok: true, late: false });
    expect(reportWindow('2026-11-14', '2026-11-18', 3)).toMatchObject({ ok: true, late: true });
  });

  it('paling lambat tanggal 25 periode berikutnya, lewat itu ditolak dengan kalimat tanggal', () => {
    expect(reportWindow('2026-10-20', '2026-11-25', 3)).toMatchObject({ ok: true, late: true, lastDay: '2026-11-25' });
    expect(reportWindow('2026-10-20', '2026-11-26', 3)).toEqual({ ok: false, error: 'Nota 20 Oktober sudah terlalu lama (paling lambat 25 November 2026).' });
    expect(reportWindow('2026-10-26', '2026-12-25', 3)).toMatchObject({ ok: true, lastDay: '2026-12-25' });
  });

  it('tanggal nota sesudah hari ini ditolak', () => {
    expect(reportWindow('2026-11-30', '2026-11-29', 3).ok).toBe(false);
  });
});

describe('bonus per laporan', () => {
  it('pcs × tarif, Telat dipotong persen dan dibulatkan ke bawah', () => {
    expect(bonusFor(2, 5000, false, 50)).toBe(10000);
    expect(bonusFor(3, 2555, true, 50)).toBe(3832);
    expect(bonusFor(1, 999, true, 33)).toBe(669);
  });
});

describe('versi per periode (KIN-19)', () => {
  it('versi terbaru yang sudah berlaku; sama periode = id terbesar', () => {
    const vs = [{ id: 1, fromPeriod: '2026-10-26' }, { id: 3, fromPeriod: '2026-11-26' }, { id: 2, fromPeriod: '2026-10-26' }];
    expect(versionFor(vs, '2026-10-26')?.id).toBe(2);
    expect(versionFor(vs, '2026-11-26')?.id).toBe(3);
    expect(versionFor(vs, '2026-09-26')).toBeNull();
  });

  it('produk baru mulai periode berjalan, perubahan mulai periode berikutnya', () => {
    expect(earliestPeriod('2026-10-26', false)).toBe('2026-10-26');
    expect(earliestPeriod('2026-10-26', true)).toBe('2026-11-26');
  });

  it('status produk: Menunggu tarif, Berjalan, Nonaktif', () => {
    expect(productState(product({ rates: [] }), '2026-10-26')).toBe('WAITING_RATE');
    expect(productState(product(), '2026-10-26')).toBe('ACTIVE');
    const stopped = product({ versions: [...product().versions, { id: 2, fromPeriod: '2026-11-26', active: false, positionIds: [], targets: [] }] });
    expect(productState(stopped, '2026-11-26')).toBe('INACTIVE');
    expect(productState(stopped, '2026-10-26')).toBe('ACTIVE');
  });
});

describe('produk yang bisa dipilih (KIN-66)', () => {
  it('bertarif, cabang bertarget, jabatan termasuk pelapor, pada periode tanggal nota', () => {
    expect(reportable(product(), { receiptOn: '2026-11-14', branchId: 10, positionId: 5 })?.targetPcs).toBe(20);
    expect(reportable(product(), { receiptOn: '2026-11-14', branchId: 11, positionId: 5 })).toBeNull();
    expect(reportable(product(), { receiptOn: '2026-11-14', branchId: 10, positionId: 7 })).toBeNull();
    expect(reportable(product({ rates: [] }), { receiptOn: '2026-11-14', branchId: 10, positionId: 5 })).toBeNull();
    expect(reportable(product(), { receiptOn: '2026-10-25', branchId: 10, positionId: 5 })).toBeNull();
  });

  it('jabatan pelapor kosong = semua jabatan', () => {
    const all = product({ versions: [{ id: 1, fromPeriod: '2026-10-26', active: true, positionIds: [], targets: [{ branchId: 10, targetPcs: 5 }] }] });
    expect(reportable(all, { receiptOn: '2026-11-14', branchId: 10, positionId: 99 })).not.toBeNull();
  });

  it('nonaktif mulai periode tidak bisa dipilih untuk nota periode itu', () => {
    const stopped = product({ versions: [...product().versions, { id: 2, fromPeriod: '2026-11-26', active: false, positionIds: [], targets: [] }] });
    expect(reportable(stopped, { receiptOn: '2026-11-26', branchId: 10, positionId: 5 })).toBeNull();
    expect(reportable(stopped, { receiptOn: '2026-11-25', branchId: 10, positionId: 5 })).not.toBeNull();
  });
});

describe('nota POS (KIN-68)', () => {
  it('satuan besar sudah dalam satuan dasar; retur mengurangi', () => {
    expect(receiptPcs([line({ qtyBase: 12, returnedBase: 2 }), line({ qtyBase: 3 }), line({ productId: 5, qtyBase: 9 })], 77)).toBe(13);
  });

  it('tanpa tanda bila cocok', () => {
    expect(receiptFlags({ lines: [line()], posProductId: 77, kasirBranchId: 3, receiptOn: '2026-11-14', qty: 2, atBranch: true })).toEqual([]);
  });

  it('enam tanda nota + pelapor bukan di cabang itu', () => {
    const base = { posProductId: 77, kasirBranchId: 3, receiptOn: '2026-11-14', qty: 2, atBranch: true };
    expect(receiptFlags({ ...base, lines: [] })).toEqual(['NOT_FOUND']);
    expect(receiptFlags({ ...base, lines: [line({ kasirBranchId: 4 })] })).toEqual(['OTHER_BRANCH']);
    expect(receiptFlags({ ...base, lines: [line({ saleOn: '2026-11-13' })] })).toEqual(['OTHER_DATE']);
    expect(receiptFlags({ ...base, lines: [line({ productId: 5 })] })).toEqual(['PRODUCT_MISSING']);
    expect(receiptFlags({ ...base, qty: 3, lines: [line()] })).toEqual(['QTY_OVER']);
    expect(receiptFlags({ ...base, lines: [line({ returnedBase: 1 })] })).toEqual(['QTY_OVER']);
    expect(receiptFlags({ ...base, lines: [line({ status: 'VOIDED' })] })).toEqual(['VOIDED']);
    expect(receiptFlags({ ...base, lines: [line()], atBranch: false })).toEqual(['NOT_AT_BRANCH']);
    expect(receiptFlags({ ...base, kasirBranchId: null, lines: [line()] })).toEqual(['OTHER_BRANCH']);
  });

  it('nomor nota dirapikan', () => {
    expect(normalizeReceiptNo(' trx-2026 1114-0123 ')).toBe('TRX-20261114-0123');
  });
});

describe('isian produk & tarif', () => {
  const ok = { active: true, positionIds: [], targets: [{ branchId: 1, targetPcs: 10 }], reason: 'Promo bulan ini' };
  it('target, cabang ganda, alasan', () => {
    expect(versionProblem(ok)).toBeNull();
    expect(versionProblem({ ...ok, targets: [] })).not.toBeNull();
    expect(versionProblem({ ...ok, targets: [{ branchId: 1, targetPcs: 0 }] })).not.toBeNull();
    expect(versionProblem({ ...ok, targets: [{ branchId: 1, targetPcs: 1 }, { branchId: 1, targetPcs: 2 }] })).not.toBeNull();
    expect(versionProblem({ ...ok, reason: 'pendek' })).not.toBeNull();
    expect(versionProblem({ active: false, positionIds: [], targets: [], reason: 'Produk sudah habis' })).toBeNull();
  });

  it('tarif belum tercapai tidak melebihi tarif tercapai', () => {
    expect(rateProblem({ rateMet: 5000, rateUnmet: 2500, reason: 'Tarif awal promo' })).toBeNull();
    expect(rateProblem({ rateMet: 5000, rateUnmet: 0, reason: 'Tarif awal promo' })).toBeNull();
    expect(rateProblem({ rateMet: 5000, rateUnmet: 6000, reason: 'Tarif awal promo' })).not.toBeNull();
    expect(rateProblem({ rateMet: 0, rateUnmet: 0, reason: 'Tarif awal promo' })).not.toBeNull();
  });
});

describe('pemeriksaan (KIN-69)', () => {
  const base = { reviewerId: 1, reporterId: 2, claimed: 3, qty: null, reason: null };
  it('tidak untuk laporannya sendiri', () => {
    expect(decisionProblem({ ...base, reviewerId: 2, decision: 'APPROVE' })).toMatch(/sendiri/);
  });
  it('Setujui tanpa alasan; Tolak dan Koreksi wajib alasan', () => {
    expect(decisionProblem({ ...base, decision: 'APPROVE' })).toBeNull();
    expect(decisionProblem({ ...base, decision: 'REJECT' })).not.toBeNull();
    expect(decisionProblem({ ...base, decision: 'REJECT', reason: 'Nota bukan milik cabang ini' })).toBeNull();
  });
  it('Koreksi jumlah harus beda dari klaim dan lebih dari 0', () => {
    const reason = 'Nota hanya berisi 2 pcs';
    expect(decisionProblem({ ...base, decision: 'CORRECT', qty: 2, reason })).toBeNull();
    expect(decisionProblem({ ...base, decision: 'CORRECT', qty: 3, reason })).toMatch(/sama/);
    expect(decisionProblem({ ...base, decision: 'CORRECT', qty: 0, reason })).not.toBeNull();
  });
});

describe('hari kerja menunggu', () => {
  it('Senin–Sabtu', () => {
    expect(workdaysSince('2026-11-27', '2026-12-02')).toBe(4); // Jum → Rab: Sab, Sen, Sel, Rab
  });
});

describe('Pastikan capaian (F4-5b)', () => {
  it('tercapai bila pcs disetujui ≥ target; tarif ikut', () => {
    const rate = { rateMet: 5000, rateUnmet: 2500 };
    expect(achievementOf(10, 10, rate)).toEqual({ met: true, rateUsed: 5000 });
    expect(achievementOf(10, 9, rate)).toEqual({ met: false, rateUsed: 2500 });
  });
  it('ditahan selama ada laporan menunggu', () => {
    expect(confirmHold(0)).toBeNull();
    expect(confirmHold(3)).toBe('3 laporan belum diperiksa');
  });
  it('persen dibatasi 100', () => {
    expect(achievementPercent(140, 200)).toBe(70);
    expect(achievementPercent(300, 200)).toBe(100);
  });
  it('bonus per laporan: pcs × tarif dipastikan, Telat dipotong dan dibulatkan ke bawah', () => {
    expect(bonusFor(3, 2500, false, 50)).toBe(7500);
    expect(bonusFor(3, 2501, true, 50)).toBe(3751);
  });
});
