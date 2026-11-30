import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { meetingNoteOpens, meetingNotes, meetingNoteTasks } from '@petshop/hris-db/schema/meetings';
import { db } from '@/lib/db';
import { getOrgLookup, type Actor } from '@/modules/access';
import { canWriteRules, ruleDetail } from '@/modules/announcements';
import { todayWib } from '@/modules/employees';
import { isFileId } from '@/modules/files';
import { PHOTO_NEEDS, PHOTO_NEED_LABELS, onceTaskStatuses, taskEditor, type OnceTaskStatus, type TaskEditor } from '@/modules/tasks';
import { canReadVersion, noteAccess, noteMark, type IsoDate, type NoteAccess, type NoteInput, type NoteMark, type NoteStatus } from '../rules/meetings';
import {
  activePeople, canManage, canRead, draftOf, fileIdsOfVersion, isMeetingUpload, latestVersions, loadNote, namesOfAccounts, recipientsOf,
  recipientsOfVersion, ruleDraftsOf, statusOf, targetLabels, targetOf, tasksOfNotes, uploadsOf, versionsOf, versionsWithFile,
  type NoteFile, type NoteRow, type VersionRow,
} from './data';

// ---- Kantor › Catatan Rapat (KIN-L32) ----

export const OFFICE_TABS = ['published', 'draft', 'withdrawn'] as const;
export type OfficeTab = (typeof OFFICE_TABS)[number];
const TAB_STATUS: Record<OfficeTab, NoteStatus> = { published: 'PUBLISHED', draft: 'DRAFT', withdrawn: 'WITHDRAWN' };

export type OfficeRow = {
  id: number; title: string; metOn: IsoDate; targetText: string; version: number; by: string; at: string; tasks: { done: number; total: number };
};
export type OfficeScreen = { tab: OfficeTab; rows: OfficeRow[]; counts: Record<OfficeTab, number> };

export async function officeScreen(actor: Actor | null, tab: OfficeTab): Promise<OfficeScreen | null> {
  if (!canManage(actor)) return null;
  const notes = await db.select().from(meetingNotes).where(inArray(meetingNotes.status, Object.values(TAB_STATUS))).orderBy(desc(meetingNotes.updatedAt));
  const picked = notes.filter((n) => n.status === TAB_STATUS[tab]);
  const ids = picked.map((n) => n.id);
  const [versions, taskIds, names] = await Promise.all([latestVersions(ids), tasksOfNotes(ids), namesOfAccounts(picked.map((n) => n.updatedByAccountId))]);
  const states = new Map((await onceTaskStatuses(actor, [...taskIds.values()].flat())).map((t) => [t.taskId, t]));
  const contents = picked.map((n) => {
    const version = versions.get(n.id);
    if (version) return { title: version.title, metOn: version.metOn, target: targetOf(version), version: version.version, planned: 0 };
    const draft = draftOf(n);
    return { title: draft.title || '(tanpa judul)', metOn: draft.metOn, target: draft.target, version: 0, planned: draft.followUps.length };
  });
  const labels = await targetLabels(contents.map((c) => c.target));
  const rows = picked.map((n, i): OfficeRow => {
    const own = (taskIds.get(n.id) ?? []).flatMap((id) => states.get(id) ?? []);
    return {
      id: n.id, title: contents[i].title, metOn: contents[i].metOn, targetText: labels[i], version: contents[i].version,
      by: names.get(n.updatedByAccountId) ?? '-', at: n.updatedAt.toISOString(),
      tasks: { done: own.filter((t) => t.done).length, total: contents[i].version ? own.length : contents[i].planned },
    };
  });
  if (tab !== 'draft') rows.sort((a, b) => b.metOn.localeCompare(a.metOn) || b.id - a.id);
  const count = (t: OfficeTab) => notes.filter((n) => n.status === TAB_STATUS[t]).length;
  return { tab, rows, counts: { published: count('published'), draft: count('draft'), withdrawn: count('withdrawn') } };
}

// ---- Tulis / Ubah (KIN-L33) ----

export type NoteEditor = {
  noteId: number | null;
  /** 0 = draf; selain itu versi yang sedang diubah. */
  baseVersion: number;
  input: NoteInput;
  files: NoteFile[];
  existingTasks: OnceTaskStatus[];
  branches: { id: number; name: string }[];
  positions: { id: number; name: string }[];
  people: { employeeId: number; name: string; branchId: number | null }[];
  task: Pick<TaskEditor, 'titles' | 'branches' | 'positions' | 'people'> | null;
  photoNeeds: { value: string; label: string }[];
  today: IsoDate;
  canWriteRule: boolean;
};

export async function noteEditor(actor: Actor | null, noteId: number | null): Promise<NoteEditor | null> {
  if (!canManage(actor)) return null;
  const today = todayWib();
  let input: NoteInput = { title: '', metOn: today, body: '', target: { kind: 'ALL' }, fileIds: [], followUps: [] };
  let baseVersion = 0;
  let existingTasks: OnceTaskStatus[] = [];
  if (noteId != null) {
    const note = await loadNote(noteId);
    if (!note || (note.status !== 'DRAFT' && note.status !== 'PUBLISHED')) return null;
    if (note.status === 'DRAFT') input = draftOf(note);
    else {
      const latest = (await latestVersions([noteId])).get(noteId)!;
      input = { title: latest.title, metOn: latest.metOn, body: latest.body, target: targetOf(latest), fileIds: await fileIdsOfVersion(latest.id), followUps: [] };
      baseVersion = latest.version;
      existingTasks = await onceTaskStatuses(actor, (await tasksOfNotes([noteId])).get(noteId) ?? []);
    }
  }
  const [org, people, task, files] = await Promise.all([getOrgLookup(), activePeople(), taskEditor(actor, null), uploadsOf(input.fileIds)]);
  return {
    noteId, baseVersion, input, files, existingTasks, today,
    branches: org.branches.filter((b) => b.active).map(({ id, name }) => ({ id, name })),
    positions: org.positions.filter((p) => p.active).map(({ id, name }) => ({ id, name })),
    people: people.map(({ employeeId, name, branchId }) => ({ employeeId, name, branchId })),
    task: task && { titles: task.titles, branches: task.branches, positions: task.positions, people: task.people },
    photoNeeds: PHOTO_NEEDS.map((value) => ({ value, label: PHOTO_NEED_LABELS[value] })),
    canWriteRule: canWriteRules(actor),
  };
}

// ---- Rincian (KIN-L34) ----

async function accessOf(actor: Actor, note: NoteRow, latest: VersionRow | undefined): Promise<NoteAccess> {
  const since = latest && canRead(actor) ? (await recipientsOfVersion(latest.id)).get(actor.personId) ?? null : null;
  return { manager: canManage(actor), status: statusOf(note), latestVersion: latest?.version ?? 0, since };
}

const RULE_STATUS: Record<string, string> = {
  DRAFT: 'Konsep', SUBMITTED: 'Menunggu persetujuan', PUBLISHED: 'Terbit', REJECTED: 'Ditolak', DISCARDED: 'Dibuang',
};

export type NoteDetail = {
  id: number; status: NoteStatus; manager: boolean; canWriteRule: boolean; title: string; metOn: IsoDate; today: IsoDate;
  withdrawn: { reason: string; at: string; by: string | null } | null;
  /** Kosong bila catatan ditarik dan pembacanya bukan pengelola. */
  content: null | {
    version: number; latestVersion: number; body: string; files: NoteFile[]; targetText: string; recipients: number;
    changedParts: string[]; changeSummary: string | null; by: string | null; at: string;
    tasks: OnceTaskStatus[];
    rules: { title: string; label: string; href: string | null }[];
    history: { version: number; at: string; by: string | null; changedParts: string[]; changeSummary: string | null }[];
  };
};

export async function noteDetail(actor: Actor | null, noteId: number, wanted: number | null): Promise<NoteDetail | null> {
  if (!actor) return null;
  const note = await loadNote(noteId);
  if (!note) return null;
  const latest = (await latestVersions([noteId])).get(noteId);
  const access = await accessOf(actor, note, latest);
  const level = noteAccess(access);
  if (!level) return null;
  const names = await namesOfAccounts([note.withdrawnByAccountId, note.updatedByAccountId]);
  const base = {
    id: noteId, status: statusOf(note), manager: access.manager, canWriteRule: access.manager && canWriteRules(actor), today: todayWib(),
    withdrawn: note.status === 'WITHDRAWN'
      ? { reason: note.withdrawReason ?? '', at: note.withdrawnAt!.toISOString(), by: names.get(note.withdrawnByAccountId!) ?? null } : null,
  };
  if (!latest) {
    const draft = draftOf(note);
    const [files, [targetText], recipients, rules] = await Promise.all([
      uploadsOf(draft.fileIds), targetLabels([draft.target]), recipientsOf(draft.target), ruleLinks(actor, noteId, true),
    ]);
    return {
      ...base, title: draft.title || '(tanpa judul)', metOn: draft.metOn,
      content: {
        version: 0, latestVersion: 0, body: draft.body, files, targetText, recipients: recipients.length, changedParts: [], changeSummary: null,
        by: names.get(note.updatedByAccountId) ?? null, at: note.updatedAt.toISOString(), tasks: [], rules, history: [],
      },
    };
  }
  if (level === 'HEADER') return { ...base, title: latest.title, metOn: latest.metOn, content: null };
  const versionNo = wanted ?? latest.version;
  if (!canReadVersion(access, versionNo)) return null;
  const all = (await versionsOf(noteId)).filter((v) => canReadVersion(access, v.version));
  const version = all.find((v) => v.version === versionNo)!;
  const [authors, fileIds, [targetText], recipients, taskIds, rules] = await Promise.all([
    namesOfAccounts(all.map((v) => v.createdByAccountId)), fileIdsOfVersion(version.id), targetLabels([targetOf(version)]), recipientsOfVersion(version.id),
    tasksOfNotes([noteId]), ruleLinks(actor, noteId, access.manager),
  ]);
  if (access.since != null && versionNo === latest.version) {
    await db.insert(meetingNoteOpens).values({ noteId, employeeId: actor.personId, version: versionNo }).onConflictDoNothing();
  }
  // Ringkasan perubahan terhadap versi yang tidak boleh ia baca tidak ditampilkan.
  const change = (v: VersionRow) => (access.manager || v.version > access.since!
    ? { changedParts: v.changedParts, changeSummary: v.changeSummary } : { changedParts: [], changeSummary: null });
  return {
    ...base, title: version.title, metOn: version.metOn,
    content: {
      version: version.version, latestVersion: latest.version, body: version.body, files: await uploadsOf(fileIds), targetText, recipients: recipients.size,
      ...change(version), by: authors.get(version.createdByAccountId) ?? null, at: version.createdAt.toISOString(),
      tasks: await onceTaskStatuses(actor, taskIds.get(noteId) ?? []), rules,
      history: all.map((v) => ({ version: v.version, at: v.createdAt.toISOString(), by: authors.get(v.createdByAccountId) ?? null, ...change(v) })),
    },
  };
}

/** Pengelola melihat semua konsep + statusnya; penerima hanya pengumuman terbit yang memang ditujukan kepadanya. */
async function ruleLinks(actor: Actor, noteId: number, manager: boolean): Promise<{ title: string; label: string; href: string | null }[]> {
  const out: { title: string; label: string; href: string | null }[] = [];
  for (const rule of await ruleDraftsOf(noteId)) {
    const visible = rule.announcementId != null ? await ruleDetail(actor, rule.announcementId) : null;
    if (visible?.ok) out.push({ title: visible.value.rule.title, label: RULE_STATUS.PUBLISHED, href: `/rule-board/${rule.announcementId}` });
    else if (manager) {
      const open = rule.status === 'DRAFT' && canWriteRules(actor);
      out.push({ title: rule.title || '(tanpa judul)', label: RULE_STATUS[rule.status] ?? rule.status, href: open ? `/announcements/rules/drafts/${rule.draftId}` : null });
    }
  }
  return out;
}

// ---- Saya › Catatan Rapat ----

export type MyNoteRow = { id: number; title: string; metOn: IsoDate; at: string; reason: string | null; mark: NoteMark; changeSummary: string | null };

export async function myNotes(actor: Actor | null): Promise<MyNoteRow[] | null> {
  if (!canRead(actor)) return null;
  type Raw = { id: number; status: string; withdraw_reason: string | null; title: string; met_on: string; version: number; since_version: number; at: string | Date; change_summary: string | null };
  const rows = await db.execute<Raw>(sql`
    select n.id, n.status, n.withdraw_reason, v.title, v.met_on::text as met_on, v.version, r.since_version,
      coalesce(n.withdrawn_at, v.created_at) as at, v.change_summary
    from hris.meeting_notes n
    join lateral (select * from hris.meeting_note_versions x where x.note_id = n.id order by x.version desc limit 1) v on true
    join hris.meeting_note_recipients r on r.version_id = v.id and r.employee_id = ${actor.personId}
    where n.status in ('PUBLISHED', 'WITHDRAWN') order by v.met_on desc, n.id desc limit 300`);
  const ids = rows.map((row) => Number(row.id));
  const opens = ids.length
    ? await db.select().from(meetingNoteOpens).where(and(eq(meetingNoteOpens.employeeId, actor.personId), inArray(meetingNoteOpens.noteId, ids))) : [];
  return rows.map((row): MyNoteRow => {
    const since = Number(row.since_version);
    const withdrawn = row.status === 'WITHDRAWN';
    const opened = opens.filter((o) => o.noteId === Number(row.id) && o.version >= since).map((o) => o.version);
    const mark = withdrawn ? null : noteMark(Number(row.version), opened);
    return {
      id: Number(row.id), title: row.title, metOn: row.met_on, at: new Date(row.at).toISOString(), reason: withdrawn ? row.withdraw_reason ?? '' : null,
      mark, changeSummary: mark === 'CHANGED' ? row.change_summary : null,
    };
  });
}

// ---- Tugas Saya: "Dari rapat" ----

export async function taskMeetingLinks(actor: Actor | null, taskIds: number[]): Promise<Record<number, { title: string | null; href: string | null }>> {
  const out: Record<number, { title: string | null; href: string | null }> = {};
  if (!actor || !taskIds.length) return out;
  const links = await db.select().from(meetingNoteTasks).where(inArray(meetingNoteTasks.taskId, taskIds));
  if (!links.length) return out;
  const noteIds = [...new Set(links.map((l) => l.noteId))];
  const [notes, versions] = await Promise.all([db.select().from(meetingNotes).where(inArray(meetingNotes.id, noteIds)), latestVersions(noteIds)]);
  for (const note of notes) {
    const latest = versions.get(note.id);
    const readable = noteAccess(await accessOf(actor, note, latest)) === 'FULL';
    for (const link of links.filter((l) => l.noteId === note.id)) {
      out[link.taskId] = readable && latest ? { title: latest.title, href: `/meeting-notes/${note.id}` } : { title: null, href: null };
    }
  }
  return out;
}

// ---- Lampiran ----

export async function canOpenNoteFile(actor: Actor | null, fileId: string): Promise<boolean> {
  if (!actor || !isFileId(fileId) || !(await isMeetingUpload(fileId))) return false;
  if (canManage(actor)) return true;
  for (const { noteId, version } of await versionsWithFile(fileId)) {
    const note = await loadNote(noteId);
    const latest = (await latestVersions([noteId])).get(noteId);
    if (note && canReadVersion(await accessOf(actor, note, latest), version)) return true;
  }
  return false;
}

export async function noteFileName(fileId: string): Promise<string> {
  return (await uploadsOf([fileId]))[0]?.name ?? 'Lampiran';
}
