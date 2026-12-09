import { describe, expect, it } from 'vitest';
import { SHOPPING_GOODS_PHOTOS, VISIT_PHOTOS, photoCountProblem, photoCounter, pickupPhotoProblem } from './trip-photos';

describe('banyak foto trip (Perbaikan Logistik Tahap 3)', () => {
  it('foto bongkar 1–10', () => {
    expect(photoCountProblem(0, VISIT_PHOTOS)).toMatch(/paling sedikit 1/);
    expect(photoCountProblem(1, VISIT_PHOTOS)).toBeNull();
    expect(photoCountProblem(10, VISIT_PHOTOS)).toBeNull();
    expect(photoCountProblem(11, VISIT_PHOTOS)).toMatch(/Paling banyak 10/);
  });

  it('foto barang belanja 1–5', () => {
    expect(photoCountProblem(0, SHOPPING_GOODS_PHOTOS)).toMatch(/paling sedikit 1/);
    expect(photoCountProblem(5, SHOPPING_GOODS_PHOTOS)).toBeNull();
    expect(photoCountProblem(6, SHOPPING_GOODS_PHOTOS)).toMatch(/Paling banyak 5/);
  });

  it('ambil barang: satu foto per surat jalan', () => {
    const notes = [{ id: 1, number: 'TRX-1' }, { id: 2, number: 'TRX-2' }];
    expect(pickupPhotoProblem(notes, [1, 2])).toBeNull();
    expect(pickupPhotoProblem(notes, [2, 1])).toBeNull();
    expect(pickupPhotoProblem(notes, [1])).toEqual({ changed: false, error: 'Foto nota TRX-2 belum diambil.' });
    expect(pickupPhotoProblem(notes, [1, 2, 3])?.changed).toBe(true);
    expect(pickupPhotoProblem(notes, [1, 1, 2])?.changed).toBe(true);
    expect(pickupPhotoProblem([], [])?.error).toMatch(/Tidak ada surat jalan/);
  });

  it('tulisan hitungan foto', () => {
    expect(photoCounter(0, VISIT_PHOTOS)).toBe('Belum ada foto. Ambil 1–10 foto.');
    expect(photoCounter(3, VISIT_PHOTOS)).toBe('3 foto diambil. Boleh tambah sampai 10 foto.');
    expect(photoCounter(5, SHOPPING_GOODS_PHOTOS)).toBe('5 foto (sudah paling banyak).');
  });
});
