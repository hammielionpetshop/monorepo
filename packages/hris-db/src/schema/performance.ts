import { sql } from 'drizzle-orm';
import { bigint, boolean, check, date, index, integer, jsonb, numeric, serial, smallint, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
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

// ---- Tetapkan & koreksi (spec F4-3 §6–§7, migrasi 0070). Semua hanya bertambah (trigger). ----

/**
 * Rapor yang ditetapkan (KIN-09): salinan hitungan saat Tetapkan. Versi 1 = FINAL; Catatan Koreksi menambah versi
 * CORRECTED. Yang berlaku = versi terbesar orang + periode.
 */
export const performanceReports = hrisSchema.table(
  'performance_reports',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').notNull(),
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    version: smallint('version').notNull(),
    stage: text('stage').notNull(),
    groupId: integer('group_id').notNull().references(() => criteriaGroups.id),
    /** Kalimat kelompok kriteria yang dipakai dan sebabnya (tempat paling lama). */
    groupReason: text('group_reason').notNull(),
    positionId: integer('position_id').notNull().references(() => positions.id),
    /** Cabang kelompok kriteria = cabang ukuran omzet. */
    branchId: integer('branch_id').notNull().references(() => branches.id),
    fullPeriod: boolean('full_period').notNull(),
    /** Kosong = belum ada data (KIN-55). */
    overall: numeric('overall', { precision: 7, scale: 3 }),
    /** Hal yang belum diputuskan saat ditetapkan (rapor bertanda). */
    flags: jsonb('flags').notNull(),
    finalizedByAccountId: integer('finalized_by_account_id').notNull(),
    finalizedAt: timestamp('finalized_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('performance_reports_version_uq').on(t.employeeId, t.periodStart, t.version),
    index('performance_reports_period_idx').on(t.periodStart),
    check('performance_reports_stage', sql`${t.stage} in ('FINAL', 'CORRECTED')`),
    check('performance_reports_stage_version', sql`(${t.stage} = 'FINAL') = (${t.version} = 1)`),
    check('performance_reports_period_26', sql`extract(day from ${t.periodStart}) = 26`),
  ],
);

export const performanceReportLines = hrisSchema.table(
  'performance_report_lines',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id').notNull().references(() => performanceReports.id),
    measureCode: text('measure_code').notNull().references(() => performanceMeasures.code),
    weight: smallint('weight').notNull(),
    weightUsed: numeric('weight_used', { precision: 7, scale: 3 }),
    percent: numeric('percent', { precision: 7, scale: 3 }),
    raw: jsonb('raw').notNull(),
    sentence: text('sentence').notNull(),
    noData: boolean('no_data').notNull(),
  },
  (t) => [uniqueIndex('performance_report_lines_uq').on(t.reportId, t.measureCode)],
);

/** Salinan hitungan jatah tugas/rak saat ditetapkan (KIN-09). `kind` TASK / RACK. */
export const performanceSlotCounts = hrisSchema.table(
  'performance_slot_counts',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id').notNull().references(() => performanceReports.id),
    kind: text('kind').notNull(),
    sourceId: integer('source_id').notNull(),
    name: text('name').notNull(),
    quota: integer('quota').notNull(),
    done: integer('done').notNull(),
    fallen: integer('fallen').notNull(),
  },
  (t) => [
    uniqueIndex('performance_slot_counts_uq').on(t.reportId, t.kind, t.sourceId),
    check('performance_slot_counts_kind', sql`${t.kind} in ('TASK', 'RACK')`),
  ],
);

/** Catatan Koreksi (KIN-10, 57): versi lama tetap, versi baru bertaut. */
export const performanceCorrections = hrisSchema.table(
  'performance_corrections',
  {
    id: serial('id').primaryKey(),
    oldReportId: integer('old_report_id').notNull().references(() => performanceReports.id),
    newReportId: integer('new_report_id').notNull().references(() => performanceReports.id),
    cause: text('cause').notNull(),
    reason: text('reason').notNull(),
    byAccountId: integer('by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('performance_corrections_new_uq').on(t.newReportId),
    check('performance_corrections_cause', sql`${t.cause} in ('ATTENDANCE', 'CASHIER', 'INVALID_REVOKED', 'OTHER')`),
    check('performance_corrections_reason', sql`char_length(${t.reason}) >= 15`),
  ],
);

// ---- Bonus Terukur (spec F4-4 §3, migrasi 0071, KIN-13 s.d. 16, 59). Tidak dihapus; isi aturan berubah lewat versi baru. ----

/** Satu aturan Bonus Terukur. Dihentikan sekali (berhenti mulai tanggal); isinya ada di versi. */
export const measuredBonusRules = hrisSchema.table(
  'measured_bonus_rules',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    stoppedFrom: date('stopped_from', { mode: 'string' }),
    stoppedByAccountId: integer('stopped_by_account_id'),
    stopReason: text('stop_reason'),
    stopAnnouncementDraftId: integer('stop_announcement_draft_id'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('measured_bonus_rules_name', sql`btrim(${t.name}) <> ''`),
    check('measured_bonus_rules_stop_complete', sql`(${t.stoppedFrom} is null) = (${t.stoppedByAccountId} is null)`),
  ],
);

/**
 * Versi aturan bertanggal berlaku (WAJ-04). Yang berlaku pada tanggal D = `from_date` terbesar ≤ D (sama = id terbesar).
 * Per hari memakai versi hari itu; per periode / berturut-turut memakai versi tanggal 25.
 */
export const measuredBonusRuleVersions = hrisSchema.table(
  'measured_bonus_rule_versions',
  {
    id: serial('id').primaryKey(),
    ruleId: integer('rule_id').notNull().references(() => measuredBonusRules.id),
    /** Kode angka dari Daftar Angka (rules/measured-bonus.ts). */
    metricCode: text('metric_code').notNull(),
    comparator: text('comparator').notNull(),
    threshold: numeric('threshold', { precision: 14, scale: 1, mode: 'number' }).notNull(),
    span: text('span').notNull(),
    streakPeriods: smallint('streak_periods'),
    amount: integer('amount').notNull(),
    fund: text('fund').notNull(),
    positionIds: integer('position_ids').array().notNull(),
    branchId: integer('branch_id').references(() => branches.id),
    fromDate: date('from_date', { mode: 'string' }).notNull(),
    reason: text('reason').notNull(),
    announcementDraftId: integer('announcement_draft_id'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('measured_bonus_rule_versions_rule_idx').on(t.ruleId, t.fromDate),
    check('measured_bonus_rule_versions_comparator', sql`${t.comparator} in ('LTE', 'LT', 'EQ', 'GTE')`),
    check('measured_bonus_rule_versions_span', sql`${t.span} in ('DAY', 'PERIOD', 'STREAK')`),
    check('measured_bonus_rule_versions_streak', sql`(${t.span} = 'STREAK') = (${t.streakPeriods} is not null) and (${t.streakPeriods} is null or ${t.streakPeriods} between 2 and 12)`),
    check('measured_bonus_rule_versions_amount', sql`${t.amount} > 0`),
    check('measured_bonus_rule_versions_fund', sql`${t.fund} in ('OFFICE', 'DISCIPLINE_FUND')`),
    check('measured_bonus_rule_versions_positions', sql`cardinality(${t.positionIds}) >= 1`),
    check('measured_bonus_rule_versions_threshold', sql`${t.threshold} >= 0`),
  ],
);

/**
 * Hasil resmi Bonus Terukur (spec F4-4 §6): dinilai saat rapor Ditetapkan / dikoreksi, hanya bertambah. Hasil yang
 * digantikan koreksi diberi `superseded_by` (satu-satunya kolom yang boleh diisi sesudahnya).
 */
export const measuredBonusResults = hrisSchema.table(
  'measured_bonus_results',
  {
    id: serial('id').primaryKey(),
    ruleId: integer('rule_id').notNull().references(() => measuredBonusRules.id),
    /** Versi tanggal 25 (per periode / berturut-turut) atau versi terakhir yang dipakai (per hari). */
    versionId: integer('version_id').notNull().references(() => measuredBonusRuleVersions.id),
    employeeId: integer('employee_id').notNull(),
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    reportId: integer('report_id').notNull().references(() => performanceReports.id),
    span: text('span').notNull(),
    /** MET / NOT_MET / NO_DATA / NOT_ELIGIBLE (sama dengan perkiraan). */
    status: text('status').notNull(),
    met: boolean('met').notNull(),
    daysMet: smallint('days_met'),
    streakCount: smallint('streak_count'),
    /** Bonus lahir (per hari: ≥ 1 hari terpenuhi; berturut-turut: hitungan mencapai N). */
    awarded: boolean('awarded').notNull(),
    amount: integer('amount').notNull(),
    fund: text('fund').notNull(),
    evidence: jsonb('evidence').notNull(),
    supersededBy: integer('superseded_by'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('measured_bonus_results_uq').on(t.ruleId, t.employeeId, t.periodStart, t.reportId),
    index('measured_bonus_results_person_idx').on(t.employeeId, t.ruleId, t.periodStart),
    index('measured_bonus_results_period_idx').on(t.periodStart),
    check('measured_bonus_results_span', sql`${t.span} in ('DAY', 'PERIOD', 'STREAK')`),
    check('measured_bonus_results_status', sql`${t.status} in ('MET', 'NOT_MET', 'NO_DATA', 'NOT_ELIGIBLE')`),
    check('measured_bonus_results_amount', sql`${t.amount} >= 0 and (${t.awarded} or ${t.amount} = 0)`),
    check('measured_bonus_results_fund', sql`${t.fund} in ('OFFICE', 'DISCIPLINE_FUND')`),
    check('measured_bonus_results_period_26', sql`extract(day from ${t.periodStart}) = 26`),
  ],
);

/** Rincian hari hasil per hari (KIN-60): angka, lolos/tidak, versi hari itu. */
export const measuredBonusResultDays = hrisSchema.table(
  'measured_bonus_result_days',
  {
    id: serial('id').primaryKey(),
    resultId: integer('result_id').notNull().references(() => measuredBonusResults.id),
    day: date('day', { mode: 'string' }).notNull(),
    value: numeric('value', { precision: 14, scale: 1, mode: 'number' }).notNull(),
    met: boolean('met').notNull(),
    amount: integer('amount').notNull(),
    versionId: integer('version_id').notNull().references(() => measuredBonusRuleVersions.id),
  },
  (t) => [uniqueIndex('measured_bonus_result_days_uq').on(t.resultId, t.day)],
);
