import { sql } from 'drizzle-orm';
import { bigint, boolean, check, date, index, integer, serial, smallint, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { branches, positions } from './access';
import { hrisSchema } from './shared';
import { tasks } from './tasks';

// Kinerja › Rapor (spec F4-3 §2, KIN-04 s.d. 08, 52 s.d. 55). Tidak ada baris yang dihapus (KIN-50): kriteria
// dinonaktifkan mulai periode, target dan tanda masuk rapor hanya bertambah (penjaga trigger di migrasi 0069).

/** Daftar Ukuran (KIN-04, 52): diisi migrasi; ukuran baru ditambah lewat pembangunan. */
export const performanceMeasures = hrisSchema.table(
  'performance_measures',
  {
    code: text('code').primaryKey(),
    name: text('name').notNull(),
    formula: text('formula').notNull(),
    rawFields: text('raw_fields').notNull(),
    source: text('source').notNull(),
    /** ACTIVE = bisa dipilih di kriteria; WAITING = menunggu sambungannya dibangun. */
    state: text('state').notNull(),
    waitingNote: text('waiting_note'),
    sortOrder: smallint('sort_order').notNull(),
  },
  (t) => [check('performance_measures_state', sql`${t.state} in ('ACTIVE', 'WAITING')`)],
);

/**
 * Kelompok kriteria per jabatan per cabang (kosong = semua cabang), berlaku mulai awal periode 26 (KIN-05, 55).
 * Yang berlaku di periode P = `from_period` terbesar ≤ P yang belum dihentikan pada P.
 */
export const criteriaGroups = hrisSchema.table(
  'criteria_groups',
  {
    id: serial('id').primaryKey(),
    positionId: integer('position_id').notNull().references(() => positions.id),
    branchId: integer('branch_id').references(() => branches.id),
    fromPeriod: date('from_period', { mode: 'string' }).notNull(),
    reason: text('reason'),
    /** Draf Papan Perubahan Aturan yang disiapkan saat menyimpan (KIN-L07 langkah 3). */
    announcementDraftId: integer('announcement_draft_id'),
    stoppedFromPeriod: date('stopped_from_period', { mode: 'string' }),
    stoppedByAccountId: integer('stopped_by_account_id'),
    stopReason: text('stop_reason'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('criteria_groups_position_idx').on(t.positionId, t.branchId, t.fromPeriod),
    check('criteria_groups_from_26', sql`extract(day from ${t.fromPeriod}) = 26`),
    check('criteria_groups_stop_26', sql`${t.stoppedFromPeriod} is null or extract(day from ${t.stoppedFromPeriod}) = 26`),
    check('criteria_groups_stop_after', sql`${t.stoppedFromPeriod} is null or ${t.stoppedFromPeriod} > ${t.fromPeriod}`),
    check('criteria_groups_stop_complete', sql`(${t.stoppedFromPeriod} is null) = (${t.stoppedByAccountId} is null)`),
  ],
);

/** Ukuran dan bobot satu kelompok; jumlah bobot = 100 (dijaga server + trigger tertunda). */
export const criteriaItems = hrisSchema.table(
  'criteria_items',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id').notNull().references(() => criteriaGroups.id),
    measureCode: text('measure_code').notNull().references(() => performanceMeasures.code),
    weight: smallint('weight').notNull(),
  },
  (t) => [
    uniqueIndex('criteria_items_group_measure_uq').on(t.groupId, t.measureCode),
    check('criteria_items_weight', sql`${t.weight} between 1 and 100`),
  ],
);

/** Target omzet cabang per periode (KIN-L08). Hanya bertambah; yang berlaku = baris terakhir cabang + periode. */
export const salesTargets = hrisSchema.table(
  'sales_targets',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    reason: text('reason'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('sales_targets_branch_period_idx').on(t.branchId, t.periodStart),
    check('sales_targets_amount', sql`${t.amount} > 0`),
    check('sales_targets_period_26', sql`extract(day from ${t.periodStart}) = 26`),
  ],
);

/** Tanda "masuk rapor" bertanggal (spec F4-3 §9 no.6): berlaku mulai periode; yang berlaku = baris terakhir ≤ P. */
export const taskReportMarks = hrisSchema.table(
  'task_report_marks',
  {
    id: serial('id').primaryKey(),
    taskId: integer('task_id').notNull().references(() => tasks.id),
    inReport: boolean('in_report').notNull(),
    fromPeriod: date('from_period', { mode: 'string' }).notNull(),
    reason: text('reason'),
    byAccountId: integer('by_account_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('task_report_marks_task_idx').on(t.taskId, t.fromPeriod),
    check('task_report_marks_period_26', sql`extract(day from ${t.fromPeriod}) = 26`),
  ],
);
