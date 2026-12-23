import { db, sql } from '@/lib/db'
import { getStockOverviewDetail, type StockOverviewBatchDetail, type StockOverviewBranchDetail } from './report-service'
import type { StockUnit } from './stock-mutation-summary'

export interface StockBranchBatch extends StockOverviewBatchDetail {
  /** Cabang pengirim bila barangnya datang dari kiriman antar cabang. */
  sourceBranchName: string | null
  /** Supplier bila barangnya datang dari pembelian (PO). */
  supplierName: string | null
}

export interface StockBranchRow extends Omit<StockOverviewBranchDetail, 'batches'> {
  /**
   * Stok menurut catatan sistem (`product_stocks`), satuan dasar — angka yang dipakai kasir dan
   * Ringkasan Mutasi. Bisa berbeda dari jumlah batch (`totalQty`): utang stok, termasuk yang
   * sudah tidak ditagih, mengurangi stok sistem tetapi tidak mengurangi batch.
   */
  systemQty: number
  batches: StockBranchBatch[]
}

export interface StockBranchOverview {
  productId: number
  productName: string
  units: StockUnit[]
  branches: StockBranchRow[]
}

/** Isi tab Stok per Cabang. `scopeBranchId` null = semua cabang. */
export async function getStockBranchOverview(
  productId: number,
  scopeBranchId?: number | null,
): Promise<StockBranchOverview | null> {
  const detail = await getStockOverviewDetail(productId, scopeBranchId)
  if (!detail) return null

  const [unitRows, stockRows, sourceRows] = (await Promise.all([
    db.execute(sql`
      SELECT u.id AS uom_id, u.code, 1 AS ratio
      FROM petshop.products p JOIN petshop.units_of_measure u ON u.id = p.base_uom_id
      WHERE p.id = ${productId}
      UNION ALL
      SELECT c.uom_id, u.code, c.ratio
      FROM petshop.product_uom_conversions c
      JOIN petshop.units_of_measure u ON u.id = c.uom_id
      JOIN petshop.products p ON p.id = c.product_id
      WHERE c.product_id = ${productId} AND c.ratio > 1 AND c.uom_id <> p.base_uom_id
      ORDER BY ratio DESC
    `),
    db.execute(sql`
      SELECT ps.branch_id, b.name AS branch_name,
        SUM(ps.qty * CASE WHEN ps.uom_id = p.base_uom_id THEN 1 ELSE COALESCE(c.ratio, 1) END)::float8 AS qty
      FROM petshop.product_stocks ps
      JOIN petshop.products p ON p.id = ps.product_id
      JOIN petshop.branches b ON b.id = ps.branch_id
      LEFT JOIN petshop.product_uom_conversions c ON c.product_id = ps.product_id AND c.uom_id = ps.uom_id
      WHERE ps.product_id = ${productId} AND ${scopeBranchId != null ? sql`ps.branch_id = ${scopeBranchId}` : sql`TRUE`}
      GROUP BY ps.branch_id, b.name
    `),
    db.execute(sql`
      SELECT sb.id, b.name AS branch_name, s.name AS supplier_name
      FROM petshop.product_stock_batches sb
      LEFT JOIN petshop.inter_branch_transfer_items ti ON ti.id = sb.transfer_item_id
      LEFT JOIN petshop.inter_branch_transfers t ON t.id = ti.transfer_id
      LEFT JOIN petshop.branches b ON b.id = t.source_branch_id
      LEFT JOIN petshop.purchase_orders po ON po.id = sb.purchase_order_id
      LEFT JOIN petshop.suppliers s ON s.id = po.supplier_id
      WHERE sb.product_id = ${productId} AND sb.qty_remaining > 0
    `),
  ])) as unknown as Record<string, unknown>[][]

  const systemByBranch = new Map(stockRows.map((r) => [Number(r.branch_id), { name: String(r.branch_name), qty: Number(r.qty) }]))
  const sourceByBatch = new Map(sourceRows.map((r) => [Number(r.id), {
    sourceBranchName: r.branch_name as string | null,
    supplierName: r.supplier_name as string | null,
  }]))

  const branches: StockBranchRow[] = detail.branches.map((b) => ({
    ...b,
    systemQty: systemByBranch.get(b.branchId)?.qty ?? 0,
    batches: b.batches.map((batch) => ({
      ...batch,
      ...(sourceByBatch.get(batch.id) ?? { sourceBranchName: null, supplierName: null }),
    })),
  }))
  // Cabang yang catatannya tidak nol tetapi tanpa batch dan tanpa utang stok tetap harus terlihat.
  const listed = new Set(branches.map((b) => b.branchId))
  for (const [branchId, { name, qty }] of systemByBranch) {
    if (listed.has(branchId) || qty === 0) continue
    branches.push({
      branchId, branchName: name, systemQty: qty, totalQty: '0', totalValue: '0', batchCount: 0,
      shortfallQty: '0', shortfallValue: '0', activeShortfallQty: '0', writtenOffQty: '0', batches: [],
    })
  }

  return {
    productId: detail.productId,
    productName: detail.productName,
    units: unitRows.map((u) => ({ uomId: Number(u.uom_id), code: String(u.code), ratio: Number(u.ratio) })),
    branches: branches.sort((a, b) => a.branchName.localeCompare(b.branchName, 'id')),
  }
}
