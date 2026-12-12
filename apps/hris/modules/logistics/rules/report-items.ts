// Pilih barang laporan kejadian dari isi nota (Logistik Tahap 4, owner 2026-12-09). Aturan murni, tanpa DB.
import { RETURN_ITEMS_MAX, cleanReturnItems, type ReturnItem } from './returned-goods';
import type { ReportKind } from './store-payments';

export type NoteItemKind = 'SALE' | 'TRANSFER';
/** Satu baris isi nota kasir / PO Internal (`logistics.pos_note_items`). `ref` = kunci pilihan di formulir. */
export type NoteItemOption = {
  ref: string; kind: NoteItemKind; docId: number; itemId: number; productId: number; name: string; quantity: number; unit: string; noteNumber: string;
};
/** Isian formulir: `ref` = barang dipilih dari nota; tanpa `ref` = barang tidak ada di nota (diketik). */
export type ReportItemInput = { ref?: string | null; name?: string | null; quantity?: number | string | null; unit?: string | null };
export type ReportItem = ReturnItem & { noteKind: NoteItemKind | null; noteItemId: number | null; productId: number | null };

/** Jenis yang wajib menyebut barangnya. Harga beda dan Lainnya boleh tanpa barang. */
export const ITEMS_REQUIRED: ReportKind[] = ['WRONG_ITEM', 'WRONG_NOTE', 'SHORT', 'DAMAGED', 'RETURN'];
export const REPORT_ITEMS_MAX = 50;
/** Saran barang di luar nota dari daftar produk kasir: satu baris per satuan. Cari mulai huruf ke-`PRODUCT_SEARCH_MIN`. */
export type ProductSuggestion = { productId: number; name: string; unit: string };
export const PRODUCT_SEARCH_MIN = 2;

export const noteItemRef = (kind: NoteItemKind, itemId: number) => `${kind === 'SALE' ? 'S' : 'T'}${itemId}`;

/**
 * Rincian barang laporan: barang dari nota (jumlah bulat 1 s.d. jumlah di nota, baris sama digabung) ditambah barang yang
 * diketik (aturan rincian retur). Jenis di `ITEMS_REQUIRED` wajib paling sedikit satu barang.
 */
export function cleanReportItems(kind: ReportKind, input: ReportItemInput[] | null | undefined, options: NoteItemOption[]):
  { ok: true; items: ReportItem[] } | { ok: false; error: string } {
  const rows = input ?? [];
  const picked = new Map<string, number>();
  for (const row of rows.filter((r) => r.ref)) {
    const option = options.find((o) => o.ref === row.ref);
    if (!option) return { ok: false, error: 'Barang yang dipilih tidak ada di nota tujuan ini. Muat ulang halaman.' };
    const quantity = Number(String(row.quantity ?? '').trim());
    if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, error: `${option.name}: jumlah harus angka bulat.` };
    if (quantity > 0) picked.set(option.ref, (picked.get(option.ref) ?? 0) + quantity);
  }
  const items: ReportItem[] = [];
  for (const [ref, quantity] of picked) {
    const option = options.find((o) => o.ref === ref)!;
    if (quantity > option.quantity) return { ok: false, error: `${option.name}: paling banyak ${option.quantity} ${option.unit} (jumlah di nota).` };
    items.push({
      name: option.name.slice(0, 120), quantity: String(quantity), unit: option.unit.slice(0, 20),
      noteKind: option.kind, noteItemId: option.itemId, productId: option.productId,
    });
  }
  const typed = rows.filter((r) => !r.ref);
  const typedFilled = typed.filter((r) => (r.name ?? '').trim() || String(r.quantity ?? '').trim() || (r.unit ?? '').trim());
  if (typedFilled.length) {
    if (typedFilled.length > RETURN_ITEMS_MAX) return { ok: false, error: `Paling banyak ${RETURN_ITEMS_MAX} barang di luar nota.` };
    const clean = cleanReturnItems(typedFilled);
    if (!clean.ok) return { ok: false, error: `Barang di luar nota — ${clean.error}` };
    items.push(...clean.items.map((i) => ({ ...i, noteKind: null, noteItemId: null, productId: null })));
  }
  if (items.length > REPORT_ITEMS_MAX) return { ok: false, error: `Paling banyak ${REPORT_ITEMS_MAX} barang per laporan.` };
  if (!items.length && ITEMS_REQUIRED.includes(kind)) {
    return { ok: false, error: options.length ? 'Pilih barangnya: tekan + pada barang di nota.' : 'Isi barangnya: nama, jumlah, dan satuan.' };
  }
  return { ok: true, items };
}
