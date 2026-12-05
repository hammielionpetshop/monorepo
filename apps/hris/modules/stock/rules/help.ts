// Aturan murni Tugas Hitung Bantuan gudang (spec Penjaga Produk §11, SO-5; keputusan owner G1–G7 2026-12-03).

export type HelpTaskStatus = 'OPEN' | 'DONE' | 'CANCELLED';
export const HELP_TASK_STATUS_LABELS: Record<HelpTaskStatus, string> = { OPEN: 'Berjalan', DONE: 'Selesai', CANCELLED: 'Dibatalkan' };

/**
 * Pemeriksaan tugas baru (G2): minimal `minItems` barang, semua barang milik penjaga, belum ada di tugas lain yang hidup,
 * dan belum dihitung. Helper bukan penjaga itu sendiri dan termasuk calon helper cabang (G1). Null = boleh.
 */
export function newTaskProblem(input: {
  productIds: readonly number[]; minItems: number; guardProducts: ReadonlySet<number>; taken: ReadonlySet<number>; counted: ReadonlySet<number>;
  helperId: number; guardId: number; helpers: ReadonlySet<number>;
}): string | null {
  const ids = [...new Set(input.productIds)];
  if (input.helperId === input.guardId) return 'Penjaga tidak bisa menugaskan dirinya sendiri.';
  if (!input.helpers.has(input.helperId)) return 'Helper harus karyawan aktif yang ditempatkan di cabang ini.';
  if (ids.length < input.minItems) return `Satu tugas paling sedikit ${input.minItems} barang (dipilih ${ids.length}).`;
  return itemsProblem(ids, input);
}

/** Pemeriksaan barang yang ditambahkan ke tugas berjalan (tanpa batas minimal). */
export function itemsProblem(productIds: readonly number[], input: { guardProducts: ReadonlySet<number>; taken: ReadonlySet<number>; counted: ReadonlySet<number> }): string | null {
  if (!productIds.length) return 'Pilih barang dulu.';
  if (productIds.some((id) => !input.guardProducts.has(id))) return 'Ada barang yang bukan jagaan Anda.';
  if (productIds.some((id) => input.taken.has(id))) return 'Ada barang yang sudah ada di tugas lain.';
  if (productIds.some((id) => input.counted.has(id))) return 'Ada barang yang sudah dihitung; barang itu tidak bisa ditugaskan lagi.';
  return null;
}

/** Kasir status barang SO Bulanan (`stock_opname_items.item_status`) → tugas selesai bila semua disetujui. */
export function taskDone(itemStatuses: readonly (string | null | undefined)[]): boolean {
  return itemStatuses.length > 0 && itemStatuses.every((s) => s === 'APPROVED');
}

/**
 * Pembagian bonus satu tugas (G5): sebanding jumlah barang yang dihitung tiap helper (hitungan terakhir), dibulatkan ke
 * bawah per orang; sisa pembulatan ke helper dengan barang terbanyak (seri → id terkecil). Total selalu = `amount`.
 */
export function splitHelpBonus(amount: number, countedBy: ReadonlyMap<number, number>): { employeeId: number; items: number; amount: number }[] {
  const rows = [...countedBy.entries()].filter(([, n]) => n > 0).map(([employeeId, items]) => ({ employeeId, items }))
    .sort((a, b) => b.items - a.items || a.employeeId - b.employeeId);
  const total = rows.reduce((s, r) => s + r.items, 0);
  if (!total || amount <= 0) return rows.map((r) => ({ ...r, amount: 0 }));
  const out = rows.map((r) => ({ ...r, amount: Math.floor((amount * r.items) / total) }));
  out[0].amount += amount - out.reduce((s, r) => s + r.amount, 0);
  return out;
}

/** Penghitung terakhir satu barang: penghitung ulang bila hitung ulang terkirim, kalau tidak penghitung pertama. */
export function lastCounter(count: { employeeId: number; status: string } | undefined, recount: { employeeId: number; status: string } | undefined): number | null {
  if (recount?.status === 'SENT') return recount.employeeId;
  if (count?.status === 'SENT') return count.employeeId;
  return null;
}
