import { sql } from 'drizzle-orm';
import { check, date, index, integer, jsonb, serial, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { announcementDrafts } from './announcements';
import { employees } from './employees';
import { files } from './files';
import { hrisSchema } from './shared';
import { tasks } from './tasks';

// Kinerja › Catatan Rapat (spec F4-6 §3, KIN-45 s.d. 47, 85 s.d. 88). Tidak ada baris yang dihapus; versi, lampiran,
// penerima, dan tautan hanya bertambah; status catatan hanya maju (penjaga trigger di migrasi 0075).

export const meetingNotes = hrisSchema.table(
  'meeting_notes',
  {
    id: serial('id').primaryKey(),
    /** DRAFT → PUBLISHED / DISCARDED; PUBLISHED → WITHDRAWN. */
    status: text('status').notNull().default('DRAFT'),
    /** Isian selama draf (judul, tanggal, isi, sasaran, lampiran, tindak lanjut); kosong sesudah terbit. */
    draft: jsonb('draft'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedByAccountId: integer('updated_by_account_id').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
    withdrawnByAccountId: integer('withdrawn_by_account_id'),
    withdrawReason: text('withdraw_reason'),
  },
  (t) => [
    index('meeting_notes_status_idx').on(t.status),
    check('meeting_notes_status', sql`${t.status} in ('DRAFT', 'PUBLISHED', 'WITHDRAWN', 'DISCARDED')`),
    check('meeting_notes_draft', sql`${t.status} <> 'DRAFT' or ${t.draft} is not null`),
    check('meeting_notes_published', sql`(${t.status} in ('PUBLISHED', 'WITHDRAWN')) = (${t.publishedAt} is not null)`),
    check('meeting_notes_withdrawn', sql`${t.status} <> 'WITHDRAWN' or (${t.withdrawnAt} is not null and ${t.withdrawnByAccountId} is not null and btrim(coalesce(${t.withdrawReason}, '')) <> '')`),
  ],
);

export const meetingNoteVersions = hrisSchema.table(
  'meeting_note_versions',
  {
    id: serial('id').primaryKey(),
    noteId: integer('note_id').notNull().references(() => meetingNotes.id),
    version: integer('version').notNull(),
    title: text('title').notNull(),
    metOn: date('met_on', { mode: 'string' }).notNull(),
    body: text('body').notNull(),
    /** `{ kind: 'ALL' | 'OFFICE' }`, `{ kind: 'GROUP', branchIds, positionIds }`, atau `{ kind: 'PEOPLE', employeeIds }`. */
    target: jsonb('target').notNull(),
    /** Bagian yang berubah dari versi sebelumnya (kosong untuk versi 1). */
    changedParts: text('changed_parts').array().notNull().default(sql`'{}'`),
    changeSummary: text('change_summary'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('meeting_note_versions_uq').on(t.noteId, t.version),
    check('meeting_note_versions_text', sql`btrim(${t.title}) <> '' and btrim(${t.body}) <> ''`),
    check('meeting_note_versions_change', sql`(${t.version} = 1) = (${t.changeSummary} is null)`),
  ],
);

/** Berkas yang diunggah lewat Catatan Rapat (foto / PDF) + nama aslinya; hanya ini yang boleh dilampirkan. */
export const meetingNoteUploads = hrisSchema.table('meeting_note_uploads', {
  fileId: uuid('file_id').primaryKey().references(() => files.id),
  fileName: text('file_name').notNull(),
  createdByAccountId: integer('created_by_account_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const meetingNoteFiles = hrisSchema.table(
  'meeting_note_files',
  {
    id: serial('id').primaryKey(),
    versionId: integer('version_id').notNull().references(() => meetingNoteVersions.id),
    seq: smallint('seq').notNull(),
    fileId: uuid('file_id').notNull().references(() => meetingNoteUploads.fileId),
  },
  (t) => [
    uniqueIndex('meeting_note_files_seq_uq').on(t.versionId, t.seq),
    uniqueIndex('meeting_note_files_file_uq').on(t.versionId, t.fileId),
    index('meeting_note_files_file_idx').on(t.fileId),
    check('meeting_note_files_seq', sql`${t.seq} between 1 and 5`),
  ],
);

/** Penerima disalin saat terbit (spec F4-6 §9 no.3). `since_version` = versi pertama yang boleh ia baca. */
export const meetingNoteRecipients = hrisSchema.table(
  'meeting_note_recipients',
  {
    id: serial('id').primaryKey(),
    versionId: integer('version_id').notNull().references(() => meetingNoteVersions.id),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    sinceVersion: integer('since_version').notNull(),
  },
  (t) => [
    uniqueIndex('meeting_note_recipients_uq').on(t.versionId, t.employeeId),
    index('meeting_note_recipients_employee_idx').on(t.employeeId),
  ],
);

/** Tugas tindak lanjut (KIN-28): baris biasa di `hris.tasks` jenis ONCE. */
export const meetingNoteTasks = hrisSchema.table(
  'meeting_note_tasks',
  {
    id: serial('id').primaryKey(),
    noteId: integer('note_id').notNull().references(() => meetingNotes.id),
    taskId: integer('task_id').notNull().references(() => tasks.id),
    addedInVersion: integer('added_in_version').notNull(),
  },
  (t) => [uniqueIndex('meeting_note_tasks_task_uq').on(t.taskId), index('meeting_note_tasks_note_idx').on(t.noteId)],
);

/** Konsep Papan Perubahan Aturan yang lahir dari rapat ini (KIN-87). */
export const meetingNoteRules = hrisSchema.table(
  'meeting_note_rules',
  {
    id: serial('id').primaryKey(),
    noteId: integer('note_id').notNull().references(() => meetingNotes.id),
    announcementDraftId: integer('announcement_draft_id').notNull().references(() => announcementDrafts.id),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('meeting_note_rules_uq').on(t.noteId, t.announcementDraftId)],
);

/** Versi yang sudah dibuka orang itu; hanya untuk tanda Baru / Diubah di layarnya sendiri. */
export const meetingNoteOpens = hrisSchema.table(
  'meeting_note_opens',
  {
    id: serial('id').primaryKey(),
    noteId: integer('note_id').notNull().references(() => meetingNotes.id),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    version: integer('version').notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('meeting_note_opens_uq').on(t.noteId, t.employeeId, t.version)],
);
