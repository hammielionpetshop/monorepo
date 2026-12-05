import Big from 'big.js'
import {
  db,
  moneyPlaces,
  transactions,
  transactionItems,
  transactionPayments,
  shifts,
  shiftExpenses,
  branches,
  paymentMethods,
  debtPayments,
  customerDepositEntries,
  returns,
  returnItems,
  eq,
  and,
  or,
  sql,
  desc,
  inArray,
  isNull,
} from '@/lib/db'
import { getInternalReturnPLAdjustments } from './internal-return-report'

export interface ShiftStatusItem {
  branchId: number
  /** Cabang 2 laci: satu item per laci, nama "Cabang · Nama Laci". */
  branchName: string
  shiftId: number | null
  status: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED' | null
}

export interface DailySummaryData {
  totalRevenue: string
  totalTransactions: number
  grossProfitEstimate: string
  totalExpenses: string
  shiftStatuses: ShiftStatusItem[]
  /** Kas yang seharusnya ada sekarang di laci shift yang masih OPEN (penjualan tunai − pengeluaran + pelunasan piutang tunai). */
  expectedCashOnHand: string
  /** Pelunasan piutang tunai yang diterima hari ini, lintas semua shift (bukan cuma yang masih OPEN). */
  totalDebtCashToday: string
}

const SHIFT_TODAY_FILTER = sql`(${shifts.openedAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date`

export async function getDailySummary(branchId?: number): Promise<DailySummaryData> {
  const [revenueRows, cogsRows, shiftRows, debtCashTodayRows, returnTodayRows] = await Promise.all([
    // Query 1a: Revenue dan jumlah transaksi
    db
      .select({
        totalRevenue: sql<string | null>`SUM(${transactions.payableAmount})`,
        totalTransactions: sql<number>`COUNT(${transactions.id})::integer`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.status, 'COMPLETED'),
          sql`(${transactions.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date`,
          branchId ? eq(transactions.branchId, branchId) : undefined
        )
      ),

    // Query 1b: COGS dari transaction_items (inner join untuk filter status)
    db
      .select({
        totalCogs: sql<string | null>`SUM(${transactionItems.cogs})`,
      })
      .from(transactionItems)
      .innerJoin(
        transactions,
        and(
          eq(transactionItems.transactionId, transactions.id),
          eq(transactions.status, 'COMPLETED'),
          sql`(${transactions.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date`,
          branchId ? eq(transactions.branchId, branchId) : undefined
        )
      ),

    // Query 2: Status shift dan pengeluaran per cabang
    db
      .select({
        branchId: branches.id,
        branchName: branches.name,
        drawerCount: branches.drawerCount,
        moneyPlaceId: shifts.moneyPlaceId,
        drawerName: moneyPlaces.name,
        shiftId: shifts.id,
        shiftStatus: shifts.status,
        expenseAmount: shiftExpenses.amount,
      })
      .from(branches)
      .leftJoin(
        shifts,
        and(
          eq(shifts.branchId, branches.id),
          or(
            SHIFT_TODAY_FILTER,
            eq(shifts.status, 'OPEN'),
          ),
        ),
      )
      .leftJoin(moneyPlaces, eq(moneyPlaces.id, shifts.moneyPlaceId))
      .leftJoin(shiftExpenses, eq(shiftExpenses.shiftId, shifts.id))
      .where(
        and(
          eq(branches.isActive, true),
          branchId ? eq(branches.id, branchId) : undefined
        )
      )
      .orderBy(branches.name, desc(shifts.id)),

    // Query 3: Pelunasan piutang tunai hari ini, lintas semua shift (bukan cuma yang OPEN)
    db
      .select({
        total: sql<string | null>`SUM(${debtPayments.amount})`,
      })
      .from(debtPayments)
      .innerJoin(paymentMethods, eq(debtPayments.paymentMethodId, paymentMethods.id))
      .innerJoin(shifts, eq(debtPayments.shiftId, shifts.id))
      .where(
        and(
          eq(paymentMethods.type, 'CASH'),
          isNull(debtPayments.voidedAt),
          sql`(${debtPayments.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date`,
          branchId ? eq(shifts.branchId, branchId) : undefined
        )
      ),

    // Query 4: Retur penjualan hari ini (tanggal retur) — pengurang omzet & HPP, sama dengan Laba Rugi.
    // HPP porsi retur dihitung dari snapshot baris transaksi (HPP baris × qty retur ÷ qty baris).
    db
      .select({
        amount: sql<string | null>`SUM(${returnItems.refundAmount})`,
        cogs: sql<string | null>`ROUND(SUM(COALESCE(${transactionItems.cogs}, 0)::numeric * ${returnItems.qty} / NULLIF(${transactionItems.qty}, 0)))`,
      })
      .from(returnItems)
      .innerJoin(returns, eq(returnItems.returnId, returns.id))
      .innerJoin(transactions, eq(returns.transactionId, transactions.id))
      .innerJoin(transactionItems, eq(returnItems.transactionItemId, transactionItems.id))
      .where(
        and(
          isNull(returns.cancelledAt),
          eq(transactions.status, 'COMPLETED'),
          sql`(${returns.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date`,
          branchId ? eq(transactions.branchId, branchId) : undefined
        )
      ),
  ])

  // Kalkulasi finansial dengan big.js
  // Revisi Harga Beli kiriman internal yang disetujui hari ini (RI8) — sama dengan Laba Rugi: omzet
  // cabang pengirim dikoreksi, Penyesuaian Modal cabang penerima masuk laba.
  const todayWib = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
  const revisionRows = (await getInternalReturnPLAdjustments(todayWib, todayWib)).filter((r) => !branchId || r.branchId === branchId)
  const revisionRevenue = revisionRows.reduce((sum, r) => sum + r.revenueCorrection, 0)
  const revisionCostAdjustment = revisionRows.reduce((sum, r) => sum + r.costAdjustment, 0)

  const totalRevenue = new Big(revenueRows[0]?.totalRevenue ?? '0').minus(returnTodayRows[0]?.amount ?? '0').minus(revisionRevenue)
  const totalCogs = new Big(cogsRows[0]?.totalCogs ?? '0').minus(returnTodayRows[0]?.cogs ?? '0')
  const grossProfitEstimate = totalRevenue.minus(totalCogs).plus(revisionCostAdjustment)
  const totalTransactions = revenueRows[0]?.totalTransactions ?? 0

  // Proses data shift: kelompokkan per cabang
  type BranchEntry = {
    branchId: number
    branchName: string
    shiftId: number | null
    status: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED' | null
    totalExpenses: Big
  }

  const branchMap = new Map<string, BranchEntry>()
  // Kas di tangan: semua shift yang masih OPEN (cabang 2 laci bisa punya dua sekaligus).
  const openShiftIdSet = new Set<number>()

  for (const row of shiftRows) {
    if (row.shiftId != null && row.shiftStatus === 'OPEN') openShiftIdSet.add(row.shiftId)
    // Multi laci: cabang 2 laci ditampilkan per laci; cabang 1 laci tetap satu kartu per cabang.
    const perDrawer = row.drawerCount === 2 && row.moneyPlaceId != null
    const key = perDrawer ? `${row.branchId}-${row.moneyPlaceId}` : String(row.branchId)
    const existing = branchMap.get(key)

    if (!existing) {
      // Baris pertama per cabang/laci = shift paling baru (ORDER BY shifts.id DESC)
      branchMap.set(key, {
        branchId: row.branchId,
        branchName: perDrawer && row.drawerName ? `${row.branchName} · ${row.drawerName}` : row.branchName,
        shiftId: row.shiftId ?? null,
        status: (row.shiftStatus as BranchEntry['status']) ?? null,
        totalExpenses: row.expenseAmount ? new Big(row.expenseAmount) : new Big(0),
      })
    } else {
      // Baris berikutnya per cabang: akumulasi pengeluaran dari semua shift hari ini
      if (row.expenseAmount) {
        existing.totalExpenses = existing.totalExpenses.plus(new Big(row.expenseAmount))
      }
    }
  }

  // Agregasi total pengeluaran dari semua cabang
  let totalExpenses = new Big(0)
  const shiftStatuses: ShiftStatusItem[] = []

  for (const branch of branchMap.values()) {
    totalExpenses = totalExpenses.plus(branch.totalExpenses)
    shiftStatuses.push({
      branchId: branch.branchId,
      branchName: branch.branchName,
      shiftId: branch.shiftId,
      status: branch.status,
    })
  }

  // Kas di tangan: hanya dihitung dari shift yang masih OPEN sekarang, bukan shift hari ini
  // yang sudah ditutup (yang sudah ditutup kasnya sudah disetor, tidak lagi "di laci").
  const openShiftIds = [...openShiftIdSet]

  let expectedCashOnHand = new Big(0)
  if (openShiftIds.length > 0) {
    const [cashSalesRows, openExpenseRows, openDebtCashRows, openDepositCashRows] = await Promise.all([
      db
        .select({
          totalCash: sql<string | null>`SUM(${transactionPayments.amount})`,
          totalChange: sql<string | null>`SUM(${transactions.changeAmount})`,
        })
        .from(transactionPayments)
        .innerJoin(paymentMethods, eq(transactionPayments.paymentMethodId, paymentMethods.id))
        .innerJoin(transactions, eq(transactionPayments.transactionId, transactions.id))
        .where(
          and(
            eq(paymentMethods.type, 'CASH'),
            eq(transactions.status, 'COMPLETED'),
            inArray(transactions.shiftId, openShiftIds)
          )
        ),
      db
        .select({ total: sql<string | null>`SUM(${shiftExpenses.amount})` })
        .from(shiftExpenses)
        .where(inArray(shiftExpenses.shiftId, openShiftIds)),
      db
        .select({ total: sql<string | null>`SUM(${debtPayments.amount})` })
        .from(debtPayments)
        .innerJoin(paymentMethods, eq(debtPayments.paymentMethodId, paymentMethods.id))
        .where(
          and(
            eq(paymentMethods.type, 'CASH'),
            isNull(debtPayments.voidedAt),
            inArray(debtPayments.shiftId, openShiftIds)
          )
        ),
      // Isi Deposit Pelanggan tunai (Tahap 4a) ikut isi laci.
      db
        .select({ total: sql<string | null>`SUM(${customerDepositEntries.amount})` })
        .from(customerDepositEntries)
        .innerJoin(paymentMethods, eq(customerDepositEntries.paymentMethodId, paymentMethods.id))
        .where(
          and(
            eq(paymentMethods.type, 'CASH'),
            inArray(customerDepositEntries.kind, ['TOPUP', 'REFUND']),
            isNull(customerDepositEntries.voidedAt),
            inArray(customerDepositEntries.shiftId, openShiftIds)
          )
        ),
    ])

    const cashSales = new Big(cashSalesRows[0]?.totalCash ?? '0')
    const change = new Big(cashSalesRows[0]?.totalChange ?? '0')
    const openExpenses = new Big(openExpenseRows[0]?.total ?? '0')
    const openDebtCash = new Big(openDebtCashRows[0]?.total ?? '0').plus(openDepositCashRows[0]?.total ?? '0')

    expectedCashOnHand = cashSales.minus(change).minus(openExpenses).plus(openDebtCash)
  }

  return {
    totalRevenue: totalRevenue.toString(),
    totalTransactions,
    grossProfitEstimate: grossProfitEstimate.toString(),
    expectedCashOnHand: expectedCashOnHand.toString(),
    totalDebtCashToday: new Big(debtCashTodayRows[0]?.total ?? '0').toString(),
    totalExpenses: totalExpenses.toString(),
    shiftStatuses,
  }
}

export interface BranchOfflineStatus {
  branchId: number
  branchName: string
  lastSeenAt: string | null
  isOffline: boolean
  offlineMinutes: number | null
}

const OFFLINE_THRESHOLD_MS = 30 * 60 * 1000 // 30 menit

export async function getOfflineBranches(): Promise<BranchOfflineStatus[]> {
  const allBranches = await db
    .select({
      id: branches.id,
      name: branches.name,
      lastSeenAt: branches.lastSeenAt,
    })
    .from(branches)
    .where(eq(branches.isActive, true))
    .orderBy(branches.name)

  const now = Date.now()

  return allBranches.map((b) => {
    const lastSeenAt = b.lastSeenAt ? b.lastSeenAt.toISOString() : null
    const isOffline =
      !b.lastSeenAt || now - b.lastSeenAt.getTime() > OFFLINE_THRESHOLD_MS
    const offlineMinutes = b.lastSeenAt
      ? Math.max(0, Math.floor((now - b.lastSeenAt.getTime()) / 60_000))
      : null

    return {
      branchId: b.id,
      branchName: b.name,
      lastSeenAt,
      isOffline,
      offlineMinutes,
    }
  })
}
