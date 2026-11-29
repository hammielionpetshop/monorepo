// Panduan Karyawan (spec F3-5 §3, BER-L10/L26): aturan murni, tanpa DB.
// Isi halaman berbentuk blok (bukan HTML) supaya aman dari sisipan skrip.

export const GUIDE_TITLE_MAX = 120;
export const GUIDE_NOTE_MAX = 200;
export const GUIDE_TEXT_MAX = 4000;
export const GUIDE_BULLET_MAX = 30;
export const GUIDE_BLOCKS_MAX = 80;
export const GUIDE_CAPTION_MAX = 200;
/** Kompres di browser sebelum diunggah (spec F3-5 §3.2). */
export const GUIDE_IMAGE_LONGEST_SIDE = 1600;
export const GUIDE_IMAGE_QUALITY = 0.8;

/** Halaman tetap yang isinya dihitung kode; alamatnya sendiri. */
export const BUILTIN_PAGES = {
  deduction_rules: { title: 'Aturan Potongan dan Bonus', href: '/guides/deduction-rules' },
} as const;
export type BuiltinPage = keyof typeof BUILTIN_PAGES;
export function isBuiltinPage(value: string | null): value is BuiltinPage {
  return value != null && Object.hasOwn(BUILTIN_PAGES, value);
}

export type GuideBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'image'; fileId: string; caption: string };

export type GuidePageInput = { title: string; audiencePositionIds: number[]; blocks: GuideBlock[]; note: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function str(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() : null;
}

/**
 * Rapikan dan periksa daftar blok dari isian. Hasil `blocks` bila sah, atau `problem`.
 * `isGuideImage` = berkas itu diunggah lewat layar Ubah Panduan (bukan berkas modul lain).
 */
export function checkGuideBlocks(raw: unknown, isGuideImage: (fileId: string) => boolean)
  : { blocks: GuideBlock[]; problem: null } | { blocks: null; problem: string } {
  const bad = (problem: string) => ({ blocks: null, problem });
  if (!Array.isArray(raw)) return bad('Isi halaman tidak dikenali.');
  if (raw.length > GUIDE_BLOCKS_MAX) return bad(`Paling banyak ${GUIDE_BLOCKS_MAX} blok per halaman.`);
  const blocks: GuideBlock[] = [];
  for (const [index, item] of raw.entries()) {
    const n = index + 1;
    const block = (item ?? {}) as Record<string, unknown>;
    switch (block.type) {
      case 'heading':
      case 'paragraph': {
        const text = str(block.text);
        if (!text) continue; // blok teks kosong dibuang saja
        if (text.length > GUIDE_TEXT_MAX) return bad(`Blok ${n} terlalu panjang (paling banyak ${GUIDE_TEXT_MAX} huruf).`);
        blocks.push({ type: block.type, text });
        break;
      }
      case 'bullets': {
        if (!Array.isArray(block.items)) return bad(`Blok ${n}: daftar butir tidak dikenali.`);
        const items = block.items.map(str).filter((s): s is string => !!s);
        if (!items.length) continue;
        if (items.length > GUIDE_BULLET_MAX) return bad(`Blok ${n}: paling banyak ${GUIDE_BULLET_MAX} butir.`);
        if (items.some((s) => s.length > GUIDE_TEXT_MAX)) return bad(`Blok ${n}: ada butir yang terlalu panjang.`);
        blocks.push({ type: 'bullets', items });
        break;
      }
      case 'image': {
        const fileId = str(block.fileId) ?? '';
        if (!UUID.test(fileId) || !isGuideImage(fileId.toLowerCase())) return bad(`Blok ${n}: gambar tidak dikenali. Unggah ulang gambarnya.`);
        const caption = str(block.caption) ?? '';
        if (caption.length > GUIDE_CAPTION_MAX) return bad(`Blok ${n}: keterangan gambar paling panjang ${GUIDE_CAPTION_MAX} huruf.`);
        blocks.push({ type: 'image', fileId: fileId.toLowerCase(), caption });
        break;
      }
      default:
        return bad(`Blok ${n}: jenis blok tidak dikenal.`);
    }
  }
  if (!blocks.length) return bad('Isi halaman masih kosong.');
  return { blocks, problem: null };
}

/** Masalah judul/catatan, atau null bila sah. */
export function guidePageProblem(input: { title: string; note: string | null }): string | null {
  if (!input.title) return 'Tulis judul halaman.';
  if (input.title.length > GUIDE_TITLE_MAX) return `Judul paling panjang ${GUIDE_TITLE_MAX} huruf.`;
  if (input.note && input.note.length > GUIDE_NOTE_MAX) return `Catatan ubah paling panjang ${GUIDE_NOTE_MAX} huruf.`;
  return null;
}

/** Id berkas gambar yang dipakai daftar blok. */
export function guideImageIds(blocks: readonly GuideBlock[]): string[] {
  return blocks.flatMap((block) => (block.type === 'image' ? [block.fileId] : []));
}

/** Teks halaman untuk kotak cari (judul dan isi). */
export function guideSearchText(title: string, blocks: readonly GuideBlock[]): string {
  const parts = [title];
  for (const block of blocks) {
    if (block.type === 'bullets') parts.push(...block.items);
    else if (block.type === 'image') parts.push(block.caption);
    else parts.push(block.text);
  }
  return parts.join(' ').toLowerCase();
}

export function matchesGuidePageSearch(searchText: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || searchText.includes(q);
}

export type ListedGuidePage = { id: number; hidden: boolean; audiencePositionIds: readonly number[] };

/**
 * Susunan daftar (spec F3-5 §3.2, keputusan owner no.2): semua orang melihat semua halaman yang tampil;
 * halaman untuk semua atau untuk jabatan saya di atas, sisanya di "Halaman lain". Halaman tersembunyi
 * hanya untuk pengubah panduan. Urutan asal dipertahankan.
 */
export function arrangeGuideList<T extends ListedGuidePage>(pages: readonly T[], positionId: number | null, canManage: boolean)
  : { mine: T[]; others: T[] } {
  const mine: T[] = [];
  const others: T[] = [];
  for (const page of pages) {
    if (page.hidden && !canManage) continue;
    const forMe = page.audiencePositionIds.length === 0 || (positionId != null && page.audiencePositionIds.includes(positionId));
    (forMe ? mine : others).push(page);
  }
  return { mine, others };
}
