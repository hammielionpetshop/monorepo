import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { db, branches, roles, users, customers, paymentMethods, customerDebts, debtPayments, eq } from '../db'

// Layar kerja Laporan Piutang (Tahap 2 temuan piutang, 4 Des): pay-bulk dengan `debtIds`
// hanya menyentuh nota yang dicentang; jalur lama tanpa `debtIds` tidak berubah.
let role = 'OWNER'
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/auth', () => ({ verifyAccessToken: async () => ({ userId, branchId, role, branchScope: 'ALL', permissions: [] }) }))

import { POST as debtBulkRoute } from '../../app/api/bo/customers/[id]/debts/pay-bulk/route'

const run = randomUUID().slice(0, 8)
let branchId: number
let otherBranchId: number
let userId: number
let transferMethodId: number

const pay = (customerId: number, body: unknown) =>
  debtBulkRoute(
    new NextRequest('http://localhost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: String(customerId) }) },
  )

async function customerWithDebts(totals: number[], debtBranchId = branchId) {
  const [c] = await db.insert(customers).values({ name: `Pelanggan Centang ${run} ${randomUUID().slice(0, 4)}` }).returning()
  const ids: number[] = []
  for (const [i, total] of totals.entries()) {
    const [row] = await db.insert(customerDebts).values({
      customerId: c.id, branchId: debtBranchId, totalAmount: total, remainingAmount: total, createdBy: userId,
      createdAt: new Date(Date.UTC(2026, 10, 1 + i)),
    }).returning()
    ids.push(row.id)
  }
  return { customerId: c.id, ids }
}

async function debtRow(id: number) {
  const [row] = await db.select().from(customerDebts).where(eq(customerDebts.id, id))
  return row
}

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `PC${run}`, name: `Toko Centang ${run}` }).returning())[0].id
  otherBranchId = (await db.insert(branches).values({ code: `PD${run}`, name: `Toko Lain ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `PC${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `PC${run}`, roleId, branchId }).returning())[0].id
  transferMethodId = (await db.insert(paymentMethods).values({ name: `Transfer PC ${run}`, type: 'BANK_TRANSFER' }).returning())[0].id
})

describe('pay-bulk dengan nota terpilih (DB lokal)', () => {
  it('hanya nota dicentang yang dibayar, mulai dari yang paling lama; sisanya menggantung', async () => {
    role = 'OWNER'
    const { customerId, ids: [a, b, c] } = await customerWithDebts([10_000, 20_000, 30_000])
    const res = await pay(customerId, { amount: 25_000, paymentMethodId: transferMethodId, debtIds: [c, b] })
    expect(res.status).toBe(201)
    expect((await debtRow(a)).remainingAmount).toBe(10_000)
    expect(await db.select().from(debtPayments).where(eq(debtPayments.debtId, a))).toHaveLength(0)
    const rb = await debtRow(b)
    expect([rb.remainingAmount, rb.status]).toEqual([0, 'PAID'])
    const rc = await debtRow(c)
    expect([rc.paidAmount, rc.remainingAmount, rc.status]).toEqual([5_000, 25_000, 'PARTIAL'])
  })

  it('menolak nominal di atas total nota dicentang walau total semua hutang cukup', async () => {
    role = 'OWNER'
    const { customerId, ids: [a] } = await customerWithDebts([10_000, 20_000])
    const res = await pay(customerId, { amount: 15_000, paymentMethodId: transferMethodId, debtIds: [a] })
    expect(res.status).toBe(400)
    expect((await debtRow(a)).remainingAmount).toBe(10_000)
  })

  it('menolak dengan 409 bila ada nota yang sudah lunas atau milik pelanggan lain', async () => {
    role = 'OWNER'
    const first = await customerWithDebts([10_000])
    const second = await customerWithDebts([10_000])
    const res = await pay(first.customerId, { amount: 5_000, paymentMethodId: transferMethodId, debtIds: [first.ids[0], second.ids[0]] })
    expect(res.status).toBe(409)
    expect((await debtRow(first.ids[0])).remainingAmount).toBe(10_000)
  })

  it('karyawan cabang tidak bisa melunasi nota cabang lain', async () => {
    role = 'CASHIER'
    const { customerId, ids: [a] } = await customerWithDebts([10_000], otherBranchId)
    const res = await pay(customerId, { amount: 10_000, paymentMethodId: transferMethodId, debtIds: [a] })
    expect(res.status).toBe(403)
    expect((await debtRow(a)).remainingAmount).toBe(10_000)
  })
})
