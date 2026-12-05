import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { db, branches, roles, users, customers, paymentMethods, customerDebts, customerDepositEntries, eq, and } from '../db'

// Deposit Pelanggan Tahap 4c (5 Des): Owner/GM mengembalikan deposit (boleh sebagian, alasan wajib),
// tunai keluar laci shift, non-tunai mengurangi angka sistem verifikasi non-tunai; batalnya menambah saldo lagi.
let role = 'OWNER'
let userBranchId = 0
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/auth', () => ({ verifyAccessToken: async () => ({ userId, branchId: userBranchId, role, branchScope: 'ALL', permissions: [] }) }))

import { POST as depositRoute } from '../../app/api/bo/customers/[id]/deposit/route'
import { POST as refundRoute } from '../../app/api/bo/customers/[id]/deposit/refund/route'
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
const deposit = (customerId: number, body: unknown) => depositRoute(json(body), { params: Promise.resolve({ id: String(customerId) }) })
const refund = (customerId: number, body: unknown) => refundRoute(json(body), { params: Promise.resolve({ id: String(customerId) }) })
const voidEntry = (customerId: number, entryId: number, reason: string) =>
  voidDepositRoute(json({ reason }), { params: Promise.resolve({ id: String(customerId), entryId: String(entryId) }) })

async function newCustomer() {
  const [c] = await db.insert(customers).values({ name: `Pelanggan Kembali ${run} ${randomUUID().slice(0, 4)}` }).returning()
  return c.id
}

const entriesOf = (customerId: number, kind?: string) =>
  db.select().from(customerDepositEntries).where(and(
    eq(customerDepositEntries.customerId, customerId),
    kind ? eq(customerDepositEntries.kind, kind) : undefined,
  ))

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `DK${run}`, name: `Toko Kembali ${run}` }).returning())[0].id
  otherBranchId = (await db.insert(branches).values({ code: `DL${run}`, name: `Toko Kembali Lain ${run}` }).returning())[0].id
  userBranchId = branchId
  const roleId = (await db.insert(roles).values({ name: `DK${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `DK${run}`, roleId, branchId }).returning())[0].id
  cashMethodId = (await db.insert(paymentMethods).values({ name: `Tunai DK ${run}`, type: 'CASH' }).returning())[0].id
  transferMethodId = (await db.insert(paymentMethods).values({ name: `Transfer DK ${run}`, type: 'BANK_TRANSFER' }).returning())[0].id
  debtMethodId = (await db.insert(paymentMethods).values({ name: `Hutang DK ${run}`, type: 'DEBT' }).returning())[0].id
})

describe('pengembalian deposit 4c (DB lokal)', () => {
  it('tunai sebagian: saldo turun, baris REFUND negatif di shift yang sama, laci berkurang', async () => {
    role = 'OWNER'
    const customerId = await newCustomer()
    expect((await deposit(customerId, { branchId, amount: 30_000, paymentMethodId: cashMethodId })).status).toBe(201)
    const res = await refund(customerId, { branchId, amount: 10_000, paymentMethodId: cashMethodId, reason: 'pindah kota' })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect([body.refunded, body.balance]).toEqual([10_000, 20_000])
    expect(await customerDepositBalance(db, customerId, branchId)).toBe(20_000)

    const [topup] = await entriesOf(customerId, 'TOPUP')
    const [ref] = await entriesOf(customerId, 'REFUND')
    expect([ref.amount, ref.paymentMethodId, ref.note, ref.debtId]).toEqual([-10_000, cashMethodId, 'pindah kota', null])
    expect(ref.shiftId).toBe(topup.shiftId)

    const cash = await getShiftDebtCash(db, ref.shiftId!)
    const mine = cash.payments.filter((p) => p.isDeposit && p.receivedByName === `DK${run}`)
    expect(mine.some((p) => p.amount === -10_000 && p.trxNumber === 'Kembali deposit' && p.isCash)).toBe(true)
    expect(mine.some((p) => p.amount === 30_000 && p.trxNumber === 'Isi deposit')).toBe(true)
  })

  it('penjaga: hanya Owner/GM, alasan wajib, tidak melebihi saldo, metode Hutang ditolak', async () => {
    role = 'OWNER'
    const customerId = await newCustomer()
    await deposit(customerId, { branchId, amount: 5_000, paymentMethodId: transferMethodId })
    role = 'CASHIER'
    expect((await refund(customerId, { branchId, amount: 1_000, paymentMethodId: cashMethodId, reason: 'x' })).status).toBe(403)
    role = 'GM'
    expect((await refund(customerId, { branchId, amount: 1_000, paymentMethodId: cashMethodId, reason: '  ' })).status).toBe(400)
    expect((await refund(customerId, { branchId, amount: 5_001, paymentMethodId: cashMethodId, reason: 'x' })).status).toBe(409)
    expect((await refund(customerId, { branchId, amount: 1_000, paymentMethodId: debtMethodId, reason: 'x' })).status).toBe(400)
    expect((await refund(customerId, { branchId: otherBranchId, amount: 1_000, paymentMethodId: transferMethodId, reason: 'x' })).status).toBe(409)
    expect(await entriesOf(customerId, 'REFUND')).toHaveLength(0)
    expect(await customerDepositBalance(db, customerId, branchId)).toBe(5_000)
  })

  it('transfer tanpa shift: angka sistem verifikasi non-tunai cabang per hari jadi bersih (masuk − kembali)', async () => {
    role = 'OWNER'
    const customerId = await newCustomer()
    await deposit(customerId, { branchId: otherBranchId, amount: 8_000, paymentMethodId: transferMethodId })
    const res = await refund(customerId, { branchId: otherBranchId, amount: 3_000, paymentMethodId: transferMethodId, reason: 'minta kembali' })
    expect(res.status).toBe(201)
    const [ref] = await entriesOf(customerId, 'REFUND')
    expect(ref.shiftId).toBeNull()
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(ref.createdAt)
    const r = await computeNoncashExpected(db, { shiftId: null, branchId: otherBranchId, businessDate: day, paymentMethodId: transferMethodId })
    expect(r.expected).toBe(5_000)
  })

  it('batal pengembalian: saldo naik lagi dan langsung melunasi nota terbuka cabang itu; isi deposit yang sudah dikembalikan tidak bisa dibatalkan', async () => {
    role = 'OWNER'
    const customerId = await newCustomer()
    await deposit(customerId, { branchId, amount: 12_000, paymentMethodId: transferMethodId })
    await refund(customerId, { branchId, amount: 12_000, paymentMethodId: transferMethodId, reason: 'kembali semua' })
    const [topup] = await entriesOf(customerId, 'TOPUP')
    const [ref] = await entriesOf(customerId, 'REFUND')
    // Saldo sudah 0 → isi deposit itu tidak bisa dibatalkan lagi (uangnya sudah keluar lewat pengembalian).
    expect((await voidEntry(customerId, topup.id, 'salah')).status).toBe(409)

    // Nota piutang lahir sesudah saldo 0 (tidak ada deposit untuk dipakai).
    const [debt] = await db.insert(customerDebts).values({
      customerId, branchId, totalAmount: 7_000, remainingAmount: 7_000, createdBy: userId,
    }).returning()

    role = 'CASHIER'
    expect((await voidEntry(customerId, ref.id, 'tidak jadi')).status).toBe(403)
    role = 'GM'
    const res = await voidEntry(customerId, ref.id, 'pelanggan tidak jadi ambil uang')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect([body.appliedToDebts, body.balance]).toEqual([7_000, 5_000])
    const [after] = await db.select().from(customerDebts).where(eq(customerDebts.id, debt.id))
    expect([after.status, after.remainingAmount, after.depositAppliedAmount]).toEqual(['PAID', 0, 7_000])
    expect(await customerDepositBalance(db, customerId, branchId)).toBe(5_000)
    expect((await voidEntry(customerId, ref.id, 'lagi')).status).toBe(409)
  })

  it('aturan DB: REFUND wajib negatif dan bermetode bayar', async () => {
    const customerId = await newCustomer()
    await expect(db.insert(customerDepositEntries).values({
      customerId, branchId, kind: 'REFUND', amount: 1_000, paymentMethodId: cashMethodId, createdBy: userId,
    })).rejects.toThrow()
    await expect(db.insert(customerDepositEntries).values({
      customerId, branchId, kind: 'REFUND', amount: -1_000, createdBy: userId,
    })).rejects.toThrow()
  })
})
