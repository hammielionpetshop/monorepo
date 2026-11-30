import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  meetingNoteFiles, meetingNoteRecipients, meetingNotes, meetingNoteTasks, meetingNoteUploads, meetingNoteVersions,
} from '@petshop/hris-db/schema/meetings';
import { db } from '@/lib/db';
import { can, getOrgLookup, type Actor, type Tx } from '@/modules/access';
import { normalizeTarget, resolveRecipients, type NoteInput, type NoteStatus, type NoteTarget } from '../rules/meetings';

export type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
export const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

export const NOTE_ENTITY = 'meeting_note';
export type NoteRow = typeof meetingNotes.$inferSelect;
export type VersionRow = typeof meetingNoteVersions.$inferSelect;
type Reader = typeof db | Tx;

export function canManage(actor: Actor | null): actor is Actor {
  return !!actor && can(actor, 'meeting.manage');
}

/** Pembaca: catatan yang ditujukan kepada dirinya sendiri. */
export function canRead(actor: Actor | null): actor is Actor {
  return !!actor && can(actor, 'meeting.read', { personId: actor.personId });
}

const idList = (ids: number[]) => sql.join(ids.map((id) => sql`${id}`), sql`, `);

export type ActivePerson = { employeeId: number; name: string; branchId: number | null; positionId: number | null; manager: boolean };

/** Karyawan aktif hari ini + tanda pemegang `meeting.manage` (sasaran "Khusus HR & Pemilik/GM"). */
export async function activePeople(): Promise<ActivePerson[]> {
  const rows = await db.execute<{ employee_id: number; name: string; branch_id: number | null; position_id: number | null; manager: boolean }>(sql`
    select cp.employee_id, e.name, cp.branch_id, cp.position_id,
      (coalesce(p.full_access, false) or exists (select 1 from hris.position_grants g where g.position_id = cp.position_id and g.action = 'meeting.manage')) as manager
    from hris.current_placements cp
    join hris.employees e on e.id = cp.employee_id
    left join hris.positions p on p.id = cp.position_id
    where cp.active order by e.name`);
  return rows.map((row) => ({
    employeeId: Number(row.employee_id), name: row.name, branchId: row.branch_id == null ? null : Number(row.branch_id),
    positionId: row.position_id == null ? null : Number(row.position_id), manager: row.manager === true,
  }));
}

export async function recipientsOf(target: NoteTarget): Promise<number[]> {
  return resolveRecipients(target, await activePeople());
}

export async function accountsOf(employeeIds: number[]): Promise<number[]> {
  if (!employeeIds.length) return [];
  const rows = await db.execute<{ account_id: number }>(sql`
    select account_id from auth.account_links where app_code = 'hris' and local_user_id in (${idList(employeeIds)})`);
  return rows.map((row) => Number(row.account_id));
}

export async function namesOfAccounts(ids: (number | null)[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids.filter((id): id is number => id != null))];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ account_id: number; name: string }>(sql`
    select l.account_id, e.name from auth.account_links l join hris.employees e on e.id = l.local_user_id
    where l.app_code = 'hris' and l.account_id in (${idList(unique)})`);
  return new Map(rows.map((row) => [Number(row.account_id), row.name]));
}

export async function namesOfEmployees(ids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ id: number; name: string }>(sql`select id, name from hris.employees where id in (${idList(unique)})`);
  return new Map(rows.map((row) => [Number(row.id), row.name]));
}

/** Teks sasaran per baris ("Cabang: Raja · Jabatan: Kasir"). */
export async function targetLabels(targets: NoteTarget[]): Promise<string[]> {
  const [org, names] = await Promise.all([getOrgLookup(), namesOfEmployees(targets.flatMap((t) => (t.kind === 'PEOPLE' ? t.employeeIds : [])))]);
  const branch = new Map(org.branches.map((b) => [b.id, b.name]));
  const position = new Map(org.positions.map((p) => [p.id, p.name]));
  return targets.map((target) => {
    if (target.kind === 'ALL') return 'Semua karyawan';
    if (target.kind === 'OFFICE') return 'Khusus HR & Pemilik/GM';
    if (target.kind === 'PEOPLE') return target.employeeIds.map((id) => names.get(id) ?? `#${id}`).join(', ') || '(belum dipilih)';
    return [
      target.branchIds.length ? `Cabang: ${target.branchIds.map((id) => branch.get(id) ?? `#${id}`).join(', ')}` : 'Semua cabang',
      target.positionIds.length ? `Jabatan: ${target.positionIds.map((id) => position.get(id) ?? `#${id}`).join(', ')}` : 'semua jabatan',
    ].join(' · ');
  });
}

export function draftOf(note: Pick<NoteRow, 'draft'>): NoteInput {
  return note.draft as NoteInput;
}

export function targetOf(version: Pick<VersionRow, 'target'>): NoteTarget {
  return normalizeTarget(version.target as NoteTarget);
}

export function statusOf(note: Pick<NoteRow, 'status'>): NoteStatus {
  return note.status as NoteStatus;
}

export async function loadNote(id: number): Promise<NoteRow | null> {
  const [row] = await db.select().from(meetingNotes).where(eq(meetingNotes.id, id));
  return row ?? null;
}

export async function latestVersions(noteIds: number[], reader: Reader = db): Promise<Map<number, VersionRow>> {
  if (!noteIds.length) return new Map();
  const rows = await reader.select().from(meetingNoteVersions).where(inArray(meetingNoteVersions.noteId, noteIds)).orderBy(asc(meetingNoteVersions.version));
  return new Map(rows.map((row) => [row.noteId, row]));
}

export async function versionsOf(noteId: number): Promise<VersionRow[]> {
  return db.select().from(meetingNoteVersions).where(eq(meetingNoteVersions.noteId, noteId)).orderBy(desc(meetingNoteVersions.version));
}

/** Penerima satu versi: karyawan → since_version. */
export async function recipientsOfVersion(versionId: number, reader: Reader = db): Promise<Map<number, number>> {
  const rows = await reader.select().from(meetingNoteRecipients).where(eq(meetingNoteRecipients.versionId, versionId));
  return new Map(rows.map((row) => [row.employeeId, row.sinceVersion]));
}

export type NoteFile = { fileId: string; name: string; pdf: boolean };

/** Nama + jenis berkas unggahan Catatan Rapat, urut sesuai `ids`; yang bukan unggahan Catatan Rapat tidak ikut. */
export async function uploadsOf(ids: string[]): Promise<NoteFile[]> {
  if (!ids.length) return [];
  const rows = await db.execute<{ file_id: string; file_name: string; mime: string }>(sql`
    select u.file_id, u.file_name, f.mime from hris.meeting_note_uploads u join hris.files f on f.id = u.file_id
    where u.file_id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})`);
  const byId = new Map(rows.map((row) => [row.file_id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [{ fileId: id, name: row.file_name, pdf: row.mime === 'application/pdf' }] : [];
  });
}

export async function fileIdsOfVersion(versionId: number, reader: Reader = db): Promise<string[]> {
  const rows = await reader.select({ fileId: meetingNoteFiles.fileId }).from(meetingNoteFiles)
    .where(eq(meetingNoteFiles.versionId, versionId)).orderBy(asc(meetingNoteFiles.seq));
  return rows.map((row) => row.fileId);
}

export async function tasksOfNotes(noteIds: number[]): Promise<Map<number, number[]>> {
  const out = new Map<number, number[]>();
  if (!noteIds.length) return out;
  const rows = await db.select().from(meetingNoteTasks).where(inArray(meetingNoteTasks.noteId, noteIds)).orderBy(asc(meetingNoteTasks.id));
  for (const row of rows) out.set(row.noteId, [...(out.get(row.noteId) ?? []), row.taskId]);
  return out;
}

export async function ruleDraftsOf(noteId: number): Promise<{ draftId: number; title: string; status: string; announcementId: number | null }[]> {
  const rows = await db.execute<{ id: number; title: string; status: string; announcement_id: number | null }>(sql`
    select d.id, d.title, d.status, d.announcement_id from hris.meeting_note_rules r
    join hris.announcement_drafts d on d.id = r.announcement_draft_id where r.note_id = ${noteId} order by r.id`);
  return rows.map((row) => ({
    draftId: Number(row.id), title: row.title, status: row.status, announcementId: row.announcement_id == null ? null : Number(row.announcement_id),
  }));
}

/** Versi (terbit) yang memuat berkas ini; dasar hak buka lampiran. */
export async function versionsWithFile(fileId: string): Promise<{ noteId: number; version: number }[]> {
  return db.select({ noteId: meetingNoteVersions.noteId, version: meetingNoteVersions.version }).from(meetingNoteFiles)
    .innerJoin(meetingNoteVersions, eq(meetingNoteVersions.id, meetingNoteFiles.versionId)).where(eq(meetingNoteFiles.fileId, fileId));
}

export async function isMeetingUpload(fileId: string): Promise<boolean> {
  const [row] = await db.select({ id: meetingNoteUploads.fileId }).from(meetingNoteUploads).where(eq(meetingNoteUploads.fileId, fileId));
  return !!row;
}
