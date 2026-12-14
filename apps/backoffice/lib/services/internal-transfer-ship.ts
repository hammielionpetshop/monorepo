import { db, auditLogs, interBranchTransfers, interBranchTransferItems, eq, and, inArray, isNull, sql } from '@/lib/db'
import { resolveBulkSaleQtyByItem } from '@/lib/services/ibt-bulk-sale-match'

// Pengiriman PO Internal yang sudah jadi nota Bulk Sale. Satu logika untuk tiga jalan: tombol Kirim kasir (Ambil sendiri),
// kabar truk dari HRIS (Ambil barang / Berangkat), dan ubah manual oleh Kepala Toko bila driver lupa.
// Spec: docs/work/specs/2026-12-14-alur-internal-siapkan-kiriman-design.md (Tahap 2).

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type ShipAudit = { action: 'IBT_SHIPPED_BY_DRIVER' | 'IBT_SHIPPED_MANUAL'; userId: number | null; data: Record<string, unknown> }

const SHIPPABLE_STATUSES = ['APPROVED', 'PREPARING']
export const MANUAL_SHIP_REASON_MIN = 5

export const WAITING_DRIVER_MESSAGE =
  'PO Internal ini dikirim truk Gudang: statusnya berubah sendiri saat driver mengambil barang. Bila driver lupa, Kepala Toko, GM, atau Owner menekan "Barang sudah dibawa, driver lupa" dan menulis alasannya.'

/**
 * Jadikan Dalam perjalanan. Qty kirim dikunci ke qty yang benar-benar terjual di notanya; stok pengirim tidak disentuh karena
 * sudah dipotong nota itu. Mengembalikan null bila statusnya sudah berubah.
 */
export async function shipConvertedTransferInTx(
  tx: Tx, transferId: number, deliveryMethod: string | null, audit: ShipAudit | null = null,
): Promise<{ id: number; status: string } | null> {
  const [locked] = await tx
    .select({
      id: interBranchTransfers.id, ibtNumber: interBranchTransfers.ibtNumber, status: interBranchTransfers.status,
      sourceBranchId: interBranchTransfers.sourceBranchId, convertedTransactionId: interBranchTransfers.convertedTransactionId,
    })
    .from(interBranchTransfers)
    .where(and(eq(interBranchTransfers.id, transferId), inArray(interBranchTransfers.status, SHIPPABLE_STATUSES)))
    .for('update').limit(1)
  if (!locked || locked.convertedTransactionId == null) return null

  const items = await tx
    .select({
      id: interBranchTransferItems.id, productId: interBranchTransferItems.productId,
      uomId: interBranchTransferItems.uomId, qtyRequested: interBranchTransferItems.qtyRequested,
    })
    .from(interBranchTransferItems)
    .where(eq(interBranchTransferItems.transferId, transferId))
  const qtyByItem = await resolveBulkSaleQtyByItem(tx, locked.convertedTransactionId, items)
  for (const item of items) {
    await tx.update(interBranchTransferItems).set({ qtyShipped: qtyByItem.get(item.id) ?? 0 }).where(eq(interBranchTransferItems.id, item.id))
  }

  const [updated] = await tx
    .update(interBranchTransfers)
    .set({ status: 'IN_TRANSIT', deliveryMethod, updatedAt: new Date() })
    .where(and(eq(interBranchTransfers.id, transferId), inArray(interBranchTransfers.status, SHIPPABLE_STATUSES)))
    .returning({ id: interBranchTransfers.id, status: interBranchTransfers.status })
  if (!updated) return null

  if (audit) {
    await tx.insert(auditLogs).values({
      branchId: locked.sourceBranchId, userId: audit.userId, action: audit.action, tableName: 'inter_branch_transfers', recordId: String(transferId),
      newData: JSON.stringify({ ibtNumber: locked.ibtNumber, fromStatus: locked.status, ...audit.data }),
    })
  }
  return updated
}

/** Catat pilihan Dikirim truk Gudang tanpa mengubah status: sesudah ini PO masuk Surat Jalan dan menunggu driver. */
export async function saveTruckChoice(transferId: number): Promise<{ id: number; status: string } | null> {
  const [saved] = await db
    .update(interBranchTransfers)
    .set({ deliveryMethod: 'TRUCK', updatedAt: new Date() })
    .where(and(
      eq(interBranchTransfers.id, transferId), inArray(interBranchTransfers.status, SHIPPABLE_STATUSES), isNull(interBranchTransfers.deliveryMethod),
    ))
    .returning({ id: interBranchTransfers.id, status: interBranchTransfers.status })
  return saved ?? null
}

/**
 * PO Internal yang menurut logistik sudah dibawa truk menjadi Dalam perjalanan. Hanya yang ada di view
 * logistics.bo_transfer_departures yang diubah; satu PO gagal tidak menahan yang lain. Mengembalikan id yang berubah.
 */
export async function shipDepartedTransfers(transferIds: number[]): Promise<number[]> {
  if (!transferIds.length) return []
  const shipped: number[] = []
  for (const transferId of [...new Set(transferIds)]) {
    try {
      const done = await db.transaction(async (tx) => {
        // Kunci dulu, baru baca buktinya: nota yang sedang dibatalkan bersamaan tidak terlewat.
        await tx.select({ id: interBranchTransfers.id }).from(interBranchTransfers).where(eq(interBranchTransfers.id, transferId)).for('update')
        const [proof] = await tx.execute<{ departed_at: Date | string; trip_number: string | null; employee_id: number | null }>(sql`
          select departed_at, trip_number, employee_id from logistics.bo_transfer_departures where transfer_id = ${transferId}`)
        if (!proof) return null
        return shipConvertedTransferInTx(tx, transferId, 'TRUCK', {
          action: 'IBT_SHIPPED_BY_DRIVER', userId: null,
          data: { tripNumber: proof.trip_number, employeeId: proof.employee_id, departedAt: new Date(proof.departed_at).toISOString() },
        })
      })
      if (done) shipped.push(transferId)
    } catch (error) {
      console.error(`PO Internal ${transferId} gagal diubah jadi Dalam perjalanan:`, error)
    }
  }
  return shipped
}
