/**
 * Banyak foto di langkah trip (Perbaikan Logistik Tahap 3, owner 9 Des 2026): foto bongkar / kunjungan 1–10, belanja = foto
 * nota supplier + 1–5 foto barang, ambil barang di toko = satu foto per surat jalan. Aturan murni, dipakai layar dan server.
 */
export type PhotoLimit = { min: number; max: number; noun: string };

export const VISIT_PHOTOS: PhotoLimit = { min: 1, max: 10, noun: 'foto barang' };
export const SHOPPING_GOODS_PHOTOS: PhotoLimit = { min: 1, max: 5, noun: 'foto barang belanja' };

/** Jumlah foto di luar batas → pesan untuk driver; null = boleh. */
export function photoCountProblem(count: number, limit: PhotoLimit): string | null {
  if (count < limit.min) return `Ambil paling sedikit ${limit.min} ${limit.noun}.`;
  if (count > limit.max) return `Paling banyak ${limit.max} ${limit.noun}. Hapus yang tidak perlu.`;
  return null;
}

/**
 * Ambil barang di toko: setiap surat jalan dari cabang itu wajib punya satu foto. `expected` = surat jalan yang sedang dibawa
 * trip dari cabang itu (id + nomor), `given` = id surat jalan yang fotonya dikirim. Daftar berubah (kantor/kasir mengubah trip)
 * → driver diminta muat ulang, bukan foto ditempel ke nota yang salah.
 */
export function pickupPhotoProblem(expected: { id: number; number: string }[], given: number[]): { changed: boolean; error: string } | null {
  if (!expected.length) return { changed: true, error: 'Tidak ada surat jalan dari cabang ini lagi. Muat ulang halaman.' };
  const want = new Set(expected.map((e) => e.id));
  if (given.some((id) => !want.has(id)) || new Set(given).size !== given.length) {
    return { changed: true, error: 'Daftar nota di cabang ini sudah berubah. Muat ulang halaman, lalu foto lagi.' };
  }
  const missing = expected.filter((e) => !given.includes(e.id));
  if (missing.length) return { changed: false, error: `Foto nota ${missing.map((m) => m.number).join(', ')} belum diambil.` };
  return null;
}

/** Tulisan hitungan foto di layar driver. */
export function photoCounter(count: number, limit: PhotoLimit): string {
  if (count === 0) return `Belum ada foto. Ambil ${limit.min === limit.max ? limit.min : `${limit.min}–${limit.max}`} foto.`;
  if (count >= limit.max) return `${count} foto (sudah paling banyak).`;
  return `${count} foto diambil. Boleh tambah sampai ${limit.max} foto.`;
}
