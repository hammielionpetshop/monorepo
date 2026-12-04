import { describe, expect, it } from 'vitest'
import {
  EMPTY_SPECIAL_EXPENSE_SETTINGS, barterCategoryIdsForMethod, loanCategoryRejection, loanStatus, parseSpecialExpenseSettings,
  specialCategoryIds, summarizeLoans, validateSpecialExpenseSettings, type SpecialExpenseSettings,
} from './special-expense-rules'

const settings: SpecialExpenseSettings = {
  loans: [{ categoryId: 16, borrowerBranchId: 2 }],
  loanStartDate: '2026-12-03',
  barters: [{ categoryId: 17, paymentMethodId: 5 }, { categoryId: 18, paymentMethodId: 6 }],
}

describe('status pinjaman', () => {
  it('shift berjalan selalu "shift masih berjalan"', () => {
    expect(loanStatus('OPEN', null)).toBe('OPEN_SHIFT')
  })
  it('shift tutup tanpa setoran aktif = belum disetor', () => {
    expect(loanStatus('CLOSED', null)).toBe('UNDEPOSITED')
    expect(loanStatus('FORCE_CLOSED', null)).toBe('UNDEPOSITED')
  })
  it('setoran menunggu verifikasi', () => {
    expect(loanStatus('CLOSED', 'PENDING')).toBe('PENDING')
  })
  it('setoran terverifikasi = lunas', () => {
    expect(loanStatus('CLOSED', 'VERIFIED')).toBe('SETTLED')
  })
  it('status setoran lain dianggap belum disetor', () => {
    expect(loanStatus('CLOSED', 'CANCELLED')).toBe('UNDEPOSITED')
  })
})

describe('pengaturan kategori khusus', () => {
  it('pengaturan sah lolos', () => {
    expect(validateSpecialExpenseSettings(settings)).toBeNull()
  })
  it('kategori yang sama tidak boleh dipakai dua kali', () => {
    expect(validateSpecialExpenseSettings({ ...settings, barters: [{ categoryId: 16, paymentMethodId: 5 }] })).toMatch(/sekali/)
  })
  it('tanggal mulai harus tanggal sungguhan', () => {
    expect(validateSpecialExpenseSettings({ ...settings, loanStartDate: '2026-02-30' })).toMatch(/Tanggal/)
  })
  it('isian kosong ditolak', () => {
    expect(validateSpecialExpenseSettings({ ...settings, loans: [{ categoryId: 0, borrowerBranchId: 2 }] })).toMatch(/lengkap/)
  })
  it('baca ulang JSON tersimpan', () => {
    expect(parseSpecialExpenseSettings(JSON.stringify(settings))).toEqual(settings)
  })
  it('JSON rusak/kosong = tidak ada kategori khusus', () => {
    expect(parseSpecialExpenseSettings('{rusak')).toEqual(EMPTY_SPECIAL_EXPENSE_SETTINGS)
    expect(parseSpecialExpenseSettings(null)).toEqual(EMPTY_SPECIAL_EXPENSE_SETTINGS)
  })
  it('daftar id kategori khusus', () => {
    expect(specialCategoryIds(settings)).toEqual([16, 17, 18])
  })
})

describe('kategori pinjaman di laci peminjam', () => {
  it('ditolak di cabang peminjam sendiri', () => {
    expect(loanCategoryRejection(settings, 16, 2)).toMatch(/peminjamnya sendiri/)
  })
  it('boleh di toko lain', () => {
    expect(loanCategoryRejection(settings, 16, 3)).toBeNull()
  })
  it('kategori biasa atau barter tidak dibatasi', () => {
    expect(loanCategoryRejection(settings, 17, 2)).toBeNull()
    expect(loanCategoryRejection(settings, null, 2)).toBeNull()
  })
})

describe('ringkasan saldo pinjaman', () => {
  const base = { branchId: 3, branchName: 'Toko A', borrowerBranchId: 2, borrowerBranchName: 'Gudang', proofImage: 'x' }
  it('belum lunas dijumlah, lunas dipisah, tanpa foto dihitung', () => {
    const [b] = summarizeLoans([
      { ...base, amount: 100, status: 'UNDEPOSITED' },
      { ...base, amount: 50, status: 'PENDING', proofImage: null },
      { ...base, amount: 70, status: 'SETTLED' },
    ])
    expect(b).toMatchObject({ outstanding: 150, outstandingCount: 2, settled: 70, withoutProof: 1 })
  })
  it('dipisah per toko', () => {
    const rows = summarizeLoans([
      { ...base, amount: 10, status: 'UNDEPOSITED' },
      { ...base, branchId: 4, branchName: 'Toko B', amount: 20, status: 'OPEN_SHIFT' },
    ])
    expect(rows.map((r) => r.branchName)).toEqual(['Toko B', 'Toko A'])
  })
})

describe('barter per metode (PG-4)', () => {
  it('hanya kategori barter yang metodenya sama', () => {
    expect(barterCategoryIdsForMethod(settings, 5)).toEqual([17])
    expect(barterCategoryIdsForMethod(settings, 6)).toEqual([18])
  })
  it('metode tanpa barter / pengaturan kosong = tidak ada', () => {
    expect(barterCategoryIdsForMethod(settings, 99)).toEqual([])
    expect(barterCategoryIdsForMethod(EMPTY_SPECIAL_EXPENSE_SETTINGS, 5)).toEqual([])
  })
  it('kategori pinjaman tidak pernah ikut', () => {
    expect(barterCategoryIdsForMethod({ ...settings, barters: [] }, 5)).toEqual([])
  })
})
