import Big from 'big.js';

// Aturan murni Penjualan Promo (spec F4-5). Tanpa DB, tanpa React.

export type IsoDate = string;

export function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Periode gaji 26–25 yang memuat tanggal itu. */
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

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** "14 November" (tanpa tahun, untuk kalimat). */
export function dayMonth(date: IsoDate): string {
  const [, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** "26 Okt – 25 Nov 2026". */
export function periodLabel(start: IsoDate): string {
  const { end } = periodOf(start);
  const [, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  return `${sd} ${SHORT[sm - 1]} – ${ed} ${SHORT[em - 1]} ${ey}`;
}

/** Hari kerja Senin–Sabtu yang sudah lewat sejak `from` sampai `today` (tanpa menghitung hari `from`). */
export function workdaysSince(from: IsoDate, today: IsoDate): number {
  let n = 0;
  for (let d = addDays(from, 1); d <= today; d = addDays(d, 1)) {
    if (new Date(`${d}T00:00:00Z`).getUTCDay() !== 0) n += 1;
  }
  return n;
}

// ---- Versi berlaku per periode (KIN-19) ----

export type Versioned = { id: number; fromPeriod: IsoDate };

/** Versi yang berlaku pada periode itu: `fromPeriod` terbesar ≤ periode, sama = id terbesar. */
export function versionFor<T extends Versioned>(versions: readonly T[], period: IsoDate): T | null {
  let best: T | null = null;
  for (const v of versions) {
    if (v.fromPeriod > period) continue;
    if (!best || v.fromPeriod > best.fromPeriod || (v.fromPeriod === best.fromPeriod && v.id > best.id)) best = v;
  }
  return best;
}

/** Produk baru paling cepat periode berjalan; perubahan dan nonaktif mulai periode berikutnya (spec F4-5 §9 no.10). */
export function earliestPeriod(current: IsoDate, existing: boolean): IsoDate {
  return existing ? shiftPeriod(current, 1) : current;
}

export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const TARGET_MAX = 1_000_000;
export const RATE_MAX = 10_000_000;
export const QTY_MAX = 100_000;

export type ProductVersion = Versioned & { active: boolean; positionIds: number[]; targets: { branchId: number; targetPcs: number }[] };
export type RateVersion = Versioned & { rateMet: number; rateUnmet: number };

export type VersionInput = { active: boolean; positionIds: number[]; targets: { branchId: number; targetPcs: number }[]; reason: string };

export function versionProblem(input: VersionInput): string | null {
  const reason = input.reason.trim();
  if (reason.length < REASON_MIN) return `Alasan paling sedikit ${REASON_MIN} huruf.`;
  if (reason.length > REASON_MAX) return `Alasan paling banyak ${REASON_MAX} huruf.`;
  if (!input.active) return null;
  if (!input.targets.length) return 'Pilih paling sedikit satu cabang dengan targetnya.';
  if (new Set(input.targets.map((t) => t.branchId)).size !== input.targets.length) return 'Satu cabang hanya boleh punya satu target.';
  if (input.targets.some((t) => !Number.isInteger(t.targetPcs) || t.targetPcs <= 0 || t.targetPcs > TARGET_MAX)) return 'Target tiap cabang harus bilangan bulat lebih dari 0.';
  if (new Set(input.positionIds).size !== input.positionIds.length) return 'Jabatan pelapor ganda.';
  return null;
}

export function rateProblem(input: { rateMet: number; rateUnmet: number; reason: string }): string | null {
  const reason = input.reason.trim();
  if (reason.length < REASON_MIN) return `Alasan paling sedikit ${REASON_MIN} huruf.`;
  if (reason.length > REASON_MAX) return `Alasan paling banyak ${REASON_MAX} huruf.`;
  if (!Number.isInteger(input.rateMet) || input.rateMet <= 0 || input.rateMet > RATE_MAX) return 'Tarif bila target tercapai harus rupiah bulat lebih dari 0.';
  if (!Number.isInteger(input.rateUnmet) || input.rateUnmet < 0) return 'Tarif bila target belum tercapai harus rupiah bulat, boleh 0.';
  if (input.rateUnmet > input.rateMet) return 'Tarif bila belum tercapai tidak boleh lebih besar dari tarif bila tercapai.';
  return null;
}

/** Tarif turun = merugikan karyawan (draf Papan bertanda merugikan). */
export function rateUnfavorable(prev: { rateMet: number; rateUnmet: number } | null, next: { rateMet: number; rateUnmet: number }): boolean {
  return !!prev && (next.rateMet < prev.rateMet || next.rateUnmet < prev.rateUnmet);
}

export type LoadedProduct = { id: number; posProductId: number; name: string; versions: ProductVersion[]; rates: RateVersion[] };

export type ProductState = 'WAITING_RATE' | 'ACTIVE' | 'INACTIVE' | 'NOT_STARTED';

export const PRODUCT_STATE_LABELS: Record<ProductState, string> = {
  WAITING_RATE: 'Menunggu tarif', ACTIVE: 'Berjalan', INACTIVE: 'Nonaktif', NOT_STARTED: 'Belum mulai',
};

export function productState(product: LoadedProduct, period: IsoDate): ProductState {
  const v = versionFor(product.versions, period);
  if (!v) return 'NOT_STARTED';
  if (!v.active) return 'INACTIVE';
  return versionFor(product.rates, period) ? 'ACTIVE' : 'WAITING_RATE';
}

/**
 * Produk yang bisa dilapori (KIN-66): bertarif, aktif pada periode tanggal nota, cabang pelapor punya target, dan
 * jabatannya termasuk jabatan pelapor (kosong = semua).
 */
export function reportable(product: LoadedProduct, place: { receiptOn: IsoDate; branchId: number; positionId: number }): { version: ProductVersion; rate: RateVersion; targetPcs: number } | null {
  const period = periodOf(place.receiptOn).start;
  const version = versionFor(product.versions, period);
  const rate = versionFor(product.rates, period);
  if (!version || !version.active || !rate) return null;
  const target = version.targets.find((t) => t.branchId === place.branchId);
  if (!target) return null;
  if (version.positionIds.length && !version.positionIds.includes(place.positionId)) return null;
  return { version, rate, targetPcs: target.targetPcs };
}

// ---- Batas lapor (KIN-21, 67) ----

export type WindowResult = { ok: true; late: boolean; normalUntil: IsoDate; lastDay: IsoDate } | { ok: false; error: string };

/**
 * Nota tanggal D: biasa s.d. 23.59 hari D + `reportDays`; sesudahnya Telat s.d. tanggal 25 periode berikutnya sesudah
 * periode tanggal nota; lewat itu ditolak. Tanggal nota tidak boleh sesudah hari ini.
 */
export function reportWindow(receiptOn: IsoDate, today: IsoDate, reportDays: number): WindowResult {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receiptOn)) return { ok: false, error: 'Pilih tanggal nota.' };
  if (receiptOn > today) return { ok: false, error: 'Tanggal nota tidak boleh sesudah hari ini.' };
  const normalUntil = addDays(receiptOn, reportDays);
  const lastDay = periodOf(shiftPeriod(periodOf(receiptOn).start, 1)).end;
  if (today > lastDay) {
    return { ok: false, error: `Nota ${dayMonth(receiptOn)} sudah terlalu lama (paling lambat ${dayMonth(lastDay)} ${lastDay.slice(0, 4)}).` };
  }
  return { ok: true, late: today > normalUntil, normalUntil, lastDay };
}

/** Bonus satu laporan: pcs × tarif, dipotong persen bila Telat, dibulatkan ke bawah ke rupiah. */
export function bonusFor(pcs: number, rate: number, late: boolean, cutPercent: number): number {
  const base = new Big(pcs).times(rate);
  const paid = late ? base.times(new Big(100).minus(cutPercent)).div(100) : base;
  return Number(paid.round(0, Big.roundDown));
}

// ---- Nota (KIN-68) ----

/** Nomor nota huruf besar tanpa spasi. */
export function normalizeReceiptNo(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export const RECEIPT_NO_MAX = 50;

export const FLAG_CODES = ['NOT_FOUND', 'OTHER_BRANCH', 'OTHER_DATE', 'PRODUCT_MISSING', 'QTY_OVER', 'VOIDED', 'NOT_AT_BRANCH'] as const;
export type FlagCode = (typeof FLAG_CODES)[number];

export const FLAG_LABELS: Record<FlagCode, string> = {
  NOT_FOUND: 'Nota tidak ditemukan',
  OTHER_BRANCH: 'Nota cabang lain',
  OTHER_DATE: 'Tanggal nota tidak sama',
  PRODUCT_MISSING: 'Produk tidak ada di nota',
  QTY_OVER: 'Jumlah melebihi nota',
  VOIDED: 'Nota dibatalkan',
  NOT_AT_BRANCH: 'Pelapor tidak bertugas di cabang itu hari itu',
};

/** Satu baris nota POS (view `hris.pos_receipt_lines`). */
export type ReceiptLine = { transactionId: number; kasirBranchId: number; saleOn: IsoDate; status: string; productId: number; qtyBase: number; returnedBase: number };

/** Pcs produk itu di nota sesudah retur (bisa beberapa baris). */
export function receiptPcs(lines: readonly ReceiptLine[], productId: number): number {
  return lines.filter((l) => l.productId === productId).reduce((s, l) => s + Math.max(0, l.qtyBase - l.returnedBase), 0);
}

/**
 * Tanda untuk pemeriksa (spec F4-5 §5): tidak menolak. `lines` = semua baris nota bernomor itu (kosong = tidak ada).
 * `kasirBranchId` = cabang POS cabang pelapor (kosong bila cabang HRIS belum ditautkan ke kasir).
 */
export function receiptFlags(input: {
  lines: readonly ReceiptLine[]; posProductId: number; kasirBranchId: number | null; receiptOn: IsoDate; qty: number; atBranch: boolean;
}): FlagCode[] {
  const flags: FlagCode[] = [];
  if (!input.lines.length) {
    flags.push('NOT_FOUND');
  } else {
    const head = input.lines[0];
    if (input.kasirBranchId == null || head.kasirBranchId !== input.kasirBranchId) flags.push('OTHER_BRANCH');
    if (head.saleOn !== input.receiptOn) flags.push('OTHER_DATE');
    if (head.status !== 'COMPLETED') flags.push('VOIDED');
    if (!input.lines.some((l) => l.productId === input.posProductId)) flags.push('PRODUCT_MISSING');
    else if (input.qty > receiptPcs(input.lines, input.posProductId)) flags.push('QTY_OVER');
  }
  if (!input.atBranch) flags.push('NOT_AT_BRANCH');
  return flags;
}

// ---- Lapor & periksa ----

export function claimProblem(qty: number): string | null {
  if (!Number.isInteger(qty) || qty <= 0) return 'Jumlah pcs harus bilangan bulat lebih dari 0.';
  if (qty > QTY_MAX) return 'Jumlah pcs terlalu besar.';
  return null;
}

export const DECISIONS = ['APPROVE', 'CORRECT', 'REJECT'] as const;
export type Decision = (typeof DECISIONS)[number];

export const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Menunggu diperiksa', APPROVED: 'Disetujui', REJECTED: 'Ditolak', CANCELLED: 'Dibatalkan',
};

/** Keputusan pemeriksa (KIN-69): tidak untuk laporannya sendiri; Koreksi jumlah beda dari klaim + alasan; Tolak beralasan. */
export function decisionProblem(input: { reviewerId: number; reporterId: number; decision: string; qty: number | null; claimed: number; reason: string | null }): string | null {
  if (input.reviewerId === input.reporterId) return 'Anda tidak bisa memeriksa laporan Anda sendiri.';
  if (!(DECISIONS as readonly string[]).includes(input.decision)) return 'Keputusan tidak dikenal.';
  const reason = input.reason?.trim() ?? '';
  if (reason.length > REASON_MAX) return `Alasan paling banyak ${REASON_MAX} huruf.`;
  if (input.decision === 'APPROVE') return null;
  if (reason.length < REASON_MIN) return `Tulis alasan paling sedikit ${REASON_MIN} huruf.`;
  if (input.decision === 'CORRECT') {
    if (input.qty == null || !Number.isInteger(input.qty) || input.qty <= 0) return 'Jumlah koreksi harus bilangan bulat lebih dari 0 (untuk 0, pilih Tolak).';
    if (input.qty === input.claimed) return 'Jumlah koreksi sama dengan klaim; pilih Setujui.';
  }
  return null;
}

/** Pcs yang disetujui menurut keputusan. */
export function approvedQty(decision: Decision, claimed: number, qty: number | null): number {
  return decision === 'APPROVE' ? claimed : decision === 'CORRECT' ? qty ?? 0 : 0;
}

// ---- Pastikan capaian (F4-5b, KIN-20, 70) ----

/** Tercapai = pcs disetujui cabang ≥ target; tarif yang dipakai untuk semua laporan cabang itu. */
export function achievementOf(targetPcs: number, approvedPcs: number, rate: { rateMet: number; rateUnmet: number }): { met: boolean; rateUsed: number } {
  const met = approvedPcs >= targetPcs;
  return { met, rateUsed: met ? rate.rateMet : rate.rateUnmet };
}

/** Pastikan ditahan selama cabang itu masih punya laporan Menunggu bernota di periode itu. */
export function confirmHold(pendingCount: number): string | null {
  return pendingCount > 0 ? `${pendingCount} laporan belum diperiksa` : null;
}

/** Persen capaian satu produk di satu cabang, dibatasi 100 (satu angka desimal). */
export function achievementPercent(approvedPcs: number, targetPcs: number): number {
  if (targetPcs <= 0) return 0;
  return Math.min(100, Math.round((approvedPcs / targetPcs) * 1000) / 10);
}
