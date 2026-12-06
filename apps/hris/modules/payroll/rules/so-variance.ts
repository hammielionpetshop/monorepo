import { splitLoss, type LossHolder } from './losses';

// Aturan murni SO-4 (spec Penjaga Produk §10, keputusan owner U1–U7 2026-12-03): selisih SO Bulanan yang disetujui
// kantor menjadi potongan slip. Bilangan bulat rupiah; pembulatan ,5 ke atas sekali per orang.

export type SoLossMode = 'PER_GUARD' | 'SHARED';

export const SO_MODE_LABELS: Record<SoLossMode, string> = { PER_GUARD: 'Per penjaga', SHARED: 'Dibagi rata' };

/**
 * Periode SO Dasar (keputusan owner 2026-12-07): angka yang disetujui menjadi stok yang disepakati, TANPA potongan
 * kehilangan dan tanpa denda terlambat, walau disetujui sesudah tanggal 25. Periode 26 Nov–25 Des 2026 adalah SO
 * pertama sesudah penjaga dibagi (4–6 Des), jadi minus lama sebelum ada penjaga ikut terbawa. Potongan mulai 26 Des 2026.
 */
export const SO_BASELINE_PERIODS: readonly string[] = ['2026-11-26'];

/** Periode SO (tanggal mulai, 26) yang berstatus SO Dasar. */
export const isSoBaseline = (periodStart: string) => SO_BASELINE_PERIODS.includes(periodStart);

/** Satu barang SO Bulanan yang sudah disetujui, dengan penjaganya pada saat disetujui (U1). */
export type SoRow = {
  itemId: number;
  productName: string;
  sku: string | null;
  uomName: string | null;
  /** Selisih akhir bertanda: plus = barang lebih, minus = barang kurang. */
  varianceQty: number;
  /** Nilai selisih harga modal, tanpa tanda. */
  costValue: number;
  decidedOn: string;
  /** Penjaga barang saat disetujui; null = belum ada penjaga (beban kantor). */
  guardId: number | null;
  guardName: string | null;
  /** Penjaga berstatus Training saat disetujui (U4): tidak ditanggung orang itu. */
  guardTraining: boolean;
  /** Penjaga berjabatan Pemilik/GM: tidak pernah dipotong (GAJ-09). */
  guardOwner: boolean;
};

/** Nilai bertanda satu barang: plus positif, minus negatif. */
export const signedValue = (row: Pick<SoRow, 'varianceQty' | 'costValue'>) =>
  row.varianceQty === 0 ? 0 : Math.sign(row.varianceQty) * Math.abs(row.costValue);

/** Total plus − total minus; hasil plus atau nol → Rp0 (plus hangus, tidak dibawa ke periode berikutnya). */
export function netSo(rows: readonly Pick<SoRow, 'varianceQty' | 'costValue'>[]): { plus: number; minus: number; net: number } {
  let plus = 0;
  let minus = 0;
  for (const row of rows) {
    const value = signedValue(row);
    if (value > 0) plus += value;
    else minus -= value;
  }
  return { plus, minus, net: Math.max(0, minus - plus) };
}

/** Bagian orang sesudah persen kantor: net × (100 − persen) ÷ 100, ,5 ke atas. */
export function afterOffice(net: number, officePercent: number): number {
  const pct = Math.min(100, Math.max(0, officePercent));
  return Number((BigInt(net) * BigInt(100 - pct) * BigInt(2) + BigInt(100)) / BigInt(200));
}

export type SoPersonShare = {
  employeeId: number;
  name: string;
  plus: number;
  minus: number;
  /** Selisih bersih yang menjadi dasar (Per penjaga: milik orang itu; Dibagi rata: milik cabang). */
  net: number;
  /** Yang dipotong dari slip orang ini. */
  amount: number;
  /** Barang yang dirinci di slip (U7). */
  rows: SoRow[];
};

export type SoSettlement = {
  mode: SoLossMode;
  officePercent: number;
  people: SoPersonShare[];
  /** Barang yang tidak ditanggung siapa pun: penjaga Training, tanpa penjaga, atau Pemilik/GM. */
  officeRows: SoRow[];
  office: {
    /** Minus barang yang tidak ditanggung orang (training, tanpa penjaga, Pemilik/GM). */
    unheldMinus: number;
    /** Selisih bersih yang menjadi bagian kantor karena persen kantor dan pembulatan. */
    share: number;
  };
};

const unheld = (row: SoRow) => row.guardId == null || row.guardTraining || row.guardOwner;

/**
 * Selisih satu cabang satu periode. Per penjaga: tiap penjaga netto barangnya sendiri lalu dikurangi persen kantor.
 * Dibagi rata: netto semua barang yang ditanggung, dibagi GAJ-77 (`splitLoss`) ke yang ikut menanggung.
 * Barang penjaga Training / tanpa penjaga / Pemilik-GM: minus ditanggung kantor, plus tidak mengurangi siapa pun.
 */
export function settleSo(input: {
  mode: SoLossMode; officePercent: number; rows: readonly SoRow[]; periodDays: number; holders: readonly LossHolder[];
}): SoSettlement {
  const officeRows = input.rows.filter(unheld);
  const held = input.rows.filter((r) => !unheld(r));
  const unheldMinus = netSo(officeRows).minus;
  const people: SoPersonShare[] = [];
  if (input.mode === 'PER_GUARD') {
    const byGuard = new Map<number, SoRow[]>();
    for (const row of held) byGuard.set(row.guardId!, [...(byGuard.get(row.guardId!) ?? []), row]);
    for (const [employeeId, rows] of byGuard) {
      const n = netSo(rows);
      people.push({ employeeId, name: rows[0].guardName ?? `#${employeeId}`, ...n, amount: afterOffice(n.net, input.officePercent), rows });
    }
  } else {
    const n = netSo(held);
    const split = splitLoss({ amount: n.net, officePercent: input.officePercent, periodDays: input.periodDays, holders: [...input.holders] });
    for (const share of split.shares) {
      people.push({ employeeId: share.employeeId, name: share.name, ...n, amount: share.amount, rows: held });
    }
  }
  people.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  const nets = input.mode === 'PER_GUARD' ? people.reduce((s, p) => s + p.net, 0) : netSo(held).net;
  const charged = people.reduce((s, p) => s + p.amount, 0);
  return { mode: input.mode, officePercent: input.officePercent, people, officeRows, office: { unheldMinus, share: nets - charged } };
}

/**
 * Denda terlambat (U5): barang jagaan orang itu pada akhir periode yang belum terkirim hitungannya sebelum akhir
 * periode, ditambah hitung ulang yang diminta tetapi belum dikirim. Mengembalikan id barang yang terlambat.
 */
export function lateProducts(input: {
  guarded: readonly number[]; countedInTime: ReadonlySet<number>; openRecounts: ReadonlySet<number>;
}): number[] {
  return input.guarded.filter((id) => !input.countedInTime.has(id) || input.openRecounts.has(id));
}
