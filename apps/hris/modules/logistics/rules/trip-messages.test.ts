import { describe, expect, it } from 'vitest';
import { cleanMessage, messageOpen, unreadTooLong } from './trip-messages';

describe('Pesan trip (Perbaikan Logistik Tahap 5)', () => {
  it('isi pesan dirapikan, 2–500 huruf', () => {
    expect(cleanMessage('  Mampir Aina PS dulu  ')).toBe('Mampir Aina PS dulu');
    expect(cleanMessage('a')).toBeNull();
    expect(cleanMessage('   ')).toBeNull();
    expect(cleanMessage(null)).toBeNull();
    expect(cleanMessage('x'.repeat(501))).toBeNull();
    expect(cleanMessage('baris 1\r\nbaris 2')).toBe('baris 1\nbaris 2');
  });

  it('hanya trip Siap Kirim atau Berjalan', () => {
    expect(messageOpen('RUNNING', null)).toBe(true);
    expect(messageOpen('DRAFT', new Date())).toBe(true);
    expect(messageOpen('DRAFT', null)).toBe(false);
    expect(messageOpen('DONE', new Date())).toBe(false);
    expect(messageOpen('CANCELLED', null)).toBe(false);
  });

  it('belum dibaca terlalu lama sesudah 10 menit', () => {
    const sent = new Date('2026-12-10T08:00:00+07:00');
    expect(unreadTooLong(sent, new Date('2026-12-10T08:09:59+07:00'))).toBe(false);
    expect(unreadTooLong(sent, new Date('2026-12-10T08:10:00+07:00'))).toBe(true);
  });
});
