import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, roles, users, customers, paymentMethods, customerDebts, customerDepositEntries, debtPayments,
  shifts, shiftExpenses, transactions, transactionPayments, eq,
} from '../db'
import { autoCloseOverdueShifts } from './shift-auto-close'
import { computeLiveShiftBreakdown } from './shift-live-breakdown'

// Tutup otomatis 23.59 (16 Des 2026): kas sistemnya harus sama dengan hitungan shift terbuka/settle biasa.
const run = randomUUID().slice(0, 8)
let userId: number
let roleId: number
let cashId: number
let transferId: number

async function openShift(code: string) {
  const [branch] = await db.insert(branches).values({ code: `${code}${run}`, name: `Toko ${code} ${run}` }).returning()
  const [shift] = await db.insert(shifts).values({
    branchId: branch.id, openedById: userId, shiftNumber: 1, assignedCashiers: [userId], openingCash: 200_000,
    status: 'OPEN', origin: 'POS', openedAt: new Date(Date.now() - 2 * 86_400_000),
  }).returning()
  return { branchId: branch.id, shiftId: shift.id }
}

async function payDebt(branchId: number, shiftId: number, amount: number, paymentMethodId: number, voided = false) {
  const [c] = await db.insert(customers).values({ name: `Pelanggan FC ${run}` }).returning()
  const [debt] = await db.insert(customerDebts).values({
    customerId: c.id, branchId, totalAmount: amount, remainingAmount: voided ? amount : 0, createdBy: userId,
  }).returning()
  await db.insert(debtPayments).values({
    debtId: debt.id, branchId, shiftId, amount, paymentMethodId, createdBy: userId,
    ...(voided ? { voidedAt: new Date(), voidedBy: userId, voidReason: 'salah catat' } : {}),
  })
  return c.id
}

beforeAll(async () => {
  roleId = (await db.insert(roles).values({ name: `FC${run}` }).returning())[0].id
  const [home] = await db.insert(branches).values({ code: `FH${run}`, name: `Toko FH ${run}` }).returning()
  userId = (await db.insert(users).values({ name: `Kasir FC ${run}`, roleId, branchId: home.id }).returning())[0].id
  cashId = (await db.insert(paymentMethods).values({ name: `Tunai FC ${run}`, type: 'CASH' }).returning())[0].id
  transferId = (await db.insert(paymentMethods).values({ name: `Transfer FC ${run}`, type: 'BANK_TRANSFER' }).returning())[0].id
})

describe('tutup otomatis shift (DB lokal)', () => {
  it('kas sistem memuat pelunasan piutang & deposit tunai, tanpa transfer dan pelunasan batal', async () => {
    const { branchId, shiftId } = await openShift('FA')
    const [t] = await db.insert(transactions).values({
      trxNumber: `FC${run}`, branchId, shiftId, cashierId: userId,
      totalAmount: 980_000, payableAmount: 980_000, paidAmount: 1_000_000, changeAmount: 20_000, status: 'COMPLETED',
    }).returning()
    await db.insert(transactionPayments).values({ transactionId: t.id, paymentMethodId: cashId, amount: 1_000_000 })
    await db.insert(shiftExpenses).values({ shiftId, cashierId: userId, categoryCustom: 'Galon', amount: 80_000, note: 'galon toko' })
    const customerId = await payDebt(branchId, shiftId, 500_000, cashId)
    await payDebt(branchId, shiftId, 300_000, transferId)
    await payDebt(branchId, shiftId, 70_000, cashId, true)
    await db.insert(customerDepositEntries).values([
      { customerId, branchId, shiftId, kind: 'TOPUP', amount: 50_000, paymentMethodId: cashId, createdBy: userId },
      { customerId, branchId, shiftId, kind: 'REFUND', amount: -10_000, paymentMethodId: cashId, createdBy: userId },
    ])

    const live = await computeLiveShiftBreakdown(db, shiftId, [userId])
    expect(await autoCloseOverdueShifts({ branchId })).toEqual([shiftId])

    const [row] = await db.select().from(shifts).where(eq(shifts.id, shiftId))
    // 980.000 − 80.000 + 500.000 + 50.000 − 10.000
    expect(row).toMatchObject({
      status: 'FORCE_CLOSED', forceClosedById: null,
      totalClosingCashExpected: 1_440_000, totalClosingCashReal: 0, totalVariance: -1_440_000,
    })
    expect(row.totalClosingCashExpected).toBe(live.totalExpectedCash)
    expect(await autoCloseOverdueShifts({ branchId })).toEqual([])
  })

  it('shift tanpa penjualan tetap mencatat pelunasan tunainya', async () => {
    const { branchId, shiftId } = await openShift('FB')
    await payDebt(branchId, shiftId, 125_000, cashId)
    await autoCloseOverdueShifts({ branchId })
    const [row] = await db.select().from(shifts).where(eq(shifts.id, shiftId))
    expect(row.totalClosingCashExpected).toBe(125_000)
  })
})
