// Pesan trip dua arah (Perbaikan Logistik Tahap 5, owner 9 Des 2026): kantor → awak wajib dibaca, awak → kantor balasan bebas.

export const MESSAGE_MAX = 500;
export const MESSAGE_MIN = 2;
/** Pesan kantor belum dibaca selama ini (menit) → tanda merah di layar kantor. */
export const UNREAD_WARN_MINUTES = 10;

export type MessageDirection = 'OFFICE' | 'CREW';

/** Isi pesan dirapikan; null = tidak sah (kosong, terlalu pendek, terlalu panjang). */
export function cleanMessage(body: string | null | undefined): string | null {
  const text = (body ?? '').replace(/\r\n/g, '\n').trim();
  if (text.length < MESSAGE_MIN || text.length > MESSAGE_MAX) return null;
  return text;
}

/** Pesan hanya untuk trip yang terlihat awak di Trip Saya dan belum selesai: Siap Kirim atau Berjalan. */
export function messageOpen(status: string, readyAt: Date | string | null): boolean {
  return status === 'RUNNING' || (status === 'DRAFT' && readyAt != null);
}

/** Pesan kantor belum dibaca terlalu lama (menit sejak dikirim). */
export function unreadTooLong(sentAt: Date, now: Date, minutes = UNREAD_WARN_MINUTES): boolean {
  return now.getTime() - sentAt.getTime() >= minutes * 60_000;
}
