import type { IsoDate } from './trip';

// Siapkan Kiriman (dulu Laporan Muat Toko; spec LT1 §15.1, LT3a; owner 11 Des 2026): aturan murni tanpa database.

export type LoadReportStatus = 'DRAFT' | 'DONE' | 'CANCELLED';
export type LoadPhotoKind = 'NOTE' | 'GOODS';

export const LOAD_STATUS_LABELS: Record<LoadReportStatus, string> = { DRAFT: 'Sedang disiapkan', DONE: 'Sudah siap', CANCELLED: 'Batal' };
export const LOAD_STATUS_TONES: Record<LoadReportStatus, 'info' | 'ok' | 'danger'> = { DRAFT: 'info', DONE: 'ok', CANCELLED: 'danger' };
export const LOAD_PHOTO_LABELS: Record<LoadPhotoKind, string> = { NOTE: 'Foto nota', GOODS: 'Foto barang' };

export const LOAD_MAX_NOTES = 10;
export const LOAD_MAX_PHOTOS: Record<LoadPhotoKind, number> = { NOTE: 5, GOODS: 20 };

/** Cara kirim nota kasir yang masuk daftar Siapkan Kiriman untuk semua karyawan cabang (owner 11 Des 2026). */
export const PREP_DELIVERY_METHOD = 'TRUCK';
/** Nota "Diantar kurir cabang" (Tahap 3, owner 11 Des 2026): ikut daftar, tetapi hanya untuk pengantar yang dipilih kasir. */
export const COURIER_DELIVERY_METHOD = 'BRANCH_COURIER';

/** Nota kasir batal / menunggu batal tidak bisa dipakai. */
const VOID_STATUSES = new Set(['VOIDED', 'PENDING_VOID']);

export type SaleForLoad = {
  trxNumber: string; customerId: number | null; status: string; trxOn: IsoDate; kasirBranchId: number; deliveryMethod: string | null;
  /** Karyawan HRIS pengantar nota kurir cabang (pasangan groomer kasir); null = belum dipasangkan / bukan nota kurir. */
  courierEmployeeId?: number | null;
};

/**
 * Alasan nota tidak bisa disiapkan di cabang ini, atau null bila boleh: nota kasir cabang itu, berpelanggan, tidak batal,
 * cara kirim Truk atau Diantar kurir cabang, dan bertanggal sejak tanggal mulai Siapkan Kiriman (`from`; null = belum diatur).
 * `courier` = karyawan yang harus menjadi pengantar nota kurir cabang (pelaku, atau pengantar kiriman yang sudah ada);
 * null = tidak diperiksa (Tutup tanpa foto oleh Kepala Toko/Kepala Gudang/Pemilik).
 */
export function noteProblem(sale: SaleForLoad, kasirBranchId: number, from: IsoDate | null, courier: number | null = null): string | null {
  if (sale.kasirBranchId !== kasirBranchId) return `Nota ${sale.trxNumber} bukan nota kasir cabang ini.`;
  if (sale.customerId == null) return `Nota ${sale.trxNumber} tanpa pelanggan; Siapkan Kiriman butuh nota berpelanggan.`;
  if (VOID_STATUSES.has(sale.status)) return `Nota ${sale.trxNumber} sudah dibatalkan di kasir.`;
  if (sale.deliveryMethod === COURIER_DELIVERY_METHOD) {
    if (courier != null && sale.courierEmployeeId !== courier) {
      return `Nota ${sale.trxNumber} diantar kurir cabang; hanya pengantar yang dipilih kasir yang bisa menyiapkannya.`;
    }
  } else if (sale.deliveryMethod !== PREP_DELIVERY_METHOD) return `Nota ${sale.trxNumber} bukan nota kirim Truk atau Diantar kurir cabang.`;
  if (!from) return 'Tanggal mulai Siapkan Kiriman belum diatur di Pengaturan.';
  if (sale.trxOn < from) return `Nota ${sale.trxNumber} sebelum tanggal mulai Siapkan Kiriman (${from}).`;
  return null;
}

/** Semua nota satu laporan harus dari pelanggan (toko) yang sama, 1 s.d. batas. */
export function notesProblem(customerIds: (number | null)[], existing = 0): string | null {
  if (!customerIds.length) return 'Pilih nota kasirnya dulu.';
  if (existing + customerIds.length > LOAD_MAX_NOTES) return `Satu kiriman paling banyak ${LOAD_MAX_NOTES} nota.`;
  if (new Set(customerIds).size > 1) return 'Semua nota di satu kiriman harus dari toko yang sama.';
  return null;
}

export type PhotoCounts = Record<LoadPhotoKind, number>;

/** Boleh menambah foto jenis ini? Foto barang sesudah ada foto nota; batas jumlah termasuk susulan (§15.1 butir 3, 4). */
export function photoProblem(status: LoadReportStatus, kind: LoadPhotoKind, counts: PhotoCounts): string | null {
  if (status === 'CANCELLED') return 'Siapkan kiriman ini sudah dibatalkan.';
  if (kind === 'GOODS' && counts.NOTE < 1) return 'Foto nota dulu, baru foto barang.';
  if (counts[kind] >= LOAD_MAX_PHOTOS[kind]) return `${LOAD_PHOTO_LABELS[kind]} paling banyak ${LOAD_MAX_PHOTOS[kind]}.`;
  return null;
}

/** Syarat Sudah siap (§15.1 butir 4; owner 11 Des 2026: foto nota tetap wajib). */
export function finishProblem(status: LoadReportStatus, counts: PhotoCounts, notes: number): string | null {
  if (status !== 'DRAFT') return 'Kiriman ini sudah tidak sedang disiapkan.';
  if (notes < 1) return 'Pilih nota kasirnya dulu.';
  if (counts.NOTE < 1) return 'Ambil foto nota dulu.';
  if (counts.GOODS < 1) return 'Ambil foto barang dulu.';
  return null;
}

/**
 * Status nota di Surat Jalan dan rincian trip (owner 11 Des 2026, 3 tingkat): Belum disiapkan / Sedang disiapkan oleh siapa /
 * Sudah siap. Nota cabang yang tidak menyalakan Siapkan Kiriman atau sebelum tanggal mulai tidak diberi status.
 */
export type PrepState =
  | { state: 'WAITING' }
  | { state: 'PREPARING'; reportId: number; holder: string; helpFrom: string | null; photos: number }
  | { state: 'READY'; reportId: number; photos: number; noPhoto: boolean };

export function prepStateLabel(s: PrepState): string {
  if (s.state === 'WAITING') return 'Belum disiapkan';
  if (s.state === 'PREPARING') return `Sedang disiapkan · ${s.holder}${s.helpFrom ? ` (bantuan dari ${s.helpFrom})` : ''}`;
  return s.noPhoto ? 'Sudah siap · tanpa foto' : `Sudah siap · ${s.photos} foto`;
}

/**
 * Ringkasan status barang di satu tempat ambil (Trip Saya driver, Tahap 3): "2 dari 3 nota sudah siap". Null bila tidak
 * ada nota yang memakai Siapkan Kiriman. Hanya keterangan untuk driver; langkah Ambil barang tidak ditahan.
 */
export function prepSummary(states: (PrepState | null)[]): { text: string; tone: 'ok' | 'info' | 'warn' } | null {
  const known = states.filter((s): s is PrepState => s != null);
  if (!known.length) return null;
  const ready = known.filter((s) => s.state === 'READY').length;
  if (ready === known.length) return { text: known.length === 1 ? 'Barang sudah siap' : `Semua ${known.length} nota sudah siap`, tone: 'ok' };
  const preparing = known.filter((s) => s.state === 'PREPARING').length;
  return {
    text: `${ready} dari ${known.length} nota sudah siap${preparing ? ` · ${preparing} sedang disiapkan` : ''}`,
    tone: preparing ? 'info' : 'warn',
  };
}

/** Tab halaman Siapkan Kiriman. */
export type PrepTab = 'WAITING' | 'DRAFT' | 'DONE' | 'CANCELLED';
export const PREP_TAB_LABELS: Record<PrepTab, string> = { WAITING: 'Belum disiapkan', DRAFT: 'Sedang disiapkan', DONE: 'Sudah siap', CANCELLED: 'Batal' };

export type HelpWindow = { startedOn: IsoDate; ended: boolean };

/** Perbantuan masih berlaku pada `today` bila dimulai hari itu, belum diakhiri, dan orangnya masih absen Masuk (belum Pulang). */
export function helpActive(help: HelpWindow | null, today: IsoDate, onDuty: boolean): boolean {
  return !!help && !help.ended && help.startedOn === today && onDuty;
}
