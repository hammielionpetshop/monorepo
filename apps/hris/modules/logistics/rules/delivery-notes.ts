// Surat Jalan + Data Toko (spec LT1 §12). Aturan murni: status antrean dibaca dari kasir + status HRIS surat jalan (LT1b).
import type { IsoDate } from './trip';

export type NoteKind = 'SALE' | 'TRANSFER';
export type QueueStatus = 'TO_CHECK' | 'WAITING' | 'ON_TRIP' | 'NEEDS_DECISION' | 'DELIVERED' | 'RECEIVED' | 'CANCELLED' | 'DROPPED' | 'PRE_LIVE';

export const QUEUE_LABELS: Record<QueueStatus, string> = {
  TO_CHECK: 'Perlu dicek', PRE_LIVE: 'Selesai sebelum Logistik',
  WAITING: 'Menunggu dikirim', ON_TRIP: 'Dalam perjalanan', NEEDS_DECISION: 'Perlu keputusan', DELIVERED: 'Terkirim',
  RECEIVED: 'Diterima cabang', CANCELLED: 'Batal di kasir', DROPPED: 'Batal logistik',
};
export const QUEUE_STATUSES: QueueStatus[] = ['TO_CHECK', 'WAITING', 'ON_TRIP', 'NEEDS_DECISION', 'DELIVERED', 'RECEIVED', 'CANCELLED', 'DROPPED', 'PRE_LIVE'];
/** Tab yang hanya ada sesudah tanggal mulai pakai Logistik diisi (spec LT1 §12.4). */
export const GO_LIVE_TABS: QueueStatus[] = ['TO_CHECK', 'PRE_LIVE'];
/** Status HRIS surat jalan per tab (LT1b-2a); tab lain dibaca dari kasir saja. */
export const HRIS_TAB_STATUS: Partial<Record<QueueStatus, string>> = {
  ON_TRIP: 'ON_TRIP', NEEDS_DECISION: 'NEEDS_DECISION', DELIVERED: 'DELIVERED', DROPPED: 'CANCELLED',
};
/** Tab yang terus bertambah: terbaru di atas. */
export const NEWEST_FIRST: QueueStatus[] = ['DELIVERED', 'DROPPED', 'PRE_LIVE'];
export const STORE_NOTE_MAX = 500;

/** Nota truk: selesai = menunggu dikirim; batal atau menunggu batal = batal di kasir. */
export function saleQueueStatus(status: string): { status: QueueStatus; pendingVoid: boolean } {
  if (status === 'VOIDED') return { status: 'CANCELLED', pendingVoid: false };
  if (status === 'PENDING_VOID') return { status: 'CANCELLED', pendingVoid: true };
  return { status: 'WAITING', pendingVoid: false };
}

/**
 * PO Internal truk (`flow_status` view pos_truck_transfers, migrasi 0035). READY = notanya sudah jadi, barang masih di cabang
 * pengirim; IN_TRANSIT = sudah dibawa. Keduanya masuk antrean; tab-nya ditentukan status HRIS. NOT_READY tidak masuk antrean.
 */
export const TRANSFER_QUEUE_STATUSES = ['READY', 'IN_TRANSIT'];

export function transferQueueStatus(status: string): QueueStatus | null {
  if (TRANSFER_QUEUE_STATUSES.includes(status)) return 'WAITING';
  if (status === 'PARTIALLY_RECEIVED' || status === 'FULLY_RECEIVED') return 'RECEIVED';
  if (status === 'CANCELLED') return 'CANCELLED';
  return null;
}

/** Pembayaran nota di kasir: NONE = belum dibayar sama sekali, PART = dicicil, FULL = lunas (termasuk tanpa piutang). */
export type PayState = 'NONE' | 'PART' | 'FULL';

/**
 * Masa peralihan (spec LT1 §12.4, owner 2026-12-09): nota/PO sebelum tanggal mulai pakai yang masih Menunggu dan belum
 * dicek admin. Nota sudah dibayar/dicicil = Selesai sebelum Logistik; belum dibayar & PO Internal = Perlu dicek.
 */
export type Cutover = { preLive: boolean; checked: boolean; pay: PayState };

export function cutoverQueue(kind: NoteKind, cutover: Cutover | undefined): QueueStatus | null {
  if (!cutover?.preLive || cutover.checked) return null;
  return kind === 'SALE' && cutover.pay !== 'NONE' ? 'PRE_LIVE' : 'TO_CHECK';
}

/** Tanda nota lunas (spec LT1 §12.4): sesudah mulai pakai, lunas tidak menutup surat jalan; lama belum terkirim = perlu dilihat admin. */
export function paidFlag(pay: PayState, age: number, lateDays: number): 'PAID' | 'PAID_LATE' | null {
  if (pay !== 'FULL') return null;
  return age > lateDays ? 'PAID_LATE' : 'PAID';
}

/**
 * Tab antrean dari status kasir + status HRIS surat jalan (kosong = belum pernah disentuh = Menunggu). Batal di kasir
 * dan PO Internal yang sudah diterima cabang menang atas status HRIS (LT1b-2a). Masa peralihan hanya membelah Menunggu.
 */
export function queueOf(
  kind: NoteKind, kasirStatus: string, hrisStatus: string | null, cutover?: Cutover,
): { status: QueueStatus; pendingVoid: boolean } | null {
  const hris = hrisStatus ?? 'WAITING';
  if (kind === 'SALE') {
    const sale = saleQueueStatus(kasirStatus);
    if (sale.status === 'CANCELLED') return sale;
  } else {
    const transfer = transferQueueStatus(kasirStatus);
    if (transfer !== 'WAITING') return transfer ? { status: transfer, pendingVoid: false } : null;
  }
  if (hris === 'WAITING') {
    const early = cutoverQueue(kind, cutover);
    if (early) return { status: early, pendingVoid: false };
  }
  const fromHris: Record<string, QueueStatus> = {
    WAITING: 'WAITING', ON_TRIP: 'ON_TRIP', NEEDS_DECISION: 'NEEDS_DECISION', DELIVERED: 'DELIVERED', CANCELLED: 'DROPPED',
  };
  return fromHris[hris] ? { status: fromHris[hris], pendingVoid: false } : null;
}

/** Umur dalam hari kalender (WIB) dari tanggal dokumen sampai hari ini; tidak pernah negatif. */
export function ageDays(on: IsoDate, today: IsoDate): number {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${on}T00:00:00Z`)) / 86_400_000);
  return Number.isFinite(days) && days > 0 ? days : 0;
}

/** Paling lama dulu (LOG-20); tanggal sama = nomor. */
export function compareQueue(a: { on: IsoDate; number: string }, b: { on: IsoDate; number: string }): number {
  return a.on === b.on ? a.number.localeCompare(b.number) : a.on < b.on ? -1 : 1;
}

/** Catatan pengiriman toko: boleh kosong, paling panjang STORE_NOTE_MAX huruf. Mengembalikan teks rapi atau pesan salah. */
export function cleanStoreNote(note: string | null | undefined): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = (note ?? '').replace(/\r\n/g, '\n').trim();
  if (value.length > STORE_NOTE_MAX) return { ok: false, error: `Catatan pengiriman paling panjang ${STORE_NOTE_MAX} huruf.` };
  return { ok: true, value: value || null };
}

/**
 * Tautan "Ubah di Back Office" (spec LT1 §12, keputusan owner D): detail nota atau PO Internal di Back Office, tempat
 * cara kirim diubah. Kosong bila alamat Back Office belum diatur.
 */
export function backofficeLink(base: string | null | undefined, kind: NoteKind, ref: { number: string; id: number }): string | null {
  const root = (base ?? '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+$/.test(root)) return null;
  return kind === 'SALE' ? `${root}/transactions?trx=${encodeURIComponent(ref.number)}` : `${root}/purchase-orders/internal/${ref.id}`;
}
