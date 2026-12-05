import { sql } from 'drizzle-orm';
import { boolean, check, date, index, integer, jsonb, serial, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { branches, positions } from './access';
import { employees } from './employees';
import { files } from './files';
import { hrisSchema } from './shared';

// Penjualan Promo (spec F4-5): produk promo untuk bonus karyawan per pcs, terpisah dari promo diskon POS.
// Semua tabel hanya bertambah (trigger di migrasi 0073); status laporan hanya maju lewat batal / keputusan.

/** Satu produk promo = satu produk POS (`petshop.products.id`, tanpa FK lintas schema). */
export const promoProducts = hrisSchema.table(
  'promo_products',
  {
    id: serial('id').primaryKey(),
    posProductId: integer('pos_product_id').notNull(),
    /** Salinan nama produk POS saat dibuat. */
    name: text('name').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('promo_products_pos_product_uq').on(t.posProductId),
    check('promo_products_name', sql`btrim(${t.name}) <> ''`),
  ],
);

/**
 * Isi produk promo berlaku per periode gaji (KIN-19): cabang + target, jabatan pelapor, aktif/nonaktif.
 * Versi periode P = `from_period` terbesar ≤ P (sama = id terbesar).
 */
export const promoProductVersions = hrisSchema.table(
  'promo_product_versions',
  {
    id: serial('id').primaryKey(),
    promoProductId: integer('promo_product_id').notNull().references(() => promoProducts.id),
    /** Tanggal 26 awal periode. */
    fromPeriod: date('from_period', { mode: 'string' }).notNull(),
    /** false = nonaktif mulai periode ini. */
    active: boolean('active').notNull(),
    /** Kosong = semua jabatan yang punya hak lapor promo. */
    positionIds: integer('position_ids').array().notNull(),
    reason: text('reason').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('promo_product_versions_product_idx').on(t.promoProductId, t.fromPeriod),
    check('promo_product_versions_period', sql`extract(day from ${t.fromPeriod}) = 26`),
  ],
);

export const promoVersionTargets = hrisSchema.table(
  'promo_version_targets',
  {
    id: serial('id').primaryKey(),
    versionId: integer('version_id').notNull().references(() => promoProductVersions.id),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    targetPcs: integer('target_pcs').notNull(),
  },
  (t) => [
    uniqueIndex('promo_version_targets_uq').on(t.versionId, t.branchId),
    check('promo_version_targets_pcs', sql`${t.targetPcs} > 0`),
  ],
);

/** Dua tarif per pcs (Pemilik/GM, KIN-20, 65). Tanpa baris yang berlaku = Menunggu tarif. */
export const promoRateVersions = hrisSchema.table(
  'promo_rate_versions',
  {
    id: serial('id').primaryKey(),
    promoProductId: integer('promo_product_id').notNull().references(() => promoProducts.id),
    fromPeriod: date('from_period', { mode: 'string' }).notNull(),
    rateMet: integer('rate_met').notNull(),
    rateUnmet: integer('rate_unmet').notNull(),
    reason: text('reason').notNull(),
    announcementDraftId: integer('announcement_draft_id'),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('promo_rate_versions_product_idx').on(t.promoProductId, t.fromPeriod),
    check('promo_rate_versions_period', sql`extract(day from ${t.fromPeriod}) = 26`),
    check('promo_rate_versions_rates', sql`${t.rateMet} > 0 and ${t.rateUnmet} >= 0 and ${t.rateUnmet} <= ${t.rateMet}`),
  ],
);

/** Laporan penjualan promo seorang karyawan (KIN-21 s.d. 24, 66 s.d. 68). */
export const promoSalesReports = hrisSchema.table(
  'promo_sales_reports',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    promoProductId: integer('promo_product_id').notNull().references(() => promoProducts.id),
    /** Penempatan pelapor pada tanggal nota. */
    branchId: integer('branch_id').notNull().references(() => branches.id),
    positionId: integer('position_id').notNull().references(() => positions.id),
    receiptOn: date('receipt_on', { mode: 'string' }).notNull(),
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    /** Nota POS yang dipilih; kosong bila nomor diketik dan tidak ditemukan saat lapor. */
    posTransactionId: integer('pos_transaction_id'),
    /** Nomor nota huruf besar tanpa spasi. */
    receiptNo: text('receipt_no').notNull(),
    qtyClaimed: integer('qty_claimed').notNull(),
    /** Lewat batas hari lapor: bonus dipotong (F4-5b). */
    late: boolean('late').notNull(),
    /**
     * Hadir (absen masuk) pada tanggal nota menurut Kehadiran, dibaca saat lapor; kosong = jabatan tanpa absen QR atau
     * hari belum ditentukan. false → tanda "Pelapor tidak bertugas di cabang itu hari itu" (spec F4-5 §9 no.9).
     */
    presentOnReceiptDay: boolean('present_on_receipt_day'),
    photoFileId: uuid('photo_file_id').references(() => files.id),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    /** PENDING / APPROVED / REJECTED / CANCELLED. */
    status: text('status').notNull().default('PENDING'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  },
  (t) => [
    index('promo_sales_reports_employee_idx').on(t.employeeId, t.receiptOn),
    index('promo_sales_reports_product_idx').on(t.promoProductId, t.periodStart, t.branchId),
    // Penjaga dobel semua pelapor (KIN-23, 68): Ditolak / Dibatalkan membebaskan nota + produk itu.
    uniqueIndex('promo_sales_reports_receipt_uq').on(t.receiptNo, t.promoProductId).where(sql`${t.status} in ('PENDING', 'APPROVED')`),
    check('promo_sales_reports_status', sql`${t.status} in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')`),
    check('promo_sales_reports_qty', sql`${t.qtyClaimed} > 0`),
    check('promo_sales_reports_receipt_no', sql`btrim(${t.receiptNo}) <> ''`),
    check('promo_sales_reports_period', sql`extract(day from ${t.periodStart}) = 26 and ${t.receiptOn} >= ${t.periodStart}`),
    check('promo_sales_reports_cancel', sql`(${t.status} = 'CANCELLED') = (${t.cancelledAt} is not null)`),
  ],
);

/** Keputusan pemeriksa, satu per laporan dan final (KIN-69, spec F4-5 §9 no.8). Klaim awal tetap di laporan. */
export const promoReportDecisions = hrisSchema.table(
  'promo_report_decisions',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id').notNull().references(() => promoSalesReports.id),
    /** APPROVE / CORRECT / REJECT. */
    decision: text('decision').notNull(),
    /** Pcs disetujui (REJECT = 0). */
    qtyApproved: integer('qty_approved').notNull(),
    reason: text('reason'),
    /** Tanda cocok nota saat diputuskan. */
    flags: jsonb('flags').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('promo_report_decisions_report_uq').on(t.reportId),
    check('promo_report_decisions_decision', sql`${t.decision} in ('APPROVE', 'CORRECT', 'REJECT')`),
    check('promo_report_decisions_qty', sql`${t.qtyApproved} >= 0 and (${t.decision} <> 'REJECT' or ${t.qtyApproved} = 0) and (${t.decision} <> 'APPROVE' or ${t.qtyApproved} > 0)`),
    check('promo_report_decisions_reason', sql`${t.decision} = 'APPROVE' or btrim(coalesce(${t.reason}, '')) <> ''`),
  ],
);

/**
 * Capaian promo yang dipastikan per produk + cabang + periode (F4-5b, KIN-70): disalin saat Pastikan dan tidak
 * berubah sesudahnya (susulan tidak mengubah tercapai). Tarif yang dipakai disalin dari versi tarif periode itu.
 */
export const promoAchievements = hrisSchema.table(
  'promo_achievements',
  {
    id: serial('id').primaryKey(),
    promoProductId: integer('promo_product_id').notNull().references(() => promoProducts.id),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    targetPcs: integer('target_pcs').notNull(),
    approvedPcs: integer('approved_pcs').notNull(),
    met: boolean('met').notNull(),
    rateMet: integer('rate_met').notNull(),
    rateUnmet: integer('rate_unmet').notNull(),
    /** Tarif per pcs yang berlaku untuk laporan cabang itu (= rate_met bila tercapai, rate_unmet bila belum). */
    rateUsed: integer('rate_used').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('promo_achievements_uq').on(t.promoProductId, t.branchId, t.periodStart),
    index('promo_achievements_period_idx').on(t.periodStart, t.branchId),
    check('promo_achievements_period', sql`extract(day from ${t.periodStart}) = 26`),
    check('promo_achievements_pcs', sql`${t.targetPcs} > 0 and ${t.approvedPcs} >= 0`),
    check('promo_achievements_met', sql`${t.met} = (${t.approvedPcs} >= ${t.targetPcs})`),
    check('promo_achievements_rate', sql`${t.rateUsed} = (case when ${t.met} then ${t.rateMet} else ${t.rateUnmet} end)`),
  ],
);
