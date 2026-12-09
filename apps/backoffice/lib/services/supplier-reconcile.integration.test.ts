import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, roles, users, suppliers, purchaseOrders, supplierPayables, supplierPayablePayments,
  supplierReconciliations, supplierReconciliationItems, supplierReconciliationCancellations, eq, inArray, sql,
} from '../db'
import {
  cancelSupplierReconciliation, createSupplierReconciliation, isSupplierReconcileEnabled, latestReconcileByPair,
  listSupplierReconciliations, loadReconcileSnapshot, setSupplierReconcileEnabled,
} from './supplier-reconcile'

// Cocokkan Hutang Supplier: hanya catatan — hutang & pembayaran tidak berubah, catatan tidak bisa diubah/dihapus.
const run = randomUUID().slice(0, 8)
let branchId: number
let userId: number
let supplierId: number
const poIds: number[] = []
const payableIds: number[] = []

async function payable(total: number, createdAt: Date, invoiceNumber: string | null = null) {
  const [po] = await db.insert(purchaseOrders).values({
    poNumber: `PO-CH-${run}-${poIds.length}`, branchId, supplierId, status: 'COMPLETED', totalAmount: total, createdById: userId, invoiceNumber,
  }).returning()
  poIds.push(po.id)
  const [row] = await db.insert(supplierPayables).values({ poId: po.id, supplierId, totalAmount: total, createdAt }).returning()
  payableIds.push(row.id)
  return row.id
}

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `CH${run}`, name: `Toko Cocok ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `CH${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `CH${run}`, roleId, branchId }).returning())[0].id
  supplierId = (await db.insert(suppliers).values({ name: `Supplier Cocok ${run}` }).returning())[0].id
  const a = await payable(1_000_000, new Date('2026-11-01T03:00:00Z'))
  await payable(500_000, new Date('2026-11-20T03:00:00Z'), 'FKT-LAMA')
  await payable(700_000, new Date('2026-12-05T03:00:00Z'))
  // Bayar 400rb tanggal 10 Nov ke nota pertama.
  await db.insert(supplierPayablePayments).values({ payableId: a, amount: 400_000, method: 'TRANSFER', paidById: userId, paidAt: new Date('2026-11-10T05:00:00Z') })
  await db.update(supplierPayables).set({ paidAmount: 400_000, status: 'PARTIAL' }).where(eq(supplierPayables.id, a))
})

async function payableState() {
  return db.select({ id: supplierPayables.id, total: supplierPayables.totalAmount, paid: supplierPayables.paidAmount, status: supplierPayables.status })
    .from(supplierPayables).where(inArray(supplierPayables.id, payableIds)).orderBy(supplierPayables.id)
}

describe('Cocokkan Hutang Supplier (DB lokal)', () => {
  it('sisa per tanggal mengikuti tanggal nota & bayar', async () => {
    const nov30 = await loadReconcileSnapshot({ supplierId, branchId, asOfDate: '2026-11-30' })
    expect(nov30.systemBalance).toBe(600_000 + 500_000)
    const nov05 = await loadReconcileSnapshot({ supplierId, branchId, asOfDate: '2026-11-05' })
    expect(nov05.systemBalance).toBe(1_000_000)
  })

  it('menyimpan Cocok tanpa mengubah hutang/bayar; No. Faktur kosong terisi, yang sudah ada tidak ditimpa', async () => {
    const before = await payableState()
    const [, second] = payableIds
    const result = await createSupplierReconciliation({
      supplierId, branchId, asOfDate: '2026-11-30', supplierBalance: 1_100_000,
      inRecapPayableIds: [payableIds[0]],
      invoiceNumbers: [{ payableId: payableIds[0], invoiceNumber: 'FKT-BARU' }, { payableId: second, invoiceNumber: 'TIMPA' }],
      actorUserId: userId,
    })
    expect(result).toMatchObject({ status: 'MATCHED', difference: 0, systemBalance: 1_100_000 })
    expect(await payableState()).toEqual(before)

    const pos = await db.select({ id: purchaseOrders.id, inv: purchaseOrders.invoiceNumber }).from(purchaseOrders).where(inArray(purchaseOrders.id, poIds)).orderBy(purchaseOrders.id)
    expect(pos.map(p => p.inv)).toEqual(['FKT-BARU', 'FKT-LAMA', null])

    const items = await db.select().from(supplierReconciliationItems).where(eq(supplierReconciliationItems.reconciliationId, result.id))
    expect(items).toHaveLength(2)
    expect(items.find(i => i.payableId === payableIds[0])).toMatchObject({ outstanding: 600_000, inSupplierRecap: true })
  })

  it('selisih wajib catatan; tersimpan sebagai Selisih', async () => {
    await expect(createSupplierReconciliation({ supplierId, branchId, asOfDate: '2026-12-09', supplierBalance: 1_000_000, actorUserId: userId }))
      .rejects.toThrow('catatan wajib')
    const r = await createSupplierReconciliation({
      supplierId, branchId, asOfDate: '2026-12-09', supplierBalance: 1_000_000, note: 'nota 5 Des belum ada di rekap', actorUserId: userId,
    })
    expect(r).toMatchObject({ status: 'DIFFERENT', difference: 800_000 })
    expect((await latestReconcileByPair()).get(`${supplierId}:${branchId}`)).toMatchObject({ status: 'DIFFERENT', asOfDate: '2026-12-09' })
  })

  it('catatan tidak bisa diubah/dihapus; Batalkan beralasan', async () => {
    const [rec] = await listSupplierReconciliations(supplierId, branchId)
    await expect(db.execute(sql`update petshop.supplier_reconciliations set note = 'x' where id = ${rec.id}`)).rejects.toThrow()
    await expect(db.execute(sql`delete from petshop.supplier_reconciliations where id = ${rec.id}`)).rejects.toThrow()
    await expect(cancelSupplierReconciliation({ id: rec.id, reason: 'x', actorUserId: userId, branchScope: 'ALL' })).rejects.toThrow('Alasan')
    await cancelSupplierReconciliation({ id: rec.id, reason: 'salah ketik angka', actorUserId: userId, branchScope: 'ALL' })
    await expect(cancelSupplierReconciliation({ id: rec.id, reason: 'salah ketik lagi', actorUserId: userId, branchScope: 'ALL' })).rejects.toThrow('sudah dibatalkan')
    const [c] = await db.select().from(supplierReconciliationCancellations).where(eq(supplierReconciliationCancellations.reconciliationId, rec.id))
    expect(c.reason).toBe('salah ketik angka')
    // Tanda di daftar kembali ke catatan sebelumnya yang belum dibatalkan (Cocok per 30 Nov).
    expect((await latestReconcileByPair()).get(`${supplierId}:${branchId}`)).toMatchObject({ status: 'MATCHED', asOfDate: '2026-11-30' })
    const [header] = await db.select().from(supplierReconciliations).where(eq(supplierReconciliations.id, rec.id))
    expect(header.status).toBe('DIFFERENT')
  })

  it('tanggal masa depan ditolak', async () => {
    await expect(loadReconcileSnapshot({ supplierId, branchId, asOfDate: '2999-01-01' })).rejects.toThrow('melewati hari ini')
  })

  it('saklar fitur bisa dimatikan & dinyalakan', async () => {
    await setSupplierReconcileEnabled(false, userId)
    expect(await isSupplierReconcileEnabled()).toBe(false)
    await setSupplierReconcileEnabled(true, userId)
    expect(await isSupplierReconcileEnabled()).toBe(true)
  })
})
