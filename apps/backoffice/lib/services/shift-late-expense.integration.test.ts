import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { db, branches, roles, users, shifts, shiftExpenses, shiftLateExpenses, shiftCashierBreakdown, eq, and } from '../db'
import { cancelLateExpense, decideLateExpense, listLateExpenses, requestLateExpense } from './shift-late-expense-service'

// Pengeluaran Susulan (multi laci Tahap 0): disetujui = kas sistem shift turun & minus berkurang,
// batal sesudah disetujui = kembali persis; ditolak tidak mengubah angka; hanya Owner/GM memutuskan.
const run = randomUUID().slice(0, 8)
let branchId: number
let cashierId: number
const owner = { userId: 0, role: 'OWNER' as const, branchId: 0, branchScope: 'ALL' as const }
const finance = { userId: 0, role: 'FINANCE' as const, branchId: 0, branchScope: 'OWN' as const }

async function makeShift(status: 'OPEN' | 'CLOSED') {
  const [s] = await db.insert(shifts).values({
    branchId, openedById: cashierId, shiftNumber: 1, assignedCashiers: [cashierId], openingCash: 0, status, origin: 'POS',
    ...(status === 'CLOSED'
      ? { closedAt: new Date(), closedById: cashierId, totalClosingCashReal: 90_000, totalClosingCashExpected: 100_000, totalVariance: -10_000 }
      : {}),
  }).returning()
  if (status === 'CLOSED') {
    await db.insert(shiftCashierBreakdown).values({ shiftId: s.id, cashierId, totalSalesCash: 100_000, totalExpenses: 0, expectedCash: 100_000 })
  }
  return s.id
}

async function shiftRow(id: number) {
  return (await db.select().from(shifts).where(eq(shifts.id, id)))[0]
}

const input = { cashierId: 0, categoryId: null, categoryCustom: 'Galon', amount: 4_000, note: 'lupa dicatat kasir', proofImage: null }

beforeAll(async () => {
  delete process.env.HRIS_INTERNAL_URL
  branchId = (await db.insert(branches).values({ code: `LX${run}`, name: `Toko LX ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `LX${run}` }).returning())[0].id
  cashierId = (await db.insert(users).values({ name: `Kasir LX ${run}`, roleId, branchId }).returning())[0].id
  owner.userId = (await db.insert(users).values({ name: `Owner LX ${run}`, roleId, branchId }).returning())[0].id
  finance.userId = (await db.insert(users).values({ name: `Fin LX ${run}`, roleId, branchId }).returning())[0].id
  owner.branchId = branchId
  finance.branchId = branchId
  input.cashierId = cashierId
})

describe('Pengeluaran Susulan (DB lokal)', () => {
  it('disetujui mengurangi kas sistem & minus, batal mengembalikan persis', async () => {
    const shiftId = await makeShift('CLOSED')
    const req = await requestLateExpense(finance, shiftId, input)
    expect((await shiftRow(shiftId)).totalClosingCashExpected).toBe(100_000)

    await expect(decideLateExpense(finance, req.id, { approve: true, reason: '' })).rejects.toMatchObject({ status: 403 })
    await decideLateExpense(owner, req.id, { approve: true, reason: '' })

    const after = await shiftRow(shiftId)
    expect(after).toMatchObject({ totalClosingCashExpected: 96_000, totalVariance: -6_000, settledCashExpected: 100_000, totalClosingCashReal: 90_000 })
    const [bd] = await db.select().from(shiftCashierBreakdown).where(and(eq(shiftCashierBreakdown.shiftId, shiftId), eq(shiftCashierBreakdown.cashierId, cashierId)))
    expect(bd).toMatchObject({ totalExpenses: 4_000, expectedCash: 96_000, totalSalesCash: 100_000 })
    const expenses = await db.select().from(shiftExpenses).where(eq(shiftExpenses.shiftId, shiftId))
    expect(expenses).toHaveLength(1)
    expect(expenses[0]).toMatchObject({ amount: 4_000, lateExpenseId: req.id })
    await expect(decideLateExpense(owner, req.id, { approve: true, reason: '' })).rejects.toMatchObject({ status: 409 })

    await expect(cancelLateExpense(finance, req.id, 'salah')).rejects.toMatchObject({ status: 403 })
    await cancelLateExpense(owner, req.id, 'ternyata dobel')
    expect(await shiftRow(shiftId)).toMatchObject({ totalClosingCashExpected: 100_000, totalVariance: -10_000, settledCashExpected: 100_000 })
    expect(await db.select().from(shiftExpenses).where(eq(shiftExpenses.shiftId, shiftId))).toHaveLength(0)
    const [view] = await listLateExpenses({ shiftId }, owner)
    expect(view).toMatchObject({ status: 'CANCELLED', cancelReason: 'ternyata dobel' })
  })

  it('ditolak wajib beralasan dan tidak mengubah angka; ajuan tidak bisa dihapus', async () => {
    const shiftId = await makeShift('CLOSED')
    const req = await requestLateExpense(finance, shiftId, input)
    await expect(decideLateExpense(owner, req.id, { approve: false, reason: '' })).rejects.toMatchObject({ status: 400 })
    await decideLateExpense(owner, req.id, { approve: false, reason: 'tidak ada bukti' })
    expect(await shiftRow(shiftId)).toMatchObject({ totalClosingCashExpected: 100_000, totalVariance: -10_000, settledCashExpected: null })
    await expect(db.delete(shiftLateExpenses).where(eq(shiftLateExpenses.id, req.id))).rejects.toThrow()
  })

  it('pengaju boleh membatalkan ajuan yang masih menunggu', async () => {
    const shiftId = await makeShift('CLOSED')
    const req = await requestLateExpense(finance, shiftId, input)
    await cancelLateExpense(finance, req.id, 'salah shift')
    const [view] = await listLateExpenses({ shiftId }, owner)
    expect(view.status).toBe('CANCELLED')
  })

  it('shift masih berjalan ditolak', async () => {
    const shiftId = await makeShift('OPEN')
    await expect(requestLateExpense(finance, shiftId, input)).rejects.toMatchObject({ status: 409 })
  })

  it('kasir tanpa penjualan mendapat baris rincian baru berporsi tunai 0', async () => {
    const shiftId = await makeShift('CLOSED')
    const helper = (await db.insert(users).values({ name: `Bantu LX ${run}`, roleId: (await db.select().from(users).where(eq(users.id, cashierId)))[0].roleId, branchId }).returning())[0].id
    const req = await requestLateExpense(finance, shiftId, { ...input, cashierId: helper })
    await decideLateExpense(owner, req.id, { approve: true, reason: 'ok' })
    const [bd] = await db.select().from(shiftCashierBreakdown).where(and(eq(shiftCashierBreakdown.shiftId, shiftId), eq(shiftCashierBreakdown.cashierId, helper)))
    expect(bd).toMatchObject({ totalSalesCash: 0, totalExpenses: 4_000, expectedCash: -4_000 })
  })
})
