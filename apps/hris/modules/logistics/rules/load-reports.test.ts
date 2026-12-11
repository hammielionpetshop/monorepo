import { describe, expect, it } from 'vitest';
import { helpActive, noteProblem, prepStateLabel } from './load-reports';

// Siapkan Kiriman (owner 11 Des 2026): aturan murni.
describe('Siapkan Kiriman', () => {
  const sale = { trxNumber: 'TRX-1', customerId: 5, status: 'COMPLETED', trxOn: '2026-12-12', kasirBranchId: 2, deliveryMethod: 'TRUCK' };

  it('nota boleh disiapkan: Truk, berpelanggan, tidak batal, sejak tanggal mulai, cabang sendiri', () => {
    expect(noteProblem(sale, 2, '2026-12-12')).toBeNull();
    expect(noteProblem({ ...sale, deliveryMethod: 'PICKUP' }, 2, '2026-12-12')).toContain('bukan nota kirim Truk');
    expect(noteProblem({ ...sale, trxOn: '2026-12-11' }, 2, '2026-12-12')).toContain('sebelum tanggal mulai');
    expect(noteProblem(sale, 2, null)).toContain('belum diatur');
    expect(noteProblem({ ...sale, status: 'PENDING_VOID' }, 2, '2026-12-12')).toContain('dibatalkan');
    expect(noteProblem({ ...sale, customerId: null }, 2, '2026-12-12')).toContain('tanpa pelanggan');
    expect(noteProblem(sale, 1, '2026-12-12')).toContain('bukan nota kasir cabang ini');
  });

  it('tulisan status 3 tingkat', () => {
    expect(prepStateLabel({ state: 'WAITING' })).toBe('Belum disiapkan');
    expect(prepStateLabel({ state: 'PREPARING', reportId: 1, holder: 'Rina', helpFrom: 'Toko Raja', photos: 2 })).toBe('Sedang disiapkan · Rina (bantuan dari Toko Raja)');
    expect(prepStateLabel({ state: 'READY', reportId: 1, photos: 4, noPhoto: false })).toBe('Sudah siap · 4 foto');
    expect(prepStateLabel({ state: 'READY', reportId: 1, photos: 0, noPhoto: true })).toBe('Sudah siap · tanpa foto');
  });

  it('Perbantuan berlaku hari itu saja, selama belum Pulang dan belum diakhiri', () => {
    expect(helpActive({ startedOn: '2026-12-12', ended: false }, '2026-12-12', true)).toBe(true);
    expect(helpActive({ startedOn: '2026-12-11', ended: false }, '2026-12-12', true)).toBe(false);
    expect(helpActive({ startedOn: '2026-12-12', ended: true }, '2026-12-12', true)).toBe(false);
    expect(helpActive({ startedOn: '2026-12-12', ended: false }, '2026-12-12', false)).toBe(false);
    expect(helpActive(null, '2026-12-12', true)).toBe(false);
  });
});
