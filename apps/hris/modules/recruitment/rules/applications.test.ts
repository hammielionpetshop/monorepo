import { describe, expect, it } from 'vitest';
import {
  genderNotice, greetingFor, interviewInvitationText, nextDay, testScore,
  cleanApplication, cleanPosting, interviewInstant, normalizeWhatsapp, postingOpen, totalExperience, whatsappLinkNumber, type Posting,
} from './applications';

// Nama dan nomor di tes ini karangan (repo publik).
const posting = (over: Partial<Posting> = {}): Posting => ({
  opensOn: '2026-12-01', closesOn: '2026-12-31', positions: ['Kasir', 'Pramuniaga'], operatingHours: '', trainingMonths: 0,
  trainingWages: [], trainingBonus: 0, notes: '', genderPreference: 'ALL', ...over,
});

const form = (over: Record<string, unknown> = {}) => ({
  name: 'budi  SANTOSO', birthPlace: 'Bandung', birthDate: '2000-05-10', gender: 'MALE', religion: 'Islam',
  maritalStatus: 'Belum menikah', education: 'SMA/SMK', phone: '+62 812-3456-7890', address: 'Jl. Contoh 1', position: 'Kasir',
  noExperience: false,
  experiences: [{ company: 'Toko A', role: 'Kasir', years: '1', months: '6', leaveReason: 'Kontrak habis' }],
  ...over,
});

describe('nomor WhatsApp', () => {
  it('menyamakan bentuk +62, 62, dan 0', () => {
    expect(normalizeWhatsapp('+62 812-3456-7890')).toBe('081234567890');
    expect(normalizeWhatsapp('6281234567890')).toBe('081234567890');
    expect(normalizeWhatsapp('0812 3456 7890')).toBe('081234567890');
    expect(whatsappLinkNumber('081234567890')).toBe('6281234567890');
  });
  it('menolak isi yang bukan nomor', () => {
    expect(normalizeWhatsapp('')).toBeNull();
    expect(normalizeWhatsapp('0812')).toBeNull();
    expect(normalizeWhatsapp('nomor saya')).toBeNull();
  });
});

describe('lowongan dibuka', () => {
  it('dibuka di dalam rentang, termasuk tanggal mulai dan akhir', () => {
    expect(postingOpen(posting(), '2026-12-01')).toBe(true);
    expect(postingOpen(posting(), '2026-12-31')).toBe(true);
    expect(postingOpen(posting(), '2027-01-01')).toBe(false);
    expect(postingOpen(posting(), '2026-11-30')).toBe(false);
  });
  it('tutup bila tanggal kosong atau tidak ada posisi', () => {
    expect(postingOpen(posting({ opensOn: null, closesOn: null }), '2026-12-10')).toBe(false);
    expect(postingOpen(posting({ positions: [] }), '2026-12-10')).toBe(false);
  });
});

describe('pengaturan lowongan', () => {
  const input = {
    opensOn: '2026-12-01', closesOn: '2026-12-31', positions: ['Kasir', ' kasir ', 'Helper Gudang', ''], operatingHours: '08.00 – 21.00',
    trainingMonths: 3, trainingWages: ['100', '100', 200], trainingBonus: '50', notes: '',
  };
  it('posisi kembar dan kosong dibuang; angka disimpan rupiah utuh', () => {
    const result = cleanPosting(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.positions).toEqual(['Kasir', 'Helper Gudang']);
    expect(result.value.trainingWages).toEqual([100, 100, 200]);
    expect(result.value.trainingBonus).toBe(50);
  });
  it('jumlah baris gaji harus sama dengan lama training', () => {
    expect(cleanPosting({ ...input, trainingWages: ['100'] }).ok).toBe(false);
  });
  it('tanggal akhir sebelum tanggal mulai ditolak; satu tanggal saja ditolak', () => {
    expect(cleanPosting({ ...input, closesOn: '2026-11-01' }).ok).toBe(false);
    expect(cleanPosting({ ...input, closesOn: '' }).ok).toBe(false);
    expect(cleanPosting({ ...input, opensOn: '', closesOn: '' }).ok).toBe(true);
  });
  it('gaji pecahan atau negatif ditolak', () => {
    expect(cleanPosting({ ...input, trainingWages: ['100', '-1', '100'] }).ok).toBe(false);
    expect(cleanPosting({ ...input, trainingWages: ['100', '10.5', '100'] }).ok).toBe(false);
  });
});

describe('formulir lamaran', () => {
  const positions = ['Kasir', 'Pramuniaga'];
  it('lolos dan merapikan nama serta nomor', () => {
    const result = cleanApplication(form(), positions, '2026-12-07');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.name).toBe('Budi Santoso');
    expect(result.value.phone).toBe('081234567890');
    expect(result.value.experiences).toEqual([{ company: 'Toko A', role: 'Kasir', years: 1, months: 6, leaveReason: 'Kontrak habis' }]);
  });
  it('posisi harus salah satu yang dibuka', () => {
    expect(cleanApplication(form({ position: 'Manajer' }), positions, '2026-12-07').ok).toBe(false);
  });
  it('tanggal lahir wajib dan masuk akal', () => {
    expect(cleanApplication(form({ birthDate: '' }), positions, '2026-12-07').ok).toBe(false);
    expect(cleanApplication(form({ birthDate: '2020-01-01' }), positions, '2026-12-07').ok).toBe(false);
  });
  it('pengalaman wajib kecuali centang belum pernah bekerja', () => {
    expect(cleanApplication(form({ experiences: [] }), positions, '2026-12-07').ok).toBe(false);
    const none = cleanApplication(form({ noExperience: true, experiences: [] }), positions, '2026-12-07');
    expect(none.ok && none.value.experiences).toEqual([]);
  });
  it('pengalaman tanpa alasan keluar atau tanpa lama bekerja ditolak; paling banyak 5', () => {
    const exp = { company: 'Toko A', role: 'Kasir', years: '1', months: '0', leaveReason: 'Pindah' };
    expect(cleanApplication(form({ experiences: [{ ...exp, leaveReason: '' }] }), positions, '2026-12-07').ok).toBe(false);
    expect(cleanApplication(form({ experiences: [{ ...exp, years: '0', months: '' }] }), positions, '2026-12-07').ok).toBe(false);
    expect(cleanApplication(form({ experiences: Array(6).fill(exp) }), positions, '2026-12-07').ok).toBe(false);
  });
  it('nomor WA salah ditolak', () => {
    expect(cleanApplication(form({ phone: '123' }), positions, '2026-12-07').ok).toBe(false);
  });
});

describe('lain-lain', () => {
  it('total lama bekerja dijumlah dari semua pengalaman', () => {
    expect(totalExperience([{ years: 1, months: 8 }, { years: 0, months: 6 }])).toBe('2 tahun 2 bulan');
    expect(totalExperience([])).toBe('Belum pernah bekerja');
  });
  it('jadwal interview dibaca sebagai jam WIB', () => {
    expect(interviewInstant('2026-12-08', '10:00')?.toISOString()).toBe('2026-12-08T03:00:00.000Z');
    expect(interviewInstant('2026-12-08', '25:00')).toBeNull();
  });
});

describe('jenis kelamin lowongan', () => {
  it('pelamar lain tetap boleh, diberi tahu di akhir', () => {
    expect(genderNotice('ALL', 'MALE')).toBeNull();
    expect(genderNotice('FEMALE', 'FEMALE')).toBeNull();
    expect(genderNotice(undefined, 'MALE')).toBeNull();
    expect(genderNotice('FEMALE', 'MALE')).toBe('Lowongan ini hanya untuk perempuan. Karena Anda laki-laki, lamaran Anda tetap diterima, tetapi kemungkinan akan ditolak.');
  });
  it('pengaturan menolak pilihan yang tidak dikenal; bawaan terbuka untuk semua', () => {
    const base = { opensOn: '', closesOn: '', positions: [], operatingHours: '', trainingMonths: 0, trainingWages: [], trainingBonus: 0, notes: '' };
    expect(cleanPosting({ ...base, genderPreference: 'X' }).ok).toBe(false);
    const ok = cleanPosting(base);
    expect(ok.ok && ok.value.genderPreference).toBe('ALL');
  });
});

describe('panggil interview sekaligus & nilai tes (owner 2026-12-07)', () => {
  it('jadwal bawaan besok, termasuk pergantian bulan dan tahun', () => {
    expect(nextDay('2026-12-07')).toBe('2026-12-08');
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(nextDay('2028-02-28')).toBe('2028-02-29');
  });
  it('sapaan mengikuti jam WIB', () => {
    expect(greetingFor(new Date('2026-12-07T00:30:00Z'))).toBe('pagi'); // 07.30 WIB
    expect(greetingFor(new Date('2026-12-07T05:00:00Z'))).toBe('siang'); // 12.00 WIB
    expect(greetingFor(new Date('2026-12-07T09:00:00Z'))).toBe('sore'); // 16.00 WIB
    expect(greetingFor(new Date('2026-12-07T13:00:00Z'))).toBe('malam'); // 20.00 WIB
    expect(greetingFor(new Date('2026-12-06T20:30:00Z'))).toBe('malam'); // 03.30 WIB
  });
  it('pesan undangan berisi sapaan, nama, posisi, jadwal, dan tempat', () => {
    const text = interviewInvitationText({
      name: 'Budi Santoso', position: 'Kasir', interviewAt: new Date('2026-12-08T03:00:00Z'), place: 'kantor kami',
      now: new Date('2026-12-07T09:00:00Z'),
    });
    expect(text).toContain('Selamat sore Budi Santoso');
    expect(text).toContain('posisi Kasir');
    expect(text).toContain('pukul 10.00 WIB di kantor kami');
  });
  it('nilai = total benar dari bagian yang selesai', () => {
    expect(testScore([])).toBeNull();
    expect(testScore([{ finished: false, correct: 3 }])).toBeNull();
    expect(testScore([{ finished: true, correct: 18 }, { finished: true, correct: 15 }, { finished: false, correct: 9 }])).toBe(33);
  });
});
