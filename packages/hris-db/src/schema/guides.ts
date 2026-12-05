import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, serial, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { files } from './files';
import { hrisSchema } from './shared';

// Pedoman Lapor (spec F3-5 §2.1, KAR-79): "jenis kasus → lapor ke siapa". Hanya untuk dibaca; tidak mengubah
// penyetuju. Baris tidak dihapus, hanya dinonaktifkan; perubahan tercatat di audit_events (entity report_guide).
export const reportGuides = hrisSchema.table(
  'report_guides',
  {
    id: serial('id').primaryKey(),
    /** Kunci jenis pengajuan (REQUEST_TYPES); kosong = kasus bukan pengajuan (mis. "Mobil mogok"). */
    requestType: text('request_type'),
    caseLabel: text('case_label'),
    reportTo: text('report_to').notNull(),
    sortOrder: integer('sort_order').notNull(),
    active: boolean('active').notNull().default(true),
    /** Kosong hanya untuk isi awal dari migrasi. */
    updatedByAccountId: integer('updated_by_account_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('report_guides_active_type_uq').on(t.requestType).where(sql`${t.active} and ${t.requestType} is not null`),
    index('report_guides_sort_idx').on(t.sortOrder),
    check('report_guides_case_label', sql`${t.requestType} is not null or btrim(coalesce(${t.caseLabel}, '')) <> ''`),
    check('report_guides_report_to_not_blank', sql`btrim(${t.reportTo}) <> ''`),
  ],
);

// Panduan Karyawan (spec F3-5 §3.1, BER-L10/L26). Halaman tidak dihapus, hanya disembunyikan; isinya berversi.
export const guidePages = hrisSchema.table(
  'guide_pages',
  {
    id: serial('id').primaryKey(),
    sortOrder: integer('sort_order').notNull(),
    hidden: boolean('hidden').notNull().default(false),
    /** Halaman tetap yang isinya dihitung kode (mis. 'deduction_rules'); tanpa versi, tidak bisa diubah isinya. */
    builtin: text('builtin'),
    /** Versi yang tampil; kosong hanya untuk halaman tetap. */
    currentVersion: integer('current_version'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('guide_pages_sort_idx').on(t.sortOrder),
    uniqueIndex('guide_pages_builtin_uq').on(t.builtin).where(sql`${t.builtin} is not null`),
    check('guide_pages_version_or_builtin', sql`(${t.builtin} is null) = (${t.currentVersion} is not null)`),
  ],
);

/** Versi isi halaman: tidak pernah diubah atau dihapus (penjaga trigger di migrasi 0064). */
export const guidePageVersions = hrisSchema.table(
  'guide_page_versions',
  {
    id: serial('id').primaryKey(),
    pageId: integer('page_id').notNull().references(() => guidePages.id),
    version: integer('version').notNull(),
    title: text('title').notNull(),
    /** Jabatan sasaran (penanda "untuk: …"); kosong = semua. */
    audiencePositionIds: integer('audience_position_ids').array().notNull().default(sql`'{}'::integer[]`),
    /** Daftar blok heading/paragraph/bullets/image (bukan HTML). */
    blocks: jsonb('blocks').notNull(),
    note: text('note'),
    /** Kosong = "Sistem (isi awal)". */
    createdByAccountId: integer('created_by_account_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('guide_page_versions_page_version_uq').on(t.pageId, t.version),
    check('guide_page_versions_title_not_blank', sql`btrim(${t.title}) <> ''`),
    check('guide_page_versions_blocks_array', sql`jsonb_typeof(${t.blocks}) = 'array'`),
  ],
);

/** Berkas yang diunggah lewat layar Ubah Panduan; hanya ini yang boleh dipakai blok gambar. */
export const guideImages = hrisSchema.table('guide_images', {
  fileId: uuid('file_id').primaryKey().references(() => files.id),
  uploadedByAccountId: integer('uploaded_by_account_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Buku Panduan menu Pengaturan (owner 3 Des 2026): akun yang sudah menutup pop-up "pertama kali buka" per halaman,
// supaya pop-up tidak muncul lagi di perangkat mana pun. Bukan data uang; boleh tumbuh, tidak pernah diubah.
export const guideViews = hrisSchema.table(
  'guide_views',
  {
    accountId: integer('account_id').notNull(),
    guideKey: text('guide_key').notNull(),
    seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('guide_views_account_key').on(t.accountId, t.guideKey)],
);
