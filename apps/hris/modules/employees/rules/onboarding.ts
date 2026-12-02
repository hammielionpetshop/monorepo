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

/** Isian formulir yang WAJIB diisi karyawan (14 butir + cabang); kode, tanggal masuk, jabatan, status kerja diisi penyetuju. */
export const ONBOARDING_REQUIRED_FIELDS = [
  'name', 'birthPlace', 'birthDate', 'gender', 'religion', 'maritalStatus', 'dependents', 'education', 'nationalId', 'phone',
  'address', 'emergencyContactName', 'emergencyContactPhone', 'emergencyContactRelation', 'bankName', 'bankAccountNumber',
  'bankAccountHolder',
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
};

/** Kolom pertama yang masih kosong (untuk pesan "X wajib diisi"); null = lengkap. */
export function firstMissingField(values: Partial<Record<OnboardingField, unknown>>): OnboardingField | null {
  for (const field of ONBOARDING_REQUIRED_FIELDS) {
    const value = values[field];
    if (value == null || (typeof value === 'string' && value.trim() === '')) return field;
  }
  return null;
}

/** Jeda tombol tutup pop-up email login (owner: 10 detik supaya sempat dibaca). */
export const EMAIL_NOTICE_SECONDS = 10;
