import { settingOn } from '@/modules/settings';
import { PAY_DAY_READ_AT_END_FROM, payDateOf } from '../rules/payment';
import { periodEndOf, type IsoDate } from '../rules/salary';

/**
 * Tanggal `payroll.pay_day` untuk satu periode bulanan. Mulai periode Desember 2026 (gaji 2 jenis tahap 3) dibaca pada hari
 * TERAKHIR periode: perubahan yang berlaku di tengah periode ikut periode berjalan (nilai 1 berlaku 6 Des → gaji 26 Nov–25 Des
 * dibayar 1 Jan). Periode sebelumnya tetap dibaca pada hari pertamanya supaya riwayat tidak berubah.
 */
export async function payDayOf(periodStart: IsoDate): Promise<number> {
  const on = periodStart >= PAY_DAY_READ_AT_END_FROM ? periodEndOf(periodStart) : periodStart;
  return Number(await settingOn<number>('payroll.pay_day', on)) || 1;
}

/** Tanggal bayar gaji bulanan menurut aturan (sebelum memperhitungkan kapan slip ditutup). */
export async function monthlyPayDate(periodStart: IsoDate): Promise<IsoDate> {
  return payDateOf(periodStart, await payDayOf(periodStart));
}
