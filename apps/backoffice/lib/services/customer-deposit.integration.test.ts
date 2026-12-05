import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { db, branches, roles, users, customers, paymentMethods, customerDebts, customerDepositEntries, debtPayments, eq, and } from '../db'

// Deposit Pelanggan Tahap 4a (5 Des): uang lebih / Isi Deposit melunasi nota terbuka cabang itu dulu, sisanya deposit.
let role = 'OWNER'
let userBranchId = 0
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/auth', () => ({ verifyAccessToken: async () => ({ userId, branchId: userBranchId, role, branchScope: 'ALL', permissions: [] }) }))

import { POST as payBulkRoute } from '../../app/api/bo/customers/[id]/debts/pay-bulk/route'
import { POST as depositRoute } from '../../app/api/bo/customers/[id]/deposit/route'
import { POST as voidDepositRoute } from '../../app/api/bo/customers/[id]/deposit/[entryId]/void/route'
import { customerDepositBalance } from './customer-deposit-service'
import { getShiftDebtCash } from './shift-debt-cash'
import { computeNoncashExpected } from './deposit-service'

const run = randomUUID().slice(0, 8)
let branchId: number
let otherBranchId: number
let userId: number
let cashMethodId: number
let transferMethodId: number
let debtMethodId: number

const json = (body: unknown) =>
  new NextRequest('http://localhost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const payBulk = (customerId: number, body: unknown) => payBulkRoute(json(body), { params: Promise.resolve({ id: String(customerId) }) })
const deposit = (customerId: number, body: unknown) => depositRoute(json(body), { params: Promise.resolve({ id: String(customerId) }) })
const voidDeposit = (customerId: number, entryId: number, reason: string) =>
  voidDepositRoute(json({ reason }), { params: Promise.resolve({ id: String(customerId), entryId: String(entryId) }) })

async function customerWithDebts(totals: number[], debtBranchId = branchId) {
  const [c] = await db.insert(customers).values({ name: `Pelanggan Deposit ${run} ${randomUUID().slice(0, 4)}` }).returning()
  const ids: number[] = []
  for (const [i, total] of totals.entries()) {
    const [row] = await db.insert(customerDebts).values({
      customerId: c.id, branchId: debtBranchId, totalAmount: total, remainingAmount: total, createdBy: userId,
      createdAt: new Date(Date.UTC(2026, 11, 1 + i)),
    }).returning()
    ids.push(row.id)
  }
  return { customerId: c.id, ids }
}

async function debtRow(id: number) {
  const [row] = await db.select().from(customerDebts).where(eq(customerDebts.id, id))
  return row
}

const entriesOf = (customerId: number) =>
  db.select().from(customerDepositEntries).where(eq(customerDepositEntries.customerId, customerId))

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `DP${run}`, name: `Toko Deposit ${run}` }).returning())[0].id
  otherBranchId = (await db.insert(branches).values({ code: `DQ${run}`, name: `Toko Lain ${run}` }).returning())[0].id
  userBranchId = branchId
  const roleId = (await db.insert(roles).values({ name: `DP${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `DP${run}`, roleId, branchId }).returning())[0].id
  cashMethodId = (await db.insert(paymentMethods).values({ name: `Tunai DP ${run}`, type: 'CASH' }).returning())[0].id
  transferMethodId = (await db.insert(paymentMethods).values({ name: `Transfer DP ${run}`, type: 'BANK_TRANSFER' }).returning())[0].id
  debtMethodId = (await db.insert(paymentMethods).values({ name: `Hutang DP ${run}`, type: 'DEBT' }).returning())[0].id
})

describe('deposit pelanggan 4a (DB lokal)', () => {
  it('lebih bayar: nota dicentang lunas, nota lain cabang ini dilunasi (tertua), sisanya deposit', async () => {
    role = 'OWNER'
    const { customerId, ids: [a, b, c] } = await customerWithDebts([10_000, 20_000, 5_000])
    const res = await payBulk(customerId, {
      amount: 40_000, paymentMethodId: transferMethodId, debtIds: [c], overpayToDeposit: { branchId },
    })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect([body.totalPaid, body.otherDebtsPaid, body.deposited, body.depositBalance]).toEqual([5_000, 30_000, 5_000, 5_000])
    for (const id of [a, b, c]) expect((await debtRow(id)).status).toBe('PAID')
    const [entry] = await entriesOf(customerId)
    expect([entry.kind, entry.amount, entry.branchId, entry.paymentMethodId]).toEqual(['TOPUP', 5_000, branchId, transferMethodId])
    expect(await customerDepositBalance(db, customerId, branchId)).toBe(5_000)
  })

  it('lebih bayar tanpa izin deposit tetap ditolak; nota cabang lain tidak bisa jadi deposit cabang ini', async () => {
    role = 'OWNER'
    const { customerId, ids: [a] } = await customerWithDebts([10_000])
    expect((await payBulk(customerId, { amount: 12_000, paymentMethodId: transferMethodId, debtIds: [a] })).status).toBe(400)
    const other = await customerWithDebts([10_000], otherBranchId)
    expect((await payBulk(other.customerId, {
      amount: 12_000, paymentMethodId: transferMethodId, debtIds: other.ids, overpayToDeposit: { branchId },
    })).status).toBe(400)
    expect((await debtRow(a)).remainingAmount).toBe(10_000)
    expect(await entriesOf(customerId)).toHaveLength(0)
  })

  it('Isi Deposit tunai: masuk laci shift (pelunasan + isi deposit) dan saldo bertambah', async () => {
    role = 'CASHIER'
    const { customerId, ids: [a] } = await customerWithDebts([7_000])
    const res = await deposit(customerId, { branchId, amount: 20_000, paymentMethodId: cashMethodId, note: 'titipan' })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect([body.paidToDebts, body.deposited, body.balance]).toEqual([7_000, 13_000, 13_000])
    expect((await debtRow(a)).status).toBe('PAID')
    const [entry] = await entriesOf(customerId)
    expect(entry.shiftId).not.toBeNull()
    const [payment] = await db.select().from(debtPayments).where(eq(debtPayments.debtId, a))
    expect(payment.shiftId).toBe(entry.shiftId)
    const cash = await getShiftDebtCash(db, entry.shiftId!)
    const mine = cash.payments.filter((p) => p.receivedByName === `DP${run}` && (p.isDeposit || p.amount === 7_000))
    expect(mine.some((p) => p.isDeposit && p.amount === 13_000 && p.trxNumber === 'Isi deposit')).toBe(true)
    expect(cash.totalCash).toBeGreaterThanOrEqual(20_000)
  })

  it('kasir tidak bisa mengisi deposit cabang lain; metode Hutang ditolak', async () => {
    role = 'CASHIER'
    const { customerId } = await customerWithDebts([])
    expect((await deposit(customerId, { branchId: otherBranchId, amount: 5_000, paymentMethodId: transferMethodId })).status).toBe(403)
    expect((await deposit(customerId, { branchId, amount: 5_000, paymentMethodId: debtMethodId })).status).toBe(400)
    expect(await entriesOf(customerId)).toHaveLength(0)
  })

  it('verifikasi non-tunai: isi deposit transfer tanpa shift ikut angka sistem baris cabang per hari', async () => {
    role = 'OWNER'
    // Pastikan cabang lain tidak punya shift terbuka → non-tunai tanpa shift (baris B).
    const { customerId } = await customerWithDebts([])
    const res = await deposit(customerId, { branchId: otherBranchId, amount: 8_000, paymentMethodId: transferMethodId })
    expect(res.status).toBe(201)
    const [entry] = await entriesOf(customerId)
    expect(entry.shiftId).toBeNull()
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(entry.createdAt)
    const r = await computeNoncashExpected(db, { shiftId: null, branchId: otherBranchId, businessDate: day, paymentMethodId: transferMethodId })
    expect(r.expected).toBe(8_000)
  })

  it('batal isi deposit: Owner/GM beralasan; saldo turun; tidak bisa dua kali', async () => {
    role = 'OWNER'
    const { customerId } = await customerWithDebts([])
    await deposit(customerId, { branchId, amount: 9_000, paymentMethodId: transferMethodId })
    const [entry] = await entriesOf(customerId)
    role = 'CASHIER'
    expect((await voidDeposit(customerId, entry.id, 'salah')).status).toBe(403)
    role = 'GM'
    expect((await voidDeposit(customerId, entry.id, '  ')).status).toBe(400)
    const res = await voidDeposit(customerId, entry.id, 'salah catat')
    expect(res.status).toBe(200)
    expect(await customerDepositBalance(db, customerId, branchId)).toBe(0)
    expect((await voidDeposit(customerId, entry.id, 'lagi')).status).toBe(409)
    await expect(db.delete(customerDepositEntries).where(and(eq(customerDepositEntries.id, entry.id)))).rejects.toThrow()
  })
})

