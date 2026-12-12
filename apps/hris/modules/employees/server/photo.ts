import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { auditEvents } from '@petshop/hris-db/schema/access';
import { employees } from '@petshop/hris-db/schema/employees';
import { db } from '@/lib/db';
import { can, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { isFileId, saveUpload } from '@/modules/files';
import { lockEmployee } from './data';
import { loadTarget } from './employees';

/**
 * Ganti foto profil (Tahap 2 foto profil, owner 12 Des 2026).
 * - Karyawan mengganti fotonya sendiri dari kamera atau galeri: LANGSUNG BERLAKU, tanpa ACC.
 * - Riwayat foto = jejak `audit_events` (entity `employee`, aksi di PHOTO_ACTIONS; before/after `photoFileId`).
 *   Berkas foto lama tidak pernah dibuang, jadi HR (yang berhak `employee.update` atas orangnya) bisa melihat
 *   dan memakai lagi foto lama. Tanpa tabel/migrasi baru.
 */
const PHOTO_ACTIONS = ['photo_change_own', 'photo_restore'] as const;
type PhotoAction = (typeof PHOTO_ACTIONS)[number];

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });

function photoIdOf(value: unknown): string | null {
  const id = (value as { photoFileId?: unknown } | null)?.photoFileId;
  return isFileId(id) ? id : null;
}

async function setPhoto(actor: Actor, id: number, fileId: string, action: PhotoAction): Promise<ServiceResult<{ id: number }>> {
  return db.transaction(async (tx) => {
    if (!(await lockEmployee(tx, id))) return fail(404, 'Karyawan tidak ditemukan.');
    const [before] = await tx.select({ photoFileId: employees.photoFileId }).from(employees).where(eq(employees.id, id));
    if (before.photoFileId === fileId) return fail(409, 'Foto itu sudah menjadi foto profil sekarang.');
    await tx.update(employees).set({ photoFileId: fileId, updatedAt: new Date() }).where(eq(employees.id, id));
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'employee', entityId: id, action,
      before: { photoFileId: before.photoFileId }, after: { photoFileId: fileId },
    });
    return { ok: true as const, data: { id } };
  });
}

/** Karyawan mengganti foto profilnya sendiri (kamera/galeri). Langsung berlaku; foto lama masuk riwayat. */
export async function changeOwnPhoto(actor: Actor | null, file: File | null): Promise<ServiceResult<{ id: number }>> {
  if (!actor || actor.limited || !can(actor, 'contact.update_own', { personId: actor.personId })) {
    return fail(403, 'Anda tidak berhak mengganti foto profil.');
  }
  const saved = await saveUpload(actor, file);
  if (!saved.ok) return saved;
  return setPhoto(actor, actor.personId, saved.data.id, 'photo_change_own');
}

type PhotoEvent = { action: PhotoAction; actorAccountId: number | null; before: string | null; after: string | null; at: Date };

async function photoEvents(id: number): Promise<PhotoEvent[]> {
  const rows = await db.select().from(auditEvents)
    .where(and(eq(auditEvents.entity, 'employee'), eq(auditEvents.entityId, id), inArray(auditEvents.action, [...PHOTO_ACTIONS])))
    .orderBy(desc(auditEvents.id));
  return rows.map((row) => ({
    action: row.action as PhotoAction, actorAccountId: row.actorAccountId,
    before: photoIdOf(row.before), after: photoIdOf(row.after), at: row.createdAt,
  }));
}

async function canManagePhoto(actor: Actor | null, id: number): Promise<boolean> {
  if (!actor) return false;
  const target = await loadTarget(id);
  return !!target && can(actor, 'employee.update', target);
}

/** Foto lama orang ini yang boleh dibuka HR: hanya berkas yang pernah tercatat sebagai foto profilnya. */
export async function oldPhotoFileId(actor: Actor | null, id: number, fileId: string): Promise<string | null> {
  if (!isFileId(fileId) || !(await canManagePhoto(actor, id))) return null;
  const events = await photoEvents(id);
  return events.some((event) => event.before === fileId || event.after === fileId) ? fileId : null;
}

/** Nama orang di balik akun pusat (sama dengan layar lain yang menampilkan pelaku). */
async function accountNames(ids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ account_id: number; name: string }>(sql`
    select l.account_id, e.name from auth.account_links l join hris.employees e on e.id = l.local_user_id
    where l.app_code = 'hris' and l.account_id in (${sql.join(unique.map((v) => sql`${v}`), sql`, `)})`);
  return new Map(rows.map((row) => [Number(row.account_id), row.name]));
}

export type PhotoHistoryEntry = {
  at: string; action: PhotoAction; byName: string;
  /** Foto yang dipakai SEBELUM perubahan ini (null = sebelumnya tanpa foto). */
  previousFileId: string | null;
  /** true = foto lama itu bukan foto sekarang, jadi bisa dipakai lagi. */
  canRestore: boolean;
};

/** Riwayat ganti foto untuk HR (`employee.update` atas orangnya); null = tidak berhak. Terbaru dulu. */
export async function photoHistory(actor: Actor | null, id: number): Promise<PhotoHistoryEntry[] | null> {
  if (!(await canManagePhoto(actor, id))) return null;
  const [[row], events] = await Promise.all([
    db.select({ photoFileId: employees.photoFileId }).from(employees).where(eq(employees.id, id)),
    photoEvents(id),
  ]);
  const names = await accountNames(events.map((event) => event.actorAccountId).filter((v): v is number => v != null));
  return events.map((event) => ({
    at: event.at.toISOString(), action: event.action,
    byName: (event.actorAccountId != null && names.get(event.actorAccountId)) || '—',
    previousFileId: event.before,
    canRestore: !!event.before && event.before !== row?.photoFileId,
  }));
}

/** HR memakai lagi foto lama dari riwayat. Langsung berlaku dan ikut tercatat di riwayat. */
export async function restorePhoto(actor: Actor | null, id: number, fileId: unknown): Promise<ServiceResult<{ id: number }>> {
  if (!actor || !(await canManagePhoto(actor, id))) return fail(403, 'Anda tidak berhak mengubah foto orang ini.');
  if (!isFileId(fileId) || !(await oldPhotoFileId(actor, id, fileId))) return fail(404, 'Foto lama tidak ditemukan di riwayat orang ini.');
  return setPhoto(actor, id, fileId, 'photo_restore');
}
