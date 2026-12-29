import { db, products, purchaseOrderItems, eq, and, sql } from '@/lib/db'
import { lastCostKey, loadLastCosts } from '@/lib/po-last-cost'

export const OWNER_APPROVAL_THRESHOLD = 5_000_000

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

/**
 * Alasan PO hanya boleh disetujui Owner; null = boleh disetujui selain Owner.
 * Barang harga menyusul tercatat Rp0 di total PO, jadi nilainya diperkirakan dari modal terakhir cabang
 * supaya batas Owner tidak terlewati. Tanpa modal terakhir nilainya tidak bisa diperkirakan → Owner.
 */
export async function ownerApprovalReason(po: { id: number; branchId: number; totalAmount: number }): Promise<string | null> {
  if (po.totalAmount >= OWNER_APPROVAL_THRESHOLD) {
    return 'Persetujuan PO Rp 5.000.000 ke atas hanya dapat dilakukan oleh Owner.'
  }

  const unpriced = await db
    .select({
      productId: purchaseOrderItems.productId,
      uomId: purchaseOrderItems.uomId,
      qty: purchaseOrderItems.qtyOrdered,
      name: products.name,
    })
    .from(purchaseOrderItems)
    .innerJoin(products, eq(purchaseOrderItems.productId, products.id))
    .where(and(eq(purchaseOrderItems.poId, po.id), sql`${purchaseOrderItems.unitCost} <= 0`))
    .orderBy(purchaseOrderItems.id)
  if (unpriced.length === 0) return null

  const lastCosts = await loadLastCosts(po.branchId, unpriced)
  let estimate = po.totalAmount
  const unknown: string[] = []
  for (const item of unpriced) {
    const cost = lastCosts.get(lastCostKey(item.productId, item.uomId)) ?? 0
    if (cost > 0) estimate += item.qty * cost
    else unknown.push(item.name)
  }

  if (estimate >= OWNER_APPROVAL_THRESHOLD) {
    return `Nilai PO ini diperkirakan ${rupiah(estimate)} (${unpriced.length} barang harga menyusul dihitung dari modal terakhir). PO Rp 5.000.000 ke atas hanya dapat disetujui Owner.`
  }
  if (unknown.length > 0) {
    const more = unknown.length > 3 ? ` dan ${unknown.length - 3} barang lain` : ''
    return `Nilai PO belum bisa diperkirakan karena belum ada harga maupun modal terakhir untuk: ${unknown.slice(0, 3).join(', ')}${more}. Isi harganya dulu, atau minta Owner yang menyetujui.`
  }
  return null
}
