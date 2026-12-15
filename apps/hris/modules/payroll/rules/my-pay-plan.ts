import { rupiah, type IsoDate } from './salary';
import type { StaffWeek } from './weekly-pay';

// Tampilan Gaji Saya (owner 8 Des 2026, desain "Opsi A + C"): gaji utama, yang diterima sebulan, dan jadwal kapan uangnya
// diterima (tiap Selasa + gaji bulanan tanggal 1). Aturan murni: semua angka datang dari server, di sini hanya disusun.
// Spec docs/work/specs/2026-12-08-hris-tampilan-gaji-saya-design.md.

/** Keadaan satu minggu dari `myWeeklyPays` (minggu yang sudah mulai). */
export type PlanWeekState = 'PAID' | 'PENDING' | 'RUNNING' | 'LATE' | 'IN_MONTHLY' | 'FORFEITED' | 'UNTRACKED' | 'NONE';

export type PlanWeekInput = {
  week: StaffWeek;
  /** Null = minggu belum mulai (hanya perkiraan dari jadwal). */
  row: { state: PlanWeekState; stateLabel: string; days: number; amount: number; presentDates: readonly IsoDate[]; lateNote?: string | null } | null;
};

export type PlanInput = {
  periodStart: IsoDate;
  periodEnd: IsoDate;
  today: IsoDate;
  /** Tarif uang mingguan per hari hadir untuk periode ini. */
  rate: number;
  weeks: readonly PlanWeekInput[];
  /** Tanggal rencana kerja (bukan libur terpilih, hari tutup, izin/sakit/cuti). Null = tidak bisa diperkirakan. */
  planned: ReadonlySet<IsoDate> | null;
  /** Pelunasan gaji s.d. tanggal yang sudah diterima untuk periode ini. */
  settlements: readonly { label: string; amount: number; date: IsoDate }[];
  /** Yang diterima dalam sebulan: pendapatan − potongan (sebelum dikurangi uang mingguan). */
  monthTotal: number;
  /** Slip bulanan masih Perkiraan. */
  monthEstimate: boolean;
  /** Tanggal bayar gaji bulanan. Null = belum diketahui. */
  payDate: IsoDate | null;
  /** Slip bulanan (sudah dibayar?). */
  monthPaid: boolean;
};

export type PlanStatus = 'DONE' | 'NOW' | 'LATER' | 'WARN' | 'MONTHLY';

export type PlanRow = {
  key: string;
  kind: 'WEEKLY' | 'SETTLEMENT' | 'MONTHLY';
  date: IsoDate | null;
  dateText: string;
  title: string;
  /** Mis. "± 5 hari × Rp30.000". */
  detail: string;
  /** Null = belum bisa diperkirakan. */
  amount: number | null;
  /** Angka perkiraan (tanda ±). */
  estimate: boolean;
  status: PlanStatus;
  statusLabel: string;
  /** Kunci minggu untuk link slip mingguan. */
  weekStart: IsoDate | null;
  /** Hari yang absennya dibetulkan sesudah minggunya dibayar: uangnya diterima di mana. */
  note?: string | null;
};

export type MonthPlan = {
  rows: PlanRow[];
  weekly: { amount: number | null; days: number; estimate: boolean };
  monthly: { amount: number | null; estimate: boolean; date: IsoDate | null };
  total: { amount: number; estimate: boolean };
};

const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** "Sel, 15 Des" — tahun hanya ditulis bila beda dengan `refYear`. */
export function shortDayText(date: IsoDate, refYear?: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const day = DAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${day}, ${d} ${MONTHS[m - 1]}${refYear != null && refYear !== y ? ` ${y}` : ''}`;
}

/** "8–14 Des", "26 Nov–7 Des" (tanpa tahun, seperti desain). */
export function rangeText(from: IsoDate, to: IsoDate): string {
  const [, mf, df] = from.split('-').map(Number);
  const [, mt, dt] = to.split('-').map(Number);
  if (from === to) return `${dt} ${MONTHS[mt - 1]}`;
  return mf === mt ? `${df}–${dt} ${MONTHS[mt - 1]}` : `${df} ${MONTHS[mf - 1]}–${dt} ${MONTHS[mt - 1]}`;
}

const maxDate = (...dates: IsoDate[]) => dates.reduce((a, b) => (a > b ? a : b));
const minDate = (...dates: IsoDate[]) => dates.reduce((a, b) => (a < b ? a : b));

function datesBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = next(d)) out.push(d);
  return out;
}

function next(date: IsoDate): IsoDate {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Susun jadwal sebulan: tiap minggu Selasa (bagian periode ini saja), pelunasan bila ada, lalu gaji bulanan tanggal 1. */
export function buildMonthPlan(input: PlanInput): MonthPlan {
  const { periodStart, periodEnd, today, rate, planned } = input;
  const refYear = Number(periodEnd.slice(0, 4));
  const rows: PlanRow[] = [];
  let weeklyDays = 0;
  let unknown = false;
  const ordered = [...input.weeks].sort((a, b) => (a.week.start < b.week.start ? -1 : 1));
  for (const { week, row } of ordered) {
    const from = maxDate(week.start, periodStart);
    const to = minDate(week.end, periodEnd);
    if (from > to) continue;
    const base = {
      key: `w:${week.start}`, kind: 'WEEKLY' as const, date: week.payDay, dateText: shortDayText(week.payDay, refYear),
      title: `Mingguan ${rangeText(from, to)}`, weekStart: row ? week.start : null,
    };
    if (row && (row.state === 'PAID' || row.state === 'IN_MONTHLY' || row.state === 'FORFEITED' || row.state === 'UNTRACKED')) {
      const paid = row.state === 'PAID';
      if (paid) weeklyDays += row.days;
      rows.push({
        ...base, detail: row.days > 0 ? `${row.days} hari × ${rupiah(rate)}` : '', amount: paid ? row.amount : 0, estimate: false,
        status: paid ? 'DONE' : 'WARN', statusLabel: row.stateLabel, note: row.lateNote ?? null,
      });
      continue;
    }
    const known = row?.days ?? 0;
    if (week.end < today) {
      // Minggu sudah lewat, belum dibayar: hari hadirnya sudah pasti.
      weeklyDays += known;
      rows.push({
        ...base, detail: known > 0 ? `${known} hari × ${rupiah(rate)}` : 'Tidak ada hari Hadir', amount: known * rate, estimate: false,
        status: row?.state === 'LATE' ? 'WARN' : 'LATER', statusLabel: row?.stateLabel ?? 'Akan dibayar',
      });
      continue;
    }
    // Minggu berjalan atau belum mulai: hari hadir sejauh ini + rencana kerja sampai akhir minggu (bagian periode ini).
    const present = new Set(row?.presentDates ?? []);
    const extra = planned ? datesBetween(maxDate(from, today), to).filter((d) => planned.has(d) && !present.has(d)).length : null;
    if (extra == null) {
      unknown = true;
      rows.push({
        ...base, detail: `${rupiah(rate)} × hari hadir`, amount: null, estimate: true,
        status: row ? 'NOW' : 'LATER', statusLabel: row ? 'Berjalan' : '',
      });
      continue;
    }
    const days = known + extra;
    weeklyDays += days;
    rows.push({
      ...base, detail: `± ${days} hari × ${rupiah(rate)}`, amount: days * rate, estimate: true,
      status: row ? 'NOW' : 'LATER', statusLabel: row ? 'Berjalan' : '',
    });
  }
  for (const [i, s] of input.settlements.entries()) {
    rows.push({
      key: `s:${i}`, kind: 'SETTLEMENT', date: s.date, dateText: shortDayText(s.date, refYear), title: s.label, detail: '', amount: s.amount,
      estimate: false, status: 'DONE', statusLabel: 'Sudah diterima', weekStart: null,
    });
  }
  rows.sort((a, b) => ((a.date ?? '') < (b.date ?? '') ? -1 : (a.date ?? '') > (b.date ?? '') ? 1 : 0));
  const weeklyRows = rows.filter((r) => r.kind !== 'MONTHLY');
  const weeklyEstimate = weeklyRows.some((r) => r.estimate);
  const weeklyAmount = unknown ? null : weeklyRows.reduce((s, r) => s + (r.amount ?? 0), 0);
  const monthlyAmount = weeklyAmount == null ? null : input.monthTotal - weeklyAmount;
  const monthlyEstimate = input.monthEstimate || weeklyEstimate;
  rows.push({
    key: 'monthly', kind: 'MONTHLY', date: input.payDate, dateText: input.payDate ? shortDayText(input.payDate, refYear) : 'Tanggal 1',
    title: 'Gaji bulanan', detail: `${rupiah(input.monthTotal)} − semua uang mingguan`, amount: monthlyAmount, estimate: monthlyEstimate,
    status: input.monthPaid ? 'DONE' : 'MONTHLY', statusLabel: input.monthPaid ? 'Sudah diterima' : '', weekStart: null,
  });
  return {
    rows,
    weekly: { amount: weeklyAmount, days: weeklyDays, estimate: weeklyEstimate },
    monthly: { amount: monthlyAmount, estimate: monthlyEstimate, date: input.payDate },
    total: { amount: input.monthTotal, estimate: input.monthEstimate },
  };
}
