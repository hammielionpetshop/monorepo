// Aturan murni Bonus Terukur (spec F4-4 §2–§4, KIN-13 s.d. 16, 59 s.d. 61). Tanpa DB: server mengumpulkan angka dari
// fungsi ukuran rapor (KIN-02, 52), fungsi di sini memilih versi, menilai syarat, dan menghitung perkiraan.

import type { IsoDate } from './measures';

export type Span = 'DAY' | 'PERIOD' | 'STREAK';
export type Comparator = 'LTE' | 'LT' | 'EQ' | 'GTE';
export type BonusFundCode = 'OFFICE' | 'DISCIPLINE_FUND';
export type MetricUnit = 'RP' | 'MINUTE' | 'DAY' | 'PERCENT';

export type Metric = { code: string; label: string; unit: MetricUnit; spans: readonly Span[]; note: string; measureCode?: string };

/** Daftar Angka yang boleh menjadi syarat (spec F4-4 §2). Ditambah lewat pembangunan. */
export const METRICS: readonly Metric[] = [
  { code: 'CASH_DAY', label: 'Selisih kasir hari itu', unit: 'RP', spans: ['DAY'], note: 'Lebih + kurang (nilai mutlak) bagian Anda dari shift yang Anda tutup hari itu. Ditiadakan = 0; shift tak wajar tidak dihitung. Hari tanpa tutup shift tidak dinilai.' },
  { code: 'LATE_MINUTES_DAY', label: 'Menit telat hari itu', unit: 'MINUTE', spans: ['DAY'], note: 'Menit telat masuk hari itu; telat yang dimaafkan lewat penjelasan = 0. Hari tidak hadir tidak dinilai.' },
  { code: 'CASH_PERIOD', label: 'Jumlah selisih kasir periode', unit: 'RP', spans: ['PERIOD', 'STREAK'], note: 'Lebih + kurang (nilai mutlak) bagian Anda dari semua shift periode itu. Ditiadakan = 0; shift tak wajar tidak dihitung.' },
  { code: 'LATE_DAYS', label: 'Hari telat', unit: 'DAY', spans: ['PERIOD', 'STREAK'], note: 'Hari hadir yang telat melewati toleransi; telat yang dimaafkan tidak dihitung.' },
  { code: 'ABSENCE_DAYS', label: 'Izin + sakit + alpha', unit: 'DAY', spans: ['PERIOD', 'STREAK'], note: 'Izin biasa dan mendadak, sakit bersurat maupun tidak, dan alpha. Cuti dan izin duka tidak dihitung.' },
  { code: 'ALPHA_DAYS', label: 'Alpha', unit: 'DAY', spans: ['PERIOD', 'STREAK'], note: 'Hari alpha di periode itu.' },
  { code: 'PCT_ATTENDANCE', label: 'Persen Kehadiran', unit: 'PERCENT', spans: ['PERIOD', 'STREAK'], measureCode: 'ATTENDANCE', note: 'Persen ukuran rapor Kehadiran; hanya bila ukuran itu ada di kriteria rapor jabatannya.' },
  { code: 'PCT_PUNCTUAL', label: 'Persen Tepat waktu', unit: 'PERCENT', spans: ['PERIOD', 'STREAK'], measureCode: 'PUNCTUAL', note: 'Persen ukuran rapor Tepat waktu; hanya bila ukuran itu ada di kriteria rapor jabatannya.' },
  { code: 'PCT_ROUTINE_TASKS', label: 'Persen Tugas rutin dikerjakan', unit: 'PERCENT', spans: ['PERIOD', 'STREAK'], measureCode: 'ROUTINE_TASKS', note: 'Persen ukuran rapor Tugas rutin; hanya bila ukuran itu ada di kriteria rapor jabatannya.' },
  { code: 'PCT_DISPLAY', label: 'Persen Kerapian display', unit: 'PERCENT', spans: ['PERIOD', 'STREAK'], measureCode: 'DISPLAY', note: 'Persen ukuran rapor Kerapian display; hanya bila ukuran itu ada di kriteria rapor jabatannya.' },
  { code: 'PCT_CASHIER_ACCURACY', label: 'Persen Ketelitian kasir', unit: 'PERCENT', spans: ['PERIOD', 'STREAK'], measureCode: 'CASHIER_ACCURACY', note: 'Persen ukuran rapor Ketelitian kasir; hanya bila ukuran itu ada di kriteria rapor jabatannya.' },
  { code: 'PCT_SALES_TARGET', label: 'Persen Target omzet', unit: 'PERCENT', spans: ['PERIOD', 'STREAK'], measureCode: 'SALES_TARGET', note: 'Persen ukuran rapor Target omzet; hanya bila ukuran itu ada di kriteria rapor jabatannya.' },
];

export const metricOf = (code: string) => METRICS.find((m) => m.code === code) ?? null;

export const SPAN_LABELS: Record<Span, string> = { DAY: 'Per hari', PERIOD: 'Per periode', STREAK: 'Berturut-turut' };
export const COMPARATOR_SIGNS: Record<Comparator, string> = { LTE: '≤', LT: '<', EQ: '=', GTE: '≥' };
export const FUND_CODE_LABELS: Record<BonusFundCode, string> = { OFFICE: 'Uang kantor', DISCIPLINE_FUND: 'Dana Disiplin' };

export const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;

export function valueText(unit: MetricUnit, value: number): string {
  if (unit === 'RP') return rupiah(value);
  if (unit === 'MINUTE') return `${value} menit`;
  if (unit === 'DAY') return `${value} hari`;
  return `${value.toFixed(1).replace('.', ',').replace(/,0$/, '')}%`;
}

export type RuleVersion = {
  id: number; ruleId: number; metricCode: string; comparator: Comparator; threshold: number; span: Span; streakPeriods: number | null;
  amount: number; fund: BonusFundCode; positionIds: number[]; branchId: number | null; fromDate: IsoDate;
};

export function passes(value: number, comparator: Comparator, threshold: number): boolean {
  if (comparator === 'LTE') return value <= threshold;
  if (comparator === 'LT') return value < threshold;
  if (comparator === 'EQ') return value === threshold;
  return value >= threshold;
}

/** Kalimat aturan: "Selisih kasir hari itu ≤ Rp5.000 → Rp10.000 per hari terpenuhi". */
export function ruleSentence(v: Pick<RuleVersion, 'metricCode' | 'comparator' | 'threshold' | 'span' | 'streakPeriods' | 'amount'>): string {
  const metric = metricOf(v.metricCode);
  const condition = `${metric?.label ?? v.metricCode} ${COMPARATOR_SIGNS[v.comparator]} ${metric ? valueText(metric.unit, v.threshold) : v.threshold}`;
  if (v.span === 'DAY') return `${condition} → ${rupiah(v.amount)} per hari terpenuhi`;
  if (v.span === 'PERIOD') return `${condition} dalam satu periode → ${rupiah(v.amount)}`;
  return `${condition} selama ${v.streakPeriods} periode berturut-turut → ${rupiah(v.amount)}`;
}

/** Versi yang berlaku pada tanggal itu; null bila belum berlaku atau aturan sudah berhenti (KIN-59, WAJ-04). */
export function versionOn<T extends Pick<RuleVersion, 'id' | 'fromDate'>>(versions: readonly T[], date: IsoDate, stoppedFrom: IsoDate | null): T | null {
  if (stoppedFrom && stoppedFrom <= date) return null;
  let best: T | null = null;
  for (const v of versions) {
    if (v.fromDate > date) continue;
    if (!best || v.fromDate > best.fromDate || (v.fromDate === best.fromDate && v.id > best.id)) best = v;
  }
  return best;
}

export const covers = (v: Pick<RuleVersion, 'positionIds' | 'branchId'>, positionId: number, branchId: number) =>
  v.positionIds.includes(positionId) && (v.branchId == null || v.branchId === branchId);

// ---- Pemeriksaan isian (KIN-59) ----

export type RuleInput = {
  name: string; metricCode: string; comparator: string; threshold: number; span: string; streakPeriods: number | null;
  amount: number; fund: string; positionIds: number[]; branchId: number | null; reason: string;
};

export const RULE_REASON_MIN = 15;

/** Pesan tolak isian aturan, atau null. `forbiddenPositions` = jabatan Pemilik/GM (bukan penerima, GAJ-83). */
export function ruleProblem(input: RuleInput, forbiddenPositions: ReadonlySet<number>): string | null {
  const name = input.name.trim();
  if (!name) return 'Tulis nama aturan.';
  if (name.length > 80) return 'Nama aturan paling banyak 80 huruf.';
  const metric = metricOf(input.metricCode);
  if (!metric) return 'Pilih angka yang dinilai.';
  if (!(metric.spans as readonly string[]).includes(input.span)) return `${metric.label} hanya bisa dinilai ${metric.spans.map((s) => SPAN_LABELS[s].toLowerCase()).join(' atau ')}.`;
  if (!(input.comparator in COMPARATOR_SIGNS)) return 'Pilih pembanding.';
  if (!Number.isFinite(input.threshold) || input.threshold < 0) return 'Batas harus angka 0 atau lebih.';
  if (metric.unit === 'PERCENT') {
    if (input.threshold > 100) return 'Batas persen paling tinggi 100.';
    if (Math.round(input.threshold * 10) !== input.threshold * 10) return 'Batas persen paling banyak satu angka di belakang koma.';
  } else if (!Number.isInteger(input.threshold)) return 'Batas harus bilangan bulat.';
  if (input.span === 'STREAK') {
    if (input.streakPeriods == null || !Number.isInteger(input.streakPeriods) || input.streakPeriods < 2 || input.streakPeriods > 12) return 'Jumlah periode berturut-turut 2 sampai 12.';
  } else if (input.streakPeriods != null) return 'Jumlah periode hanya untuk aturan berturut-turut.';
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000) return 'Nominal harus rupiah bulat lebih dari 0.';
  if (input.fund !== 'OFFICE' && input.fund !== 'DISCIPLINE_FUND') return 'Pilih sumber dana sebelum aturan bisa aktif.';
  if (!input.positionIds.length) return 'Pilih sedikitnya satu jabatan penerima.';
  if (new Set(input.positionIds).size !== input.positionIds.length) return 'Jabatan penerima ganda.';
  if (input.positionIds.some((id) => forbiddenPositions.has(id))) return 'Jabatan Pemilik dan GM tidak menerima Bonus Terukur.';
  if (input.reason.trim().length < RULE_REASON_MIN) return `Alasan paling sedikit ${RULE_REASON_MIN} huruf.`;
  return null;
}

// ---- Kapan perubahan boleh berlaku (spec F4-4 §3, §9 no.8) ----

type Comparable = Pick<RuleVersion, 'metricCode' | 'comparator' | 'threshold' | 'span' | 'streakPeriods' | 'amount' | 'positionIds' | 'branchId'>;

/**
 * Perubahan merugikan karyawan: nominal turun, syarat diperketat (batas, pembanding, angka, rentang, jumlah periode),
 * atau penerima dikurangi. Aturan baru dan perubahan sumber dana tidak merugikan.
 */
export function isUnfavorable(prev: Comparable | null, next: Comparable): boolean {
  if (!prev) return false;
  if (next.amount < prev.amount) return true;
  if (next.metricCode !== prev.metricCode || next.span !== prev.span || next.comparator !== prev.comparator) return true;
  if ((next.streakPeriods ?? 0) > (prev.streakPeriods ?? 0)) return true;
  if (next.threshold !== prev.threshold) {
    if (next.comparator === 'EQ') return true;
    if (next.comparator === 'GTE' ? next.threshold > prev.threshold : next.threshold < prev.threshold) return true;
  }
  if (prev.positionIds.some((id) => !next.positionIds.includes(id))) return true;
  if (next.branchId != null && next.branchId !== prev.branchId) return true;
  return false;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Paling cepat besok; yang merugikan (dan menghentikan aturan) paling cepat 7 hari lagi. */
export const earliestFrom = (today: IsoDate, unfavorable: boolean) => addDays(today, unfavorable ? 7 : 1);

// ---- Penilai (KIN-60, 61) ----

/** Satu hari kerja orang itu: jabatan + cabang hari itu dan angka hari itu (null = hari tanpa data). */
export type DayFact = { date: IsoDate; positionId: number; branchId: number; value: number | null };

export type DayResult = { date: IsoDate; value: number; met: boolean; amount: number; versionId: number };

export type Estimate = {
  /** Belum bisa dinilai: periode tidak penuh, bukan penerima, belum ada data. */
  status: 'MET' | 'NOT_MET' | 'NO_DATA' | 'NOT_ELIGIBLE';
  amount: number;
  sentence: string;
  value: number | null;
  days: DayResult[];
  streak: { count: number; of: number } | null;
  /** false = jabatan + cabangnya bukan penerima aturan ini di periode itu (tidak ditampilkan ke orangnya). */
  recipient: boolean;
};

/** Per hari: hanya hari yang punya data dan bila jabatan + cabang hari itu termasuk penerima versi hari itu. */
export function evaluateDays(versions: readonly RuleVersion[], stoppedFrom: IsoDate | null, days: readonly DayFact[]): Estimate {
  const judged: DayResult[] = [];
  let eligibleDays = 0;
  for (const day of days) {
    const v = versionOn(versions, day.date, stoppedFrom);
    if (!v || !covers(v, day.positionId, day.branchId)) continue;
    eligibleDays += 1;
    if (day.value == null) continue;
    const met = passes(day.value, v.comparator, v.threshold);
    judged.push({ date: day.date, value: day.value, met, amount: met ? v.amount : 0, versionId: v.id });
  }
  const metDays = judged.filter((d) => d.met).length;
  const amount = judged.reduce((n, d) => n + d.amount, 0);
  if (!eligibleDays) return { status: 'NOT_ELIGIBLE', amount: 0, sentence: 'Jabatan dan cabang Anda bukan penerima aturan ini di periode ini.', value: null, days: [], streak: null, recipient: false };
  if (!judged.length) return { status: 'NO_DATA', amount: 0, sentence: 'Belum ada hari yang punya data untuk dinilai.', value: null, days: [], streak: null, recipient: true };
  return {
    status: metDays ? 'MET' : 'NOT_MET', amount, value: metDays, days: judged, streak: null, recipient: true,
    sentence: `${metDays} dari ${judged.length} hari terpenuhi${metDays ? ` — ${rupiah(amount)}` : ''}`,
  };
}

export type PeriodFact = { full: boolean; positionId: number; branchId: number; value: number | null; noDataNote?: string };

/** Per periode: periode penuh, tempat paling lama termasuk penerima versi tanggal 25 (KIN-11). */
export function evaluatePeriod(version: RuleVersion | null, fact: PeriodFact): Estimate {
  const none = (status: Estimate['status'], sentence: string, recipient = true): Estimate => ({ status, amount: 0, sentence, value: fact.value, days: [], streak: null, recipient });
  if (!version || !covers(version, fact.positionId, fact.branchId)) return none('NOT_ELIGIBLE', 'Jabatan dan cabang Anda bukan penerima aturan ini di periode ini.', false);
  if (!fact.full) return none('NOT_ELIGIBLE', 'Periode tidak penuh: bonus per periode hanya untuk periode yang dijalani penuh.');
  const metric = metricOf(version.metricCode);
  if (fact.value == null) return none('NO_DATA', fact.noDataNote ?? 'Belum ada data untuk angka ini.');
  const shown = metric ? valueText(metric.unit, fact.value) : String(fact.value);
  const met = passes(fact.value, version.comparator, version.threshold);
  return {
    status: met ? 'MET' : 'NOT_MET', amount: met ? version.amount : 0, value: fact.value, days: [], streak: null, recipient: true,
    sentence: met ? `Terpenuhi: ${shown} — ${rupiah(version.amount)}` : `Belum terpenuhi: ${shown} (syarat ${COMPARATOR_SIGNS[version.comparator]} ${metric ? valueText(metric.unit, version.threshold) : version.threshold})`,
  };
}

/** Hasil resmi periode-periode sebelumnya untuk aturan yang sama (F4-4b, hasil yang belum digantikan koreksi). */
export type StreakHistory = { periodStart: IsoDate; met: boolean; awarded: boolean };

/**
 * Hitungan berturut-turut sebelum periode ini (KIN-61): periode lalu yang terpenuhi dan bersambung, berhenti di periode
 * yang tidak terpenuhi / tidak penuh / tidak tercatat atau yang sudah menghasilkan bonus (mulai dari nol sesudahnya).
 */
export function priorStreak(history: readonly StreakHistory[], periodStart: IsoDate, previousPeriod: (start: IsoDate) => IsoDate): number {
  const byPeriod = new Map(history.map((h) => [h.periodStart, h]));
  let count = 0;
  let cursor = previousPeriod(periodStart);
  for (;;) {
    const h = byPeriod.get(cursor);
    if (!h || !h.met || h.awarded) return count;
    count += 1;
    cursor = previousPeriod(cursor);
  }
}

/** Berturut-turut: bonus saat hitungan mencapai N, lalu mulai dari nol (bonus di periode ke-N, 2N, …). */
export function evaluateStreak(version: RuleVersion | null, fact: PeriodFact, prior: number): Estimate {
  const base = evaluatePeriod(version, fact);
  const of = version?.streakPeriods ?? 0;
  if (!version || base.status === 'NOT_ELIGIBLE' || base.status === 'NO_DATA') return { ...base, streak: { count: 0, of } };
  if (base.status === 'NOT_MET') return { ...base, amount: 0, streak: { count: 0, of }, sentence: `${base.sentence}; hitungan berturut-turut mulai dari nol` };
  const count = prior + 1;
  const awarded = count >= of;
  return {
    ...base, amount: awarded ? version.amount : 0, streak: { count: Math.min(count, of), of },
    sentence: awarded ? `Periode ke-${of} dari ${of} berturut-turut — ${rupiah(version.amount)}` : `Periode ke-${count} dari ${of} berturut-turut (bonus di periode ke-${of})`,
  };
}
