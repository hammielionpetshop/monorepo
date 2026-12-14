import { describe, expect, it } from 'vitest';
import { ageDays, backofficeLink, cleanStoreNote, compareQueue, cutoverQueue, paidFlag, queueOf, saleQueueStatus, transferQueueStatus } from './delivery-notes';

describe('aturan Surat Jalan LT1a', () => {
  it('status nota truk dari kasir', () => {
    expect(saleQueueStatus('COMPLETED')).toEqual({ status: 'WAITING', pendingVoid: false });
    expect(saleQueueStatus('VOIDED')).toEqual({ status: 'CANCELLED', pendingVoid: false });
    expect(saleQueueStatus('PENDING_VOID')).toEqual({ status: 'CANCELLED', pendingVoid: true });
  });

  it('status PO Internal truk dari kasir; nota sudah jadi = menunggu, belum ada nota tidak masuk', () => {
    expect(transferQueueStatus('READY')).toBe('WAITING');
    expect(transferQueueStatus('IN_TRANSIT')).toBe('WAITING');
    expect(transferQueueStatus('PARTIALLY_RECEIVED')).toBe('RECEIVED');
    expect(transferQueueStatus('FULLY_RECEIVED')).toBe('RECEIVED');
    expect(transferQueueStatus('CANCELLED')).toBe('CANCELLED');
    expect(transferQueueStatus('NOT_READY')).toBeNull();
  });

  it('tab dari status kasir + HRIS (LT1b-2a): batal kasir dan diterima cabang menang', () => {
    expect(queueOf('SALE', 'COMPLETED', null)).toEqual({ status: 'WAITING', pendingVoid: false });
    expect(queueOf('SALE', 'COMPLETED', 'ON_TRIP')?.status).toBe('ON_TRIP');
    expect(queueOf('SALE', 'COMPLETED', 'DELIVERED')?.status).toBe('DELIVERED');
    expect(queueOf('SALE', 'COMPLETED', 'NEEDS_DECISION')?.status).toBe('NEEDS_DECISION');
    expect(queueOf('SALE', 'COMPLETED', 'CANCELLED')?.status).toBe('DROPPED');
    expect(queueOf('SALE', 'VOIDED', 'DELIVERED')).toEqual({ status: 'CANCELLED', pendingVoid: false });
    expect(queueOf('TRANSFER', 'FULLY_RECEIVED', 'DELIVERED')?.status).toBe('RECEIVED');
    expect(queueOf('TRANSFER', 'IN_TRANSIT', 'DELIVERED')?.status).toBe('DELIVERED');
    expect(queueOf('TRANSFER', 'READY', 'ON_TRIP')?.status).toBe('ON_TRIP');
    expect(queueOf('TRANSFER', 'NOT_READY', 'ON_TRIP')).toBeNull();
  });

  it('umur hari kalender, tidak negatif', () => {
    expect(ageDays('2026-11-04', '2026-11-04')).toBe(0);
    expect(ageDays('2026-11-01', '2026-11-04')).toBe(3);
    expect(ageDays('2026-10-31', '2026-11-01')).toBe(1);
    expect(ageDays('2026-11-05', '2026-11-04')).toBe(0);
  });

  it('urutan antrean: paling lama dulu, lalu nomor', () => {
    const rows = [
      { on: '2026-11-05', number: 'B' }, { on: '2026-11-04', number: 'Z' }, { on: '2026-11-04', number: 'A' },
    ];
    expect(rows.sort(compareQueue).map((r) => r.number)).toEqual(['A', 'Z', 'B']);
  });

  it('catatan pengiriman: dirapikan, kosong jadi null, batas 500 huruf', () => {
    expect(cleanStoreNote('  pagar hijau  ')).toEqual({ ok: true, value: 'pagar hijau' });
    expect(cleanStoreNote('   ')).toEqual({ ok: true, value: null });
    expect(cleanStoreNote(null)).toEqual({ ok: true, value: null });
    expect(cleanStoreNote('a'.repeat(500)).ok).toBe(true);
    expect(cleanStoreNote('a'.repeat(501)).ok).toBe(false);
  });

  it('tautan Back Office: nota lewat nomor, PO Internal lewat id; alamat salah = tanpa tautan', () => {
    expect(backofficeLink('https://bo.staginghml.my.id/', 'SALE', { number: 'TRX/1 2', id: 9 }))
      .toBe('https://bo.staginghml.my.id/transactions?trx=TRX%2F1%202');
    expect(backofficeLink('https://bo.staginghml.my.id', 'TRANSFER', { number: 'IBT-1', id: 9 }))
      .toBe('https://bo.staginghml.my.id/purchase-orders/internal/9');
    expect(backofficeLink('', 'SALE', { number: 'X', id: 1 })).toBeNull();
    expect(backofficeLink(undefined, 'SALE', { number: 'X', id: 1 })).toBeNull();
    expect(backofficeLink('bo.example.com', 'SALE', { number: 'X', id: 1 })).toBeNull();
    expect(backofficeLink('https://bo.example.com/path', 'SALE', { number: 'X', id: 1 })).toBeNull();
  });
});

describe('Surat Jalan mulai pakai (spec LT1 §12.4)', () => {
  const pre = (pay: 'NONE' | 'PART' | 'FULL', checked = false) => ({ preLive: true, checked, pay });

  it('nota lama sudah dibayar/dicicil = Selesai sebelum Logistik; belum dibayar = Perlu dicek', () => {
    expect(queueOf('SALE', 'COMPLETED', null, pre('FULL'))).toEqual({ status: 'PRE_LIVE', pendingVoid: false });
    expect(queueOf('SALE', 'COMPLETED', null, pre('PART'))).toEqual({ status: 'PRE_LIVE', pendingVoid: false });
    expect(queueOf('SALE', 'COMPLETED', null, pre('NONE'))).toEqual({ status: 'TO_CHECK', pendingVoid: false });
    expect(queueOf('TRANSFER', 'IN_TRANSIT', null, pre('NONE'))).toEqual({ status: 'TO_CHECK', pendingVoid: false });
  });

  it('tanpa tanggal mulai, sudah dicek, atau sudah disentuh trip: antrean seperti biasa', () => {
    expect(queueOf('SALE', 'COMPLETED', null)).toEqual({ status: 'WAITING', pendingVoid: false });
    expect(queueOf('SALE', 'COMPLETED', null, { preLive: false, checked: false, pay: 'NONE' })).toEqual({ status: 'WAITING', pendingVoid: false });
    expect(queueOf('SALE', 'COMPLETED', 'WAITING', pre('NONE', true))).toEqual({ status: 'WAITING', pendingVoid: false });
    expect(queueOf('SALE', 'COMPLETED', 'ON_TRIP', pre('NONE'))).toEqual({ status: 'ON_TRIP', pendingVoid: false });
    expect(queueOf('SALE', 'COMPLETED', 'DELIVERED', pre('FULL'))).toEqual({ status: 'DELIVERED', pendingVoid: false });
  });

  it('batal di kasir dan PO diterima cabang tetap menang di masa peralihan', () => {
    expect(queueOf('SALE', 'VOIDED', null, pre('FULL'))).toEqual({ status: 'CANCELLED', pendingVoid: false });
    expect(queueOf('TRANSFER', 'FULLY_RECEIVED', null, pre('NONE'))).toEqual({ status: 'RECEIVED', pendingVoid: false });
  });

  it('tanda lunas: lebih dari batas hari = Lunas, belum dikirim?', () => {
    expect(paidFlag('FULL', 0, 3)).toBe('PAID');
    expect(paidFlag('FULL', 3, 3)).toBe('PAID');
    expect(paidFlag('FULL', 4, 3)).toBe('PAID_LATE');
    expect(paidFlag('PART', 10, 3)).toBeNull();
    expect(paidFlag('NONE', 10, 3)).toBeNull();
    expect(cutoverQueue('SALE', undefined)).toBeNull();
  });
});
