// Aturan murni Pinjaman Gudang & Barter Cash PG-1
// (spec docs/work/specs/2026-12-03-pinjaman-gudang-barter-cash-design.md §3) — tanpa DB supaya bisa dites.
// Kategori Pengeluaran Kasir "khusus" = uang laci yang keluar tetapi BUKAN biaya toko.

export const SPECIAL_EXPENSE_SETTINGS_KEY = 'special_expense_categories'

/** Hanya Owner/GM yang boleh mengubah pengaturan kategori khusus. */
export const SPECIAL_EXPENSE_EDITOR_ROLES: readonly string[] = ['OWNER', 'GM']

export interface LoanCategorySetting {
  categoryId: number
  /** Cabang yang meminjam uang laci (mis. Gudang). Laci cabang ini sendiri tidak boleh memakai kategorinya. */
  borrowerBranchId: number
}

export interface BarterCategorySetting {
  categoryId: number
  /** Metode bayar uang masuk barter; rekening tujuan dibaca dari pemetaan metode → Tempat Uang per cabang. */
  paymentMethodId: number
}

export interface SpecialExpenseSettings {
  loans: LoanCategorySetting[]
  /** 'YYYY-MM-DD' WIB. Pinjaman sebelum tanggal ini tidak dihitung (owner 2026-12-02: mulai sekarang). */
  loanStartDate: string
  barters: BarterCategorySetting[]
}

export const DEFAULT_LOAN_START_DATE = '2026-12-03'

export const EMPTY_SPECIAL_EXPENSE_SETTINGS: SpecialExpenseSettings = {
  loans: [],
  loanStartDate: DEFAULT_LOAN_START_DATE,
  barters: [],
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

/** Pesan kesalahan berbahasa Indonesia, atau null bila valid (bentuk & keunikan saja; keberadaan data dicek service). */
export function validateSpecialExpenseSettings(s: SpecialExpenseSettings): string | null {
  if (!isIsoDate(s.loanStartDate)) return 'Tanggal mulai pinjaman tidak valid'
  const used = new Set<number>()
  for (const l of s.loans) {
    if (!isPositiveInt(l.categoryId) || !isPositiveInt(l.borrowerBranchId)) return 'Isian pinjaman belum lengkap'
    if (used.has(l.categoryId)) return 'Satu kategori kasir hanya boleh dipakai sekali'
    used.add(l.categoryId)
  }
  for (const b of s.barters) {
    if (!isPositiveInt(b.categoryId) || !isPositiveInt(b.paymentMethodId)) return 'Isian barter belum lengkap'
    if (used.has(b.categoryId)) return 'Satu kategori kasir hanya boleh dipakai sekali'
    used.add(b.categoryId)
  }
  return null
}

/** Pengaturan tersimpan; rusak/kosong → kosong (tidak ada kategori khusus). */
export function parseSpecialExpenseSettings(raw: string | null | undefined): SpecialExpenseSettings {
  if (!raw) return EMPTY_SPECIAL_EXPENSE_SETTINGS
  try {
    const p = JSON.parse(raw) as Partial<SpecialExpenseSettings>
    const s: SpecialExpenseSettings = {
      loans: Array.isArray(p.loans)
        ? p.loans.map((l) => ({ categoryId: Number(l?.categoryId), borrowerBranchId: Number(l?.borrowerBranchId) }))
        : [],
      loanStartDate: typeof p.loanStartDate === 'string' ? p.loanStartDate : DEFAULT_LOAN_START_DATE,
      barters: Array.isArray(p.barters)
        ? p.barters.map((b) => ({ categoryId: Number(b?.categoryId), paymentMethodId: Number(b?.paymentMethodId) }))
        : [],
    }
    return validateSpecialExpenseSettings(s) ? EMPTY_SPECIAL_EXPENSE_SETTINGS : s
  } catch {
    return EMPTY_SPECIAL_EXPENSE_SETTINGS
  }
}

export function specialCategoryIds(s: SpecialExpenseSettings): number[] {
  return [...s.loans.map((l) => l.categoryId), ...s.barters.map((b) => b.categoryId)]
}

/**
 * PG-4 (spec §6): kategori kasir barter yang uang masuknya lewat metode bayar ini.
 * Dipakai hitungan verifikasi non-tunai — barter di shift itu ikut "angka sistem" metode tersebut.
 */
export function barterCategoryIdsForMethod(s: SpecialExpenseSettings, paymentMethodId: number): number[] {
  return s.barters.filter((b) => b.paymentMethodId === paymentMethodId).map((b) => b.categoryId)
}

/**
 * Pesan penolakan bila kategori pinjaman dipakai di laci cabang peminjamnya sendiri
 * (kasir Gudang membayar supplier Gudang = bukan pinjaman), atau null bila boleh.
 */
export function loanCategoryRejection(s: SpecialExpenseSettings, categoryId: number | null | undefined, branchId: number): string | null {
  if (categoryId == null) return null
  const loan = s.loans.find((l) => l.categoryId === categoryId)
  if (loan && loan.borrowerBranchId === branchId) {
    return 'Kategori pinjaman ini tidak bisa dipakai di cabang peminjamnya sendiri — pilih kategori pengeluaran biasa'
  }
  return null
}

/**
 * Status pinjaman dihitung dari shift & setoran (tidak disimpan):
 * OPEN_SHIFT shift berjalan · UNDEPOSITED shift tutup, belum disetor · PENDING setoran menunggu verifikasi ·
 * SETTLED setoran terverifikasi (lunas).
 */
export type LoanStatus = 'OPEN_SHIFT' | 'UNDEPOSITED' | 'PENDING' | 'SETTLED'

export const LOAN_STATUS_LABELS: Record<LoanStatus, string> = {
  OPEN_SHIFT: 'Shift masih berjalan',
  UNDEPOSITED: 'Belum disetor',
  PENDING: 'Menunggu verifikasi setoran',
  SETTLED: 'Lunas',
}

/**
 * `depositStatus` = status setoran AKTIF yang memuat shift itu (baris `cash_deposit_shifts` belum dilepas),
 * atau null. Setoran batal/dikoreksi melepas shift-nya, jadi status mengikuti setoran pengganti.
 */
export function loanStatus(shiftStatus: string, depositStatus: string | null): LoanStatus {
  if (shiftStatus === 'OPEN') return 'OPEN_SHIFT'
  if (depositStatus === 'VERIFIED') return 'SETTLED'
  if (depositStatus === 'PENDING') return 'PENDING'
  return 'UNDEPOSITED'
}

/** Bagian catatan pinjaman yang dibutuhkan ringkasan saldo. */
export interface LoanSummaryInput {
  branchId: number
  branchName: string
  borrowerBranchId: number
  borrowerBranchName: string
  amount: number
  proofImage: string | null
  status: LoanStatus
}

export interface LoanBalance {
  branchId: number
  branchName: string
  borrowerBranchName: string
  outstanding: number
  outstandingCount: number
  settled: number
  withoutProof: number
}

/** Saldo belum lunas per toko per peminjam. */
export function summarizeLoans(rows: LoanSummaryInput[]): LoanBalance[] {
  const map = new Map<string, LoanBalance>()
  for (const r of rows) {
    const key = `${r.branchId}:${r.borrowerBranchId}`
    const cur = map.get(key) ?? {
      branchId: r.branchId, branchName: r.branchName, borrowerBranchName: r.borrowerBranchName,
      outstanding: 0, outstandingCount: 0, settled: 0, withoutProof: 0,
    }
    if (r.status === 'SETTLED') cur.settled += r.amount
    else {
      cur.outstanding += r.amount
      cur.outstandingCount += 1
    }
    if (!r.proofImage) cur.withoutProof += 1
    map.set(key, cur)
  }
  return [...map.values()].sort((a, b) => b.outstanding - a.outstanding || a.branchName.localeCompare(b.branchName))
}
