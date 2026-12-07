/**
 * Aturan Pelamar Kerja (permintaan owner 2026-12-07). Fungsi murni: tanpa DB, tanpa React.
 * - Pelamar melamar lewat link/QR umum tanpa akun; NIK tidak diminta (diisi nanti bila diterima).
 * - Cek status cukup nomor WhatsApp lengkap + tanggal lahir.
 * - Semua isi halaman penjelasan (posisi, jam operasional, training, gaji, bonus) diatur Owner/GM, bukan di kode.
 */

export type IsoDate = string;

export const APPLICATION_STATUSES = ['NEW', 'INTERVIEW', 'ACCEPTED', 'REJECTED'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Label untuk Owner/GM. */
export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  NEW: 'Baru',
  INTERVIEW: 'Dipanggil interview',
  ACCEPTED: 'Diterima',
  REJECTED: 'Ditolak',
};

/** Kalimat untuk pelamar saat cek status (kalimat ditolak disetujui owner 2026-12-07). */
export const APPLICANT_STATUS_TEXT: Record<ApplicationStatus, string> = {
  NEW: 'Lamaran Anda sedang ditinjau. Silakan cek lagi nanti.',
  INTERVIEW: 'Anda dipanggil interview. Lihat jadwal di bawah.',
  ACCEPTED: 'Selamat, Anda diterima.',
  REJECTED: 'Mohon maaf, Anda belum lolos untuk saat ini.',
};

/** Link pribadi "lengkapi data karyawan" untuk pelamar Diterima berlaku sekian hari (keputusan owner 2026-12-07). */
export const HIRE_LINK_DAYS = 7;

// Pilihan sama dengan formulir data karyawan (modul employees), supaya data bisa dipakai lagi saat diterima.
export const GENDERS = ['MALE', 'FEMALE'] as const;
export type Gender = (typeof GENDERS)[number];
export const GENDER_LABELS: Record<Gender, string> = { MALE: 'Laki-laki', FEMALE: 'Perempuan' };
export const RELIGIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];
export const MARITAL_STATUSES = ['Belum menikah', 'Menikah', 'Cerai hidup', 'Cerai mati'];
export const EDUCATIONS = ['SD', 'SMP', 'SMA/SMK', 'D1', 'D2', 'D3', 'D4/S1', 'S2', 'S3'];

/** Paling banyak pengalaman kerja yang diisi (owner 2026-12-07). */
export const MAX_EXPERIENCES = 5;
/** Paling banyak posisi di pengaturan lowongan. */
export const MAX_POSITIONS = 20;
export const MAX_TRAINING_MONTHS = 12;

export type Experience = { company: string; role: string; years: number; months: number; leaveReason: string };

/** Isi halaman penjelasan lowongan. Salinannya disimpan bersama tiap lamaran. */
export type Posting = {
  opensOn: IsoDate | null;
  closesOn: IsoDate | null;
  positions: string[];
  operatingHours: string;
  trainingMonths: number;
  trainingWages: number[];
  trainingBonus: number;
  notes: string;
  /** Dibuka untuk siapa; lamaran lain tetap diterima (owner 2026-12-07). Salinan lama tanpa isian = ALL. */
  genderPreference: GenderPreference;
};

export const GENDER_PREFERENCES = ['ALL', 'FEMALE', 'MALE'] as const;
export type GenderPreference = (typeof GENDER_PREFERENCES)[number];
export const GENDER_PREFERENCE_LABELS: Record<GenderPreference, string> = {
  ALL: 'Laki-laki & perempuan',
  FEMALE: 'Perempuan saja',
  MALE: 'Laki-laki saja',
};

/** Jenis kelamin pelamar tidak sesuai lowongan (salinan lama tanpa isian dianggap terbuka untuk semua). */
export function genderMismatch(preference: GenderPreference | undefined, gender: Gender): boolean {
  return !!preference && preference !== 'ALL' && preference !== gender;
}

/** Pemberitahuan di akhir untuk pelamar yang jenis kelaminnya tidak sesuai (kalimat owner 2026-12-07). */
export function genderNotice(preference: GenderPreference | undefined, gender: Gender): string | null {
  if (!genderMismatch(preference, gender)) return null;
  const wanted = preference === 'FEMALE' ? 'perempuan' : 'laki-laki';
  const own = gender === 'FEMALE' ? 'perempuan' : 'laki-laki';
  return `Lowongan ini hanya untuk ${wanted}. Karena Anda ${own}, lamaran Anda tetap diterima, tetapi kemungkinan akan ditolak.`;
}

export type ApplicationValues = {
  name: string;
  birthPlace: string;
  birthDate: IsoDate;
  gender: Gender;
  religion: string;
  maritalStatus: string;
  education: string;
  phone: string;
  address: string;
  position: string;
  noExperience: boolean;
  experiences: Experience[];
};

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function cleanText(value: unknown, max = 200): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/\s+/g, ' ');
  return text ? text.slice(0, max) : null;
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Nomor WhatsApp dalam satu bentuk: angka saja, awalan +62/62 → 0. "0812-3456 7890" = "+62 812 3456 7890" = "081234567890".
 * Null = kosong atau tidak masuk akal.
 */
export function normalizeWhatsapp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let digits = value.replace(/[\s\-().]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith('62')) digits = `0${digits.slice(2)}`;
  return /^0\d{8,13}$/.test(digits) ? digits : null;
}

/** Nomor untuk tautan wa.me (awalan 62). */
export function whatsappLinkNumber(phone: string): string {
  return phone.startsWith('0') ? `62${phone.slice(1)}` : phone;
}

/** Nama rapi: "BUDI  santoso" → "Budi Santoso". */
export function formatPersonName(value: unknown): string | null {
  const text = cleanText(value, 200);
  if (!text || text.length < 2 || text.length > 100) return null;
  return text
    .toLocaleLowerCase('id-ID')
    .split(' ')
    .map((word) => word.replace(/(^|-)(\p{L})/gu, (_m, sep: string, letter: string) => sep + letter.toLocaleUpperCase('id-ID')))
    .join(' ');
}

/** Lowongan dibuka hari ini: tanggal mulai & akhir terisi, posisi ada, dan hari ini di dalam rentang (termasuk ujungnya). */
export function postingOpen(posting: Posting, today: IsoDate): boolean {
  if (!posting.opensOn || !posting.closesOn || posting.positions.length === 0) return false;
  return posting.opensOn <= today && today <= posting.closesOn;
}

function wholeRupiah(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000_000 ? n : null;
}

/** Pengaturan lowongan dari Owner/GM. Jumlah baris gaji harus sama dengan lama training. */
export function cleanPosting(input: Record<string, unknown>): Result<Posting> {
  const opensOn = input.opensOn === '' || input.opensOn == null ? null : input.opensOn;
  const closesOn = input.closesOn === '' || input.closesOn == null ? null : input.closesOn;
  if (opensOn !== null && !isIsoDate(opensOn)) return { ok: false, error: 'Tanggal mulai lowongan tidak valid.' };
  if (closesOn !== null && !isIsoDate(closesOn)) return { ok: false, error: 'Tanggal akhir lowongan tidak valid.' };
  if ((opensOn === null) !== (closesOn === null)) return { ok: false, error: 'Isi tanggal mulai dan tanggal akhir lowongan, atau kosongkan keduanya.' };
  if (opensOn && closesOn && opensOn > closesOn) return { ok: false, error: 'Tanggal akhir lowongan tidak boleh sebelum tanggal mulai.' };

  const rawPositions = Array.isArray(input.positions) ? input.positions : [];
  const positions: string[] = [];
  for (const raw of rawPositions) {
    const name = cleanText(raw, 60);
    if (name && !positions.some((p) => p.toLowerCase() === name.toLowerCase())) positions.push(name);
  }
  if (positions.length > MAX_POSITIONS) return { ok: false, error: `Paling banyak ${MAX_POSITIONS} posisi.` };

  const trainingMonths = Number(input.trainingMonths);
  if (!Number.isInteger(trainingMonths) || trainingMonths < 0 || trainingMonths > MAX_TRAINING_MONTHS) {
    return { ok: false, error: `Lama training harus 0–${MAX_TRAINING_MONTHS} bulan.` };
  }
  const rawWages = Array.isArray(input.trainingWages) ? input.trainingWages : [];
  if (rawWages.length !== trainingMonths) return { ok: false, error: 'Isi gaji untuk setiap bulan training.' };
  const trainingWages: number[] = [];
  for (const [i, raw] of rawWages.entries()) {
    const wage = wholeRupiah(raw);
    if (wage === null) return { ok: false, error: `Gaji bulan ke-${i + 1} harus angka rupiah utuh.` };
    trainingWages.push(wage);
  }
  const genderPreference = input.genderPreference ?? 'ALL';
  if (!GENDER_PREFERENCES.includes(genderPreference as GenderPreference)) return { ok: false, error: 'Pilihan jenis kelamin lowongan tidak dikenal.' };
  const trainingBonus = wholeRupiah(input.trainingBonus ?? 0);
  if (trainingBonus === null) return { ok: false, error: 'Bonus lulus training harus angka rupiah utuh.' };

  return {
    ok: true,
    value: {
      opensOn: opensOn as IsoDate | null, closesOn: closesOn as IsoDate | null, positions,
      operatingHours: cleanText(input.operatingHours, 200) ?? '',
      trainingMonths, trainingWages, trainingBonus,
      notes: typeof input.notes === 'string' ? input.notes.trim().slice(0, 2000) : '',
      genderPreference: genderPreference as GenderPreference,
    },
  };
}

const LABELS: Record<string, string> = {
  name: 'Nama lengkap', birthPlace: 'Tempat lahir', birthDate: 'Tanggal lahir', gender: 'Jenis kelamin', religion: 'Agama',
  maritalStatus: 'Status pernikahan', education: 'Pendidikan terakhir', phone: 'Nomor WhatsApp', address: 'Alamat', position: 'Posisi yang dilamar',
};

/** Umur wajar pelamar: 15–70 tahun. */
function plausibleBirthDate(date: IsoDate, today: IsoDate): boolean {
  const years = Number(today.slice(0, 4)) - Number(date.slice(0, 4));
  return date < today && years >= 15 && years <= 70;
}

function cleanExperience(raw: unknown, index: number): Result<Experience> {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = index + 1;
  const company = cleanText(row.company, 100);
  if (!company) return { ok: false, error: `Pengalaman ${n}: nama tempat kerja wajib diisi.` };
  const role = cleanText(row.role, 100);
  if (!role) return { ok: false, error: `Pengalaman ${n}: posisi/jabatan wajib diisi.` };
  const years = row.years === '' || row.years == null ? 0 : Number(row.years);
  const months = row.months === '' || row.months == null ? 0 : Number(row.months);
  if (!Number.isInteger(years) || years < 0 || years > 50) return { ok: false, error: `Pengalaman ${n}: lama bekerja (tahun) harus 0–50.` };
  if (!Number.isInteger(months) || months < 0 || months > 11) return { ok: false, error: `Pengalaman ${n}: lama bekerja (bulan) harus 0–11.` };
  if (years === 0 && months === 0) return { ok: false, error: `Pengalaman ${n}: isi lama bekerja (tahun atau bulan).` };
  const leaveReason = cleanText(row.leaveReason, 500);
  if (!leaveReason) return { ok: false, error: `Pengalaman ${n}: alasan keluar wajib diisi.` };
  return { ok: true, value: { company, role, years, months, leaveReason } };
}

/** Formulir lamaran. `positions` = posisi yang sedang dibuka (pelamar hanya boleh memilih salah satunya). */
export function cleanApplication(input: Record<string, unknown>, positions: readonly string[], today: IsoDate): Result<ApplicationValues> {
  const name = formatPersonName(input.name);
  if (!name) return { ok: false, error: `${LABELS.name} wajib diisi (2–100 huruf).` };
  const birthPlace = cleanText(input.birthPlace, 100);
  if (!birthPlace) return { ok: false, error: `${LABELS.birthPlace} wajib diisi.` };
  if (!isIsoDate(input.birthDate)) return { ok: false, error: `${LABELS.birthDate} wajib diisi.` };
  if (!plausibleBirthDate(input.birthDate, today)) return { ok: false, error: 'Tanggal lahir tidak masuk akal. Periksa lagi tahunnya.' };
  if (!GENDERS.includes(input.gender as Gender)) return { ok: false, error: `${LABELS.gender} wajib dipilih.` };
  for (const [field, options] of [['religion', RELIGIONS], ['maritalStatus', MARITAL_STATUSES], ['education', EDUCATIONS]] as const) {
    if (!options.includes(String(input[field]))) return { ok: false, error: `${LABELS[field]} wajib dipilih.` };
  }
  const phone = normalizeWhatsapp(input.phone);
  if (!phone) return { ok: false, error: 'Nomor WhatsApp wajib diisi dengan benar (contoh 081234567890).' };
  const address = cleanText(input.address, 500);
  if (!address) return { ok: false, error: `${LABELS.address} wajib diisi.` };
  const position = typeof input.position === 'string' ? positions.find((p) => p === input.position) : undefined;
  if (!position) return { ok: false, error: `${LABELS.position} wajib dipilih dari posisi yang dibuka.` };

  const noExperience = input.noExperience === true;
  const rawExperiences = Array.isArray(input.experiences) ? input.experiences : [];
  if (rawExperiences.length > MAX_EXPERIENCES) return { ok: false, error: `Pengalaman kerja paling banyak ${MAX_EXPERIENCES}.` };
  const experiences: Experience[] = [];
  if (!noExperience) {
    if (rawExperiences.length === 0) {
      return { ok: false, error: 'Isi minimal satu pengalaman kerja, atau centang "Saya belum pernah bekerja".' };
    }
    for (const [i, raw] of rawExperiences.entries()) {
      const cleaned = cleanExperience(raw, i);
      if (!cleaned.ok) return cleaned;
      experiences.push(cleaned.value);
    }
  }

  return {
    ok: true,
    value: {
      name, birthPlace, birthDate: input.birthDate, gender: input.gender as Gender,
      religion: String(input.religion), maritalStatus: String(input.maritalStatus), education: String(input.education),
      phone, address, position, noExperience, experiences,
    },
  };
}

/** Total lama bekerja dari semua pengalaman, mis. "3 tahun 4 bulan". */
export function totalExperience(experiences: readonly Pick<Experience, 'years' | 'months'>[]): string {
  const totalMonths = experiences.reduce((sum, e) => sum + e.years * 12 + e.months, 0);
  if (totalMonths === 0) return 'Belum pernah bekerja';
  return durationText(Math.floor(totalMonths / 12), totalMonths % 12);
}

export function durationText(years: number, months: number): string {
  const parts = [years ? `${years} tahun` : '', months ? `${months} bulan` : ''].filter(Boolean);
  return parts.join(' ') || '0 bulan';
}

/** Jadwal interview diisi dengan tanggal + jam WIB. */
export function interviewInstant(date: unknown, time: unknown): Date | null {
  if (!isIsoDate(date) || typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const at = new Date(`${date}T${time}:00+07:00`);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** "Senin, 8 Desember 2026 pukul 10.00 WIB" */
export function formatWibDateTime(at: Date): string {
  const day = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(at);
  const time = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).format(at);
  return `${day} pukul ${time.replace(':', '.')} WIB`;
}

export function formatRupiah(value: number): string {
  return `Rp${new Intl.NumberFormat('id-ID').format(value)}`;
}

/** Jadwal bawaan saat beberapa pelamar dipanggil interview sekaligus (owner 2026-12-07): besok jam 10.00 WIB. */
export const DEFAULT_INTERVIEW_TIME = '10:00';
/** Paling banyak lamaran yang diubah sekaligus lewat kotak centang. */
export const MAX_BULK_APPLICATIONS = 200;

/** Tanggal sesudahnya (YYYY-MM-DD), untuk jadwal bawaan "besok". */
export function nextDay(date: IsoDate): IsoDate {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + 1);
  return at.toISOString().slice(0, 10);
}

/** Sapaan menurut jam WIB saat pesan dikirim: pagi 04–10, siang 11–14, sore 15–17, malam 18–03. */
export function greetingFor(at: Date): 'pagi' | 'siang' | 'sore' | 'malam' {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }).format(at)) % 24;
  if (hour >= 4 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
}

/** Isi pesan WA undangan interview (format owner 2026-12-07). */
export function interviewInvitationText(input: { name: string; position: string; interviewAt: Date; place: string; now: Date }): string {
  return `Selamat ${greetingFor(input.now)} ${input.name}, Anda diundang interview untuk posisi ${input.position} `
    + `pada ${formatWibDateTime(input.interviewAt)} di ${input.place}. Mohon balas pesan ini untuk konfirmasi kehadiran. Terima kasih.`;
}

/**
 * Nilai tes matematika = total jawaban benar dari semua bagian yang sudah selesai (keputusan owner 2026-12-07).
 * null = belum ada bagian yang selesai.
 */
export function testScore(tests: readonly { finished: boolean; correct: number }[]): number | null {
  const done = tests.filter((t) => t.finished);
  return done.length ? done.reduce((sum, t) => sum + t.correct, 0) : null;
}
