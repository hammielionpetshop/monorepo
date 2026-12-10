// Jalan keluar driver (Perbaikan Logistik Tahap 7, owner 9 Des 2026): driver tidak boleh menunggu. Aturan murni, tanpa DB.
import { addDays, type IsoDate } from './trip';

export type WayOutKind = 'GALLERY' | 'NO_GPS' | 'OFFLINE';

export const WAY_OUT_LABELS: Record<WayOutKind, string> = {
  GALLERY: 'Foto dari galeri (kamera gagal)',
  NO_GPS: 'Sampai Garasi tanpa GPS / di luar titik',
  OFFLINE: 'Lanjut tanpa sistem',
};

/** Mode uji coba paling lama sekian hari ke depan; sesudahnya mati sendiri. */
export const TRIAL_MAX_DAYS = 60;
export const WAY_OUT_NOTE_MIN = 5;
export const WAY_OUT_NOTE_MAX = 500;

/** Mode uji coba berlaku sampai `until` (termasuk hari itu, WIB). */
export function trialActive(until: IsoDate | null, today: IsoDate): boolean {
  return !!until && until >= today;
}

/** Tanggal akhir mode uji coba: hari ini sampai TRIAL_MAX_DAYS hari lagi. Mengembalikan pesan salah atau null. */
export function trialUntilProblem(until: string, today: IsoDate): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(Date.parse(`${until}T00:00:00Z`))) return 'Tanggal akhir mode uji coba tidak valid.';
  if (until < today) return 'Tanggal akhir mode uji coba tidak boleh sebelum hari ini.';
  if (until > addDays(today, TRIAL_MAX_DAYS)) return `Mode uji coba paling lama ${TRIAL_MAX_DAYS} hari dari hari ini.`;
  return null;
}

/** Catatan awak: dirapikan, panjang WAY_OUT_NOTE_MIN–WAY_OUT_NOTE_MAX huruf; null bila tidak memenuhi. */
export function cleanWayOutNote(note: string | null | undefined): string | null {
  const text = (note ?? '').replace(/\s+/g, ' ').trim();
  return text.length >= WAY_OUT_NOTE_MIN && text.length <= WAY_OUT_NOTE_MAX ? text : null;
}

/** Nama langkah dari layar awak, dipotong supaya muat. */
export function cleanStep(step: string | null | undefined): string {
  const text = (step ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return text || 'Langkah trip';
}
