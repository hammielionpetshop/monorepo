import { sql } from 'drizzle-orm';
import { boolean, check, date, doublePrecision, index, integer, jsonb, serial, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { branches, positions } from './access';
import { employees } from './employees';
import { files } from './files';
import { hrisSchema } from './shared';

// Kinerja › Tugas rutin (spec F4-1 §2, KIN-27 s.d. 37). Tidak ada baris yang dihapus (KIN-50); judul dan tugas
// berversi, laporan hanya maju statusnya (penjaga trigger di migrasi 0065).

/** Master Judul (KIN-29, 72): identitas judul; isinya di versi. */
export const taskTitles = hrisSchema.table('task_titles', {
  id: serial('id').primaryKey(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const taskTitleVersions = hrisSchema.table(
  'task_title_versions',
  {
    id: serial('id').primaryKey(),
    titleId: integer('title_id').notNull().references(() => taskTitles.id),
    version: integer('version').notNull(),
    name: text('name').notNull(),
    /** Kebutuhan foto bawaan: NONE / ONE / BEFORE_AFTER. */
    photoNeed: text('photo_need').notNull(),
    howTo: text('how_to'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('task_title_versions_title_version_uq').on(t.titleId, t.version),
    check('task_title_versions_name_not_blank', sql`btrim(${t.name}) <> ''`),
    check('task_title_versions_photo_need', sql`${t.photoNeed} in ('NONE', 'ONE', 'BEFORE_AFTER')`),
  ],
);

/** Tugas rutin (KIN-28): dihentikan "mulai tanggal", tidak dihapus. Judul/kebutuhan foto di versi. */
export const tasks = hrisSchema.table(
  'tasks',
  {
    id: serial('id').primaryKey(),
    /** DAILY / WEEKLY (Senin–Minggu) / PERIOD (26–25) / ONCE (sekali jalan bertenggat, F4-1b). */
    kind: text('kind').notNull(),
    /** INDIVIDUAL / TEAM (satu PIC per cabang, KIN-37). */
    mode: text('mode').notNull(),
    inReport: boolean('in_report').notNull().default(false),
    startsOn: date('starts_on').notNull(),
    stoppedFrom: date('stopped_from'),
    stoppedByAccountId: integer('stopped_by_account_id'),
    stopReason: text('stop_reason'),
    /** Tenggat tugas sekali jalan (wajib untuk ONCE, kosong untuk rutin). Perubahannya berjejak di `task_due_changes`. */
    dueDate: date('due_date'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('tasks_kind', sql`${t.kind} in ('DAILY', 'WEEKLY', 'PERIOD', 'ONCE')`),
    check('tasks_due_once', sql`(${t.kind} = 'ONCE') = (${t.dueDate} is not null)`),
    check('tasks_mode', sql`${t.mode} in ('INDIVIDUAL', 'TEAM')`),
    check('tasks_stop_after_start', sql`${t.stoppedFrom} is null or ${t.stoppedFrom} >= ${t.startsOn}`),
    check('tasks_stop_complete', sql`(${t.stoppedFrom} is null) = (${t.stoppedByAccountId} is null)`),
  ],
);

/** Versi tugas (KIN-29): judul dan kebutuhan foto berlaku mulai tanggal; laporan menyimpan versinya. */
export const taskVersions = hrisSchema.table(
  'task_versions',
  {
    id: serial('id').primaryKey(),
    taskId: integer('task_id').notNull().references(() => tasks.id),
    version: integer('version').notNull(),
    titleVersionId: integer('title_version_id').notNull().references(() => taskTitleVersions.id),
    photoNeed: text('photo_need').notNull(),
    effectiveFrom: date('effective_from').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('task_versions_task_version_uq').on(t.taskId, t.version),
    check('task_versions_photo_need', sql`${t.photoNeed} in ('NONE', 'ONE', 'BEFORE_AFTER')`),
  ],
);

/** Sasaran tugas rutin: jabatan per cabang (KIN-32). Mengganti sasaran = hentikan lalu buat tugas baru. */
export const taskTargets = hrisSchema.table(
  'task_targets',
  {
    id: serial('id').primaryKey(),
    taskId: integer('task_id').notNull().references(() => tasks.id),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    positionId: integer('position_id').notNull().references(() => positions.id),
  },
  (t) => [uniqueIndex('task_targets_uq').on(t.taskId, t.branchId, t.positionId)],
);

/** PIC tugas tim per cabang, bertanggal berlaku (KIN-28, 37). Baris terbaru per tanggal yang berlaku. */
export const taskPics = hrisSchema.table(
  'task_pics',
  {
    id: serial('id').primaryKey(),
    taskId: integer('task_id').notNull().references(() => tasks.id),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    effectiveFrom: date('effective_from').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('task_pics_task_branch_idx').on(t.taskId, t.branchId, t.effectiveFrom)],
);

/**
 * Laporan tugas (KIN-34 s.d. 37). Status hanya maju: WAITING_AFTER → DONE / FALLEN / CANCELLED, DONE → CANCELLED
 * di hari yang sama. Isi laporan tidak bisa diubah siapa pun (penjaga trigger).
 */
export const taskReports = hrisSchema.table(
  'task_reports',
  {
    id: serial('id').primaryKey(),
    taskId: integer('task_id').notNull().references(() => tasks.id),
    taskVersion: integer('task_version').notNull(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    workDate: date('work_date').notNull(),
    reporterId: integer('reporter_id').notNull().references(() => employees.id),
    /** Laporan tim untuk cabangnya (KIN-37). */
    team: boolean('team').notNull().default(false),
    /** Tugas sekali jalan: PROGRESS (lapor progres) / FINAL (laporan akhir). Kosong untuk tugas rutin. */
    stage: text('stage'),
    status: text('status').notNull(),
    beforeAt: timestamp('before_at', { withTimezone: true }),
    doneAt: timestamp('done_at', { withTimezone: true }),
    note: text('note'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    accuracyM: doublePrecision('accuracy_m'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    fallenAt: timestamp('fallen_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('task_reports_task_date_idx').on(t.taskId, t.workDate),
    index('task_reports_reporter_date_idx').on(t.reporterId, t.workDate),
    uniqueIndex('task_reports_one_waiting_uq').on(t.taskId, t.reporterId).where(sql`${t.status} = 'WAITING_AFTER' and not ${t.team}`),
    uniqueIndex('task_reports_one_team_uq').on(t.taskId, t.branchId, t.workDate).where(sql`${t.team} and ${t.stage} is null and ${t.status} in ('WAITING_AFTER', 'DONE')`),
    uniqueIndex('task_reports_one_team_waiting_uq').on(t.taskId, t.branchId).where(sql`${t.team} and ${t.stage} is not null and ${t.status} = 'WAITING_AFTER'`),
    check('task_reports_stage', sql`${t.stage} is null or ${t.stage} in ('PROGRESS', 'FINAL')`),
    check('task_reports_status', sql`${t.status} in ('WAITING_AFTER', 'DONE', 'FALLEN', 'CANCELLED')`),
    check('task_reports_done_at', sql`${t.status} <> 'DONE' or ${t.doneAt} is not null`),
    check('task_reports_location_pair', sql`(${t.latitude} is null) = (${t.longitude} is null)`),
  ],
);

/** Foto laporan (KIN-35): cap aplikasi saat memotret + jam terima server. Tidak diubah/dihapus. */
export const taskReportPhotos = hrisSchema.table(
  'task_report_photos',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id').notNull().references(() => taskReports.id),
    /** BEFORE / AFTER (rangkaian) atau ONE (satu foto). */
    stage: text('stage').notNull(),
    seq: smallint('seq').notNull(),
    fileId: uuid('file_id').notNull().references(() => files.id),
    takenAt: timestamp('taken_at', { withTimezone: true }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    /** Sidik gambar dHash 64-bit (16 heksa) dari HP saat memotret (spec F4-2 §6); kosong untuk foto lama. */
    dhash: text('dhash'),
  },
  (t) => [
    uniqueIndex('task_report_photos_uq').on(t.reportId, t.stage, t.seq),
    uniqueIndex('task_report_photos_file_uq').on(t.fileId),
    check('task_report_photos_stage', sql`${t.stage} in ('BEFORE', 'AFTER', 'ONE')`),
    check('task_report_photos_dhash', sql`${t.dhash} is null or ${t.dhash} ~ '^[0-9a-f]{16}$'`),
  ],
);

/** Sasaran tugas sekali jalan berupa orang tertentu (spec F4-1 §6); cabang = penempatannya saat tugas dibuat. */
export const taskTargetPeople = hrisSchema.table(
  'task_target_people',
  {
    id: serial('id').primaryKey(),
    taskId: integer('task_id').notNull().references(() => tasks.id),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    branchId: integer('branch_id').notNull().references(() => branches.id),
  },
  (t) => [uniqueIndex('task_target_people_uq').on(t.taskId, t.employeeId)],
);

/** Periksa Laporan Akhir (KIN-L25, KIN-49): Setuju / Minta revisi, satu keputusan per laporan akhir, tidak diubah. */
export const taskFinalReviews = hrisSchema.table(
  'task_final_reviews',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id').notNull().references(() => taskReports.id),
    /** APPROVED / REVISION. */
    decision: text('decision').notNull(),
    note: text('note'),
    reviewerAccountId: integer('reviewer_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('task_final_reviews_report_uq').on(t.reportId),
    check('task_final_reviews_decision', sql`${t.decision} in ('APPROVED', 'REVISION')`),
    check('task_final_reviews_revision_note', sql`${t.decision} <> 'REVISION' or btrim(coalesce(${t.note}, '')) <> ''`),
  ],
);

/** Jejak ubah tenggat tugas sekali jalan (spec F4-1 §6): lama, baru, oleh, alasan wajib. */
export const taskDueChanges = hrisSchema.table(
  'task_due_changes',
  {
    id: serial('id').primaryKey(),
    taskId: integer('task_id').notNull().references(() => tasks.id),
    oldDue: date('old_due').notNull(),
    newDue: date('new_due').notNull(),
    reason: text('reason').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('task_due_changes_task_idx').on(t.taskId),
    check('task_due_changes_reason_not_blank', sql`btrim(${t.reason}) <> ''`),
  ],
);

// ---- Kerapian rak (spec F4-2 §2, KIN-43, 82, 83) ----

/** Rak per cabang (Gudang dihitung cabang). Dihentikan "mulai tanggal", tidak dihapus. Penanggung jawab & jadwal di versi. */
export const racks = hrisSchema.table(
  'racks',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    name: text('name').notNull(),
    stoppedFrom: date('stopped_from'),
    stoppedByAccountId: integer('stopped_by_account_id'),
    stopReason: text('stop_reason'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('racks_branch_idx').on(t.branchId),
    check('racks_name_not_blank', sql`btrim(${t.name}) <> ''`),
    check('racks_stop_complete', sql`(${t.stoppedFrom} is null) = (${t.stoppedByAccountId} is null)`),
  ],
);

/** Versi rak (KIN-82): penanggung jawab (boleh kosong) + jadwal, berlaku mulai tanggal. Tidak diubah. */
export const rackVersions = hrisSchema.table(
  'rack_versions',
  {
    id: serial('id').primaryKey(),
    rackId: integer('rack_id').notNull().references(() => racks.id),
    version: integer('version').notNull(),
    picEmployeeId: integer('pic_employee_id').references(() => employees.id),
    /** EVERY_WORKDAY (tiap hari kerja) / PER_WEEK (N kali seminggu). */
    scheduleKind: text('schedule_kind').notNull(),
    perWeek: smallint('per_week'),
    effectiveFrom: date('effective_from').notNull(),
    reason: text('reason'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('rack_versions_rack_version_uq').on(t.rackId, t.version),
    index('rack_versions_rack_from_idx').on(t.rackId, t.effectiveFrom),
    check('rack_versions_schedule', sql`${t.scheduleKind} in ('EVERY_WORKDAY', 'PER_WEEK')`),
    check('rack_versions_per_week', sql`(${t.scheduleKind} = 'PER_WEEK') = (${t.perWeek} is not null) and (${t.perWeek} is null or ${t.perWeek} between 1 and 6)`),
  ],
);

/**
 * Laporan rak (KIN-83): selalu foto sebelum + sesudah. Status hanya maju seperti laporan tugas (penjaga trigger):
 * WAITING_AFTER → DONE / FALLEN / CANCELLED, DONE → CANCELLED di hari yang sama.
 */
export const rackReports = hrisSchema.table(
  'rack_reports',
  {
    id: serial('id').primaryKey(),
    rackId: integer('rack_id').notNull().references(() => racks.id),
    rackVersion: integer('rack_version').notNull(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    workDate: date('work_date').notNull(),
    reporterId: integer('reporter_id').notNull().references(() => employees.id),
    status: text('status').notNull(),
    beforeAt: timestamp('before_at', { withTimezone: true }).notNull(),
    doneAt: timestamp('done_at', { withTimezone: true }),
    note: text('note'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    accuracyM: doublePrecision('accuracy_m'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    fallenAt: timestamp('fallen_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('rack_reports_rack_date_idx').on(t.rackId, t.workDate),
    index('rack_reports_reporter_date_idx').on(t.reporterId, t.workDate),
    uniqueIndex('rack_reports_one_waiting_uq').on(t.rackId, t.reporterId).where(sql`${t.status} = 'WAITING_AFTER'`),
    check('rack_reports_status', sql`${t.status} in ('WAITING_AFTER', 'DONE', 'FALLEN', 'CANCELLED')`),
    check('rack_reports_done_at', sql`${t.status} <> 'DONE' or ${t.doneAt} is not null`),
    check('rack_reports_location_pair', sql`(${t.latitude} is null) = (${t.longitude} is null)`),
  ],
);

/** Foto laporan rak: BEFORE / AFTER, cap aplikasi + jam terima server. Tidak diubah/dihapus. */
export const rackReportPhotos = hrisSchema.table(
  'rack_report_photos',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id').notNull().references(() => rackReports.id),
    stage: text('stage').notNull(),
    seq: smallint('seq').notNull(),
    fileId: uuid('file_id').notNull().references(() => files.id),
    takenAt: timestamp('taken_at', { withTimezone: true }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    /** Sidik gambar dHash 64-bit (16 heksa) dari HP saat memotret (spec F4-2 §6); kosong untuk foto lama. */
    dhash: text('dhash'),
  },
  (t) => [
    uniqueIndex('rack_report_photos_uq').on(t.reportId, t.stage, t.seq),
    uniqueIndex('rack_report_photos_file_uq').on(t.fileId),
    check('rack_report_photos_stage', sql`${t.stage} in ('BEFORE', 'AFTER')`),
    check('rack_report_photos_dhash', sql`${t.dhash} is null or ${t.dhash} ~ '^[0-9a-f]{16}$'`),
  ],
);

// ---- Penjagaan laporan (spec F4-2 §6–§7, KIN-39, 40, 79, 80) ----

/** Tanda janggal laporan tugas/rak, dinilai server saat laporan selesai. Tidak menggugurkan; tidak diubah/dihapus. */
export const reportFlags = hrisSchema.table(
  'report_flags',
  {
    id: serial('id').primaryKey(),
    /** TASK (task_reports) / RACK (rack_reports). */
    reportKind: text('report_kind').notNull(),
    reportId: integer('report_id').notNull(),
    /** SAME_PHOTO / SIMILAR_PHOTO / OUTSIDE_RADIUS / NO_LOCATION / OUTSIDE_SHIFT. */
    kind: text('kind').notNull(),
    /** Laporan pembanding, jarak (m), menit di luar shift. */
    detail: jsonb('detail').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('report_flags_uq').on(t.reportKind, t.reportId, t.kind),
    check('report_flags_report_kind', sql`${t.reportKind} in ('TASK', 'RACK')`),
    check('report_flags_kind', sql`${t.kind} in ('SAME_PHOTO', 'SIMILAR_PHOTO', 'OUTSIDE_RADIUS', 'NO_LOCATION', 'OUTSIDE_SHIFT')`),
  ],
);

/**
 * Keputusan per laporan (KIN-40, 80): hanya bertambah; status berlaku = baris terakhir. KEEP = Biarkan sah,
 * PROPOSE_INVALID = usul kepala cabang, INVALID = ditetapkan HR/Pemilik/GM, REVOKE_INVALID = tolak usulan / cabut.
 */
export const reportDecisions = hrisSchema.table(
  'report_decisions',
  {
    id: serial('id').primaryKey(),
    reportKind: text('report_kind').notNull(),
    reportId: integer('report_id').notNull(),
    decision: text('decision').notNull(),
    reason: text('reason'),
    byAccountId: integer('by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('report_decisions_report_idx').on(t.reportKind, t.reportId, t.id),
    check('report_decisions_report_kind', sql`${t.reportKind} in ('TASK', 'RACK')`),
    check('report_decisions_decision', sql`${t.decision} in ('KEEP', 'PROPOSE_INVALID', 'INVALID', 'REVOKE_INVALID')`),
    check('report_decisions_reason', sql`${t.decision} = 'KEEP' or btrim(coalesce(${t.reason}, '')) <> ''`),
  ],
);

/** Foto laporan tugas/rak yang isinya sudah dibuang (masa simpan sesudah rapor ditetapkan, spec F4-3 §7, migrasi 0070). */
export const taskPhotoPurges = hrisSchema.table('task_photo_purges', {
  fileId: uuid('file_id').primaryKey(),
  purgedAt: timestamp('purged_at', { withTimezone: true }).notNull().defaultNow(),
});
