import { db, appSettings, auditLogs, branches, cashFlowCategories, expenseCategories, paymentMethods, eq, inArray, sql } from '../db'
import {
  SPECIAL_EXPENSE_EDITOR_ROLES, SPECIAL_EXPENSE_SETTINGS_KEY, loanCategoryRejection, loanStatus,
  parseSpecialExpenseSettings, specialCategoryIds, validateSpecialExpenseSettings,
  type LoanStatus, type SpecialExpenseSettings,
} from './special-expense-rules'

// Pinjaman Gudang & Barter Cash PG-1 (spec docs/work/specs/2026-12-03-pinjaman-gudang-barter-cash-design.md §3).
// Hanya membaca catatan kasir; satu-satunya penulisan = pengaturan kategori khusus di app_settings.

export class SpecialExpenseError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message)
    this.name = 'SpecialExpenseError'
  }
}

type Executor = Pick<typeof db, 'select' | 'execute'>
type Row = Record<string, unknown>
const num = (v: unknown) => (v == null ? 0 : Number(v))

export async function getSpecialExpenseSettings(executor: Executor = db): Promise<SpecialExpenseSettings> {
  const [row] = await executor
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, SPECIAL_EXPENSE_SETTINGS_KEY))
    .limit(1)
  return parseSpecialExpenseSettings(row?.value)
}

export async function setSpecialExpenseSettings(
  next: SpecialExpenseSettings,
  actor: { userId: number; branchId: number; role: string },
): Promise<SpecialExpenseSettings> {
  if (!SPECIAL_EXPENSE_EDITOR_ROLES.includes(actor.role)) {
    throw new SpecialExpenseError('Hanya Owner/GM yang boleh mengubah kategori khusus', 403)
  }
  const problem = validateSpecialExpenseSettings(next)
  if (problem) throw new SpecialExpenseError(problem)

  const ids = specialCategoryIds(next)
  if (ids.length) {
    const cats = await db
      .select({ id: expenseCategories.id, name: expenseCategories.name, reportKind: cashFlowCategories.reportKind, linkedId: cashFlowCategories.id })
      .from(expenseCategories)
      .leftJoin(cashFlowCategories, eq(cashFlowCategories.id, expenseCategories.cashFlowCategoryId))
      .where(inArray(expenseCategories.id, ids))
    if (cats.length !== ids.length) throw new SpecialExpenseError('Kategori kasir tidak ditemukan')
    const linked = cats.find((c) => c.linkedId != null && c.reportKind !== NON_COST_REPORT_KIND)
    if (linked) {
      throw new SpecialExpenseError(
        `Kategori "${linked.name}" disambungkan ke kategori Arus Kas yang dihitung biaya — sambungkan ke kategori "Bukan biaya" atau lepas dulu di Kategori Kas`,
      )
    }
  }
  const branchIds = [...new Set(next.loans.map((l) => l.borrowerBranchId))]
  if (branchIds.length) {
    const found = await db.select({ id: branches.id }).from(branches).where(inArray(branches.id, branchIds))
    if (found.length !== branchIds.length) throw new SpecialExpenseError('Cabang peminjam tidak ditemukan')
  }
  const methodIds = [...new Set(next.barters.map((b) => b.paymentMethodId))]
  if (methodIds.length) {
    const found = await db.select({ id: paymentMethods.id }).from(paymentMethods).where(inArray(paymentMethods.id, methodIds))
    if (found.length !== methodIds.length) throw new SpecialExpenseError('Metode bayar tidak ditemukan')
  }

  const value = JSON.stringify(next)
  return db.transaction(async (tx) => {
    const old = await getSpecialExpenseSettings(tx)
    await tx
      .insert(appSettings)
      .values({ key: SPECIAL_EXPENSE_SETTINGS_KEY, value, updatedBy: actor.userId, updatedAt: new Date() })
      .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedBy: actor.userId, updatedAt: new Date() } })
    await tx.insert(auditLogs).values({
      branchId: actor.branchId,
      userId: actor.userId,
      action: 'SPECIAL_EXPENSE_SETTINGS_UPDATE',
      tableName: 'app_settings',
      recordId: SPECIAL_EXPENSE_SETTINGS_KEY,
      oldData: JSON.stringify(old),
      newData: value,
    })
    return next
  })
}

/** Jenis laporan kategori Arus Kas "Bukan biaya" (Laba Rugi tidak menghitung dan tidak menandainya). */
export const NON_COST_REPORT_KIND = 'NON_COST'

/** Apakah kategori kasir ini kategori khusus (bukan biaya) — sambungannya ke Arus Kas hanya boleh ke "Bukan biaya". */
export async function isSpecialExpenseCategory(categoryId: number): Promise<boolean> {
  return specialCategoryIds(await getSpecialExpenseSettings()).includes(categoryId)
}

/** Pesan penolakan kategori pinjaman di laci cabang peminjam, atau null. */
export async function checkExpenseCategoryForBranch(categoryId: number | null | undefined, branchId: number): Promise<string | null> {
  if (categoryId == null) return null
  return loanCategoryRejection(await getSpecialExpenseSettings(), categoryId, branchId)
}

// ── Daftar ──────────────────────────────────────────────────────────────────

/** Tanggal WIB catatan kasir (fungsi, bukan konstanta: modul ini diimpor tes yang memalsukan `@/lib/db`). */
const createdOn = () => sql`to_char(se.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')`

export interface LoanRow {
  expenseId: number
  date: string
  createdAt: string
  branchId: number
  branchName: string
  borrowerBranchId: number
  borrowerBranchName: string
  categoryName: string
  cashierName: string | null
  shiftId: number
  shiftNumber: number
  amount: number
  note: string
  proofImage: string | null
  status: LoanStatus
  depositId: number | null
  depositNumber: string | null
}

/** Semua catatan pinjaman sejak tanggal mulai, terbaru dulu. `branchId` = batasi ke satu cabang (scope user). */
export async function listLoans(params: { branchId: number | null; settings?: SpecialExpenseSettings }): Promise<LoanRow[]> {
  const settings = params.settings ?? (await getSpecialExpenseSettings())
  if (!settings.loans.length) return []
  const borrowerByCategory = new Map(settings.loans.map((l) => [l.categoryId, l.borrowerBranchId]))
  const catIds = settings.loans.map((l) => l.categoryId)
  const branchFilter = params.branchId != null ? sql`AND s.branch_id = ${params.branchId}` : sql``
  const rows = (await db.execute(sql`
    SELECT se.id, ${createdOn()} AS created_on, se.created_at, se.category_id, ec.name AS category_name,
      s.branch_id, b.name AS branch_name, s.id AS shift_id, s.shift_number, s.status AS shift_status,
      u.name AS cashier_name, se.amount, se.note, se.proof_image,
      d.id AS deposit_id, d.deposit_number, d.status AS deposit_status
    FROM petshop.shift_expenses se
    JOIN petshop.shifts s ON s.id = se.shift_id
    JOIN petshop.branches b ON b.id = s.branch_id
    LEFT JOIN petshop.expense_categories ec ON ec.id = se.category_id
    LEFT JOIN petshop.users u ON u.id = se.cashier_id
    LEFT JOIN LATERAL (
      SELECT cd.id, cd.deposit_number, cd.status
      FROM petshop.cash_deposit_shifts ds JOIN petshop.cash_deposits cd ON cd.id = ds.deposit_id
      WHERE ds.shift_id = s.id AND ds.released_at IS NULL
      ORDER BY ds.id DESC LIMIT 1
    ) d ON TRUE
    WHERE se.category_id IN (${sql.join(catIds.map((id) => sql`${id}`), sql`, `)})
      AND ${createdOn()} >= ${settings.loanStartDate}
      ${branchFilter}
    ORDER BY se.created_at DESC, se.id DESC
  `)) as Row[]

  const borrowerIds = [...new Set(settings.loans.map((l) => l.borrowerBranchId))]
  const borrowerNames = new Map(
    (await db.select({ id: branches.id, name: branches.name }).from(branches).where(inArray(branches.id, borrowerIds)))
      .map((b) => [b.id, b.name]),
  )

  return rows.map((r) => {
    const borrowerBranchId = borrowerByCategory.get(num(r.category_id)) ?? 0
    return {
      expenseId: num(r.id),
      date: String(r.created_on),
      createdAt: new Date(String(r.created_at)).toISOString(),
      branchId: num(r.branch_id),
      branchName: String(r.branch_name),
      borrowerBranchId,
      borrowerBranchName: borrowerNames.get(borrowerBranchId) ?? '-',
      categoryName: String(r.category_name ?? ''),
      cashierName: r.cashier_name == null ? null : String(r.cashier_name),
      shiftId: num(r.shift_id),
      shiftNumber: num(r.shift_number),
      amount: num(r.amount),
      note: String(r.note ?? ''),
      proofImage: r.proof_image == null ? null : String(r.proof_image),
      status: loanStatus(String(r.shift_status), r.deposit_status == null ? null : String(r.deposit_status)),
      depositId: r.deposit_id == null ? null : num(r.deposit_id),
      depositNumber: r.deposit_number == null ? null : String(r.deposit_number),
    }
  })
}

export interface BarterRow {
  date: string
  branchId: number
  branchName: string
  categoryName: string
  paymentMethodName: string
  moneyPlaceName: string | null
  count: number
  amount: number
}

/** Barter per hari per cabang per kategori, `from`–`to` WIB. Rekening tujuan dari pemetaan metode → Tempat Uang cabang. */
export async function listBarters(params: {
  branchId: number | null
  from: string
  to: string
  settings?: SpecialExpenseSettings
}): Promise<BarterRow[]> {
  const settings = params.settings ?? (await getSpecialExpenseSettings())
  if (!settings.barters.length) return []
  const pairs = settings.barters.map((b) => sql`(${b.categoryId}::int, ${b.paymentMethodId}::int)`)
  const branchFilter = params.branchId != null ? sql`AND s.branch_id = ${params.branchId}` : sql``
  const rows = (await db.execute(sql`
    WITH cfg(category_id, payment_method_id) AS (VALUES ${sql.join(pairs, sql`, `)})
    SELECT ${createdOn()} AS created_on, s.branch_id, b.name AS branch_name, ec.name AS category_name,
      pm.name AS method_name, mp.name AS place_name, count(*)::int AS cnt, sum(se.amount)::bigint AS total
    FROM petshop.shift_expenses se
    JOIN cfg ON cfg.category_id = se.category_id
    JOIN petshop.shifts s ON s.id = se.shift_id
    JOIN petshop.branches b ON b.id = s.branch_id
    JOIN petshop.expense_categories ec ON ec.id = se.category_id
    JOIN petshop.payment_methods pm ON pm.id = cfg.payment_method_id
    LEFT JOIN petshop.payment_method_money_places pmp ON pmp.payment_method_id = cfg.payment_method_id AND pmp.branch_id = s.branch_id
    LEFT JOIN petshop.money_places mp ON mp.id = pmp.money_place_id
    WHERE ${createdOn()} BETWEEN ${params.from} AND ${params.to}
      ${branchFilter}
    GROUP BY 1, 2, 3, 4, 5, 6
    ORDER BY 1 DESC, 3, 4
  `)) as Row[]
  return rows.map((r) => ({
    date: String(r.created_on),
    branchId: num(r.branch_id),
    branchName: String(r.branch_name),
    categoryName: String(r.category_name),
    paymentMethodName: String(r.method_name),
    moneyPlaceName: r.place_name == null ? null : String(r.place_name),
    count: num(r.cnt),
    amount: num(r.total),
  }))
}
