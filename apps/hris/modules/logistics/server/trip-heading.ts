import { and, eq, isNull, sql } from 'drizzle-orm';
import { tripHeadings, trips } from '@petshop/logistics';
import { db } from '@/lib/db';
import type { Actor, ServiceResult } from '@/modules/access';
import { wibClock } from '../rules/trip';
import { HEADING_KINDS, endKindFor, headingLabel, headingProblem, type HeadingKind, type HeadingRef } from '../rules/trip-heading';
import { FORBIDDEN, fail, type Executor } from './data';

// Tujuan berikutnya (Logistik Tahap B, owner 10 Des 2026): awak menekan "Menuju ke sini" sebelum mencatat hasil di sebuah
// tujuan; kantor melihat trip sedang menuju ke mana. Tujuan yang hasilnya sudah dicatat dibaca dari status tujuannya sendiri,
// jadi pintu hasil (kunjungan, ambil barang, jemput retur, belanja) tidak perlu menulis tabel ini.

/** Tujuan baris riwayat masih terbuka (belum dicatat hasilnya, belum dilepas). */
const targetOpen = sql`case h.kind
  when 'VISIT' then exists (select 1 from logistics.trip_visits x where x.id = h.target_id and x.trip_id = h.trip_id and x.status = 'OPEN')
  when 'PICKUP' then exists (select 1 from logistics.trip_pickups x where x.id = h.target_id and x.trip_id = h.trip_id and x.status = 'OPEN')
  when 'RETURN' then exists (select 1 from logistics.return_pickups x where x.id = h.target_id and x.trip_id = h.trip_id and x.status = 'ON_TRIP')
  when 'SHOPPING' then exists (select 1 from logistics.trip_shopping x where x.id = h.target_id and x.trip_id = h.trip_id and x.status = 'OPEN')
  else false end`;

type OpenRow = { id: number; trip_id: number; kind: HeadingKind; target_id: number; target_name: string; started_at: string; open: boolean };

async function openRows(executor: Executor, tripIds: number[]): Promise<OpenRow[]> {
  if (!tripIds.length) return [];
  const rows = await executor.execute<OpenRow>(sql`
    select h.id, h.trip_id, h.kind, h.target_id, h.target_name, h.started_at, ${targetOpen} as open
    from logistics.trip_headings h where h.ended_at is null and h.trip_id in (${sql.join(tripIds.map((id) => sql`${id}`), sql`, `)})`);
  return rows.map((r) => ({ ...r, id: Number(r.id), trip_id: Number(r.trip_id), target_id: Number(r.target_id) }));
}

/** Tujuan yang sedang dituju trip ini (baris terbuka yang tujuannya belum selesai), atau null. */
export async function activeHeading(executor: Executor, tripId: number): Promise<HeadingRef | null> {
  const [row] = await openRows(executor, [tripId]);
  return row?.open ? { kind: row.kind, targetId: row.target_id } : null;
}

/** Syarat wajib sebelum hasil dicatat (keputusan owner 10 Des 2026): tujuan ini harus sedang dituju. Pesan salah atau null. */
export async function headingNeeded(executor: Executor, tripId: number, target: HeadingRef): Promise<string | null> {
  return headingProblem(await activeHeading(executor, tripId), target);
}

/** Nama tujuan bila masih terbuka di trip ini; null = tidak ada / sudah selesai. */
async function openTargetName(executor: Executor, tripId: number, kind: HeadingKind, targetId: number): Promise<string | null> {
  const query = {
    VISIT: sql`select destination_name as name from logistics.trip_visits where id = ${targetId} and trip_id = ${tripId} and status = 'OPEN'`,
    PICKUP: sql`select origin_name as name from logistics.trip_pickups where id = ${targetId} and trip_id = ${tripId} and status = 'OPEN'`,
    RETURN: sql`select coalesce(c.name, 'Pelanggan #' || p.customer_id) as name from logistics.return_pickups p
      left join logistics.pos_customers c on c.id = p.customer_id where p.id = ${targetId} and p.trip_id = ${tripId} and p.status = 'ON_TRIP'`,
    SHOPPING: sql`select r.name from logistics.trip_shopping s join logistics.routes r on r.id = s.route_id
      where s.id = ${targetId} and s.trip_id = ${tripId} and s.status = 'OPEN'`,
  }[kind];
  const [row] = await executor.execute<{ name: string }>(query);
  return row?.name ?? null;
}

/**
 * "Menuju ke sini": awak trip Berjalan (belum Menuju Garasi). Tujuan lama ditutup: SWITCHED bila belum selesai (pindah
 * tujuan boleh, tercatat jamnya), NEXT bila sudah selesai. Menekan tujuan yang sama lagi tidak mengubah apa pun.
 */
export async function headTo(actor: Actor | null, tripId: number, kind: string, targetId: number): Promise<ServiceResult<{ label: string }>> {
  if (!actor) return fail(403, FORBIDDEN);
  if (!HEADING_KINDS.includes(kind as HeadingKind)) return fail(400, 'Jenis tujuan tidak dikenal.');
  const crew = await db.execute<{ id: number }>(sql`
    select id from logistics.trip_crew where trip_id = ${tripId} and employee_id = ${actor.personId} and removed_at is null`);
  if (!crew.length) return fail(403, 'Hanya awak trip ini yang bisa memilih tujuan.');
  const target = kind as HeadingKind;
  return db.transaction(async (tx) => {
    const [trip] = await tx.select({ status: trips.status, heading: trips.headingHomeAt }).from(trips).where(eq(trips.id, tripId)).for('update').limit(1);
    if (!trip) return fail(404, 'Trip tidak ditemukan.');
    if (trip.status !== 'RUNNING') return fail(409, trip.status === 'DONE' ? 'Trip ini sudah selesai.' : 'Trip ini belum berangkat.');
    if (trip.heading) return fail(409, 'Trip sudah Menuju Garasi.');
    const name = await openTargetName(tx, tripId, target, targetId);
    if (!name) return fail(409, 'Tujuan ini sudah selesai atau dilepas kantor. Muat ulang halaman.');
    const label = headingLabel(target, name);
    const [current] = await openRows(tx, [tripId]);
    if (current && current.kind === target && current.target_id === targetId) return { ok: true as const, data: { label } };
    const now = new Date();
    if (current) {
      await tx.update(tripHeadings).set({ endedAt: now, endKind: endKindFor(current.open) })
        .where(and(eq(tripHeadings.id, current.id), isNull(tripHeadings.endedAt)));
    }
    await tx.insert(tripHeadings).values({ tripId, kind: target, targetId, targetName: name, startedAt: now, startedByEmployeeId: actor.personId });
    return { ok: true as const, data: { label } };
  });
}

export type HeadingNow = { kind: HeadingKind; targetId: number; label: string; since: string };
export type HeadingHistoryItem = { label: string; at: string; switchedAt: string | null };
export type TripHeadingView = { active: HeadingNow | null; history: HeadingHistoryItem[] };

/** Tujuan yang sedang dituju per trip (kartu trip, Dashboard). */
export async function headingsFor(tripIds: number[], executor: Executor = db): Promise<Map<number, HeadingNow>> {
  const rows = await openRows(executor, tripIds);
  return new Map(rows.filter((r) => r.open).map((r) => [r.trip_id, {
    kind: r.kind, targetId: r.target_id, label: headingLabel(r.kind, r.target_name), since: wibClock(new Date(r.started_at)),
  }]));
}

/** Tujuan sekarang + riwayat tujuan satu trip (rincian trip kantor dan Trip Saya). */
export async function tripHeadingView(tripId: number, executor: Executor = db): Promise<TripHeadingView> {
  const [rows, active] = await Promise.all([
    executor.select().from(tripHeadings).where(eq(tripHeadings.tripId, tripId)).orderBy(tripHeadings.id),
    headingsFor([tripId], executor),
  ]);
  return {
    active: active.get(tripId) ?? null,
    history: rows.map((r) => ({
      label: headingLabel(r.kind as HeadingKind, r.targetName), at: wibClock(r.startedAt),
      switchedAt: r.endKind === 'SWITCHED' && r.endedAt ? wibClock(r.endedAt) : null,
    })),
  };
}
