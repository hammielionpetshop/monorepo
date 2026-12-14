import Big from 'big.js'
import { sql } from 'drizzle-orm'
import {
  db, branches, products, productPrices, productUomCosts, productUomConversions, unitsOfMeasure, and, eq, inArray,
} from '@/lib/db'
import type { PriceTier } from '@petshop/shared'
import {
  AUDIT_DETAIL_LIMIT, MAX_PRICE, findUomWithoutConversion, writePriceBulk, type CostChange, type PriceChange,
} from './price-service'

// Salin harga antar cabang: satu produk ke beberapa cabang (harga jual saja), dan seluruh produk
// dari satu cabang. Keduanya hanya menulis harga yang benar-benar berbeda, dengan jejak riwayat.

export class PriceCopyError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export interface UomTierPrice {
  uomId: number
  tierType: string
  price: number
}

export interface ProductCopyPreview {
  uoms: { uomId: number; uomCode: string }[]
  source: UomTierPrice[]
  branches: {
    id: number
    name: string
    prices: UomTierPrice[]
    costs: { uomId: number; costPrice: number }[]
  }[]
}

/** Harga satu produk di cabang sumber, beserta harga & modal yang berlaku sekarang di cabang aktif lain. */
export async function getProductCopyPreview(productId: number, sourceBranchId: number): Promise<ProductCopyPreview> {
  const [product, prices, costs, activeBranches, conversions] = await Promise.all([
    db.select({ baseUomId: products.baseUomId }).from(products).where(eq(products.id, productId)).limit(1),
    db
      .select({
        branchId: productPrices.branchId, uomId: productPrices.uomId, tierType: productPrices.tierType, price: productPrices.price,
      })
      .from(productPrices)
      .where(eq(productPrices.productId, productId)),
    db
      .select({ branchId: productUomCosts.branchId, uomId: productUomCosts.uomId, costPrice: productUomCosts.costPrice })
      .from(productUomCosts)
      .where(eq(productUomCosts.productId, productId)),
    db.select({ id: branches.id, name: branches.name }).from(branches).where(eq(branches.isActive, true)).orderBy(branches.name),
    db
      .select({ uomId: productUomConversions.uomId, ratio: productUomConversions.ratio })
      .from(productUomConversions)
      .where(eq(productUomConversions.productId, productId)),
  ])
  if (product.length === 0) throw new PriceCopyError('Produk tidak ditemukan', 404)

  const pick = ({ uomId, tierType, price }: UomTierPrice): UomTierPrice => ({ uomId, tierType, price })
  const source = prices.filter((p) => p.branchId === sourceBranchId).map(pick)
  const uomIds = [...new Set(source.map((p) => p.uomId))]
  const uoms = uomIds.length === 0
    ? []
    : await db
      .select({ uomId: unitsOfMeasure.id, uomCode: unitsOfMeasure.code })
      .from(unitsOfMeasure)
      .where(inArray(unitsOfMeasure.id, uomIds))

  // Satuan dasar lebih dulu, lalu dari isi terkecil
  const ratioOf = (uomId: number) =>
    uomId === product[0].baseUomId ? 0 : Number(conversions.find((c) => c.uomId === uomId)?.ratio ?? Infinity)
  uoms.sort((a, b) => (ratioOf(a.uomId) < ratioOf(b.uomId) ? -1 : 1))

  return {
    uoms,
    source,
    branches: activeBranches
      .filter((b) => b.id !== sourceBranchId)
      .map((b) => ({
        ...b,
        prices: prices.filter((p) => p.branchId === b.id).map(pick),
        costs: costs.filter((c) => c.branchId === b.id).map(({ uomId, costPrice }) => ({ uomId, costPrice })),
      })),
  }
}

const tierKey = (p: { uomId: number; tierType: string }) => `${p.uomId}:${p.tierType}`

/** Harga sumber sekarang harus sama persis dengan yang dilihat pengguna di layar. */
export function isSamePrices(current: UomTierPrice[], expected: UomTierPrice[]): boolean {
  const byKey = new Map(expected.map((p) => [tierKey(p), p.price]))
  return current.length === byKey.size && current.every((p) => byKey.get(tierKey(p)) === p.price)
}

/** Hanya harga yang berbeda dari tujuan; jenis harga yang tidak ada di sumber dibiarkan. */
export function diffPrices(source: UomTierPrice[], target: UomTierPrice[]): UomTierPrice[] {
  const byKey = new Map(target.map((p) => [tierKey(p), p.price]))
  return source.filter((p) => byKey.get(tierKey(p)) !== p.price)
}

/** Salin harga JUAL satu produk ke beberapa cabang dalam satu transaksi. Modal tidak disentuh. */
export async function copyProductPricesToBranches(input: {
  productId: number
  sourceBranchId: number
  targets: { branchId: number; uomIds: number[] }[]
  expectedPrices: UomTierPrice[]
  userId: number
}): Promise<{ changedPrices: number; changedBranches: number }> {
  const { productId, sourceBranchId, targets, expectedPrices, userId } = input
  const targetIds = targets.map((t) => t.branchId)
  if (targetIds.includes(sourceBranchId)) throw new PriceCopyError('Cabang tujuan tidak boleh sama dengan cabang sumber', 400)
  if (new Set(targetIds).size !== targetIds.length) throw new PriceCopyError('Cabang tujuan tidak boleh dobel', 400)

  const uomIds = [...new Set(targets.flatMap((t) => t.uomIds))]
  const invalid = await findUomWithoutConversion(uomIds.map((uomId) => ({ productId, uomId })))
  if (invalid) {
    throw new PriceCopyError(`Satuan ${invalid.uomCode} pada produk "${invalid.productName}" belum punya konversi ke satuan dasar`, 400)
  }

  return db.transaction(async (tx) => {
    const branchRows = await tx
      .select({ id: branches.id, name: branches.name, isActive: branches.isActive })
      .from(branches)
      .where(inArray(branches.id, [sourceBranchId, ...targetIds]))
    const sourceBranch = branchRows.find((b) => b.id === sourceBranchId)
    if (!sourceBranch) throw new PriceCopyError('Cabang sumber tidak ditemukan', 404)
    if (targetIds.some((id) => !branchRows.some((b) => b.id === id && b.isActive))) {
      throw new PriceCopyError('Cabang tujuan tidak ditemukan atau sudah nonaktif', 404)
    }

    const rows = await tx
      .select({
        branchId: productPrices.branchId, uomId: productPrices.uomId, tierType: productPrices.tierType, price: productPrices.price,
      })
      .from(productPrices)
      .where(and(
        eq(productPrices.productId, productId),
        inArray(productPrices.branchId, [sourceBranchId, ...targetIds]),
        inArray(productPrices.uomId, uomIds),
      ))
    const source = rows.filter((r) => r.branchId === sourceBranchId)
    if (!isSamePrices(source, expectedPrices.filter((p) => uomIds.includes(p.uomId)))) {
      throw new PriceCopyError('Harga di cabang sumber baru saja berubah. Tutup jendela ini lalu buka lagi untuk melihat harga terbaru.', 409)
    }

    let changedPrices = 0
    let changedBranches = 0
    for (const target of targets) {
      const diff = diffPrices(
        source.filter((p) => target.uomIds.includes(p.uomId)),
        rows.filter((r) => r.branchId === target.branchId),
      )
      if (diff.length === 0) continue
      await writePriceBulk(tx, {
        branchId: target.branchId,
        changes: diff.map((p) => ({ productId, uomId: p.uomId, tierType: p.tierType as PriceTier, price: p.price })),
        costChanges: [],
        actor: { userId, source: 'COPY_BRANCH', reference: sourceBranch.name },
      })
      changedPrices += diff.length
      changedBranches++
    }
    return { changedPrices, changedBranches }
  })
}

/** price × (1 + markup%), dibulatkan ke rupiah terdekat, tidak pernah di bawah 0. */
export function applyMarkup(price: number, markupPercent: number): number {
  const result = new Big(price).times(new Big(100).plus(markupPercent)).div(100).round(0, Big.roundHalfUp)
  return result.lt(0) ? 0 : result.toNumber()
}

/** Salin harga SEMUA produk dari satu cabang ke cabang lain, dengan markup; modal hanya bila diminta. */
export async function copyAllBranchPrices(input: {
  sourceBranchId: number
  sourceBranchName: string
  targetBranchId: number
  markupPercent: number
  includeCost: boolean
  userId: number
}): Promise<{ copied: number }> {
  const { sourceBranchId, targetBranchId, markupPercent, includeCost, userId } = input
  const actor = { userId, source: 'COPY_BRANCH' as const, reference: input.sourceBranchName }

  return db.transaction(async (tx) => {
    const priceRows = await tx.execute(sql`
      SELECT s.product_id, s.uom_id, s.tier_type, s.price, t.price AS old_price
      FROM petshop.product_prices s
      LEFT JOIN petshop.product_prices t
        ON t.branch_id = ${targetBranchId} AND t.product_id = s.product_id
       AND t.uom_id = s.uom_id AND t.tier_type = s.tier_type
      WHERE s.branch_id = ${sourceBranchId}
    `) as unknown as { product_id: number; uom_id: number; tier_type: PriceTier; price: number; old_price: number | null }[]
    const changes: PriceChange[] = []
    for (const r of priceRows) {
      const price = applyMarkup(r.price, markupPercent)
      if (new Big(price).gt(MAX_PRICE)) throw new PriceCopyError('Harga melebihi batas maksimum yang diizinkan', 400)
      if (price !== r.old_price) changes.push({ productId: r.product_id, uomId: r.uom_id, tierType: r.tier_type, price })
    }

    let costChanges: CostChange[] = []
    if (includeCost) {
      const costRows = await tx.execute(sql`
        SELECT s.product_id, s.uom_id, s.cost_price
        FROM petshop.product_uom_costs s
        LEFT JOIN petshop.product_uom_costs t
          ON t.branch_id = ${targetBranchId} AND t.product_id = s.product_id AND t.uom_id = s.uom_id
        WHERE s.branch_id = ${sourceBranchId} AND t.cost_price IS DISTINCT FROM s.cost_price
      `) as unknown as { product_id: number; uom_id: number; cost_price: number }[]
      costChanges = costRows.map((r) => ({ productId: r.product_id, uomId: r.uom_id, costPrice: r.cost_price }))
    }

    // Dipecah per AUDIT_DETAIL_LIMIT supaya rincian riwayat tiap produk tidak terpotong.
    for (let i = 0; i < changes.length; i += AUDIT_DETAIL_LIMIT) {
      await writePriceBulk(tx, { branchId: targetBranchId, changes: changes.slice(i, i + AUDIT_DETAIL_LIMIT), costChanges: [], actor })
    }
    for (let i = 0; i < costChanges.length; i += AUDIT_DETAIL_LIMIT) {
      await writePriceBulk(tx, { branchId: targetBranchId, changes: [], costChanges: costChanges.slice(i, i + AUDIT_DETAIL_LIMIT), actor })
    }
    return { copied: changes.length + costChanges.length }
  })
}
