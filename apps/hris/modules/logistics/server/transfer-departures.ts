import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { callBackofficeService } from '@/modules/accounts';

// Alur internal Tahap 2 (spec docs/work/specs/2026-12-14-alur-internal-siapkan-kiriman-design.md): PO Internal yang sudah dibawa truk
// dikabarkan ke Back Office supaya statusnya jadi Dalam perjalanan. HRIS tidak menulis ke kasir; Back Office membaca sendiri
// view logistics.bo_transfer_departures sebelum mengubah status.

/** Paling banyak per panggilan (batas pintu Back Office). */
const BATCH = 50;

/** PO Internal yang sudah dibawa truk tetapi belum Dalam perjalanan di kasir; `tripId` = hanya yang ada di trip itu. */
export async function pendingDepartures(tripId?: number): Promise<number[]> {
  const rows = await db.execute<{ transfer_id: number }>(sql`
    select x.transfer_id from logistics.bo_transfer_departures x
    where ${tripId == null ? sql`true` : sql`x.trip_id = ${tripId}`}
    order by x.departed_at limit ${BATCH}`);
  return rows.map((r) => Number(r.transfer_id));
}

/**
 * Kabarkan ke Back Office. Dipanggil sesudah Ambil barang / Berangkat / tambah surat jalan, dan diulang pemeriksa berkala
 * `logistics-kasir-check` sampai berhasil. Tidak pernah melempar: langkah driver sudah tersimpan dan tidak boleh tertahan.
 */
export async function reportDepartures(tripId?: number): Promise<{ pending: number; shipped: number }> {
  try {
    const transferIds = await pendingDepartures(tripId);
    if (!transferIds.length) return { pending: 0, shipped: 0 };
    const sent = await callBackofficeService<{ shipped: number[] }>('/api/internal/hris/transfer-departed', { transferIds });
    if (!sent.ok) {
      console.error(`PO Internal belum tercatat Dalam perjalanan di kasir (${transferIds.length}), dicoba lagi nanti: ${sent.error}`);
      return { pending: transferIds.length, shipped: 0 };
    }
    return { pending: transferIds.length - sent.data.shipped.length, shipped: sent.data.shipped.length };
  } catch (error) {
    console.error('Gagal mengabarkan PO Internal yang sudah dibawa truk ke kasir, dicoba lagi nanti.', error);
    return { pending: 0, shipped: 0 };
  }
}
