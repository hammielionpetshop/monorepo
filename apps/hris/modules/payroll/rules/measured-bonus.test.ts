import { describe, expect, it } from 'vitest';
import { planMeasured, type MeasuredRow } from './measured-bonus';

const row = (id: number, status: MeasuredRow['status'], amount: number): MeasuredRow => ({ id, status, amount });

describe('planMeasured — Bonus Terukur di Buku Bonus (spec F4-4 §6–§7)', () => {
  it('penilaian pertama yang terpenuhi membuat satu baris', () => {
    expect(planMeasured([], 180_000)).toEqual({ reject: [], cancel: [], create: { amount: 180_000, late: false }, correction: null });
  });

  it('tidak terpenuhi tanpa baris: tidak menulis apa pun', () => {
    expect(planMeasured([], 0)).toEqual({ reject: [], cancel: [], create: null, correction: null });
  });

  it('kunci anti-dobel: nominal sama tidak membuat baris kedua', () => {
    expect(planMeasured([row(1, 'PENDING', 180_000)], 180_000)).toEqual({ reject: [], cancel: [], create: null, correction: null });
    expect(planMeasured([row(1, 'IN_SLIP', 180_000)], 180_000)).toEqual({ reject: [], cancel: [], create: null, correction: null });
  });

  it('terpenuhi → tidak: Menunggu/Ditahan ditolak, Disahkan dibatalkan', () => {
    expect(planMeasured([row(1, 'PENDING', 100_000)], 0)).toEqual({ reject: [1], cancel: [], create: null, correction: null });
    expect(planMeasured([row(1, 'HELD', 100_000)], 0)).toEqual({ reject: [1], cancel: [], create: null, correction: null });
    expect(planMeasured([row(1, 'APPROVED', 100_000)], 0)).toEqual({ reject: [], cancel: [1], create: null, correction: null });
  });

  it('terpenuhi → tidak sesudah slip tertutup: koreksi bonus minus', () => {
    expect(planMeasured([row(1, 'IN_SLIP', 100_000)], 0)).toEqual({ reject: [], cancel: [], create: null, correction: -100_000 });
    expect(planMeasured([row(1, 'PAID_OUTSIDE', 100_000)], 0)).toMatchObject({ correction: -100_000 });
  });

  it('tidak → terpenuhi sesudah slip tertutup tidak ada; tanpa baris = baris biasa', () => {
    expect(planMeasured([row(1, 'REJECTED', 100_000)], 100_000)).toEqual({ reject: [], cancel: [], create: { amount: 100_000, late: false }, correction: null });
  });

  it('nominal berubah sebelum slip ditutup: baris lama diganti baris baru', () => {
    expect(planMeasured([row(1, 'PENDING', 180_000)], 200_000)).toEqual({ reject: [1], cancel: [], create: { amount: 200_000, late: false }, correction: null });
    expect(planMeasured([row(1, 'APPROVED', 180_000)], 150_000)).toEqual({ reject: [], cancel: [1], create: { amount: 150_000, late: false }, correction: null });
  });

  it('nominal berubah sesudah slip ditutup: selisih plus = susulan, minus = koreksi', () => {
    expect(planMeasured([row(1, 'IN_SLIP', 180_000)], 200_000)).toEqual({ reject: [], cancel: [], create: { amount: 20_000, late: true }, correction: null });
    expect(planMeasured([row(1, 'IN_SLIP', 180_000)], 150_000)).toEqual({ reject: [], cancel: [], create: null, correction: -30_000 });
  });

  it('susulan yang belum disahkan ikut diganti pada koreksi berikutnya', () => {
    expect(planMeasured([row(1, 'IN_SLIP', 180_000), row(2, 'PENDING', 20_000)], 190_000))
      .toEqual({ reject: [2], cancel: [], create: { amount: 10_000, late: true }, correction: null });
    expect(planMeasured([row(1, 'IN_SLIP', 180_000), row(2, 'APPROVED', -30_000)], 180_000))
      .toEqual({ reject: [], cancel: [2], create: null, correction: null });
  });
});
