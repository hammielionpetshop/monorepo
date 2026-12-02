import { describe, expect, it } from 'vitest';
import { firstMissingField, formatPersonName, loginEmailLocalPart, proposeLoginEmail } from './onboarding';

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
