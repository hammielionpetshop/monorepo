import { sql } from 'drizzle-orm';
import {
  boolean, check, date, index, integer, jsonb, serial, smallint, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import { branches, positions } from './access';
import { files } from './files';
import { hrisSchema } from './shared';

// Modul karyawan (spec L2c §2). Tidak ada hapus (trigger); riwayat hanya bertambah.

export const workStatus = hrisSchema.enum('work_status', ['TRAINING', 'EMPLOYEE']);
export const employeeSource = hrisSchema.enum('employee_source', ['HRIS', 'LEGACY', 'FIXTURE']);
export const gender = hrisSchema.enum('gender', ['MALE', 'FEMALE']);
export const placementKind = hrisSchema.enum('placement_kind', ['INITIAL', 'BRANCH', 'POSITION', 'WORK_STATUS']);
export const employmentEventKind = hrisSchema.enum('employment_event_kind', ['DEACTIVATE', 'REACTIVATE']);
export const deactivationReason = hrisSchema.enum('deactivation_reason', ['RESIGNED', 'DISMISSED', 'OTHER']);
export const resignationNotice = hrisSchema.enum('resignation_notice', ['WITH_NOTICE', 'WITHOUT_NOTICE']);
export const fieldPermitKind = hrisSchema.enum('field_permit_kind', ['DRIVE', 'ASSIST', 'GROOM']);
export const trainingDecision = hrisSchema.enum('training_decision', ['APPROVE', 'DEFER']);

// id = local_user_id tautan HRIS di auth.account_links.
export const employees = hrisSchema.table(
  'employees',
  {
    id: serial('id').primaryKey(),
    // Diberi server lewat hris.next_employee_code(); trigger menolak perubahan (KAR-02).
    code: text('code').notNull(),
    name: text('name').notNull(),
    joinedOn: date('joined_on').notNull(),
    phone: text('phone'),
    email: text('email'),
    birthDate: date('birth_date'),
    gender: gender('gender'),
    birthPlace: text('birth_place'),
    address: text('address'),
    emergencyContactName: text('emergency_contact_name'),
    emergencyContactPhone: text('emergency_contact_phone'),
    emergencyContactRelation: text('emergency_contact_relation'),
    // NIK KTP 16 angka (L9c).
    nationalId: text('national_id'),
    religion: text('religion'),
    maritalStatus: text('marital_status'),
    dependents: integer('dependents'),
    education: text('education'),
    bankName: text('bank_name'),
    bankAccountNumber: text('bank_account_number'),
    bankAccountHolder: text('bank_account_holder'),
    source: employeeSource('source').notNull().default('HRIS'),
    // Kode karyawan sistem lama (EMP-xxx) untuk rujukan; diisi sekali saat dimuat, lalu tidak bisa diubah (L9c).
    legacyCode: text('legacy_code'),
    // Foto wajah karyawan (formulir data karyawan, 2026-12-02); berkas di hris.files.
    photoFileId: uuid('photo_file_id').references(() => files.id),
    createdByAccountId: integer('created_by_account_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('employees_code_unique').on(t.code),
    uniqueIndex('employees_phone_unique').on(t.phone).where(sql`${t.phone} is not null`),
    uniqueIndex('employees_national_id_unique').on(t.nationalId).where(sql`${t.nationalId} is not null`),
    uniqueIndex('employees_legacy_code_unique').on(t.legacyCode).where(sql`${t.legacyCode} is not null`),
    index('employees_name_idx').on(sql`lower(${t.name})`),
    check('employees_name_not_blank', sql`btrim(${t.name}) <> ''`),
    check('employees_dependents_range', sql`${t.dependents} between 0 and 50`),
    check('employees_national_id_format', sql`${t.nationalId} ~ '^[0-9]{16}$'`),
    check('employees_legacy_code_format', sql`${t.legacyCode} ~ '^[A-Z]+-[0-9]+$'`),
  ],
);

// Setiap baris = penempatan lengkap sesudah perubahan. Penempatan pada tanggal X = baris tak dibatalkan
// dengan effective_from <= X terbaru (lalu id terbesar). Batal hanya untuk yang bertanggal depan.
export const placements = hrisSchema.table(
  'placements',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    kind: placementKind('kind').notNull(),
    branchId: integer('branch_id').notNull().references(() => branches.id),
    positionId: integer('position_id').notNull().references(() => positions.id),
    workStatus: workStatus('work_status').notNull(),
    effectiveFrom: date('effective_from').notNull(),
    reason: text('reason'),
    createdByAccountId: integer('created_by_account_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByAccountId: integer('cancelled_by_account_id'),
    cancelReason: text('cancel_reason'),
  },
  (t) => [
    index('placements_employee_date_idx').on(t.employeeId, t.effectiveFrom),
    index('placements_branch_date_idx').on(t.branchId, t.effectiveFrom),
    index('placements_position_idx').on(t.positionId),
    uniqueIndex('placements_one_initial').on(t.employeeId).where(sql`${t.kind} = 'INITIAL'`),
    check('placements_cancel_complete', sql`(${t.cancelledAt} is null) = (${t.cancelReason} is null)`),
  ],
);

// Status aktif pada tanggal X = kejadian terakhir dengan effective_on <= X; tanpa kejadian = aktif.
// Nonaktif: effective_on = hari sesudah tanggal terakhir bekerja.
export const employmentEvents = hrisSchema.table(
  'employment_events',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    kind: employmentEventKind('kind').notNull(),
    effectiveOn: date('effective_on').notNull(),
    reasonKind: deactivationReason('reason_kind'),
    resignationNotice: resignationNotice('resignation_notice'),
    note: text('note').notNull(),
    createdByAccountId: integer('created_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    // Kapan akun pusat sudah diikutkan (langsung atau oleh job harian).
    accountAppliedAt: timestamp('account_applied_at', { withTimezone: true }),
  },
  (t) => [
    index('employment_events_employee_idx').on(t.employeeId, t.effectiveOn),
    index('employment_events_pending_idx').on(t.effectiveOn).where(sql`${t.accountAppliedAt} is null`),
    check('employment_events_reason_by_kind', sql`(${t.kind} = 'DEACTIVATE') = (${t.reasonKind} is not null)`),
    check('employment_events_notice_only_resigned',
      sql`(${t.resignationNotice} is not null) = (${t.reasonKind} is not distinct from 'RESIGNED')`),
    check('employment_events_note_not_blank', sql`btrim(${t.note}) <> ''`),
  ],
);

export const fieldPermits = hrisSchema.table(
  'field_permits',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    kind: fieldPermitKind('kind').notNull(),
    grantedByAccountId: integer('granted_by_account_id').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedByAccountId: integer('revoked_by_account_id'),
    revokeReason: text('revoke_reason'),
  },
  (t) => [
    uniqueIndex('field_permits_one_active').on(t.employeeId, t.kind).where(sql`${t.revokedAt} is null`),
    check('field_permits_revoke_complete',
      sql`(${t.revokedAt} is null) = (${t.revokeReason} is null) and (${t.revokedAt} is null) = (${t.revokedByAccountId} is null)`),
  ],
);

// Keputusan promosi training; tidak bisa diubah (KAR-23).
export const trainingReviews = hrisSchema.table(
  'training_reviews',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    decision: trainingDecision('decision').notNull(),
    reviewAgainOn: date('review_again_on'),
    promotionEffectiveOn: date('promotion_effective_on'),
    placementId: integer('placement_id').references(() => placements.id),
    reason: text('reason'),
    decidedByAccountId: integer('decided_by_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('training_reviews_employee_idx').on(t.employeeId, t.createdAt),
    check('training_reviews_shape', sql`case ${t.decision}
      when 'APPROVE' then ${t.promotionEffectiveOn} is not null and ${t.placementId} is not null and ${t.reviewAgainOn} is null
      else ${t.reviewAgainOn} is not null and ${t.reason} is not null and btrim(${t.reason}) <> '' and ${t.placementId} is null end`),
  ],
);

// Isi khas pengajuan "Ubah data diri" (KAR-66, spec L2f-1 §2.5). Status pengajuannya di hris.requests
// (Mesin Pengajuan); `request_id` sengaja tanpa FK lintas modul. Hanya `applied_at` yang boleh diisi sekali.
export const identityChanges = hrisSchema.table(
  'identity_changes',
  {
    requestId: integer('request_id').primaryKey(),
    employeeId: integer('employee_id').notNull().references(() => employees.id),
    // Hanya kolom yang diubah: nilai saat diajukan dan nilai yang diminta.
    before: jsonb('before').notNull(),
    after: jsonb('after').notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('identity_changes_employee_idx').on(t.employeeId)],
);

// ---- L8a Pekerja Lepas (spec L8 §2, §9 butir 2; DRV-45, KAR-L28) ----

/**
 * Pekerja lepas bongkaran: hanya nama dan nomor HP, tanpa akun, absen, slip, atau kasbon. Satu tempat (DRV-45);
 * bukan baris `employees` supaya modul lain tidak perlu menyaring "Freelance". HP juga tidak boleh sama dengan HP karyawan (dijaga server).
 * Tidak dihapus, hanya dinonaktifkan.
 */
export const casualWorkers = hrisSchema.table(
  'casual_workers',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    active: boolean('active').notNull().default(true),
    createdByAccountId: integer('created_by_account_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('casual_workers_phone_unique').on(t.phone),
    check('casual_workers_name_not_blank', sql`btrim(${t.name}) <> ''`),
    check('casual_workers_phone_digits', sql`${t.phone} ~ '^[0-9]{8,15}$'`),
  ],
);

// Formulir data karyawan wajib + email login baru (keputusan owner 2026-12-02). Satu formulir per akun pusat.
// Karyawan mengisi; Owner/GM menyetujui (data karyawan + tautan HRIS + email login dibuat saat itu) atau
// menandai salah (NEEDS_FIX) supaya HR memperbaiki lalu mengembalikannya ke antrean.
export const onboardingStatus = hrisSchema.enum('onboarding_status', ['PENDING', 'NEEDS_FIX', 'APPROVED']);

export const onboardingSubmissions = hrisSchema.table(
  'onboarding_submissions',
  {
    id: serial('id').primaryKey(),
    // Null = pendaftar lewat link pendaftaran yang belum disetujui (belum punya akun pusat).
    accountId: integer('account_id'),
    status: onboardingStatus('status').notNull().default('PENDING'),
    // Lewat link pendaftaran (karyawan tanpa akun kasir); akun pusat dibuat saat disetujui (keputusan owner 2026-12-02).
    viaRegistration: boolean('via_registration').notNull().default(false),
    // Hash argon2 password pilihan pendaftar; dihapus begitu akunnya dibuat.
    registrationPasswordHash: text('registration_password_hash'),
    // Tanggal mulai bekerja diisi karyawan; null hanya pada formulir sebelum kolom ini ada (penyetuju mengisi).
    joinedOn: date('joined_on'),
    name: text('name').notNull(),
    birthPlace: text('birth_place').notNull(),
    birthDate: date('birth_date').notNull(),
    gender: gender('gender').notNull(),
    religion: text('religion').notNull(),
    maritalStatus: text('marital_status').notNull(),
    dependents: integer('dependents').notNull(),
    education: text('education').notNull(),
    nationalId: text('national_id').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    emergencyContactName: text('emergency_contact_name').notNull(),
    emergencyContactPhone: text('emergency_contact_phone').notNull(),
    emergencyContactRelation: text('emergency_contact_relation').notNull(),
    bankName: text('bank_name').notNull(),
    bankAccountNumber: text('bank_account_number').notNull(),
    bankAccountHolder: text('bank_account_holder').notNull(),
    // Cabang pilihan karyawan (butir ke-15); penyetuju boleh menggantinya, sesudahnya lewat pindah cabang biasa.
    branchId: integer('branch_id').notNull().references(() => branches.id),
    photoFileId: uuid('photo_file_id').notNull().references(() => files.id),
    // Usulan dari nama (2 kata pertama, tanpa titik); hanya nama login, tidak pernah dikirimi email.
    proposedLoginEmail: text('proposed_login_email').notNull(),
    fixNote: text('fix_note'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    // Pop-up "email login Anda sekarang …" sesudah disetujui; null = belum dibaca.
    approvedNoticeSeenAt: timestamp('approved_notice_seen_at', { withTimezone: true }),
    decidedByAccountId: integer('decided_by_account_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    employeeId: integer('employee_id').references(() => employees.id),
    // Dari pelamar kerja yang Diterima (owner 2026-12-07): id lamaran (tanpa FK; tabel modul Pelamar Kerja) dan
    // salinan data lamaran saat link dibuka, supaya isian yang diubah karyawan bisa ditandai untuk penyetuju.
    jobApplicationId: integer('job_application_id'),
    applicantSnapshot: jsonb('applicant_snapshot'),
    updatedByAccountId: integer('updated_by_account_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('onboarding_submissions_account_unique').on(t.accountId),
    uniqueIndex('onboarding_submissions_job_application_unique').on(t.jobApplicationId).where(sql`${t.jobApplicationId} is not null`),
    check('onboarding_submissions_applicant_pair', sql`(${t.jobApplicationId} is null) = (${t.applicantSnapshot} is null)`),
    uniqueIndex('onboarding_submissions_national_id_unique').on(t.nationalId),
    uniqueIndex('onboarding_submissions_phone_unique').on(t.phone),
    uniqueIndex('onboarding_submissions_login_email_unique').on(t.proposedLoginEmail),
    uniqueIndex('onboarding_submissions_employee_unique').on(t.employeeId).where(sql`${t.employeeId} is not null`),
    check('onboarding_submissions_national_id_format', sql`${t.nationalId} ~ '^[0-9]{16}$'`),
    check('onboarding_submissions_dependents_range', sql`${t.dependents} between 0 and 50`),
    check('onboarding_submissions_login_email_format', sql`${t.proposedLoginEmail} ~ '^[a-z]{2,40}[0-9]*@hammielion[.]com$'`),
    check('onboarding_submissions_has_owner',
      sql`${t.accountId} is not null or (${t.viaRegistration} and ${t.registrationPasswordHash} is not null)`),
    check('onboarding_submissions_approved_has_account', sql`${t.status} <> 'APPROVED' or ${t.accountId} is not null`),
    check('onboarding_submissions_approved_complete',
      sql`(${t.status} = 'APPROVED') = (${t.employeeId} is not null and ${t.decidedByAccountId} is not null and ${t.decidedAt} is not null)`),
  ],
);

/**
 * Link pendaftaran karyawan tanpa akun kasir (satu baris). Kode dibagikan owner; ganti kode = link lama mati.
 * Hanya jabatan berhak penuh yang melihat/mengubahnya.
 */
export const registrationLink = hrisSchema.table(
  'registration_link',
  {
    id: smallint('id').primaryKey(),
    enabled: boolean('enabled').notNull().default(false),
    code: text('code'),
    updatedByAccountId: integer('updated_by_account_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('registration_link_single_row', sql`${t.id} = 1`),
    check('registration_link_enabled_has_code', sql`not ${t.enabled} or ${t.code} is not null`),
  ],
);
