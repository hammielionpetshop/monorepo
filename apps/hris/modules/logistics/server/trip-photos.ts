import { asc, eq } from 'drizzle-orm';
import { tripPhotos } from '@petshop/logistics';
import { db } from '@/lib/db';
import type { Actor, ServiceResult } from '@/modules/access';
import { saveUpload } from '@/modules/files';
import { fail, type Executor } from './data';

/**
 * Banyak foto di langkah trip (Perbaikan Logistik Tahap 3). Foto disimpan dulu satu per satu (di luar transaksi, sama seperti
 * foto tunggal); gagal satu → seluruh langkah ditolak dengan nomor fotonya supaya driver tahu mana yang diulang.
 */
export async function saveUploads(actor: Actor | null, files: File[]): Promise<ServiceResult<string[]>> {
  // Tanpa foto: pesan baku "Pilih foto …" dari penyimpan berkas.
  if (!files.length) {
    const none = await saveUpload(actor, null);
    return none.ok ? { ok: true, data: [none.data.id] } : none;
  }
  const ids: string[] = [];
  for (const [index, file] of files.entries()) {
    const upload = await saveUpload(actor, file);
    if (!upload.ok) return files.length > 1 && upload.status === 400 ? fail(400, `Foto ke-${index + 1}: ${upload.error}`) : upload;
    ids.push(upload.data.id);
  }
  return { ok: true, data: ids };
}

export type TripPhotoRow = typeof tripPhotos.$inferSelect;

/** Semua foto tambahan sebuah trip, urut langkah lalu urutan foto. */
export async function tripPhotoRows(tripId: number, executor: Executor = db): Promise<TripPhotoRow[]> {
  return executor.select().from(tripPhotos).where(eq(tripPhotos.tripId, tripId)).orderBy(asc(tripPhotos.id));
}

/** Berkas foto tambahan milik trip ini (untuk pintu foto trip). */
export async function tripPhotoIds(tripId: number): Promise<string[]> {
  return (await tripPhotoRows(tripId)).map((r) => r.fileId);
}

export const tripPhotoUrl = (tripId: number, fileId: string) => `/api/logistics/photo?trip=${tripId}&file=${fileId}`;
