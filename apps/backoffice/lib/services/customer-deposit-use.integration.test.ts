import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import {
  db, branches, unitsOfMeasure, products, roles, users, shifts, shiftCashierSessions, customers, paymentMethods,
  customerDebts, customerDepositEntries, debtPayments, transactionItems, returns, eq, and,
} from '../db'

// Deposit Pelanggan Tahap 4b (5 Des): saldo deposit dipakai otomatis untuk nota piutang di cabang yang sama;
// retur/void/edit nota mengembalikan bagian deposit ke saldo.
let userBranchId = 0
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/auth', () => ({
  verifyAccessToken: async () => ({ userId, branchId: userBranchId, role: 'CASHIER', branchScope: 'OWN', permissions: ['debt.pay'] }),
}))
vi.mock('@/lib/pos-branch', () => ({ getPosBranchId: () => userBranchId }))

import { POST as manualDebtRoute } from '../../app/api/bo/customers/[id]/debts/route'
import { GET as posDepositGet, POST as posDepositPost } from '../../app/api/pos/customers/[id]/deposit/route'
import { TransactionService } from './transaction-service'
import { ReturService } from './retur-service'
import { TransactionEditService } from './transaction-edit-service'
import { performVoid } from './void-service'
import { customerDepositBalance, topUpCustomerDepositInTx } from './customer-deposit-service'

const run = randomUUID().slice(0, 8)
let toko: number
let userId: number
let pcs: number
let cashMethodId: number
let debtMethodId: number
let shiftId: number

const json = (body: unknown) =>
  new NextRequest('http://localhost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

async function newCustomer() {
  return (await db.insert(customers).values({ name: `Pelanggan Pakai ${run} ${randomUUID().slice(0, 4)}` }).returning())[0].id
}

async function topUp(customerId: number, amount: number) {
  return db.transaction((tx) =>
    topUpCustomerDepositInTx(tx, {
      customerId, branchId: toko, amount, paymentMethodId: cashMethodId, methodType: 'CASH', shiftId, userId,
    }),
  )
}

async function newProduct() {
  const [p] = await db.insert(products).values({ name: `Deposit Pakai ${run} ${randomUUID().slice(0, 4)}`, baseUomId: pcs, defaultCostPrice: 1000 }).returning()
  const { StockService } = await import('./stock-service')
  await db.transaction((tx) => StockService.addStock(tx, toko, p.id, pcs, '100', '1000'))
  return p.id
}

/** Nota kasir 5 pcs × 2.000 = 10.000 dibayar Hutang penuh. */
async function debtSale(customerId: number, productId: number, qty = 5) {
  const total = qty * 2000
  const trx = (await TransactionService.createTransaction({
    branchId: toko, cashierId: userId, shiftId, customerId, localTrxNumber: `DU-${randomUUID()}`,
    items: [{ productId, uomId: pcs, qty, unitPrice: 2000, discountAmount: 0, subtotal: total, priceTier: 'ECERAN' }],
    payments: [{ paymentMethodId: debtMethodId, amount: total }],
    totals: { subtotal: total, discountTotal: 0, grandTotal: total }, amountPaid: total, change: 0,
  } as never)) as { id: number; trxNumber: string }
  const [debt] = await db.select().from(customerDebts).where(eq(customerDebts.transactionId, trx.id))
  return { trx, debt }
}

async function debtRow(id: number) {
  const [row] = await db.select().from(customerDebts).where(eq(customerDebts.id, id))
  return row
}

const balance = (customerId: number) => customerDepositBalance(db, customerId, toko)

beforeAll(async () => {
  toko = (await db.insert(branches).values({ code: `DU${run}`, name: `Toko Pakai Deposit ${run}` }).returning())[0].id
  userBranchId = toko
  const roleId = (await db.insert(roles).values({ name: `DU${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `DU${run}`, roleId, branchId: toko }).returning())[0].id
  pcs = (await db.insert(unitsOfMeasure).values({ code: `DU${run}`, name: 'PCS tes', isBase: true }).returning())[0].id
  cashMethodId = (await db.insert(paymentMethods).values({ name: `Tunai DU ${run}`, type: 'CASH' }).returning())[0].id
  debtMethodId = (await db.insert(paymentMethods).values({ name: `Hutang DU ${run}`, type: 'DEBT' }).returning())[0].id
  shiftId = (await db.insert(shifts).values({ branchId: toko, openedById: userId, shiftNumber: 1, assignedCashiers: [userId], openingCash: 0 }).returning())[0].id
  await db.insert(shiftCashierSessions).values({ shiftId, cashierId: userId, status: 'ACTIVE' } as never)
})

describe('deposit pelanggan 4b — dipakai otomatis (DB lokal)', () => {
  it('nota Hutang kasir dibayar dari deposit dulu; sisa hutang = total − deposit', async () => {
    const customerId = await newCustomer()
    const productId = await newProduct()
    await topUp(customerId, 6_000)
    const { debt } = await debtSale(customerId, productId)
    expect([debt.totalAmount, debt.paidAmount, debt.depositAppliedAmount, debt.remainingAmount, debt.status])
      .toEqual([10_000, 0, 6_000, 4_000, 'PARTIAL'])
    expect(await balance(customerId)).toBe(0)
    // Pemakaian bukan uang masuk: tidak ada debt_payments.
    expect(await db.select().from(debtPayments).where(eq(debtPayments.debtId, debt.id))).toHaveLength(0)
    const [use] = await db.select().from(customerDepositEntries)
      .where(and(eq(customerDepositEntries.customerId, customerId), eq(customerDepositEntries.kind, 'USE')))
    expect([use.amount, use.debtId, use.paymentMethodId]).toEqual([-6_000, debt.id, null])
  })

  it('deposit lebih besar dari nota: nota lunas, sisa deposit tetap', async () => {
    const customerId = await newCustomer()
    const productId = await newProduct()
    await topUp(customerId, 15_000)
    const { trx, debt } = await debtSale(customerId, productId)
    expect([debt.depositAppliedAmount, debt.remainingAmount, debt.status]).toEqual([10_000, 0, 'PAID'])
    expect(await balance(customerId)).toBe(5_000)
    const res = await posDepositGet(new NextRequest(`http://localhost/x?transactionId=${trx.id}`), { params: Promise.resolve({ id: String(customerId) }) })
    expect(await res.json()).toEqual({ balance: 5_000, transactionApplied: 10_000 })
  })

  it('void nota: bagian deposit kembali utuh ke saldo', async () => {
    const customerId = await newCustomer()
    const productId = await newProduct()
    await topUp(customerId, 15_000)
    const { trx, debt } = await debtSale(customerId, productId)
    await performVoid({ txId: trx.id, branchId: toko, trxNumber: trx.trxNumber, actorUserId: userId })
    const after = await debtRow(debt.id)
    expect([after.status, after.depositAppliedAmount, after.remainingAmount]).toEqual(['VOIDED', 0, 0])
    expect(await balance(customerId)).toBe(15_000)
  })

  it('void nota: saldo yang kembali langsung melunasi nota terbuka lain (deposit & piutang tidak hidup bersamaan)', async () => {
    const customerId = await newCustomer()
    const productId = await newProduct()
    await topUp(customerId, 10_000)
    const first = await debtSale(customerId, productId) // memakai seluruh deposit
    const second = await debtSale(customerId, productId) // tanpa deposit, piutang penuh
    expect((await debtRow(second.debt.id)).remainingAmount).toBe(10_000)
    await performVoid({ txId: first.trx.id, branchId: toko, trxNumber: first.trx.trxNumber, actorUserId: userId })
    const s = await debtRow(second.debt.id)
    expect([s.depositAppliedAmount, s.remainingAmount, s.status]).toEqual([10_000, 0, 'PAID'])
    expect(await balance(customerId)).toBe(0)
  })

  it('retur: sisa tagihan dipotong dulu, lalu bagian deposit kembali ke saldo; batal retur menarik lagi', async () => {
    const customerId = await newCustomer()
    const productId = await newProduct()
    await topUp(customerId, 6_000)
    const { trx, debt } = await debtSale(customerId, productId) // deposit 6.000, sisa 4.000
    const [line] = await db.select().from(transactionItems).where(eq(transactionItems.transactionId, trx.id))
    const retur = await ReturService.processRetur({
      transactionId: trx.id, actorBranchId: toko, isPrivileged: false, processedById: userId,
      reason: 'tes: retur 3 pcs', items: [{ transactionItemId: line.id, qty: '3' }], // 6.000
    })
    const afterRetur = await debtRow(debt.id)
    // 4.000 memotong sisa, 2.000 kembali ke deposit.
    expect([afterRetur.totalAmount, afterRetur.remainingAmount, afterRetur.depositAppliedAmount, afterRetur.status])
      .toEqual([4_000, 0, 4_000, 'PAID'])
    expect(await balance(customerId)).toBe(2_000)

    const [row] = await db.select().from(returns).where(eq(returns.returnNumber, retur.returnNumber))
    await ReturService.cancelReturn({ returnId: row.id, branchId: toko, cancelledById: userId, cancelReason: 'tes: salah input' })
    const afterCancel = await debtRow(debt.id)
    expect([afterCancel.totalAmount, afterCancel.remainingAmount, afterCancel.depositAppliedAmount, afterCancel.status])
      .toEqual([10_000, 4_000, 6_000, 'PARTIAL'])
    expect(await balance(customerId)).toBe(0)
  })

  it('batal retur saat saldo sudah terpakai: kekurangannya kembali jadi tagihan', async () => {
    const customerId = await newCustomer()
    const productId = await newProduct()
    await topUp(customerId, 10_000)
    const { trx, debt } = await debtSale(customerId, productId) // lunas dari deposit
    const [line] = await db.select().from(transactionItems).where(eq(transactionItems.transactionId, trx.id))
    const retur = await ReturService.processRetur({
      transactionId: trx.id, actorBranchId: toko, isPrivileged: false, processedById: userId,
      reason: 'tes: retur 2 pcs', items: [{ transactionItemId: line.id, qty: '2' }], // 4.000 kembali ke deposit
    })
    expect(await balance(customerId)).toBe(4_000)
    await debtSale(customerId, productId, 1) // 2.000 dari deposit
    expect(await balance(customerId)).toBe(2_000)
    const [row] = await db.select().from(returns).where(eq(returns.returnNumber, retur.returnNumber))
    await ReturService.cancelReturn({ returnId: row.id, branchId: toko, cancelledById: userId, cancelReason: 'tes: salah input' })
    const after = await debtRow(debt.id)
    expect([after.totalAmount, after.depositAppliedAmount, after.remainingAmount, after.status]).toEqual([10_000, 8_000, 2_000, 'PARTIAL'])
    expect(await balance(customerId)).toBe(0)
  })

  it('edit nota: deposit dikembalikan lalu dipakai ulang untuk nilai hutang baru', async () => {
    const customerId = await newCustomer()
    const productId = await newProduct()
    await topUp(customerId, 8_000)
    const { trx, debt } = await debtSale(customerId, productId) // deposit 8.000, sisa 2.000
    const [line] = await db.select().from(transactionItems).where(eq(transactionItems.transactionId, trx.id))
    await TransactionEditService.editTransaction({
      txId: trx.id, branchId: toko, actorUserId: userId, approvedById: userId, reason: 'tes: qty salah', customerId,
      items: [{ transactionItemId: line.id, productId, uomId: pcs, qty: 3, unitPrice: 2000, discountAmount: 0, priceTier: 'ECERAN' }],
      payments: [{ paymentMethodId: debtMethodId, amount: 6_000 }],
    })
    const after = await debtRow(debt.id)
    expect([after.totalAmount, after.depositAppliedAmount, after.remainingAmount, after.status]).toEqual([6_000, 6_000, 0, 'PAID'])
    expect(await balance(customerId)).toBe(2_000)
  })

  it('hutang manual Back Office juga dibayar dari deposit dulu', async () => {
    const customerId = await newCustomer()
    await topUp(customerId, 3_000)
    const res = await manualDebtRoute(json({ totalAmount: 5_000 }), { params: Promise.resolve({ id: String(customerId) }) })
    expect(res.status).toBe(201)
    const created = await res.json()
    expect([created.depositAppliedAmount, created.remainingAmount, created.status]).toEqual([3_000, 2_000, 'PARTIAL'])
    expect(await balance(customerId)).toBe(0)
  })

  it('Isi Deposit dari kasir: wajib kasir aktif di shift; uang melunasi piutang dulu, sisanya deposit', async () => {
    const customerId = await newCustomer()
    const productId = await newProduct()
    const { debt } = await debtSale(customerId, productId)
    const res = await posDepositPost(json({ amount: 12_000, paymentMethodId: cashMethodId }), { params: Promise.resolve({ id: String(customerId) }) })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect([body.paidToDebts, body.deposited, body.balance]).toEqual([10_000, 2_000, 2_000])
    expect((await debtRow(debt.id)).status).toBe('PAID')
    const [entry] = await db.select().from(customerDepositEntries)
      .where(and(eq(customerDepositEntries.customerId, customerId), eq(customerDepositEntries.kind, 'TOPUP')))
    expect(entry.shiftId).toBe(shiftId)
  })
})
