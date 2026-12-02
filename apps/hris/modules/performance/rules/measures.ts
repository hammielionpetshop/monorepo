// Aturan murni Rapor (spec F4-3 §3–§4, KIN-04 s.d. 08, 52 s.d. 55, 58). Tanpa DB: server mengumpulkan angka
// mentah dari modul pemiliknya, fungsi di sini mengubahnya menjadi persen, kalimat, dan nilai keseluruhan.

export type IsoDate = string;

export const MEASURE_CODES = ['ATTENDANCE', 'PUNCTUAL', 'ROUTINE_TASKS', 'DISPLAY', 'CASHIER_ACCURACY', 'SALES_TARGET', 'PROMO'] as const;
export type MeasureCode = (typeof MEASURE_CODES)[number];

/** Hasil satu ukuran untuk satu orang: persen 0–100, atau `null` = belum ada data (KIN-08). */
export type MeasureResult = {
  percent: number | null;
  sentence: string;
  raw: Record<string, number>;
};

const noData = (sentence: string, raw: Record<string, number> = {}): MeasureResult => ({ percent: null, sentence, raw });

/** Persen dibatasi 0–100, disimpan apa adanya (spec v3 §3.1). */
export function ratio(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.max(0, Math.min(100, (part / whole) * 100));
}

/** Satu angka di belakang koma, koma desimal. */
export function percentText(value: number | null): string {
  if (value == null) return '-';
  return `${value.toFixed(1).replace('.', ',')}%`;
}

// ---- Kehadiran & Tepat waktu (KIN-53; keputusan §9 no.4, no.5) ----

export type AttendanceDay = {
  workDate: IsoDate;
  status: 'PRESENT' | 'CLOSED' | 'DAY_OFF' | 'PERMIT' | 'SICK' | 'LEAVE' | 'ALPHA' | 'UNDETERMINED';
  /** Jenis ketidakhadiran yang disetujui (PERMIT, PERMIT_SUDDEN, SICK, SICK_LETTER, ANNUAL_LEAVE, BEREAVEMENT). */
  absence: string | null;
  lateMinutes: number | null;
};

/** Cuti, sakit bersurat, dan izin duka tidak mengurangi Kehadiran. */
function excusedKind(day: AttendanceDay): 'LEAVE' | 'SICK_LETTER' | 'BEREAVEMENT' | null {
  if (day.absence === 'SICK_LETTER') return 'SICK_LETTER';
  if (day.absence === 'BEREAVEMENT') return 'BEREAVEMENT';
  if (day.absence === 'ANNUAL_LEAVE' || (day.status === 'LEAVE' && !day.absence)) return 'LEAVE';
  return null;
}

export function attendanceMeasures(
  days: readonly AttendanceDay[] | null, lateExplained: ReadonlySet<IsoDate>, tolerance: number,
): { attendance: MeasureResult; punctual: MeasureResult } {
  if (days == null) {
    const text = 'Jabatan ini tidak diabsen QR.';
    return { attendance: noData(text), punctual: noData(text) };
  }
  const c = { present: 0, permit: 0, sick: 0, sickLetter: 0, leave: 0, bereavement: 0, alpha: 0, undetermined: 0 };
  let late = 0;
  let lateMinutes = 0;
  let excusedLate = 0;
  for (const day of days) {
    const excused = day.status === 'PRESENT' ? null : excusedKind(day);
    if (day.status === 'PRESENT') {
      c.present += 1;
      const minutes = day.lateMinutes ?? 0;
      if (minutes > tolerance) {
        if (lateExplained.has(day.workDate)) excusedLate += 1;
        else { late += 1; lateMinutes += minutes; }
      }
    } else if (excused === 'LEAVE') c.leave += 1;
    else if (excused === 'SICK_LETTER') c.sickLetter += 1;
    else if (excused === 'BEREAVEMENT') c.bereavement += 1;
    else if (day.status === 'PERMIT') c.permit += 1;
    else if (day.status === 'SICK') c.sick += 1;
    else if (day.status === 'ALPHA') c.alpha += 1;
    else if (day.status === 'UNDETERMINED') c.undetermined += 1;
  }
  const required = c.present + c.permit + c.sick + c.alpha;
  const raw = { ...c, required };
  const notes: string[] = [];
  if (c.permit) notes.push(`${c.permit} izin`);
  if (c.sick) notes.push(`${c.sick} sakit tanpa surat`);
  if (c.alpha) notes.push(`${c.alpha} alpha`);
  const excusedNotes: string[] = [];
  if (c.leave) excusedNotes.push(`${c.leave} cuti`);
  if (c.sickLetter) excusedNotes.push(`${c.sickLetter} sakit bersurat`);
  if (c.bereavement) excusedNotes.push(`${c.bereavement} izin duka`);
  const tail = [
    notes.length ? notes.join(', ') : null,
    excusedNotes.length ? `${excusedNotes.join(', ')} tidak dihitung` : null,
    c.undetermined ? `${c.undetermined} hari belum ditentukan` : null,
  ].filter(Boolean).join('; ');
  const attendance: MeasureResult = required
    ? { percent: ratio(c.present, required), sentence: `hadir ${c.present} dari ${required} hari kerja wajib${tail ? `; ${tail}` : ''}`, raw }
    : noData(`Belum ada hari kerja wajib${tail ? ` (${tail})` : ''}.`, raw);
  const punctualRaw = { present: c.present, late, lateMinutes, excusedLate };
  const punctual: MeasureResult = c.present
    ? {
        percent: ratio(c.present - late, c.present),
        sentence: `tepat waktu ${c.present - late} dari ${c.present} hari hadir`
          + (late ? `; telat ${late} kali (${lateMinutes} menit)` : '')
          + (excusedLate ? `; ${excusedLate} telat dimaafkan lewat penjelasan` : ''),
        raw: punctualRaw,
      }
    : noData('Belum ada hari hadir.', punctualRaw);
  return { attendance, punctual };
}

// ---- Tugas rutin & Kerapian display (KIN-42, 43) ----

export type SlotSummary = { name: string; quota: number; done: number; fallen: number };

export function slotMeasure(rows: readonly SlotSummary[], kind: 'TASK' | 'RACK'): MeasureResult {
  const quota = rows.reduce((n, r) => n + r.quota, 0);
  const done = rows.reduce((n, r) => n + r.done, 0);
  const fallen = rows.reduce((n, r) => n + r.fallen, 0);
  const raw = { quota, done, fallen, items: rows.length };
  if (!quota) return noData(kind === 'TASK' ? 'Tidak ada jatah tugas yang masuk rapor.' : 'Bukan penanggung jawab rak di periode ini.', raw);
  const word = kind === 'TASK' ? 'tugas' : 'rak';
  const verb = kind === 'TASK' ? 'dikerjakan' : 'dirapikan';
  return { percent: ratio(done, quota), sentence: `${word} ${done} dari ${quota} jatah ${verb}${fallen ? `; ${fallen} gugur` : ''}`, raw };
}

// ---- Ketelitian kasir (KIN-54; keputusan §9 no.3) ----

export type CashierShift = { shiftId: number; closedOn?: IsoDate; category: 'MINUS' | 'PLUS' | 'ANOMALY' | 'TOLERATED' | null; amount: number; waived: boolean };

/** `category` null = shift tanpa baris minus kas (cocok). */
export function cashierMeasure(shifts: readonly CashierShift[], linked: boolean): MeasureResult {
  if (!linked) return noData('Akun kasir belum ditautkan ke karyawan ini.');
  let counted = 0;
  let off = 0;
  let minus = 0;
  let plus = 0;
  let anomaly = 0;
  for (const s of shifts) {
    if (s.category === 'ANOMALY') { anomaly += 1; continue; }
    counted += 1;
    if ((s.category === 'MINUS' || s.category === 'PLUS') && !s.waived && s.amount !== 0) {
      off += 1;
      if (s.amount < 0) minus += -s.amount; else plus += s.amount;
    }
  }
  const raw = { shifts: counted, off, minus, plus, anomaly };
  const anomalyNote = anomaly ? `; ${anomaly} shift tak wajar tidak dihitung` : '';
  if (!counted) return noData(`Tidak menutup shift kasir di periode ini${anomalyNote}.`, raw);
  const money = [minus ? `minus Rp${minus.toLocaleString('id-ID')}` : null, plus ? `lebih Rp${plus.toLocaleString('id-ID')}` : null].filter(Boolean).join(', ');
  return {
    percent: ratio(counted - off, counted),
    sentence: `${counted - off} dari ${counted} shift tanpa selisih${off ? `; ${off} berselisih (${money})` : ''}${anomalyNote}`,
    raw,
  };
}

// ---- Target omzet ----

export function salesMeasure(omzet: number | null, target: number | null): MeasureResult {
  if (omzet == null) return noData('Cabang ini tidak tersambung ke cabang kasir.');
  if (!target) return noData('Target omzet cabang periode ini belum diisi.', { omzet });
  const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
  return { percent: ratio(omzet, target), sentence: `omzet ${rp(omzet)} dari target ${rp(target)}`, raw: { omzet, target } };
}

// ---- Penjualan promo (spec F4-5 §7, KIN-58) ----

export type PromoItem = { name: string; approvedPcs: number; targetPcs: number };

/**
 * Rata-rata per produk dari min(100, pcs disetujui cabang ÷ target) untuk cabang tempat paling lama. Cabang tanpa
 * produk promo periode itu = belum ada data.
 */
export function promoMeasure(items: readonly PromoItem[]): MeasureResult {
  const valid = items.filter((i) => i.targetPcs > 0);
  if (!valid.length) return noData('Cabang ini tidak punya produk promo periode ini.');
  const sum = valid.reduce((n, i) => n + (ratio(i.approvedPcs, i.targetPcs) ?? 0), 0);
  const sentence = valid.map((i) => `${i.name} ${i.approvedPcs} dari ${i.targetPcs} pcs`).join('; ');
  return {
    percent: sum / valid.length, sentence,
    raw: { products: valid.length, approvedPcs: valid.reduce((n, i) => n + i.approvedPcs, 0), targetPcs: valid.reduce((n, i) => n + i.targetPcs, 0) },
  };
}

// ---- Bobot & nilai keseluruhan (KIN-06, 55) ----

export type CriteriaItem = { measureCode: string; weight: number };

/** Pesan tolak bila jumlah bobot bukan 100 (menyebut selisihnya), ada ukuran ganda, atau bobot di luar 1–100. */
export function weightsProblem(items: readonly CriteriaItem[]): string | null {
  if (!items.length) return 'Pilih sedikitnya satu ukuran.';
  if (new Set(items.map((i) => i.measureCode)).size !== items.length) return 'Satu ukuran hanya boleh dipilih sekali.';
  if (items.some((i) => !Number.isInteger(i.weight) || i.weight < 1 || i.weight > 100)) return 'Bobot tiap ukuran bilangan bulat 1 sampai 100.';
  const total = items.reduce((n, i) => n + i.weight, 0);
  if (total < 100) return `Jumlah bobot harus 100: kurang ${100 - total}.`;
  if (total > 100) return `Jumlah bobot harus 100: lebih ${total - 100}.`;
  return null;
}

export type ReportLine = { measureCode: string; weight: number; weightUsed: number | null; result: MeasureResult };

/**
 * Nilai keseluruhan = rata-rata berbobot ukuran yang ada datanya; bobot ukuran tanpa data dibagi ulang sebanding
 * (Kehadiran 50, Tepat waktu 30, Promo 20 → Promo kosong → 62,5 dan 37,5). Semua kosong = `overall` null.
 */
export function combine(items: readonly CriteriaItem[], results: ReadonlyMap<string, MeasureResult>): { lines: ReportLine[]; overall: number | null } {
  const withData = items.filter((i) => results.get(i.measureCode)?.percent != null);
  const total = withData.reduce((n, i) => n + i.weight, 0);
  const lines = items.map((i) => {
    const result = results.get(i.measureCode) ?? noData('Ukuran ini belum menyala.');
    return { measureCode: i.measureCode, weight: i.weight, weightUsed: result.percent != null && total ? (i.weight / total) * 100 : null, result };
  });
  if (!total) return { lines, overall: null };
  const overall = lines.reduce((sum, line) => sum + (line.weightUsed != null ? (line.weightUsed * (line.result.percent as number)) / 100 : 0), 0);
  return { lines, overall: Math.max(0, Math.min(100, overall)) };
}

// ---- Periode, kelompok kriteria, tempat paling lama (KIN-05, 11, 55, 58) ----

export function periodOf(date: IsoDate): { start: IsoDate; end: IsoDate } {
  const [y, m, d] = date.split('-').map(Number);
  const startMonth = d >= 26 ? m - 1 : m - 2;
  return {
    start: new Date(Date.UTC(y, startMonth, 26)).toISOString().slice(0, 10),
    end: new Date(Date.UTC(y, startMonth + 1, 25)).toISOString().slice(0, 10),
  };
}

export function shiftPeriod(start: IsoDate, months: number): IsoDate {
  const [y, m] = start.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + months, 26)).toISOString().slice(0, 10);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function periodLabel(start: IsoDate): string {
  const { end } = periodOf(start);
  const fmt = (d: IsoDate) => { const [y, m, day] = d.split('-').map(Number); return { y, text: `${day} ${MONTHS[m - 1]}` }; };
  const a = fmt(start);
  const b = fmt(end);
  return `${a.text}${a.y !== b.y ? ` ${a.y}` : ''} – ${b.text} ${b.y}`;
}

/**
 * Periode paling awal kelompok kriteria baru boleh berlaku (keputusan §9 no.8): periode berjalan bila jabatan+cabang
 * itu belum pernah punya kelompok; selain itu periode berikutnya.
 */
export function earliestFromPeriod(currentPeriod: IsoDate, hasEarlierGroup: boolean): IsoDate {
  return hasEarlierGroup ? shiftPeriod(currentPeriod, 1) : currentPeriod;
}

export type GroupRow = { id: number; positionId: number; branchId: number | null; fromPeriod: IsoDate; stoppedFromPeriod: IsoDate | null };

/** Kelompok yang berlaku untuk jabatan + cabang di periode P; yang khusus cabang menang dari "semua cabang". */
export function groupFor<T extends GroupRow>(groups: readonly T[], positionId: number, branchId: number, period: IsoDate): T | null {
  const pick = (scope: number | null) => {
    const candidates = groups
      .filter((g) => g.positionId === positionId && g.branchId === scope && g.fromPeriod <= period)
      .sort((a, b) => (a.fromPeriod === b.fromPeriod ? b.id - a.id : a.fromPeriod < b.fromPeriod ? 1 : -1));
    const latest = candidates[0];
    if (!latest || (latest.stoppedFromPeriod && latest.stoppedFromPeriod <= period)) return null;
    return latest;
  };
  return pick(branchId) ?? pick(null);
}

export type PlacementDay = { date: IsoDate; positionId: number; branchId: number };

/** Tempat paling lama di periode (KIN-58): hari terbanyak menang; sama lama = yang terakhir dipegang. */
export function longestPlace(days: readonly PlacementDay[]): { positionId: number; branchId: number; days: number; others: { positionId: number; branchId: number; days: number }[] } | null {
  if (!days.length) return null;
  const byKey = new Map<string, { positionId: number; branchId: number; days: number; last: IsoDate }>();
  for (const d of days) {
    const key = `${d.positionId}|${d.branchId}`;
    const row = byKey.get(key) ?? { positionId: d.positionId, branchId: d.branchId, days: 0, last: d.date };
    row.days += 1;
    if (d.date > row.last) row.last = d.date;
    byKey.set(key, row);
  }
  const sorted = [...byKey.values()].sort((a, b) => b.days - a.days || (a.last < b.last ? 1 : -1));
  const [win, ...rest] = sorted;
  return { positionId: win.positionId, branchId: win.branchId, days: win.days, others: rest.map(({ positionId, branchId, days: n }) => ({ positionId, branchId, days: n })) };
}

/** Periode tidak penuh: hari aktif tidak menutup seluruh periode sampai `until` (masuk/berhenti di tengah). */
export function isPartialPeriod(activeDays: readonly IsoDate[], periodStart: IsoDate, until: IsoDate): boolean {
  if (!activeDays.length) return true;
  const sorted = [...activeDays].sort();
  return sorted[0] > periodStart || sorted[sorted.length - 1] < until;
}
