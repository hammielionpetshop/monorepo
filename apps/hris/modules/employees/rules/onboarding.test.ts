import { describe, expect, it } from 'vitest';
import {
  changedFromApplicant, cleanLoginEmailInput, firstMissingField, formatPersonName, loginEmailLocalPart, positionForApplicant, proposeLoginEmail,
} from './onboarding';

// Nama di tes ini karangan (repo publik).
describe('perapian nama', () => {
  it('huruf besar semua atau kecil semua jadi Huruf Besar Di Awal Kata', () => {
    expect(formatPersonName('RIZAL MAULANA')).toBe('Rizal Maulana');
    expect(formatPersonName('rizal maulana')).toBe('Rizal Maulana');
    expect(formatPersonName('  bUdI   sAntoso ')).toBe('Budi Santoso');
  });

  it('tanda hubung dan apostrof dipertahankan dengan wajar', () => {
    expect(formatPersonName('siti-nur aisyah')).toBe('Siti-Nur Aisyah');
    expect(formatPersonName("NUR'AINI")).toBe("Nur'aini");
    expect(formatPersonName('m. rizki')).toBe('M. Rizki');
  });

  it('kosong atau terlalu pendek ditolak', () => {
    expect(formatPersonName('')).toBeNull();
    expect(formatPersonName('a')).toBeNull();
    expect(formatPersonName(null)).toBeNull();
  });
});

describe('email login dari nama', () => {
  it('dua kata pertama saja, tanpa titik dan tanda baca', () => {
    expect(loginEmailLocalPart('Rizal Maulana')).toBe('rizalmaulana');
    expect(loginEmailLocalPart('Budi Santoso Hilman Hakim')).toBe('budisantoso');
    expect(loginEmailLocalPart('M. Rizki Pratama')).toBe('mrizki');
    expect(loginEmailLocalPart("Nur'aini Putri")).toBe('nurainiputri');
  });

  it('satu kata tetap dipakai; huruf beraksen jadi huruf biasa', () => {
    expect(loginEmailLocalPart('Rizal')).toBe('rizal');
    expect(loginEmailLocalPart('José André')).toBe('joseandre');
  });

  it('tanpa huruf yang tersisa → tidak ada usulan', () => {
    expect(loginEmailLocalPart('- .')).toBeNull();
    expect(proposeLoginEmail('12 34', () => false)).toBeNull();
  });

  it('tidak boleh duplikat: tambah angka mulai 2', () => {
    const taken = new Set(['rizalmaulana@hammielion.com', 'rizalmaulana2@hammielion.com']);
    expect(proposeLoginEmail('Rizal Maulana', (e) => taken.has(e))).toBe('rizalmaulana3@hammielion.com');
    expect(proposeLoginEmail('Rizal Maulana', () => false)).toBe('rizalmaulana@hammielion.com');
  });
});

describe('kelengkapan formulir', () => {
  it('menyebut kolom pertama yang kosong; 0 tanggungan dianggap terisi', () => {
    expect(firstMissingField({ name: 'Rizal Maulana' })).toBe('birthPlace');
    const full = {
      name: 'A B', birthPlace: 'X', birthDate: '2000-01-01', gender: 'MALE', religion: 'Islam', maritalStatus: 'Belum menikah',
      dependents: 0, education: 'SMA', nationalId: '1234567890123456', phone: '081234567890', address: 'Jl. X',
      emergencyContactName: 'C', emergencyContactPhone: '081234567891', emergencyContactRelation: 'Ibu', bankName: 'BCA',
      bankAccountNumber: '1234567', bankAccountHolder: 'A B', joinedOn: '2025-01-01',
    };
    expect(firstMissingField(full)).toBeNull();
    expect(firstMissingField({ ...full, address: '  ' })).toBe('address');
  });
});

describe('pelamar Diterima → formulir data karyawan', () => {
  const snapshot = {
    name: 'Siti Aminah', birthPlace: 'Bogor', birthDate: '2001-02-03', gender: 'FEMALE', religion: 'Islam',
    maritalStatus: 'Belum menikah', education: 'SMA/SMK', phone: '081234567890', address: 'Jl. Melati 1', position: 'Kasir',
  };

  it('tidak ada yang berubah bila isian sama (huruf besar & spasi diabaikan)', () => {
    expect(changedFromApplicant(snapshot, { ...snapshot, name: 'SITI  aminah', address: ' Jl. Melati 1 ' })).toEqual([]);
  });

  it('menandai isian yang dibetulkan karyawan', () => {
    expect(changedFromApplicant(snapshot, { ...snapshot, address: 'Jl. Mawar 2', phone: '089876543210' })).toEqual(['phone', 'address']);
  });

  it('tanpa salinan lamaran tidak ada tanda', () => {
    expect(changedFromApplicant(null, { name: 'x' })).toEqual([]);
  });

  it('jabatan dipilih dari posisi lamaran bila namanya sama', () => {
    const positions = [{ id: 1, name: 'Marketing' }, { id: 7, name: 'KASIR' }, { id: 8, name: 'Helper Gudang' }];
    expect(positionForApplicant(positions, 'Kasir')?.id).toBe(7);
    expect(positionForApplicant(positions, 'helper gudang')?.id).toBe(8);
    expect(positionForApplicant(positions, 'Pramuniaga')).toBeNull();
  });
});

describe('email login yang diketik karyawan (ganti email login)', () => {
  it('bagian depan atau alamat lengkap jadi alamat lengkap huruf kecil', () => {
    expect(cleanLoginEmailInput('budisantoso')).toBe('budisantoso@hammielion.com');
    expect(cleanLoginEmailInput('  BudiSantoso2 ')).toBe('budisantoso2@hammielion.com');
    expect(cleanLoginEmailInput('budisantoso@hammielion.com')).toBe('budisantoso@hammielion.com');
  });
  it('menolak titik, spasi, angka di tengah, domain lain, dan terlalu pendek', () => {
    for (const bad of ['budi.santoso', 'budi santoso', 'bu2di', 'budi@gmail.com', 'b', '', '2budi', null]) {
      expect(cleanLoginEmailInput(bad)).toBeNull();
    }
  });
});
