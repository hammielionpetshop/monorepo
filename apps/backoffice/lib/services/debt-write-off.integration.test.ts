import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { db, branches, roles, users, customers, paymentMethods, customerDebts, customerDebtWriteOffs, debtPayments, eq, sql } from '../db'

// Tahap 3 temuan piutang (4 Des): putihkan sisa piutang jadi beban, Owner/GM saja, bisa dibatalkan beralasan.
let role = 'OWNER'
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/auth', () => ({ verifyAccessToken: async () => ({ userId, branchId, role, branchScope: 'ALL', permissions: ['debt.payment_void'] }) }))

import { POST as payBulkRoute } from '../../app/api/bo/customers/[id]/debts/pay-bulk/route'
import { POST as writeOffRoute } from '../../app/api/bo/customers/[id]/debts/write-off/route'
import { POST as voidWriteOffRoute } from '../../app/api/bo/customers/[id]/debts/write-offs/[writeOffId]/void/route'
import { POST as voidPaymentRoute } from '../../app/api/bo/customers/[id]/debts/[debtId]/payments/[paymentId]/void/route'

const run = randomUUID().slice(0, 8)
let branchId: number
let userId: number
let transferMethodId: number

const json = (body: unknown) =>
  new NextRequest('http://localhost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

const payBulk = (customerId: number, body: unknown) => payBulkRoute(json(body), { params: Promise.resolve({ id: String(customerId) }) })
const writeOff = (customerId: number, body: unknown) => writeOffRoute(json(body), { params: Promise.resolve({ id: String(customerId) }) })
const voidWriteOff = (customerId: number, writeOffId: number, reason: string) =>
  voidWriteOffRoute(json({ reason }), { params: Promise.resolve({ id: String(customerId), writeOffId: String(writeOffId) }) })

async function customerWithDebts(totals: number[]) {
  const [c] = await db.insert(customers).values({ name: `Pelanggan Putih ${run} ${randomUUID().slice(0, 4)}` }).returning()
  const ids: number[] = []
  for (const [i, total] of totals.entries()) {
    const [row] = await db.insert(customerDebts).values({
      customerId: c.id, branchId, totalAmount: total, remainingAmount: total, createdBy: userId,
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

const ledger = (debtId: number) => db.select().from(customerDebtWriteOffs).where(eq(customerDebtWriteOffs.debtId, debtId))

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `PW${run}`, name: `Toko Putih ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `PW${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `PW${run}`, roleId, branchId }).returning())[0].id
  transferMethodId = (await db.insert(paymentMethods).values({ name: `Transfer PW ${run}`, type: 'BANK_TRANSFER' }).returning())[0].id
})

describe('putihkan piutang (DB lokal)', () => {
  it('tombol Putihkan: seluruh sisa nota dicentang jadi beban, nota tertutup', async () => {
    role = 'GM'
    const { customerId, ids: [a, b] } = await customerWithDebts([10_000, 20_000])
    const res = await writeOff(customerId, { debtIds: [a], reason: 'kembalian kecil' })
    expect(res.status).toBe(201)
    const ra = await debtRow(a)
    expect([ra.remainingAmount, ra.writtenOffAmount, ra.paidAmount, ra.status]).toEqual([0, 10_000, 0, 'PAID'])
    expect((await debtRow(b)).remainingAmount).toBe(20_000)
    const rows = await ledger(a)
    expect(rows.map((r) => [r.kind, r.amount, r.reason])).toEqual([['WRITE_OFF', 10_000, 'kembalian kecil']])
  })

  it('selain Owner/GM ditolak, alasan kosong ditolak', async () => {
    const { customerId, ids: [a] } = await customerWithDebts([10_000])
    role = 'CASHIER'
    expect((await writeOff(customerId, { debtIds: [a], reason: 'x' })).status).toBe(403)
    expect((await payBulk(customerId, { amount: 5_000, paymentMethodId: transferMethodId, debtIds: [a], writeOffRemainder: { reason: 'x' } })).status).toBe(403)
    role = 'OWNER'
    expect((await writeOff(customerId, { debtIds: [a], reason: '   ' })).status).toBe(400)
    expect((await debtRow(a)).remainingAmount).toBe(10_000)
  })

  it('Simpan & putihkan sisanya: bayar dulu dari nota tertua, sisa semua nota dicentang diputihkan', async () => {
    role = 'OWNER'
    const { customerId, ids: [a, b] } = await customerWithDebts([10_000, 20_000])
    const res = await payBulk(customerId, {
      amount: 15_000, paymentMethodId: transferMethodId, debtIds: [a, b], writeOffRemainder: { reason: 'pelanggan pindah' },
    })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect([body.writtenOffCount, body.writtenOffTotal]).toEqual([1, 15_000])
    const ra = await debtRow(a)
    expect([ra.paidAmount, ra.writtenOffAmount, ra.status]).toEqual([10_000, 0, 'PAID'])
    const rb = await debtRow(b)
    expect([rb.paidAmount, rb.writtenOffAmount, rb.remainingAmount, rb.status]).toEqual([5_000, 15_000, 0, 'PAID'])
  })

  it('batalkan pemutihan: sisa kembali jadi piutang, catatan ditandai batal', async () => {
    role = 'OWNER'
    const { customerId, ids: [a] } = await customerWithDebts([30_000])
    await payBulk(customerId, { amount: 10_000, paymentMethodId: transferMethodId, debtIds: [a], writeOffRemainder: { reason: 'salah' } })
    const [row] = await ledger(a)
    const res = await voidWriteOff(customerId, row.id, 'ternyata masih mau bayar')
    expect(res.status).toBe(200)
    const ra = await debtRow(a)
    expect([ra.paidAmount, ra.writtenOffAmount, ra.remainingAmount, ra.status]).toEqual([10_000, 0, 20_000, 'PARTIAL'])
    const [after] = await ledger(a)
    expect(after.voidedAt).not.toBeNull()
    expect(after.voidReason).toBe('ternyata masih mau bayar')
    expect((await voidWriteOff(customerId, row.id, 'lagi')).status).toBe(409)
  })

  it('batal pembayaran sesudah diputihkan: yang kembali jadi tagihan hanya uang yang dibatalkan', async () => {
    role = 'OWNER'
    const { customerId, ids: [a] } = await customerWithDebts([30_000])
    await payBulk(customerId, { amount: 10_000, paymentMethodId: transferMethodId, debtIds: [a], writeOffRemainder: { reason: 'sisa' } })
    const [payment] = await db.select().from(debtPayments).where(eq(debtPayments.debtId, a))
    const res = await voidPaymentRoute(json({ reason: 'salah catat' }), {
      params: Promise.resolve({ id: String(customerId), debtId: String(a), paymentId: String(payment.id) }),
    })
    expect(res.status).toBe(200)
    const ra = await debtRow(a)
    expect([ra.paidAmount, ra.writtenOffAmount, ra.remainingAmount, ra.status]).toEqual([0, 20_000, 10_000, 'UNPAID'])
  })

  it('catatan pemutihan tidak bisa dihapus', async () => {
    role = 'OWNER'
    const { customerId, ids: [a] } = await customerWithDebts([5_000])
    await writeOff(customerId, { debtIds: [a], reason: 'x' })
    await expect(db.execute(sql`delete from petshop.customer_debt_write_offs where debt_id = ${a}`)).rejects.toThrow()
  })
})
