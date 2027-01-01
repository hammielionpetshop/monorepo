import Big from 'big.js';
import type { IsoDate } from './salary';

/**
 * Hitungan Kehadiran (spec L4b §3.2): satu-satunya rumus rupiah dari kehadiran. Dipakai layar Hitungan, contoh
 * Aturan Potongan, dan kelak slip (4E-5a). Kehadiran memberi fakta; fungsi ini memberi rupiah.
 * Pembulatan ikut HRIS lama: rupiah tiap hari dibulatkan (,5 ke atas), lalu dijumlah per baris.
 */

export type Escalation = { start: number; step: number; max: number };
export type SickLetter = { day1: number; day2to3: number; day4plus: number };
export type ForgotKind = 'IN' | 'OUT' | 'RETURN';

export type PayRules = {
  divisor: number;
  lateRate: number;
  overtimeRate: number;
  permitSick: Escalation;
  sudden: Escalation;
  alpha: Escalation;
  sickLetter: SickLetter;
  training: number;
  compensation: number;
  fines: Record<ForgotKind, number> & { surcharge: number; dayOffMissing: number; dayOffSudden?: number; dayOffMonopoly?: number; dayOffClose?: number };
};

/** Mulai tanggal ini masuk di hari libur yang dipilih dibayar kompensasi tanpa harus diminta (gaji 2 jenis, awal periode Desember 2026). */
export const DAY_OFF_WORK_PAID_FROM: IsoDate = '2026-11-26';

/**
 * Khusus periode ini (owner 1 Jan 2027): setiap orang yang diabsen dapat 4 hari libur walaupun tidak diajukan. Mulai periode
 * berikutnya libur wajib diajukan dan hari tanpa pengajuan dihitung alpha seperti biasa.
 */
export const DAY_OFF_GRANT = { periodStart: '2026-11-26' as IsoDate, days: 4 };
export const dayOffGrantOn = (periodStart: IsoDate): number | null => (periodStart === DAY_OFF_GRANT.periodStart ? DAY_OFF_GRANT.days : null);

/** Mulai kejadian ke-5 kena tambahan (KEH-64; sama dengan konstanta Kehadiran). */
export const SURCHARGE_FROM = 5;

export type PayDay = {
  workDate: IsoDate;
  status: 'PRESENT' | 'CLOSED' | 'DAY_OFF' | 'PERMIT' | 'SICK' | 'LEAVE' | 'ALPHA' | 'UNDETERMINED';
  lateMinutes: number | null;
  /** Jenis hitungan pengajuan tidak masuk yang disetujui (PERMIT, PERMIT_SUDDEN, SICK, SICK_LETTER, ANNUAL_LEAVE, BEREAVEMENT). */
  absence: string | null;
  tags: string[];
};

export type PayInput = {
  monthly: number;
  period: { start: IsoDate; end: IsoDate };
  /** Hari pertama dan terakhir bekerja di periode ini (sudah dipotong ke batas periode). */
  workedFrom: IsoDate;
  workedUntil: IsoDate;
  /** Jabatan Pemilik: hanya gaji tetap (GAJ-09). */
  ownerPosition: boolean;
  training: boolean;
  compensationApplies: boolean;
  tracked: boolean;
  days: PayDay[];
  lateTolerance: (date: IsoDate) => number;
  lateExplained: ReadonlySet<IsoDate>;
  /** Pulang cepat wajib dijelaskan (owner 4 Des 2026): jam kerja yang kurang + keputusan HR. */
  earlyLeave?: EarlyLeaveFact[];
  overtime: { workDate: IsoDate; hours: number }[];
  forgot: { eventId: number; kind: ForgotKind; workDate: IsoDate; nth: number }[];
  dayOffMissing: boolean;
  /** Libur dadakan yang benar-benar terjadi (owner 8 Des 2026): satu denda per tanggal. */
  dayOffSudden?: IsoDate[];
  /** Libur yang mengulang pola monopoli (owner 8 Des 2026); didenda hanya bila nominalnya diisi. */
  dayOffMonopoly?: { workDate: IsoDate; text: string }[];
  /** Libur berdekatan pilihan sendiri (owner 15 Des 2026): satu denda per kejadian. */
  dayOffClose?: { workDate: IsoDate; text: string }[];
  workRequests: { workDate: IsoDate; present: boolean }[];
  /** Hadir di hari libur yang dipilih, diminta atau tidak (kompensasi otomatis mulai `DAY_OFF_WORK_PAID_FROM`). */
  dayOffWorked?: IsoDate[];
  /** Jumlah libur yang diberikan tanpa pengajuan di periode ini (`dayOffGrantOn`); null = aturan biasa. */
  dayOffGrant?: number | null;
  /** Kunci peniadaan berlaku: `LATE|tanggal` atau `FINE|jenis|tanggal`. */
  waived: ReadonlyMap<string, string>;
  rules: PayRules;
};

/** APPROVED = "Setujui & hapus potongan" (dihitung penuh); PENDING = menunggu keputusan HR; CUT = potongan tetap/tidak dijelaskan. */
export type EarlyLeaveFact = { workDate: IsoDate; minutes: number; shortHours: number; workMinutes: number; decision: 'APPROVED' | 'PENDING' | 'CUT' };

export type LineKey = 'BASE' | 'LATE' | 'EARLY_LEAVE' | 'PERMIT_SICK' | 'SUDDEN' | 'ALPHA' | 'SICK_LETTER' | 'OVERTIME' | 'COMPENSATION' | 'FINE';
export type FineKind = ForgotKind | 'DAY_OFF_MISSING' | 'DAY_OFF_SUDDEN' | 'DAY_OFF_MONOPOLY' | 'DAY_OFF_CLOSE';

export type PayDetail = {
  workDate: IsoDate;
  text: string;
  amount: number;
  /** Rupiah sebelum ditiadakan/dijelaskan/toleransi (untuk daftar Tiadakan Potongan). */
  full: number;
  /** Tanda di rincian: ditiadakan, dalam toleransi, menunggu keputusan, dan lainnya. */
  note: string | null;
  /** Untuk tombol Tiadakan: jenis + kunci kejadian. */
  waive: { kind: 'LATE' | 'FINE'; fineKind: FineKind | null } | null;
  waived: boolean;
};

export type PayLine = { key: LineKey; sign: 1 | -1; amount: number; details: PayDetail[] };

export type PayResult = {
  monthly: number;
  daily: number;
  lines: PayLine[];
  paidFull: { dayOff: number; leave: number; closed: number };
  pending: { workDate: IsoDate; text: string }[];
  /** Hari tidak masuk yang potongannya Rp0 karena memakai jatah libur pemberian (`dayOffGrant`), urut tanggal. */
  grantedDaysOff?: IsoDate[];
  additions: number;
  deductions: number;
  /** Gaji tetap (diprorata) + tambahan − potongan kehadiran. Belum termasuk potongan lain dan bonus. */
  estimate: number;
};

export const LINE_LABELS: Record<LineKey, string> = {
  BASE: 'Gaji tetap',
  LATE: 'Potongan telat',
  EARLY_LEAVE: 'Potongan pulang cepat',
  PERMIT_SICK: 'Izin dan sakit tanpa surat',
  SUDDEN: 'Izin mendadak',
  ALPHA: 'Alpha',
  SICK_LETTER: 'Sakit dengan surat dokter',
  OVERTIME: 'Lembur',
  COMPENSATION: 'Kompensasi libur',
  FINE: 'Denda kehadiran',
};

export const FINE_LABELS: Record<FineKind, string> = {
  IN: 'Lupa absen masuk', OUT: 'Lupa absen pulang', RETURN: 'Lupa Selesai Istirahat', DAY_OFF_MISSING: 'Tidak memilih libur',
  DAY_OFF_SUDDEN: 'Libur dadakan', DAY_OFF_MONOPOLY: 'Monopoli libur', DAY_OFF_CLOSE: 'Libur berdekatan',
};

export const waiverKey = (kind: 'LATE' | 'FINE', workDate: IsoDate, fineKind: FineKind | null = null) =>
  kind === 'LATE' ? `LATE|${workDate}` : `FINE|${fineKind}|${workDate}`;

/** Pengali hari ke-n dari tangga: min(start + (n−1) × step, max). */
export function escalationAt(ladder: Escalation, n: number): number {
  const value = new Big(ladder.start).plus(new Big(ladder.step).times(n - 1));
  return Number((value.gt(ladder.max) ? new Big(ladder.max) : value).toFixed(2));
}

/** Deret pengali sampai mentok (tampilan, seperti `buildMultipliers` HRIS lama). */
export function escalationSeries(ladder: Escalation): number[] {
  if (!(ladder.step > 0) || ladder.start >= ladder.max) return [ladder.start];
  const out: number[] = [];
  for (let n = 1; n <= 50; n += 1) {
    const value = escalationAt(ladder, n);
    out.push(value);
    if (value >= ladder.max) break;
  }
  return out;
}

export function sickLetterAt(rule: SickLetter, n: number): number {
  return n <= 1 ? rule.day1 : n <= 3 ? rule.day2to3 : rule.day4plus;
}

/** Rupiah satu hari = gaji sebulan × pengali ÷ pembagi, dibulatkan ,5 ke atas. */
export function dayAmount(monthly: number, multiplier: number, divisor: number): number {
  if (divisor <= 0) return 0;
  return Number(new Big(monthly).times(multiplier).div(divisor).round(0, Big.roundHalfUp).toFixed(0));
}

const daysBetween = (from: IsoDate, to: IsoDate) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** Gaji tetap diprorata bila masuk/berhenti di tengah periode (GAJ-06), dibulatkan sekali. */
export function proratedBase(monthly: number, period: { start: IsoDate; end: IsoDate }, from: IsoDate, until: IsoDate): number {
  const total = daysBetween(period.start, period.end);
  const worked = Math.max(0, daysBetween(from, until));
  if (worked >= total) return monthly;
  return Number(new Big(monthly).times(worked).div(total).round(0, Big.roundHalfUp).toFixed(0));
}

export const multiplierLabel = (value: number) => `${String(value).replace('.', ',')}×`;
/**
 * Potongan pulang cepat (owner 4 Des 2026): upah sehari ÷ jam kerja shift × jam yang kurang, dibulatkan ,5 ke atas.
 * Upah sehari = gaji sebulan ÷ pembagi. Contoh Rp2.600.000 ÷ 26 = Rp100.000; shift 8 jam → Rp12.500/jam; kurang 2 jam → Rp25.000.
 */
export function earlyLeaveAmount(monthly: number, divisor: number, workMinutes: number, shortHours: number): number {
  if (divisor <= 0 || workMinutes <= 0 || shortHours <= 0) return 0;
  return Number(new Big(monthly).times(shortHours).times(60).div(new Big(divisor).times(workMinutes)).round(0, Big.roundHalfUp).toFixed(0));
}

const hoursLabel = (minutes: number) => String(Number((minutes / 60).toFixed(2))).replace('.', ',');
const durationLabel = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? (rest ? `${hours} jam ${rest} menit` : `${hours} jam`) : `${rest} menit`;
};

const rp = (amount: number) => `Rp${new Intl.NumberFormat('id-ID').format(amount)}`;

const ABSENCE_LINE: Record<string, LineKey | null> = {
  PERMIT: 'PERMIT_SICK', BEREAVEMENT: 'PERMIT_SICK', SICK: 'PERMIT_SICK', PERMIT_SUDDEN: 'SUDDEN', SICK_LETTER: 'SICK_LETTER', ANNUAL_LEAVE: null,
};

export function attendancePay(input: PayInput): PayResult {
  const { rules } = input;
  const monthly = input.monthly;
  const lines: PayLine[] = [];
  const base = proratedBase(monthly, input.period, input.workedFrom, input.workedUntil);
  lines.push({
    key: 'BASE', sign: 1, amount: base,
    details: base === monthly ? [] : [{
      workDate: input.workedFrom, amount: base, full: base, waive: null, waived: false, note: null,
      text: `Bekerja ${daysBetween(input.workedFrom, input.workedUntil)} dari ${daysBetween(input.period.start, input.period.end)} hari periode: ${rp(monthly)} × ${daysBetween(input.workedFrom, input.workedUntil)}/${daysBetween(input.period.start, input.period.end)}`,
    }],
  });
  const paidFull = { dayOff: 0, leave: 0, closed: 0 };
  const pending: { workDate: IsoDate; text: string }[] = [];
  const daily = rules.divisor > 0 ? monthly / rules.divisor : 0;
  const finish = (): PayResult => {
    const kept = lines.filter((line) => line.key === 'BASE' || line.details.length > 0);
    const additions = kept.filter((l) => l.sign === 1 && l.key !== 'BASE').reduce((s, l) => s + l.amount, 0);
    const deductions = kept.filter((l) => l.sign === -1).reduce((s, l) => s + l.amount, 0);
    return { monthly, daily, lines: kept, paidFull, pending, additions, deductions, estimate: base + additions - deductions };
  };
  if (input.ownerPosition || !input.tracked) return finish();

  const days = [...input.days].sort((a, b) => (a.workDate < b.workDate ? -1 : 1));
  const inRange = (date: IsoDate) => date >= input.workedFrom && date <= input.workedUntil;

  // R3 Telat (GAJ-10, 11).
  const late: PayLine = { key: 'LATE', sign: -1, amount: 0, details: [] };
  for (const day of days) {
    if (day.status !== 'PRESENT' || !day.lateMinutes || day.lateMinutes <= 0 || !inRange(day.workDate)) continue;
    const minutes = day.lateMinutes;
    const tolerance = input.lateTolerance(day.workDate);
    const full = minutes * rules.lateRate;
    const waivedReason = input.waived.get(waiverKey('LATE', day.workDate));
    let amount = full;
    let note: string | null = null;
    if (minutes <= tolerance) { amount = 0; note = 'Dalam toleransi'; }
    else if (input.lateExplained.has(day.workDate)) { amount = 0; note = 'Ditiadakan lewat penjelasan'; }
    else if (waivedReason) { amount = 0; note = `Ditiadakan: ${waivedReason}`; }
    late.details.push({
      workDate: day.workDate, amount, full, note, waived: Boolean(waivedReason),
      text: `Telat ${minutes} menit × ${rp(rules.lateRate)}`,
      waive: minutes > tolerance && !input.lateExplained.has(day.workDate) ? { kind: 'LATE', fineKind: null } : null,
    });
    late.amount += amount;
  }
  lines.push(late);

  // Pulang cepat per jam (owner 4 Des 2026). Berlaku juga untuk Training.
  const early: PayLine = { key: 'EARLY_LEAVE', sign: -1, amount: 0, details: [] };
  for (const row of [...(input.earlyLeave ?? [])].sort((a, b) => (a.workDate < b.workDate ? -1 : 1))) {
    if (!inRange(row.workDate)) continue;
    const full = earlyLeaveAmount(monthly, rules.divisor, row.workMinutes, row.shortHours);
    const perHour = earlyLeaveAmount(monthly, rules.divisor, row.workMinutes, 1);
    const amount = row.decision === 'APPROVED' ? 0 : full;
    const note = row.decision === 'APPROVED' ? 'Disetujui HR: dihitung penuh'
      : row.decision === 'PENDING' ? 'Menunggu keputusan HR'
      : !row.shortHours ? 'Istirahat belum diambil: jam kerja tidak kurang' : null;
    early.details.push({
      workDate: row.workDate, amount, full, note, waived: false, waive: null,
      text: `Pulang cepat ${durationLabel(row.minutes)}: kurang ${row.shortHours} dari ${hoursLabel(row.workMinutes)} jam kerja × ${rp(perHour)}/jam`,
    });
    early.amount += amount;
  }
  lines.push(early);

  // R4 Tidak hadir: tiga tangga terpisah + sakit dengan surat per periode (K1); Training rata (K2).
  const ladders: Record<'PERMIT_SICK' | 'SUDDEN' | 'ALPHA' | 'SICK_LETTER', PayLine> = {
    PERMIT_SICK: { key: 'PERMIT_SICK', sign: -1, amount: 0, details: [] },
    SUDDEN: { key: 'SUDDEN', sign: -1, amount: 0, details: [] },
    ALPHA: { key: 'ALPHA', sign: -1, amount: 0, details: [] },
    SICK_LETTER: { key: 'SICK_LETTER', sign: -1, amount: 0, details: [] },
  };
  const counters = { PERMIT_SICK: 0, SUDDEN: 0, ALPHA: 0, SICK_LETTER: 0 };
  for (const day of days) {
    if (!inRange(day.workDate)) continue;
    if (day.status === 'DAY_OFF') { paidFull.dayOff += 1; continue; }
    if (day.status === 'CLOSED') { paidFull.closed += 1; continue; }
    if (day.status === 'UNDETERMINED') {
      pending.push({ workDate: day.workDate, text: day.tags.includes('Pengajuan tidak masuk menunggu keputusan') ? 'Pengajuan tidak masuk menunggu keputusan' : 'Belum ditentukan' });
      continue;
    }
    let key: keyof typeof ladders | null = null;
    if (day.status === 'ALPHA') {
      if (day.tags.includes('Penjelasan menunggu keputusan')) { pending.push({ workDate: day.workDate, text: 'Alpha: penjelasan menunggu keputusan' }); continue; }
      key = 'ALPHA';
    } else if ((day.status === 'PERMIT' || day.status === 'SICK' || day.status === 'LEAVE') && day.absence) {
      const mapped = ABSENCE_LINE[day.absence];
      if (mapped === null) { paidFull.leave += 1; continue; }
      key = (mapped ?? 'PERMIT_SICK') as keyof typeof ladders;
    }
    if (!key) continue;
    counters[key] += 1;
    const n = counters[key];
    const multiplier = key === 'SICK_LETTER' ? sickLetterAt(rules.sickLetter, n)
      : input.training ? rules.training
      : escalationAt(key === 'PERMIT_SICK' ? rules.permitSick : key === 'SUDDEN' ? rules.sudden : rules.alpha, n);
    const amount = dayAmount(monthly, multiplier, rules.divisor);
    const what = day.absence === 'BEREAVEMENT' ? 'izin duka' : day.absence === 'SICK' ? 'sakit tanpa surat' : day.absence === 'PERMIT' ? 'izin' : '';
    ladders[key].details.push({
      workDate: day.workDate, amount, full: amount, waived: false, waive: null,
      note: input.training && key !== 'SICK_LETTER' ? 'Training: tidak naik' : null,
      text: `Hari ke-${n}${what ? ` (${what})` : ''}, pengali ${multiplierLabel(multiplier)}`,
    });
    ladders[key].amount += amount;
  }
  // Jatah libur pemberian: dikurangi libur yang dipilih (termasuk yang diganti masuk dan dibayar) dan hari kosong yang tidak dinilai;
  // sisanya menutup hari tidak masuk dengan potongan terbesar dulu.
  let grantedDaysOff: IsoDate[] | undefined;
  if (input.dayOffGrant != null) {
    const worked = new Set((input.dayOffWorked ?? []).filter(inRange)).size;
    const blank = days.filter((d) => inRange(d.workDate) && d.status === 'UNDETERMINED' && !d.tags.includes('Pengajuan tidak masuk menunggu keputusan')).length;
    const left = Math.max(0, input.dayOffGrant - paidFull.dayOff - worked - blank);
    const covered = Object.values(ladders).flatMap((line) => line.details.map((detail) => ({ line, detail })))
      .filter((row) => row.detail.amount > 0)
      .sort((a, b) => b.detail.amount - a.detail.amount || (a.detail.workDate < b.detail.workDate ? -1 : 1))
      .slice(0, left);
    for (const { line, detail } of covered) {
      line.amount -= detail.amount;
      detail.amount = 0;
      detail.note = 'Memakai jatah libur periode ini';
    }
    grantedDaysOff = covered.map((row) => row.detail.workDate).sort();
  }
  lines.push(ladders.PERMIT_SICK, ladders.SUDDEN, ladders.ALPHA, ladders.SICK_LETTER);

  // R6 Lembur (jam disahkan × tarif, GAJ-12).
  const overtime: PayLine = { key: 'OVERTIME', sign: 1, amount: 0, details: [] };
  for (const row of input.overtime) {
    if (!inRange(row.workDate) || row.hours <= 0) continue;
    const amount = row.hours * rules.overtimeRate;
    overtime.details.push({ workDate: row.workDate, amount, full: amount, waived: false, waive: null, note: null, text: `${row.hours} jam disahkan × ${rp(rules.overtimeRate)}` });
    overtime.amount += amount;
  }
  lines.push(overtime);

  // R7 Kompensasi libur (GAJ-15): diminta masuk dan benar-benar masuk. Mulai `DAY_OFF_WORK_PAID_FROM` (gaji 2 jenis tahap 3,
  // keputusan owner 5 Des 2026): masuk di hari libur yang dipilih juga dibayar walau tidak diminta atasan. Satu hari dibayar sekali.
  const compensation: PayLine = { key: 'COMPENSATION', sign: 1, amount: 0, details: [] };
  if (input.compensationApplies) {
    const paidDays: { workDate: IsoDate; text: string }[] = [];
    for (const row of input.workRequests) if (row.present) paidDays.push({ workDate: row.workDate, text: 'Diminta masuk di hari libur' });
    for (const date of input.dayOffWorked ?? []) {
      if (date >= DAY_OFF_WORK_PAID_FROM && !paidDays.some((d) => d.workDate === date)) paidDays.push({ workDate: date, text: 'Masuk di hari libur yang dipilih' });
    }
    paidDays.sort((a, b) => (a.workDate < b.workDate ? -1 : a.workDate > b.workDate ? 1 : 0));
    for (const row of paidDays) {
      if (!inRange(row.workDate)) continue;
      const amount = dayAmount(monthly, rules.compensation, rules.divisor);
      compensation.details.push({ workDate: row.workDate, amount, full: amount, waived: false, waive: null, note: null, text: `${row.text}, ${multiplierLabel(rules.compensation)} gaji harian` });
      compensation.amount += amount;
    }
  }
  lines.push(compensation);

  // R8 Denda kehadiran (GAJ-16, KEH-64, 135).
  const fine: PayLine = { key: 'FINE', sign: -1, amount: 0, details: [] };
  for (const row of [...input.forgot].sort((a, b) => (a.workDate === b.workDate ? a.eventId - b.eventId : a.workDate < b.workDate ? -1 : 1))) {
    if (!inRange(row.workDate)) continue;
    const surcharge = row.nth >= SURCHARGE_FROM ? rules.fines.surcharge : 0;
    const full = rules.fines[row.kind] + surcharge;
    const reason = input.waived.get(waiverKey('FINE', row.workDate, row.kind));
    fine.details.push({
      workDate: row.workDate, amount: reason ? 0 : full, full, waived: Boolean(reason), note: reason ? `Ditiadakan: ${reason}` : null,
      text: `${FINE_LABELS[row.kind]} (kejadian ke-${row.nth}${surcharge ? ', kena tambahan' : ''})`,
      waive: { kind: 'FINE', fineKind: row.kind },
    });
    fine.amount += reason ? 0 : full;
  }
  if (input.dayOffMissing) {
    const reason = input.waived.get(waiverKey('FINE', input.period.start, 'DAY_OFF_MISSING'));
    const amount = reason ? 0 : rules.fines.dayOffMissing;
    fine.details.push({
      workDate: input.period.start, amount, full: rules.fines.dayOffMissing, waived: Boolean(reason), note: reason ? `Ditiadakan: ${reason}` : null,
      text: FINE_LABELS.DAY_OFF_MISSING, waive: { kind: 'FINE', fineKind: 'DAY_OFF_MISSING' },
    });
    fine.amount += amount;
  }
  // Libur dadakan dan monopoli (owner 8 Des 2026): nominal Rp0 = tidak tampil di slip.
  const dayOffFines: { workDate: IsoDate; kind: 'DAY_OFF_SUDDEN' | 'DAY_OFF_MONOPOLY' | 'DAY_OFF_CLOSE'; full: number; text: string }[] = [
    ...(input.dayOffSudden ?? []).map((workDate) => ({ workDate, kind: 'DAY_OFF_SUDDEN' as const, full: rules.fines.dayOffSudden ?? 0, text: FINE_LABELS.DAY_OFF_SUDDEN })),
    ...(input.dayOffMonopoly ?? []).map((row) => ({
      workDate: row.workDate, kind: 'DAY_OFF_MONOPOLY' as const, full: rules.fines.dayOffMonopoly ?? 0, text: `${FINE_LABELS.DAY_OFF_MONOPOLY}: ${row.text}`,
    })),
    ...(input.dayOffClose ?? []).map((row) => ({
      workDate: row.workDate, kind: 'DAY_OFF_CLOSE' as const, full: rules.fines.dayOffClose ?? 0, text: `${FINE_LABELS.DAY_OFF_CLOSE}: ${row.text}`,
    })),
  ].sort((a, b) => (a.workDate < b.workDate ? -1 : a.workDate > b.workDate ? 1 : 0));
  for (const row of dayOffFines) {
    if (!inRange(row.workDate) || row.full <= 0) continue;
    const reason = input.waived.get(waiverKey('FINE', row.workDate, row.kind));
    fine.details.push({
      workDate: row.workDate, amount: reason ? 0 : row.full, full: row.full, waived: Boolean(reason), note: reason ? `Ditiadakan: ${reason}` : null,
      text: row.text, waive: { kind: 'FINE', fineKind: row.kind },
    });
    fine.amount += reason ? 0 : row.full;
  }
  lines.push(fine);
  return grantedDaysOff ? { ...finish(), grantedDaysOff } : finish();
}
