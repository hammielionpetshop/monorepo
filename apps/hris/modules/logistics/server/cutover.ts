import { and, desc, eq, sql } from 'drizzle-orm';
import { deliveryNoteEvents, deliveryNotes } from '@petshop/logistics';
import { db } from '@/lib/db';
import { can, type Actor, type ServiceResult } from '@/modules/access';
import { parseNoteKey, type NoteKey } from '../rules/trip-notes';
import { reasonProblem } from '../rules/trip';
import { FORBIDDEN, fail } from './data';
import { goLiveConfig } from './go-live';
import { liveNotesFor } from './trip-notes';

// Masa peralihan Surat Jalan (spec LT1 §12.4, owner 2026-12-09): admin mencentang nota/PO lama sekaligus.
// HRIS hanya menulis status surat jalan di schema logistics; nota kasir tidak diubah.

const MAX_KEYS = 300;

/** Dilempar di dalam transaksi supaya semua centangan dibatalkan bersama. */
class CutoverConflict extends Error {}

export type CutoverDecision = 'OUTSIDE' | 'WAITING';

/**
 * "Sudah dikirim di luar sistem" (alasan wajib) → Terkirim, atau "Belum dikirim" → Menunggu dikirim. Hanya nota/PO
 * sebelum tanggal mulai pakai yang masih menunggu dan belum dicek; satu saja berubah = semua ditolak.
 */
export async function checkCutoverNotes(actor: Actor | null, keys: string[], decision: CutoverDecision, reason: string): Promise<ServiceResult<{ count: number }>> {
  if (!actor || !can(actor, 'logistics.delivery_note.decide')) return fail(403, FORBIDDEN);
  const unique = [...new Set(keys)];
  if (!unique.length) return fail(400, 'Centang paling sedikit satu nota.');
  if (unique.length > MAX_KEYS) return fail(400, `Paling banyak ${MAX_KEYS} nota sekali simpan.`);
  if (unique.some((k) => !parseNoteKey(k))) return fail(400, 'Data tidak valid.');
  const text = reason.trim();
  if (decision === 'OUTSIDE') {
    const reasonError = reasonProblem(text);
    if (reasonError) return fail(400, reasonError);
  } else if (text.length > 500) return fail(400, 'Catatan paling panjang 500 huruf.');
  const { goLiveOn } = await goLiveConfig();
  if (!goLiveOn) return fail(409, 'Tanggal mulai pakai Logistik belum diisi.');

  try {
    return await db.transaction(async (tx) => {
      const live = await liveNotesFor(unique as NoteKey[], tx);
      const now = new Date();
      for (const key of unique) {
        const note = live.get(key as NoteKey);
        if (!note || !note.waiting) throw new CutoverConflict(`${note?.number ?? key} sudah berubah di kasir. Muat ulang halaman.`);
        if (note.on >= goLiveOn) throw new CutoverConflict(`${note.number} dibuat sesudah tanggal mulai pakai.`);
        const [row] = await tx.insert(deliveryNotes).values({
          kind: note.kind, docId: note.docId, number: note.number, originBranchId: note.originBranchId, customerId: note.customerId,
          destinationBranchId: note.destinationBranchId, status: decision === 'OUTSIDE' ? 'DELIVERED' : 'WAITING', cutoverCheckedAt: now,
        }).onConflictDoUpdate({
          target: [deliveryNotes.kind, deliveryNotes.docId],
          set: { status: decision === 'OUTSIDE' ? 'DELIVERED' : 'WAITING', cutoverCheckedAt: now, updatedAt: now },
          setWhere: sql`${deliveryNotes.status} = 'WAITING' and ${deliveryNotes.cutoverCheckedAt} is null`,
        }).returning({ id: deliveryNotes.id });
        if (!row) throw new CutoverConflict(`${note.number} sudah dicek atau sedang di trip. Muat ulang halaman.`);
        await tx.insert(deliveryNoteEvents).values({
          noteId: row.id, kind: decision === 'OUTSIDE' ? 'OUTSIDE_DELIVERED' : 'CUTOVER_WAITING', reason: text || null, byAccountId: actor.accountId, at: now,
        });
      }
      return { ok: true as const, data: { count: unique.length } };
    });
  } catch (error) {
    if (error instanceof CutoverConflict) return fail(409, error.message);
    throw error;
  }
}

/** Kembalikan tanda masa peralihan yang salah pilih: nota kembali ke Perlu dicek / Selesai sebelum Logistik. */
export async function undoCutover(actor: Actor | null, noteId: number): Promise<ServiceResult> {
  if (!actor || !can(actor, 'logistics.delivery_note.decide')) return fail(403, FORBIDDEN);
  return db.transaction(async (tx) => {
    const [last] = await tx.select({ kind: deliveryNoteEvents.kind }).from(deliveryNoteEvents)
      .where(eq(deliveryNoteEvents.noteId, noteId)).orderBy(desc(deliveryNoteEvents.id)).limit(1);
    const from = last?.kind === 'OUTSIDE_DELIVERED' ? 'DELIVERED' : last?.kind === 'CUTOVER_WAITING' ? 'WAITING' : null;
    if (!from) return fail(409, 'Surat jalan ini sudah berubah. Muat ulang halaman.');
    const now = new Date();
    const [row] = await tx.update(deliveryNotes).set({ status: 'WAITING', cutoverCheckedAt: null, updatedAt: now })
      .where(and(eq(deliveryNotes.id, noteId), eq(deliveryNotes.status, from))).returning({ id: deliveryNotes.id });
    if (!row) return fail(409, 'Surat jalan ini sudah berubah. Muat ulang halaman.');
    await tx.insert(deliveryNoteEvents).values({ noteId, kind: 'CUTOVER_UNDONE', byAccountId: actor.accountId, at: now });
    return { ok: true as const, data: undefined };
  });
}

