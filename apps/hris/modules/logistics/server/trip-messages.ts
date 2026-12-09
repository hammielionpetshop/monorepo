import { and, asc, eq, inArray, isNull, notExists, sql } from 'drizzle-orm';
import { tripCrew, tripMessageReads, tripMessages, trips } from '@petshop/logistics';
import { db } from '@/lib/db';
import { can, type Actor, type ServiceResult } from '@/modules/access';
import { notify } from '@/modules/notifications';
import { MESSAGE_MAX, MESSAGE_MIN, UNREAD_WARN_MINUTES, cleanMessage, messageOpen, unreadTooLong, type MessageDirection } from '../rules/trip-messages';
import { wibClock } from '../rules/trip';
import { FORBIDDEN, accountsOf, fail, managerAccounts, peopleNames } from './data';

// Pesan trip dua arah (Perbaikan Logistik Tahap 5, owner 9 Des 2026). Pengirim kantor = pemegang `logistics.trip.manage`;
// awak trip (driver/kenek yang belum dicopot) membalas bebas. Pesan kantor wajib dibaca tiap awak: selama belum dibaca,
// langkah trip di Trip Saya ditolak (lihat unreadBlock) dan layar penuh pesan muncul.

const MANAGE = 'logistics.trip.manage';
const NOT_OPEN = 'Pesan hanya untuk trip Siap Kirim atau Berjalan.';
const BAD_BODY = `Tulis pesannya ${MESSAGE_MIN}–${MESSAGE_MAX} huruf.`;

export type UnreadMessage = { id: number; tripId: number; tripNumber: string; body: string; from: string; at: string };
export type ThreadMessage = {
  id: number; direction: MessageDirection; body: string; from: string; at: string;
  /** Pesan kantor: jam baca tiap awak (null = belum). */
  reads: { name: string; at: string | null }[];
  /** Pesan kantor yang belum dibaca semua awak dan sudah lewat batas menit. */
  late: boolean;
  /** Balasan awak: belum pernah dilihat kantor. */
  unseen: boolean;
};

/** Kirim pesan: kantor ke awak, atau awak ke kantor (ditentukan dari siapa pengirimnya). */
export async function sendTripMessage(actor: Actor | null, tripId: number, input: string): Promise<ServiceResult<{ id: number }>> {
  if (!actor) return fail(403, FORBIDDEN);
  const body = cleanMessage(input);
  if (!body) return fail(400, BAD_BODY);
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) return fail(404, 'Trip tidak ditemukan.');
  const crew = await db.select().from(tripCrew).where(and(eq(tripCrew.tripId, tripId), isNull(tripCrew.removedAt)));
  const isCrew = crew.some((c) => c.employeeId === actor.personId);
  if (!isCrew && !can(actor, MANAGE)) return fail(403, FORBIDDEN);
  if (!messageOpen(trip.status, trip.readyAt)) return fail(409, NOT_OPEN);
  const direction: MessageDirection = isCrew ? 'CREW' : 'OFFICE';
  const recipients = direction === 'OFFICE' ? await accountsOf(crew.map((c) => c.employeeId)) : await managerAccounts();
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(tripMessages).values({
      tripId, direction, body, senderAccountId: actor.accountId, senderEmployeeId: actor.personId, createdAt: new Date(),
    }).returning({ id: tripMessages.id });
    await notify(tx, recipients, direction === 'OFFICE'
      ? { kind: 'logistics.message', title: `Pesan kantor untuk trip ${trip.number}`, body: body.slice(0, 200), link: '/my-trips', entity: 'trip', entityId: tripId }
      : { kind: 'logistics.message_reply', title: `Balasan awak trip ${trip.number}`, body: body.slice(0, 200), link: `/logistics/trips/${tripId}`, entity: 'trip', entityId: tripId },
    actor.accountId);
    return { ok: true as const, data: { id: row.id } };
  });
}

/** "Sudah saya baca": hanya pesan kantor di trip yang dia awaki. */
export async function readTripMessages(actor: Actor | null, messageIds: number[]): Promise<ServiceResult<{ read: number }>> {
  if (!actor) return fail(403, FORBIDDEN);
  const ids = [...new Set(messageIds)].slice(0, 50);
  if (!ids.length) return fail(400, 'Tidak ada pesan yang dipilih.');
  const own = await db.select({ id: tripMessages.id }).from(tripMessages)
    .innerJoin(tripCrew, and(eq(tripCrew.tripId, tripMessages.tripId), eq(tripCrew.employeeId, actor.personId), isNull(tripCrew.removedAt)))
    .where(and(inArray(tripMessages.id, ids), eq(tripMessages.direction, 'OFFICE')));
  if (own.length !== ids.length) return fail(403, FORBIDDEN);
  const saved = await db.insert(tripMessageReads).values(ids.map((messageId) => ({ messageId, employeeId: actor.personId, readAt: new Date() })))
    .onConflictDoNothing().returning({ id: tripMessageReads.id });
  return { ok: true, data: { read: saved.length } };
}

/** Pesan kantor yang belum dibaca orang ini, di trip Siap Kirim/Berjalan yang dia awaki (tripId = satu trip saja). */
export async function myUnreadMessages(employeeId: number, tripId: number | null = null): Promise<UnreadMessage[]> {
  const rows = await db.select({
    id: tripMessages.id, tripId: tripMessages.tripId, tripNumber: trips.number, body: tripMessages.body, sender: tripMessages.senderEmployeeId,
    at: tripMessages.createdAt, status: trips.status, readyAt: trips.readyAt,
  }).from(tripMessages)
    .innerJoin(trips, eq(trips.id, tripMessages.tripId))
    .innerJoin(tripCrew, and(eq(tripCrew.tripId, tripMessages.tripId), eq(tripCrew.employeeId, employeeId), isNull(tripCrew.removedAt)))
    .where(and(
      eq(tripMessages.direction, 'OFFICE'), inArray(trips.status, ['DRAFT', 'RUNNING']),
      tripId ? eq(tripMessages.tripId, tripId) : undefined,
      notExists(db.select({ id: tripMessageReads.id }).from(tripMessageReads)
        .where(and(eq(tripMessageReads.messageId, tripMessages.id), eq(tripMessageReads.employeeId, employeeId)))),
    ))
    .orderBy(asc(tripMessages.id));
  const open = rows.filter((r) => messageOpen(r.status, r.readyAt));
  const names = open.length ? await peopleNames() : new Map<number, string>();
  return open.map((r) => ({ id: r.id, tripId: r.tripId, tripNumber: r.tripNumber, body: r.body, from: names.get(r.sender) ?? 'Kantor', at: wibClock(r.at) }));
}

/**
 * Penolakan langkah trip selama awak belum membaca pesan kantor (langkah terkunci sampai dibaca). Bukan awak = tidak dikunci
 * (kantor yang bertindak atas nama driver tetap jalan). Null = boleh lanjut.
 */
export async function unreadBlock(actor: Actor | null, tripId: number): Promise<{ ok: false; status: 409; error: string } | null> {
  if (!actor) return null;
  const unread = await myUnreadMessages(actor.personId, tripId);
  if (!unread.length) return null;
  return { ok: false, status: 409, error: `Ada ${unread.length} pesan kantor yang belum dibaca. Baca pesannya dulu, tekan Sudah saya baca, lalu ulangi langkah ini.` };
}

/** Percakapan satu trip untuk Rincian trip (kantor) dan Trip Saya (awak). Kantor yang membuka menandai balasan awak sudah dilihat. */
export async function tripThread(actor: Actor, tripId: number, markSeen: boolean): Promise<ThreadMessage[]> {
  const [rows, reads, crew, names] = await Promise.all([
    db.select().from(tripMessages).where(eq(tripMessages.tripId, tripId)).orderBy(asc(tripMessages.id)),
    db.select({ messageId: tripMessageReads.messageId, employeeId: tripMessageReads.employeeId, readAt: tripMessageReads.readAt })
      .from(tripMessageReads).innerJoin(tripMessages, eq(tripMessages.id, tripMessageReads.messageId)).where(eq(tripMessages.tripId, tripId)),
    db.select().from(tripCrew).where(and(eq(tripCrew.tripId, tripId), isNull(tripCrew.removedAt))),
    peopleNames(),
  ]);
  if (!rows.length) return [];
  const now = new Date();
  const unseen = new Set(rows.filter((r) => r.direction === 'CREW' && !r.officeSeenAt).map((r) => r.id));
  if (markSeen && unseen.size && can(actor, MANAGE)) {
    await db.update(tripMessages).set({ officeSeenAt: now, officeSeenByAccountId: actor.accountId })
      .where(and(inArray(tripMessages.id, [...unseen]), isNull(tripMessages.officeSeenAt)));
  }
  return rows.map((r) => {
    const readers = r.direction === 'OFFICE' ? crew.map((c) => {
      const read = reads.find((x) => x.messageId === r.id && x.employeeId === c.employeeId);
      return { name: names.get(c.employeeId) ?? `#${c.employeeId}`, at: read ? wibClock(read.readAt) : null };
    }) : [];
    return {
      id: r.id, direction: r.direction as MessageDirection, body: r.body,
      from: names.get(r.senderEmployeeId) ?? (r.direction === 'CREW' ? 'Awak' : 'Kantor'),
      at: wibClock(r.createdAt), reads: readers,
      late: readers.some((x) => !x.at) && unreadTooLong(r.createdAt, now),
      unseen: unseen.has(r.id),
    };
  });
}

/** Tanda di kartu trip kantor: pesan kantor belum dibaca awak, dan balasan awak belum dilihat kantor. */
export async function messageBadges(tripIds: number[]): Promise<Map<number, { unread: number; late: number; replies: number }>> {
  const out = new Map<number, { unread: number; late: number; replies: number }>();
  if (!tripIds.length) return out;
  const list = sql.join(tripIds.map((id) => sql`${id}`), sql`, `);
  const rows = await db.execute<{ trip_id: number; unread: number; late: number; replies: number }>(sql`
    select m.trip_id,
      count(*) filter (where m.direction = 'OFFICE' and exists (
        select 1 from logistics.trip_crew c where c.trip_id = m.trip_id and c.removed_at is null
          and not exists (select 1 from logistics.trip_message_reads r where r.message_id = m.id and r.employee_id = c.employee_id)))::int as unread,
      count(*) filter (where m.direction = 'OFFICE' and m.created_at <= ${new Date(Date.now() - UNREAD_WARN_MINUTES * 60_000).toISOString()}::timestamptz and exists (
        select 1 from logistics.trip_crew c where c.trip_id = m.trip_id and c.removed_at is null
          and not exists (select 1 from logistics.trip_message_reads r where r.message_id = m.id and r.employee_id = c.employee_id)))::int as late,
      count(*) filter (where m.direction = 'CREW' and m.office_seen_at is null)::int as replies
    from logistics.trip_messages m where m.trip_id in (${list}) group by m.trip_id`);
  for (const r of rows) {
    if (r.unread || r.replies) out.set(Number(r.trip_id), { unread: Number(r.unread), late: Number(r.late), replies: Number(r.replies) });
  }
  return out;
}
