import { cleanText } from './fields';

/**
 * Formulir data karyawan wajib + email login baku (keputusan owner 2026-12-02). Fungsi murni.
 * Email `@hammielion.com` HANYA nama login, bukan kotak surat: tidak pernah ada email yang dikirim ke sana.
 */
export const LOGIN_EMAIL_DOMAIN = 'hammielion.com';

/** Panjang bagian sebelum @ (batas wajar; nama 2 kata jarang melebihinya). */
const MAX_LOCAL_LENGTH = 40;

/**
 * Nama dirapikan: tidak huruf besar semua, Huruf Besar Di Awal Kata.
 * "RIZAL  maulana" → "Rizal Maulana"; "siti-nur aisyah" → "Siti-Nur Aisyah"; "nur'aini" → "Nur'aini".
 * Null = kosong atau di luar 2–100 karakter.
 */
export function formatPersonName(value: unknown): string | null {
  const text = cleanText(value, 200);
  if (!text || text.length < 2 || text.length > 100) return null;
  return text
    .toLocaleLowerCase('id-ID')
    .split(' ')
    .map((word) => word.replace(/(^|-)(\p{L})/gu, (_m, sep: string, letter: string) => sep + letter.toLocaleUpperCase('id-ID')))
    .join(' ');
}

/**
 * Bagian sebelum @ dari nama: DUA kata pertama saja, huruf kecil, tanpa spasi, titik, atau tanda baca
 * (keputusan owner: tanpa titik; "Budi Santoso Hilman Hakim" → "budisantoso"). Huruf beraksen dijadikan huruf biasa.
 * Null bila tidak tersisa minimal 2 huruf.
 */
export function loginEmailLocalPart(name: string): string | null {
  const words = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z]/g, ''))
    .filter(Boolean);
  const local = words.slice(0, 2).join('').slice(0, MAX_LOCAL_LENGTH);
  return local.length >= 2 ? local : null;
}

/**
 * Email login yang diketik karyawan (ganti email login, foto profil Tahap 4): boleh bagian depan saja atau alamat
 * lengkap @hammielion.com. Huruf kecil a–z (2–40), boleh diakhiri angka. Hasil alamat lengkap, atau null bila tidak sah.
 */
export function cleanLoginEmailInput(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let local = value.trim().toLowerCase();
  const suffix = `@${LOGIN_EMAIL_DOMAIN}`;
  if (local.endsWith(suffix)) local = local.slice(0, -suffix.length);
  if (!new RegExp(`^[a-z]{2,${MAX_LOCAL_LENGTH}}[0-9]*$`).test(local) || local.length > 50) return null;
  return `${local}${suffix}`;
}

export const LOGIN_EMAIL_RULE_TEXT = 'Email login hanya huruf kecil a–z (2–40 huruf), tanpa spasi atau titik, boleh diakhiri angka. Contoh: budisantoso atau budisantoso2.';

/**
 * Usulan email unik: `budisantoso@…`, bila dipakai `budisantoso2@…`, `budisantoso3@…`, dst.
 * `taken` menerima alamat lengkap huruf kecil (email lama, email login baru, dan usulan yang sedang menunggu).
 */
export function proposeLoginEmail(name: string, taken: (email: string) => boolean): string | null {
  const local = loginEmailLocalPart(name);
  if (!local) return null;
  for (let n = 1; n < 1000; n += 1) {
    const email = `${local}${n === 1 ? '' : n}@${LOGIN_EMAIL_DOMAIN}`;
    if (!taken(email)) return email;
  }
  return null;
}

/** Status formulir. NEEDS_FIX = penyetuju menandai salah; HR memperbaiki lalu mengembalikannya ke antrean. */
export const ONBOARDING_STATUSES = ['PENDING', 'NEEDS_FIX', 'APPROVED'] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];
export const ONBOARDING_STATUS_LABELS: Record<OnboardingStatus, string> = {
  PENDING: 'Menunggu persetujuan',
  NEEDS_FIX: 'Sedang diperbaiki HR',
  APPROVED: 'Disetujui',
};

/**
 * Isian formulir yang WAJIB diisi karyawan (14 butir + tanggal mulai bekerja + cabang). Tanggal mulai bekerja diisi
 * karyawan (keputusan owner 2026-12-02), penyetuju boleh membetulkan; kode, jabatan, status kerja diisi penyetuju.
 */
export const ONBOARDING_REQUIRED_FIELDS = [
  'name', 'birthPlace', 'birthDate', 'gender', 'religion', 'maritalStatus', 'dependents', 'education', 'nationalId', 'phone',
  'address', 'emergencyContactName', 'emergencyContactPhone', 'emergencyContactRelation', 'bankName', 'bankAccountNumber',
  'bankAccountHolder', 'joinedOn',
] as const;
export type OnboardingField = (typeof ONBOARDING_REQUIRED_FIELDS)[number];

export const ONBOARDING_FIELD_LABELS: Record<OnboardingField, string> = {
  name: 'Nama lengkap',
  birthPlace: 'Tempat lahir',
  birthDate: 'Tanggal lahir',
  gender: 'Jenis kelamin',
  religion: 'Agama',
  maritalStatus: 'Status pernikahan',
  dependents: 'Jumlah tanggungan',
  education: 'Pendidikan terakhir',
  nationalId: 'Nomor KTP (NIK)',
  phone: 'Nomor HP',
  address: 'Alamat',
  emergencyContactName: 'Nama kontak darurat',
  emergencyContactPhone: 'Nomor HP kontak darurat',
  emergencyContactRelation: 'Hubungan kontak darurat',
  bankName: 'Nama bank',
  bankAccountNumber: 'Nomor rekening',
  bankAccountHolder: 'Nama pemilik rekening',
  joinedOn: 'Tanggal mulai bekerja',
};

/** Kolom pertama yang masih kosong (untuk pesan "X wajib diisi"); null = lengkap. */
export function firstMissingField(values: Partial<Record<OnboardingField, unknown>>): OnboardingField | null {
  for (const field of ONBOARDING_REQUIRED_FIELDS) {
    const value = values[field];
    if (value == null || (typeof value === 'string' && value.trim() === '')) return field;
  }
  return null;
}

/** Status di layar; NEW = pendaftar lewat link (belum punya akun) — label tambahan, bukan status database. */
export const REGISTRATION_BADGE = 'Pendaftar baru (tanpa akun kasir)';

/** Password pilihan pendaftar: aturan sama dengan password akun pusat (8–1024 karakter). */
export function validRegistrationPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 1024;
}

/** Huruf kode link pendaftaran: tanpa huruf/angka yang mudah tertukar (0/O, 1/l/I). */
const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const REGISTRATION_CODE_LENGTH = 12;

/** Kode link pendaftaran dari byte acak (pemanggil menyediakan byte kriptografis). */
export function registrationCodeFrom(bytes: Uint8Array): string {
  let code = '';
  for (let i = 0; i < REGISTRATION_CODE_LENGTH; i += 1) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

export function isRegistrationCode(value: unknown): value is string {
  return typeof value === 'string' && new RegExp(`^[${CODE_ALPHABET}]{${REGISTRATION_CODE_LENGTH}}$`).test(value);
}

/** Jeda tombol tutup pop-up email login (owner: 10 detik supaya sempat dibaca). */
export const EMAIL_NOTICE_SECONDS = 10;

/**
 * Pelamar kerja Diterima (keputusan owner 2026-12-07): isian yang sudah ada di lamaran dibawa ke formulir data karyawan.
 * Karyawan boleh membetulkannya; yang berbeda dari lamaran ditandai untuk penyetuju.
 */
export const APPLICANT_FIELDS = [
  'name', 'birthPlace', 'birthDate', 'gender', 'religion', 'maritalStatus', 'education', 'phone', 'address',
] as const satisfies readonly OnboardingField[];
export type ApplicantField = (typeof APPLICANT_FIELDS)[number];

/** Salinan data lamaran yang disimpan di formulir: isian di atas + posisi yang dilamar. */
export type ApplicantSnapshot = Record<ApplicantField, string> & { position: string };

const comparable = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');

/** Isian formulir yang berbeda dari lamarannya (huruf besar/kecil dan spasi berlebih tidak dihitung berubah). */
export function changedFromApplicant(snapshot: Partial<ApplicantSnapshot> | null, values: Partial<Record<ApplicantField, unknown>>)
  : ApplicantField[] {
  if (!snapshot) return [];
  return APPLICANT_FIELDS.filter((field) => comparable(snapshot[field]) !== comparable(values[field]));
}

/** Jabatan HRIS yang namanya sama dengan posisi lamaran (huruf besar/kecil tidak dihitung); null bila tidak ada. */
export function positionForApplicant<T extends { id: number; name: string }>(positions: readonly T[], applied: string | null | undefined)
  : T | null {
  if (!applied) return null;
  return positions.find((p) => comparable(p.name) === comparable(applied)) ?? null;
}
