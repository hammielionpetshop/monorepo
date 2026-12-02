import { eq, sql } from 'drizzle-orm';
import {
  meetingNoteFiles, meetingNoteRecipients, meetingNoteRules, meetingNotes, meetingNoteTasks, meetingNoteUploads, meetingNoteVersions,
} from '@petshop/hris-db/schema/meetings';
import { db } from '@/lib/db';
import { recordAudit, type Actor, type ServiceResult, type Tx } from '@/modules/access';
import { canWriteRules, createDraft } from '@/modules/announcements';
import { todayWib } from '@/modules/employees';
import { isFileId, saveDocument } from '@/modules/files';
import { notify } from '@/modules/notifications';
import { insertOnceTask, prepareOnceTask, type PreparedOnceTask } from '@/modules/tasks';
import {
  changeSummaryProblem, changedParts, draftProblem, nextRecipients, normalizeTarget, normalizeText, publishProblem, resolveRecipients, sameTarget,
  withdrawProblem, type ChangePart, type FollowUp, type NoteInput, type NoteTarget,
} from '../rules/meetings';
import {
  NOTE_ENTITY, accountsOf, activePeople, canManage, draftOf, fail, fileIdsOfVersion, latestVersions, loadNote, recipientsOf, recipientsOfVersion,
  statusOf, targetOf, uploadsOf,
} from './data';

const NOT_ALLOWED = 'Anda tidak berhak mengelola Catatan Rapat.';

function clean(input: NoteInput): NoteInput {
  return {
    title: input.title.trim(), metOn: input.metOn, body: normalizeText(input.body), target: normalizeTarget(input.target),
    fileIds: input.fileIds.map((id) => id.toLowerCase()), followUps: input.followUps,
  };
}

/** Lampiran wajib berkas yang diunggah lewat Catatan Rapat (bukan berkas modul lain yang ditebak id-nya). */
async function fileProblem(fileIds: string[]): Promise<string | null> {
  if (fileIds.some((id) => !isFileId(id))) return 'Lampiran tidak valid.';
  return (await uploadsOf(fileIds)).length === fileIds.length ? null : 'Ada lampiran yang tidak ditemukan. Unggah ulang.';
}

// ---- Lampiran ----

export async function uploadNoteFile(actor: Actor | null, file: File | null): Promise<ServiceResult<{ fileId: string; name: string; pdf: boolean }>> {
  if (!canManage(actor)) return fail(403, NOT_ALLOWED);
  const saved = await saveDocument(actor, file);
  if (!saved.ok) return saved;
  const name = file!.name.replace(/[^\p{L}\p{N} ._()+-]/gu, ' ').trim().slice(-120) || 'Lampiran';
  await db.insert(meetingNoteUploads).values({ fileId: saved.data.id, fileName: name, createdByAccountId: actor.accountId });
  const [info] = await uploadsOf([saved.data.id]);
  return { ok: true, data: info };
}

// ---- Draf ----

export async function saveNoteDraft(actor: Actor | null, noteId: number | null, input: NoteInput): Promise<ServiceResult<{ id: number }>> {
  if (!canManage(actor)) return fail(403, NOT_ALLOWED);
  const draft = clean(input);
  const problem = draftProblem(draft) ?? await fileProblem(draft.fileIds);
  if (problem) return fail(400, problem);
  if (noteId == null) {
    return db.transaction(async (tx) => {
      const [row] = await tx.insert(meetingNotes).values({ draft, createdByAccountId: actor.accountId, updatedByAccountId: actor.accountId }).returning({ id: meetingNotes.id });
      await recordAudit(tx, { actorAccountId: actor.accountId, entity: NOTE_ENTITY, entityId: row.id, action: 'meeting.draft', after: { title: draft.title } });
      return { ok: true, data: { id: row.id } };
    });
  }
  const [row] = await db.update(meetingNotes).set({ draft, updatedByAccountId: actor.accountId, updatedAt: new Date() })
    .where(sql`${meetingNotes.id} = ${noteId} and ${meetingNotes.status} = 'DRAFT'`).returning({ id: meetingNotes.id });
  return row ? { ok: true, data: { id: row.id } } : fail(409, 'Draf ini sudah terbit atau dibuang.');
}

export async function discardNoteDraft(actor: Actor | null, noteId: number): Promise<ServiceResult<{ id: number }>> {
  if (!canManage(actor)) return fail(403, NOT_ALLOWED);
  return db.transaction(async (tx) => {
    const [row] = await tx.update(meetingNotes).set({ status: 'DISCARDED', updatedByAccountId: actor.accountId, updatedAt: new Date() })
      .where(sql`${meetingNotes.id} = ${noteId} and ${meetingNotes.status} = 'DRAFT'`).returning({ id: meetingNotes.id });
    if (!row) return fail(409, 'Hanya draf yang bisa dibuang.');
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: NOTE_ENTITY, entityId: noteId, action: 'meeting.discard' });
    return { ok: true, data: { id: noteId } };
  });
}

// ---- Terbit & perubahan ----

/** Semua baris tindak lanjut diperiksa modul Tugas dulu; satu baris salah = tidak ada yang ditulis. */
async function prepareFollowUps(actor: Actor, rows: FollowUp[]): Promise<ServiceResult<PreparedOnceTask[]>> {
  const today = todayWib();
  const out: PreparedOnceTask[] = [];
  for (const [index, row] of rows.entries()) {
    const prepared = await prepareOnceTask(actor, {
      titleId: row.titleId, mode: 'INDIVIDUAL', photoNeed: row.photoNeed, startsOn: today, dueDate: row.dueDate, targets: row.targets, people: row.people, pics: [],
    });
    if (!prepared.ok) return { ...prepared, error: `Tindak lanjut baris ${index + 1}: ${prepared.error}` };
    out.push(prepared.data);
  }
  return { ok: true, data: out };
}

async function writeVersion(tx: Tx, actor: Actor, noteId: number, version: number, input: NoteInput, extra: {
  recipients: { employeeId: number; since: number }[]; followUps: PreparedOnceTask[]; parts: ChangePart[]; summary: string | null;
}): Promise<void> {
  const [row] = await tx.insert(meetingNoteVersions).values({
    noteId, version, title: input.title, metOn: input.metOn, body: input.body, target: input.target,
    changedParts: extra.parts, changeSummary: extra.summary, createdByAccountId: actor.accountId,
  }).returning({ id: meetingNoteVersions.id });
  if (input.fileIds.length) await tx.insert(meetingNoteFiles).values(input.fileIds.map((fileId, n) => ({ versionId: row.id, seq: n + 1, fileId })));
  await tx.insert(meetingNoteRecipients).values(extra.recipients.map((r) => ({ versionId: row.id, employeeId: r.employeeId, sinceVersion: r.since })));
  for (const prepared of extra.followUps) {
    const taskId = await insertOnceTask(tx, prepared);
    await tx.insert(meetingNoteTasks).values({ noteId, taskId, addedInVersion: version });
  }
}

/** Terbitkan draf (KIN-45, 47): catatan, versi 1, penerima, lampiran, tugas, dan kabar dalam satu transaksi. */
export async function publishNote(actor: Actor | null, noteId: number): Promise<ServiceResult<{ id: number; recipients: number }>> {
  if (!canManage(actor)) return fail(403, NOT_ALLOWED);
  const note = await loadNote(noteId);
  if (!note || statusOf(note) !== 'DRAFT') return fail(409, 'Draf ini sudah terbit atau dibuang.');
  const input = clean(draftOf(note));
  const problem = publishProblem(input, todayWib()) ?? await fileProblem(input.fileIds);
  if (problem) return fail(400, problem);
  const recipients = await recipientsOf(input.target);
  if (!recipients.length) return fail(400, 'Tidak ada karyawan aktif pada sasaran ini.');
  const followUps = await prepareFollowUps(actor, input.followUps);
  if (!followUps.ok) return followUps;
  const accounts = await accountsOf(recipients);
  return db.transaction(async (tx) => {
    const now = new Date();
    // Draf yang diubah orang lain sesudah diperiksa di atas tidak ikut terbit.
    const [current] = await tx.select().from(meetingNotes).where(eq(meetingNotes.id, noteId)).for('update');
    if (!current || statusOf(current) !== 'DRAFT' || current.updatedAt.getTime() !== note.updatedAt.getTime()) {
      return fail(409, 'Draf ini baru saja diubah atau diterbitkan orang lain. Muat ulang.');
    }
    await tx.update(meetingNotes).set({ status: 'PUBLISHED', draft: null, publishedAt: now, updatedByAccountId: actor.accountId, updatedAt: now }).where(eq(meetingNotes.id, noteId));
    await writeVersion(tx, actor, noteId, 1, input, { recipients: nextRecipients(new Map(), recipients, 1), followUps: followUps.data, parts: [], summary: null });
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: NOTE_ENTITY, entityId: noteId, action: 'meeting.publish',
      after: { title: input.title, recipients: recipients.length, tasks: followUps.data.length },
    });
    await notify(tx, accounts, {
      kind: 'meeting.published', title: `Catatan rapat: ${input.title}`, body: 'Buka untuk membaca hasil rapat yang ditujukan kepada Anda.',
      link: `/meeting-notes/${noteId}`, entity: NOTE_ENTITY, entityId: noteId,
    }, actor.accountId);
    return { ok: true, data: { id: noteId, recipients: recipients.length } };
  });
}

/** Ubah sesudah terbit (KIN-85): versi baru; `followUps` = baris tugas BARU saja. */
export async function reviseNote(
  actor: Actor | null, noteId: number, baseVersion: number, raw: NoteInput, summaryRaw: string,
): Promise<ServiceResult<{ id: number; version: number }>> {
  if (!canManage(actor)) return fail(403, NOT_ALLOWED);
  const input = clean(raw);
  const summary = summaryRaw.trim();
  const problem = publishProblem(input, todayWib()) ?? changeSummaryProblem(summary) ?? await fileProblem(input.fileIds);
  if (problem) return fail(400, problem);
  const people = await activePeople();
  const followUps = await prepareFollowUps(actor, input.followUps);
  if (!followUps.ok) return followUps;
  return db.transaction(async (tx) => {
    const [note] = await tx.select().from(meetingNotes).where(eq(meetingNotes.id, noteId)).for('update');
    if (!note || statusOf(note) !== 'PUBLISHED') return fail(409, 'Catatan ini belum terbit atau sudah ditarik.');
    const latest = (await latestVersions([noteId], tx)).get(noteId)!;
    if (latest.version !== baseVersion) return fail(409, 'Catatan ini baru saja diubah orang lain. Muat ulang.');
    const before = { title: latest.title, metOn: latest.metOn, body: latest.body, target: targetOf(latest), fileIds: await fileIdsOfVersion(latest.id, tx) };
    const parts = changedParts(before, input, followUps.data.length);
    if (!parts.length) return fail(400, 'Belum ada yang berubah.');
    const previous = await recipientsOfVersion(latest.id, tx);
    // Sasaran tidak diubah = penerima tetap (yang pindah cabang tidak hilang, karyawan baru tidak ikut masuk).
    const ids = sameTarget(before.target, input.target) ? [...previous.keys()] : resolveRecipients(input.target, people);
    if (!ids.length) return fail(400, 'Tidak ada karyawan aktif pada sasaran ini.');
    const version = latest.version + 1;
    await writeVersion(tx, actor, noteId, version, input, { recipients: nextRecipients(previous, ids, version), followUps: followUps.data, parts, summary });
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: NOTE_ENTITY, entityId: noteId, action: 'meeting.revise', after: { version, parts, tasks: followUps.data.length }, reason: summary,
    });
    const base = { link: `/meeting-notes/${noteId}`, entity: NOTE_ENTITY, entityId: noteId };
    await notify(tx, await accountsOf(ids.filter((id) => previous.has(id))), {
      ...base, kind: 'meeting.changed', title: `Catatan rapat diubah: ${input.title}`, body: `${summary} (${parts.join(', ')})`,
    }, actor.accountId);
    await notify(tx, await accountsOf(ids.filter((id) => !previous.has(id))), {
      ...base, kind: 'meeting.published', title: `Catatan rapat: ${input.title}`, body: 'Buka untuk membaca hasil rapat yang ditujukan kepada Anda.',
    }, actor.accountId);
    return { ok: true, data: { id: noteId, version } };
  });
}

/** Tarik (KIN-88): alasan wajib; tugas tindak lanjut tetap berjalan. */
export async function withdrawNote(actor: Actor | null, noteId: number, reasonRaw: string): Promise<ServiceResult<{ id: number }>> {
  if (!canManage(actor)) return fail(403, NOT_ALLOWED);
  const reason = reasonRaw.trim();
  const problem = withdrawProblem(reason);
  if (problem) return fail(400, problem);
  return db.transaction(async (tx) => {
    const now = new Date();
    const [row] = await tx.update(meetingNotes).set({
      status: 'WITHDRAWN', withdrawnAt: now, withdrawnByAccountId: actor.accountId, withdrawReason: reason, updatedByAccountId: actor.accountId, updatedAt: now,
    }).where(sql`${meetingNotes.id} = ${noteId} and ${meetingNotes.status} = 'PUBLISHED'`).returning({ id: meetingNotes.id });
    if (!row) return fail(409, 'Catatan ini belum terbit atau sudah ditarik.');
    const latest = (await latestVersions([noteId], tx)).get(noteId)!;
    const recipients = [...(await recipientsOfVersion(latest.id, tx)).keys()];
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: NOTE_ENTITY, entityId: noteId, action: 'meeting.withdraw', reason });
    await notify(tx, await accountsOf(recipients), {
      kind: 'meeting.withdrawn', title: `Catatan rapat ditarik: ${latest.title}`, body: reason, link: `/meeting-notes/${noteId}`, entity: NOTE_ENTITY, entityId: noteId,
    }, actor.accountId);
    return { ok: true, data: { id: noteId } };
  });
}

// ---- Aturan dari rapat (KIN-46, 87) ----

/** "Ini aturan baru?": konsep Papan berjudul terisi, tertaut ke catatan. Isi aturannya ditulis di Papan. */
export async function startRuleDraft(actor: Actor | null, noteId: number): Promise<ServiceResult<{ draftId: number }>> {
  if (!canManage(actor)) return fail(403, NOT_ALLOWED);
  if (!canWriteRules(actor)) return fail(403, 'Anda tidak berhak menulis perubahan aturan.');
  const note = await loadNote(noteId);
  if (!note || (note.status !== 'DRAFT' && note.status !== 'PUBLISHED')) return fail(409, 'Catatan ini sudah dibuang atau ditarik.');
  const title = note.status === 'DRAFT' ? draftOf(note).title : (await latestVersions([noteId])).get(noteId)!.title;
  const created = await createDraft(actor, {
    title, beforeText: '', afterText: '', askWhom: '', changeKind: 'UNFAVORABLE', affectsMoney: false, target: { all: true },
    publishesAt: null, effectiveOn: null, supersedesAnnouncementId: null,
  });
  if (!created.ok) return created;
  const draftId = created.value.id;
  await db.transaction(async (tx) => {
    await tx.insert(meetingNoteRules).values({ noteId, announcementDraftId: draftId, createdByAccountId: actor.accountId });
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: NOTE_ENTITY, entityId: noteId, action: 'meeting.rule_draft', after: { draftId } });
  });
  return { ok: true, data: { draftId } };
}

// ---- Periksa sasaran sebelum terbit ----

export type NotePreview = { recipients: number; outsiders: { employeeId: number; name: string }[] };

/** Jumlah penerima + penerima tugas yang bukan sasaran catatan (spec F4-6 §4). */
export async function previewNote(actor: Actor | null, target: NoteTarget, followUps: Pick<FollowUp, 'targets' | 'people'>[]): Promise<ServiceResult<NotePreview>> {
  if (!canManage(actor)) return fail(403, NOT_ALLOWED);
  const people = await activePeople();
  const ids = new Set(resolveRecipients(normalizeTarget(target), people));
  const outsiders = people.filter((p) => !ids.has(p.employeeId) && followUps.some((row) => row.people.includes(p.employeeId)
    || row.targets.some((t) => t.branchId === p.branchId && t.positionId === p.positionId)));
  return { ok: true, data: { recipients: ids.size, outsiders: outsiders.map(({ employeeId, name }) => ({ employeeId, name })) } };
}
