import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, roles, users, suppliers, purchaseOrders, supplierPayables, supplierPayablePayments, supplierCreditEntries,
  auditLogs, monthClosings, eq, and, sql,
} from '../db'
import { closedMonthMessage } from '../db-errors'
import { createMoneyPlace } from './money-place-service'
import { loadReconcileSnapshot } from './supplier-reconcile'
import { supplierCreditBalance } from './supplier-return-service'
import { cancelSupplierPayment } from './supplier-payment-cancel'

// Batalkan pembayaran Hutang Supplier (spec 2026-12-30-batal-bayar-supplier-design.md).
const run = randomUUID().slice(0, 8)
const reason = 'Salah nominal'
let branchId: number
let userId: number
let supplierId: number
let placeId: number
let seq = 0

async function bill(total: number, payments: { amount: number; method?: string }[], status?: string) {
  seq += 1
  const [po] = await db.insert(purchaseOrders).values({
    poNumber: `PO-BB-${run}-${seq}`, branchId, supplierId, status: 'COMPLETED', totalAmount: total, createdById: userId,
  }).returning()
  const paid = payments.reduce((s, p) => s + p.amount, 0)
  const [row] = await db.insert(supplierPayables).values({
    poId: po.id, supplierId, totalAmount: total, paidAmount: paid, createdAt: new Date('2026-12-01T03:00:00Z'),
    status: status ?? (paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID'),
  }).returning()
  const ids: number[] = []
  for (const p of payments) {
    const method = p.method ?? 'CASH'
    ids.push((await db.insert(supplierPayablePayments).values({
      payableId: row.id, amount: p.amount, method, moneyPlaceId: method === 'CASH' ? placeId : null, paidById: userId,
      paidAt: new Date('2026-12-10T05:00:00Z'),
    }).returning())[0].id)
  }
  return { id: row.id, payments: ids }
}

const stateOf = async (id: number) => {
  const [p] = await db.select().from(supplierPayables).where(eq(supplierPayables.id, id))
  return { paid: p.paidAmount, status: p.status }
}
const cancel = (payableId: number, paymentId: number, branch: number | null = null) =>
  cancelSupplierPayment({ payableId, paymentId, reason, userId, branchId: branch })

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `BB${run}`, name: `Toko BB ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `BB${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `BB${run}`, roleId, branchId }).returning())[0].id
  supplierId = (await db.insert(suppliers).values({ name: `Supplier BB ${run}` }).returning())[0].id
  placeId = (await createMoneyPlace({ name: `Brankas BB ${run}`, kind: 'CASH', branchId, heldBy: 'FINANCE' }, { userId, branchId })).id
})

describe('Batalkan pembayaran Hutang Supplier (DB lokal)', () => {
  it('Lunas → Sebagian → Belum Bayar; barisnya tetap ada bertanda Batal, tercatat di audit, tidak bisa dua kali', async () => {
    const b = await bill(500_000, [{ amount: 200_000 }, { amount: 300_000 }])
    expect(await cancel(b.id, b.payments[1])).toMatchObject({ status: 'PARTIAL', paidAmount: 200_000, remaining: 300_000, creditReturned: 0 })
    expect(await stateOf(b.id)).toEqual({ paid: 200_000, status: 'PARTIAL' })
    const [row] = await db.select().from(supplierPayablePayments).where(eq(supplierPayablePayments.id, b.payments[1]))
    expect(row).toMatchObject({ amount: 300_000, cancelledById: userId, cancelReason: reason })
    expect(row.cancelledAt).not.toBeNull()
    const audits = await db.select().from(auditLogs)
      .where(and(eq(auditLogs.action, 'SUPPLIER_PAYMENT_CANCELLED'), eq(auditLogs.recordId, String(b.payments[1]))))
    expect(audits).toHaveLength(1)
    await expect(cancel(b.id, b.payments[1])).rejects.toMatchObject({ status: 409 })
    await cancel(b.id, b.payments[0])
    expect(await stateOf(b.id)).toEqual({ paid: 0, status: 'UNPAID' })
  })

  it('dua pembatalan bersamaan: hanya satu yang berlaku', async () => {
    const b = await bill(400_000, [{ amount: 400_000 }])
    const results = await Promise.allSettled([cancel(b.id, b.payments[0]), cancel(b.id, b.payments[0])])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(await stateOf(b.id)).toEqual({ paid: 0, status: 'UNPAID' })
  })

  it('kelebihan bayar karena faktur turun: tetap Lunas selama sisa pembayaran masih menutup tagihan', async () => {
    const b = await bill(300_000, [{ amount: 300_000 }, { amount: 100_000 }])
    expect(await cancel(b.id, b.payments[1])).toMatchObject({ status: 'PAID', paidAmount: 300_000, remaining: 0 })
  })

  it('bayar dari Saldo Supplier: saldonya kembali', async () => {
    const b = await bill(250_000, [{ amount: 250_000, method: 'SALDO SUPPLIER' }])
    await db.insert(supplierCreditEntries).values([
      { supplierId, amount: 250_000, sourceType: 'RETUR', createdById: userId },
      { supplierId, amount: -250_000, sourceType: 'PAKAI', payablePaymentId: b.payments[0], createdById: userId },
    ])
    const balance = () => db.transaction(tx => supplierCreditBalance(tx, supplierId))
    expect(await balance()).toBe(0)
    expect(await cancel(b.id, b.payments[0])).toMatchObject({ creditReturned: 250_000 })
    expect(await balance()).toBe(250_000)
  })

  it('ditolak: potongan retur, hutang Dihapus, cabang lain, pembayaran milik tagihan lain, alasan kosong', async () => {
    const retur = await bill(100_000, [{ amount: 100_000, method: 'RETUR' }])
    await expect(cancel(retur.id, retur.payments[0])).rejects.toMatchObject({ status: 409 })
    const waived = await bill(100_000, [{ amount: 50_000 }], 'WAIVED')
    await expect(cancel(waived.id, waived.payments[0])).rejects.toMatchObject({ status: 409 })
    const b = await bill(100_000, [{ amount: 50_000 }])
    await expect(cancel(b.id, b.payments[0], branchId + 1_000_000)).rejects.toMatchObject({ status: 403 })
    await expect(cancel(b.id, retur.payments[0])).rejects.toMatchObject({ status: 404 })
    await expect(cancelSupplierPayment({ payableId: b.id, paymentId: b.payments[0], reason: '  a ', userId, branchId: null })).rejects.toMatchObject({ status: 400 })
    expect(await stateOf(b.id)).toEqual({ paid: 50_000, status: 'PARTIAL' })
  })

  it('Cocokkan Hutang tidak menghitung pembayaran yang dibatalkan', async () => {
    const at = { supplierId, branchId, asOfDate: '2026-12-15' }
    const b = await bill(600_000, [{ amount: 600_000 }])
    const before = (await loadReconcileSnapshot(at)).systemBalance
    await cancel(b.id, b.payments[0])
    expect((await loadReconcileSnapshot(at)).systemBalance).toBe(before + 600_000)
  })

  it('database menolak pembatalan di bulan yang sudah ditutup Finance dan pencabutan pembatalan', async () => {
    const b = await bill(90_000, [{ amount: 90_000 }])
    const mark = { cancelledAt: new Date(), cancelledById: userId, cancelReason: reason }
    let caught: unknown = null
    // Seluruh transaksi dibatalkan oleh galatnya, jadi penutupan Desember tidak tersimpan.
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local session_replication_role = replica`)
      await tx.insert(monthClosings).values({ month: '2026-12-01', closedBy: userId, snapshot: {} })
      await tx.execute(sql`set local session_replication_role = origin`)
      await tx.update(supplierPayablePayments).set(mark).where(eq(supplierPayablePayments.id, b.payments[0]))
      throw new Error('seharusnya ditolak')
    }).catch((e) => { caught = e })
    expect(closedMonthMessage(caught)).toMatch(/^Bulan Desember 2026 sudah ditutup/)
    await cancel(b.id, b.payments[0])
    await expect(db.update(supplierPayablePayments).set({ cancelledAt: null, cancelledById: null, cancelReason: null })
      .where(eq(supplierPayablePayments.id, b.payments[0]))).rejects.toThrow()
  })
})
