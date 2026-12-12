import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import type { Actor, ServiceResult } from '@/modules/access';
import { PRODUCT_SEARCH_MIN, noteItemRef, type NoteItemKind, type NoteItemOption, type ProductSuggestion } from '../rules/report-items';
import { FORBIDDEN, fail, type Executor } from './data';

export type NoteSource = { kind: NoteItemKind; docId: number; number: string };

/** Isi nota kasir / PO Internal (view baca-saja `logistics.pos_note_items`, Logistik Tahap 4), urut nota lalu baris kasir. */
export async function noteItemsOf(sources: NoteSource[], executor: Executor = db): Promise<NoteItemOption[]> {
  if (!sources.length) return [];
  const sale = [...new Set(sources.filter((s) => s.kind === 'SALE').map((s) => s.docId))];
  const transfer = [...new Set(sources.filter((s) => s.kind === 'TRANSFER').map((s) => s.docId))];
  const rows = await executor.execute<{ kind: NoteItemKind; doc_id: number; item_id: number; product_id: number; name: string; quantity: number; unit: string }>(sql`
    select kind, doc_id, item_id, product_id, name, quantity, unit from logistics.pos_note_items
    where (kind = 'SALE' and doc_id = any(${`{${sale.join(',')}}`}::int[]))
       or (kind = 'TRANSFER' and doc_id = any(${`{${transfer.join(',')}}`}::int[]))
    order by kind, doc_id, item_id`);
  const numberOf = new Map(sources.map((s) => [`${s.kind}:${s.docId}`, s.number]));
  const order = new Map(sources.map((s, i) => [`${s.kind}:${s.docId}`, i]));
  const at = (r: { kind: NoteItemKind; doc_id: number }) => order.get(`${r.kind}:${Number(r.doc_id)}`) ?? 0;
  return [...rows]
    .sort((a, b) => at(a) - at(b) || Number(a.item_id) - Number(b.item_id))
    .map((r) => ({
      ref: noteItemRef(r.kind, Number(r.item_id)), kind: r.kind, docId: Number(r.doc_id), itemId: Number(r.item_id), productId: Number(r.product_id),
      name: r.name, quantity: Number(r.quantity), unit: r.unit, noteNumber: numberOf.get(`${r.kind}:${Number(r.doc_id)}`) ?? '-',
    }));
}

/** Isi nota semua surat jalan yang pernah dibawa kunjungan trip itu. */
export async function visitNoteItems(visitId: number, executor: Executor = db): Promise<NoteItemOption[]> {
  const notes = await executor.execute<{ kind: NoteItemKind; doc_id: number; number: string }>(sql`
    select n.kind, n.doc_id, n.number from logistics.trip_visit_notes l join logistics.delivery_notes n on n.id = l.note_id
    where l.visit_id = ${visitId} order by l.id`);
  return noteItemsOf(notes.map((n) => ({ kind: n.kind, docId: Number(n.doc_id), number: n.number })), executor);
}

/**
 * Saran nama barang yang tidak ada di nota (laporan masalah, owner 2026-12-12): cari ≥ 2 huruf nama atau kode di daftar
 * produk kasir aktif, satu baris per satuan, supaya nama dan satuan yang dilaporkan sama dengan Master Produk.
 */
export async function suggestReportProducts(actor: Actor | null, query: string): Promise<ServiceResult<ProductSuggestion[]>> {
  if (!actor) return fail(403, FORBIDDEN);
  const q = query.trim().slice(0, 80);
  if (q.length < PRODUCT_SEARCH_MIN) return { ok: true, data: [] };
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const rows = await db.execute<{ product_id: number; name: string; uom_name: string }>(sql`
    select p.id as product_id, p.name, u.uom_name from hris.pos_products p join hris.pos_product_units u on u.product_id = p.id
    where p.id in (select id from hris.pos_products where active and (name ilike ${like} or sku ilike ${like}) order by name limit 12)
    order by p.name, u.is_base desc, u.uom_name`);
  return { ok: true, data: rows.map((r) => ({ productId: Number(r.product_id), name: r.name, unit: r.uom_name.slice(0, 20) })) };
}
