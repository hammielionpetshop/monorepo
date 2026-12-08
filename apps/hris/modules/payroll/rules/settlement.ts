import { periodEndOf, periodStartOf, type IsoDate } from './salary';

// Pelunasan gaji s.d. tanggal (penggajian tahap 2): aturan murni tanpa DB.

/** Hari kalender dari `from` sampai `to` (keduanya ikut). */
export const calendarDays = (from: IsoDate, to: IsoDate) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** Sebab tanggal "sampai" tidak sah, atau null. Harus hari yang sudah lewat dan sebelum akhir periode (akhir periode = gaji bulanan). */
export function upToProblem(upTo: string, today: IsoDate): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(upTo) || Number.isNaN(Date.parse(`${upTo}T00:00:00Z`))) return 'Tanggal tidak sah.';
  if (upTo >= today) return 'Pilih tanggal yang sudah lewat (paling akhir kemarin).';
  if (upTo === periodEndOf(periodStartOf(upTo))) return 'Tanggal 25 adalah akhir periode: bayar lewat gaji bulanan, bukan pelunasan.';
  return null;
}

/** Lama bekerja sampai `on`, mis. "1 tahun 3 bulan", "2 bulan", "12 hari". */
export function tenureText(joinedOn: IsoDate, on: IsoDate): string {
  if (joinedOn > on) return '-';
  const [y1, m1, d1] = joinedOn.split('-').map(Number);
  const [y2, m2, d2] = on.split('-').map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (months <= 0) return `${calendarDays(joinedOn, on)} hari`;
  const years = Math.floor(months / 12);
  months -= years * 12;
  return [years ? `${years} tahun` : '', months ? `${months} bulan` : ''].filter(Boolean).join(' ');
}

