import Big from 'big.js';
import { addDays, longDate, periodName, rupiah, type IsoDate } from './salary';
import { datesText, weekSegments, type StaffWeek } from './weekly-pay';

// Hari Hadir yang TIDAK ikut uang mingguan yang sudah dibayar (owner 15 Des 2026): biasanya absennya dibetulkan sesudah
// uangnya dibayar. Satu minggu dibayar sekali, jadi uangnya dihitung di gaji bulanan. Hanya penjelasan; angka tidak berubah.

/**
 * MONTHLY = slip bulanan masih terbuka, ikut gaji bulanan. IN_SLIP = slip bulanannya pernah ditutup dan sudah memuat hari itu.
 * NEXT_SLIP = baru Hadir sesudah slip bulanan ditutup, selisihnya di slip berikutnya. SETTLED = masuk masa pelunasan gaji.
 */
export type LateDayKind = 'MONTHLY' | 'IN_SLIP' | 'NEXT_SLIP' | 'SETTLED';
export type LateDays = { periodStart: IsoDate; kind: LateDayKind; dates: IsoDate[]; amount: number; settledUpTo: IsoDate | null };

/** Slip bulanan satu periode. `everClosed` = pernah ditutup; `noted` = hari yang sudah tercatat ikut gaji bulanan di slip tertutup. */
export type LateDaySlip = { closed: boolean; everClosed: boolean; noted: ReadonlySet<IsoDate> };

export function lateDaysOf(input: {
  week: Pick<StaffWeek, 'start' | 'end'>;
  presentDates: readonly IsoDate[];
  paidDates: readonly IsoDate[];
  rateOf: (periodStart: IsoDate) => number;
  slipOf: (periodStart: IsoDate) => LateDaySlip | undefined;
  settledUpTo: (periodStart: IsoDate) => IsoDate | null;
  /** Hari nonaktif: hari itu dan sesudahnya tidak dihitung. */
  stopBefore?: IsoDate | null;
}): LateDays[] {
  const present = new Set(input.presentDates);
  const paid = new Set(input.paidDates);
  const out: LateDays[] = [];
  for (const segment of weekSegments(input.week)) {
    const rate = input.rateOf(segment.periodStart);
    if (rate <= 0) continue;
    const slip = input.slipOf(segment.periodStart);
    const upTo = input.settledUpTo(segment.periodStart);
    for (let d = segment.from; d <= segment.to; d = addDays(d, 1)) {
      if (!present.has(d) || paid.has(d) || (input.stopBefore && d >= input.stopBefore)) continue;
      const kind: LateDayKind = upTo && d <= upTo ? 'SETTLED'
        : slip?.closed ? (slip.noted.has(d) ? 'IN_SLIP' : 'NEXT_SLIP')
          : slip?.everClosed ? 'IN_SLIP' : 'MONTHLY';
      let group = out.find((g) => g.periodStart === segment.periodStart && g.kind === kind);
      if (!group) {
        group = { periodStart: segment.periodStart, kind, dates: [], amount: 0, settledUpTo: kind === 'SETTLED' ? upTo : null };
        out.push(group);
      }
      group.dates.push(d);
      group.amount = Number(new Big(rate).times(group.dates.length));
    }
  }
  return out;
}

/** Kalimat di slip mingguan dan notifikasi. `payDate` = tanggal gaji bulanan periode itu. */
export function lateDaysText(g: LateDays, payDate: IsoDate): string {
  const days = `Kerja ${datesText(g.dates)} (${g.dates.length} hari)`;
  switch (g.kind) {
    case 'MONTHLY':
      return `${days} baru tercatat Hadir sesudah uang minggu ini dibayar. Uangnya ${rupiah(g.amount)} tidak hilang: ikut gaji bulanan tanggal ${longDate(payDate)}.`;
    case 'IN_SLIP':
      return `${days} tidak termasuk uang mingguan ini. Uangnya ${rupiah(g.amount)} ikut gaji bulanan tanggal ${longDate(payDate)}.`;
    case 'NEXT_SLIP':
      return `${days} baru tercatat Hadir sesudah slip gaji bulanan ${periodName(g.periodStart)} ditutup. Selisihnya dihitung di slip gaji bulanan berikutnya, di baris "Koreksi".`;
    case 'SETTLED':
      return `${days} tidak termasuk uang mingguan ini karena masuk pelunasan gaji sampai ${longDate(g.settledUpTo!)}. Bila absennya baru dibetulkan, selisihnya ikut gaji bulanan tanggal ${longDate(payDate)}.`;
  }
}

/** Keterangan singkat di daftar Pendapatan Saya. */
export function lateDaysShort(g: LateDays): string {
  const days = `${g.dates.length} hari lagi (${datesText(g.dates)})`;
  if (g.kind === 'NEXT_SLIP') return `${days} dihitung di slip gaji bulanan berikutnya`;
  if (g.kind === 'SETTLED') return `${days} masuk pelunasan gaji`;
  return `${days} ${rupiah(g.amount)} ikut gaji bulanan`;
}

/** Tanda di kotak tanggal slip mingguan. */
export const lateDayTag = (kind: LateDayKind) => (kind === 'MONTHLY' || kind === 'NEXT_SLIP' ? 'Dibetulkan' : 'Hadir');
