import { sql } from 'drizzle-orm';
import {
  boolean, check, date, index, integer, jsonb, serial, smallint, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import { gender } from './employees';
import { files } from './files';
import { hrisSchema } from './shared';

// Modul Pelamar Kerja (permintaan owner 2026-12-07). Pelamar mengisi lewat link/QR umum tanpa akun.

export const jobApplicationStatus = hrisSchema.enum('job_application_status', ['NEW', 'INTERVIEW', 'ACCEPTED', 'REJECTED']);

/**
 * Pengaturan lowongan: satu baris. Semua isi halaman penjelasan diatur Owner/GM (tidak ada angka di kode).
 * `training_wages` = gaji tiap bulan training (rupiah utuh), panjangnya = `training_months`.
 */
export const jobPosting = hrisSchema.table(
  'job_posting',
  {
    id: smallint('id').primaryKey(),
    opensOn: date('opens_on'),
    closesOn: date('closes_on'),
    positions: text('positions').array().notNull().default(sql`'{}'::text[]`),
    operatingHours: text('operating_hours').notNull().default(''),
    trainingMonths: smallint('training_months').notNull().default(0),
    trainingWages: integer('training_wages').array().notNull().default(sql`'{}'::integer[]`),
    trainingBonus: integer('training_bonus').notNull().default(0),
    notes: text('notes').notNull().default(''),
    /** Lowongan dibuka untuk: ALL, FEMALE, atau MALE. Pelamar lain tetap boleh melamar dan diberi tahu di akhir. */
    genderPreference: text('gender_preference').notNull().default('ALL'),
    updatedByAccountId: integer('updated_by_account_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('job_posting_single_row', sql`${t.id} = 1`),
    check('job_posting_dates_order', sql`${t.opensOn} is null or ${t.closesOn} is null or ${t.opensOn} <= ${t.closesOn}`),
    check('job_posting_training_months_range', sql`${t.trainingMonths} between 0 and 24`),
    check('job_posting_wages_match_months', sql`coalesce(array_length(${t.trainingWages}, 1), 0) = ${t.trainingMonths}`),
    check('job_posting_bonus_not_negative', sql`${t.trainingBonus} >= 0`),
    check('job_posting_gender_preference', sql`${t.genderPreference} in ('ALL', 'FEMALE', 'MALE')`),
  ],
);

/**
 * Lamaran. `phone` = nomor WhatsApp bentuk baku (08…); pelamar cek status dengan nomor WA + tanggal lahir.
 * `experiences` = daftar pengalaman kerja (maks 5): tempat, posisi, lama (tahun & bulan), alasan keluar.
 * `posting_snapshot` = salinan penjelasan lowongan yang dibaca pelamar saat melamar.
 * `applicant_note` tampil ke pelamar saat cek status; `internal_note` hanya untuk Owner/GM.
 */
export const jobApplications = hrisSchema.table(
  'job_applications',
  {
    id: serial('id').primaryKey(),
    status: jobApplicationStatus('status').notNull().default('NEW'),
    name: text('name').notNull(),
    birthPlace: text('birth_place').notNull(),
    birthDate: date('birth_date').notNull(),
    gender: gender('gender').notNull(),
    religion: text('religion').notNull(),
    maritalStatus: text('marital_status').notNull(),
    education: text('education').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    position: text('position').notNull(),
    photoFileId: uuid('photo_file_id').notNull().references(() => files.id),
    /** Hash kunci tes matematika yang diberikan saat lamaran terkirim (pelamar tidak punya akun). */
    testTokenHash: text('test_token_hash'),
    /** Kapan kunci tes terakhir diberikan (saat melamar, atau saat Cek status untuk melanjutkan tes). */
    testTokenIssuedAt: timestamp('test_token_issued_at', { withTimezone: true }),
    /**
     * Link pribadi "lengkapi data karyawan" untuk pelamar Diterima (owner 2026-12-07): hash kunci + batas berlaku 7 hari.
     * Dikosongkan begitu formulirnya terkirim (sekali pakai) atau diganti saat link dibuat ulang.
     */
    hireTokenHash: text('hire_token_hash'),
    hireTokenExpiresAt: timestamp('hire_token_expires_at', { withTimezone: true }),
    noExperience: boolean('no_experience').notNull().default(false),
    experiences: jsonb('experiences').notNull().default(sql`'[]'::jsonb`),
    postingSnapshot: jsonb('posting_snapshot').notNull(),
    interviewAt: timestamp('interview_at', { withTimezone: true }),
    interviewPlace: text('interview_place'),
    applicantNote: text('applicant_note'),
    internalNote: text('internal_note'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true }),
    statusChangedByAccountId: integer('status_changed_by_account_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('job_applications_phone_idx').on(t.phone, t.birthDate),
    index('job_applications_status_idx').on(t.status, t.submittedAt),
    check('job_applications_phone_format', sql`${t.phone} ~ '^0[0-9]{8,13}$'`),
    check('job_applications_experience_list', sql`jsonb_typeof(${t.experiences}) = 'array' and jsonb_array_length(${t.experiences}) <= 5`),
    check('job_applications_experience_or_none', sql`${t.noExperience} = (jsonb_array_length(${t.experiences}) = 0)`),
    check('job_applications_interview_has_time', sql`${t.status} <> 'INTERVIEW' or ${t.interviewAt} is not null`),
    check('job_applications_hire_token_pair', sql`(${t.hireTokenHash} is null) = (${t.hireTokenExpiresAt} is null)`),
    uniqueIndex('job_applications_hire_token_unique').on(t.hireTokenHash).where(sql`${t.hireTokenHash} is not null`),
  ],
);

export const jobTestSection = hrisSchema.enum('job_test_section', ['ADD', 'SUBTRACT', 'MULTIPLY']);

/**
 * Tes kecepatan matematika dasar sesudah melamar (owner 2026-12-07): satu baris per bagian.
 * `questions` = soal yang dikirim (per tingkat), `answers` = jawaban pelamar beserta detik ke berapa.
 * Baris dibuat saat bagian dimulai; `finished_at` kosong = halaman ditutup/putus sebelum selesai.
 */
export const jobApplicationTests = hrisSchema.table(
  'job_application_tests',
  {
    id: serial('id').primaryKey(),
    applicationId: integer('application_id').notNull().references(() => jobApplications.id),
    section: jobTestSection('section').notNull(),
    seconds: smallint('seconds').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    questions: jsonb('questions').notNull(),
    answers: jsonb('answers').notNull().default(sql`'[]'::jsonb`),
    answered: smallint('answered').notNull().default(0),
    correct: smallint('correct').notNull().default(0),
    /** Bagian ditutup sistem karena pelamar terputus; dinilai dari jawaban yang sempat tersimpan. */
    interrupted: boolean('interrupted').notNull().default(false),
  },
  (t) => [
    uniqueIndex('job_application_tests_section_unique').on(t.applicationId, t.section),
    check('job_application_tests_counts', sql`${t.correct} between 0 and ${t.answered}`),
  ],
);
