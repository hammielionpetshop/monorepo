import Big from 'big.js'
import type { PgSelect } from 'drizzle-orm/pg-core'
import {
  db,
  transactions,
  transactionItems,
  branches,
  products,
  productUomConversions,
  productUomCosts,
  productPrices,
  productStockBatches,
  productStocks,
  returns,
  returnItems,
  stockShortfalls,
  purchaseOrders,
  damagedGoods,
  damagedGoodsItems,
  transactionPayments,
  paymentMethods,
  debtPayments,
  customerDebts,
  unitsOfMeasure,
  users,
  categories,
  brands,
  eq,
  and,
  or,
  gt,
  ilike,
  inArray,
  isNull,
  sql,
  asc,
  desc,
} from '@/lib/db'
import {
  applyPriceRevisionsToSalesRows,
  applyReturnsToSalesRows,
  buildProductTierRows,
  buildSalesByProductItems,
  sumSalesTotals,
  type SalesByProductData,
  type SalesByProductTierRow,
} from './sales-by-product-uom'
import { breakdownQty, formatQtyBreakdown, type UomUnit } from '../uom-breakdown'
import { getInternalReturnPLAdjustments, getInternalReturnProductAdjustments } from './internal-return-report'
import type { SalesPriceTier } from './sales-by-product-filter'

export interface PLReportItem {
  branchId: number
  branchName: string
  /** Omzet bersih = penjualan − retur (retur dihitung pada tanggal retur). */
  revenue: string
  /** HPP bersih = HPP penjualan − HPP barang yang diretur. */
  cogs: string
  /** Nilai retur dalam periode — sudah dikurangkan dari `revenue`. */
  returnAmount: string
  /** HPP barang yang diretur dalam periode — sudah dikurangkan dari `cogs`. */
  returnCogs: string
  grossProfit: string
  damagedLoss: string
  /** Koreksi omzet cabang pengirim dari Revisi Harga Beli kiriman internal — sudah dikurangkan
   *  dari `revenue` (negatif = omzet bertambah karena harga direvisi naik). */
  priceRevisionRevenue: string
  /** Penyesuaian Modal (Revisi Harga Beli): modal kiriman internal yang sudah terpakai sebelum
   *  harganya dibetulkan. Positif = modal turun → menambah `netProfit`; negatif = mengurangi. */
  costAdjustment: string
  netProfit: string
  transactionCount: number
  /** Porsi penjualan periode ini yang dibayar dengan hutang — sudah termasuk di revenue,
   *  tapi uangnya belum tentu diterima. Informatif saja, tidak mengurangi laba. */
  debtSales: string
  /** Pelunasan piutang yang diterima periode ini, termasuk atas penjualan periode sebelumnya.
   *  BUKAN pendapatan — omzetnya sudah diakui saat transaksi hutang dibuat. */
  debtCollected: string
}

export interface PLReportData {
  startDate: string
  endDate: string
  items: PLReportItem[]
  totalRevenue: string
  totalCogs: string
  totalReturnAmount: string
  totalReturnCogs: string
  totalGrossProfit: string
  totalDamagedLoss: string
  totalPriceRevisionRevenue: string
  totalCostAdjustment: string
  totalNetProfit: string
  totalTransactionCount: number
  totalDebtSales: string
  totalDebtCollected: string
  /**
   * Rincian penjualan & laba kotor per kelas harga, dipecah per cabang + satu entri gabungan
   * "Semua Cabang" (entri pertama, `branchId` null). Omzet dihitung dari nilai baris nota (bersih
   * diskon baris) dikurangi retur per kelas harga — konsisten dengan Laporan Penjualan per Produk,
   * BUKAN dari `payableAmount`. `plRevenue` = Pendapatan Laba Rugi untuk cakupan itu (basis
   * payableAmount), dipakai UI untuk menampilkan selisih rekonsiliasi.
   */
  tierScopes: PLTierScope[]
}

export interface PLTierScope {
  branchId: number | null
  branchName: string
  tiers: SalesByProductTierRow[]
  totalRevenue: string
  totalCogs: string
  totalGrossProfit: string
  /** Pendapatan Laba Rugi (payableAmount − retur − revisi) untuk cakupan ini — untuk rekonsiliasi. */
  plRevenue: string
}

export async function getProfitLossReport(params: {
  startDate: string
  endDate: string
}): Promise<PLReportData> {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/
  if (!dateRegex.test(params.startDate) || !dateRegex.test(params.endDate)) {
    throw new Error('Format tanggal harus YYYY-MM-DD')
  }

  if (params.startDate > params.endDate) {
    throw new Error('Tanggal mulai tidak boleh lebih besar dari tanggal selesai')
  }

  const dateFilter = and(
    eq(transactions.status, 'COMPLETED'),
    sql`(${transactions.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date >= ${params.startDate}::date`,
    sql`(${transactions.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date <= ${params.endDate}::date`
  )

  // Filter periode untuk barang rusak (berdasarkan tanggal DISETUJUI, WIB — saat stok benar-benar
  // keluar, sama dengan Mutasi Stok; data lama tanpa resolved_at jatuh ke reportedAt). Hanya yang DISETUJUI:
  // laporan menunggu/ditolak tidak pernah memotong stok, jadi bukan kerugian — sama dengan
  // filter di laporan rincian barang rusak di bawah.
  const damagedDateFilter = and(
    eq(damagedGoods.status, 'APPROVED'),
    sql`(COALESCE(${damagedGoods.resolvedAt}, ${damagedGoods.reportedAt}) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date >= ${params.startDate}::date`,
    sql`(COALESCE(${damagedGoods.resolvedAt}, ${damagedGoods.reportedAt}) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date <= ${params.endDate}::date`
  )

  const [revenueRows, cogsRows, branchRows, damagedRows, debtSalesRows, debtCollectedRows, returnRows, saleTierRows, returnTierRows] = await Promise.all([
    // Query 1: Revenue dan jumlah transaksi per cabang
    db
      .select({
        branchId: transactions.branchId,
        revenue: sql<string | null>`COALESCE(SUM(${transactions.payableAmount}), '0')`,
        transactionCount: sql<number>`COUNT(${transactions.id})::integer`,
      })
      .from(transactions)
      .where(dateFilter)
      .groupBy(transactions.branchId),

    // Query 2: COGS per cabang (INNER JOIN — hanya item dari transaksi COMPLETED)
    // Dua query terpisah untuk menghindari double-count payableAmount saat GROUP BY
    db
      .select({
        branchId: transactions.branchId,
        cogs: sql<string | null>`COALESCE(SUM(COALESCE(${transactionItems.cogs}, ${productUomCosts.costPrice} * ${transactionItems.qty}, ${products.defaultCostPrice} * ${transactionItems.qty} * COALESCE(${productUomConversions.ratio}, 1), 0)), '0')`,
      })
      .from(transactionItems)
      .innerJoin(
        transactions,
        and(
          eq(transactionItems.transactionId, transactions.id),
          dateFilter
        )
      )
      .leftJoin(
        productUomCosts,
        and(
          eq(productUomCosts.productId, transactionItems.productId),
          eq(productUomCosts.branchId, transactions.branchId),
          eq(productUomCosts.uomId, transactionItems.uomId)
        )
      )
      .leftJoin(products, eq(transactionItems.productId, products.id))
      .leftJoin(
        productUomConversions,
        and(
          eq(productUomConversions.productId, transactionItems.productId),
          eq(productUomConversions.uomId, transactionItems.uomId)
        )
      )
      .groupBy(transactions.branchId),

    // Query 3: Semua cabang aktif (untuk menampilkan baris Rp 0 jika tidak ada transaksi)
    db
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .where(eq(branches.isActive, true))
      .orderBy(branches.name),

    // Query 4: Kerugian barang rusak per cabang (RUSAK/EXPIRED; HILANG hanya data lama) dalam periode
    db
      .select({
        branchId: damagedGoods.branchId,
        loss: sql<string | null>`COALESCE(SUM(${damagedGoods.totalLossValue}), '0')`,
      })
      .from(damagedGoods)
      .where(damagedDateFilter)
      .groupBy(damagedGoods.branchId),

    // Query 5: Porsi hutang dari penjualan periode ini — bagian dari revenue yang uangnya
    // belum diterima. Dibaca dari transaction_payments, bukan dari sisa customer_debts,
    // supaya angkanya tetap mencerminkan kondisi saat penjualan meski sudah dicicil.
    db
      .select({
        branchId: transactions.branchId,
        amount: sql<string | null>`COALESCE(SUM(${transactionPayments.amount}), '0')`,
      })
      .from(transactionPayments)
      .innerJoin(transactions, and(eq(transactionPayments.transactionId, transactions.id), dateFilter))
      .innerJoin(
        paymentMethods,
        and(eq(transactionPayments.paymentMethodId, paymentMethods.id), eq(paymentMethods.type, 'DEBT'))
      )
      .groupBy(transactions.branchId),

    // Query 6: Pelunasan piutang yang diterima periode ini (void diabaikan). Bisa berasal dari
    // penjualan periode sebelumnya — sengaja TIDAK dimasukkan ke revenue agar omzet tidak
    // dihitung dua kali. Cabang diambil dari pembayaran, fallback ke cabang hutangnya.
    db
      .select({
        branchId: sql<number | null>`COALESCE(${debtPayments.branchId}, ${customerDebts.branchId})`,
        amount: sql<string | null>`COALESCE(SUM(${debtPayments.amount}), '0')`,
      })
      .from(debtPayments)
      .innerJoin(customerDebts, eq(debtPayments.debtId, customerDebts.id))
      .where(
        and(
          isNull(debtPayments.voidedAt),
          sql`(${debtPayments.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date >= ${params.startDate}::date`,
          sql`(${debtPayments.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date <= ${params.endDate}::date`
        )
      )
      .groupBy(sql`COALESCE(${debtPayments.branchId}, ${customerDebts.branchId})`),

    // Query 7: Retur penjualan dalam periode — pengurang omzet & HPP (lihat returnPeriodFilter).
    withReturnJoins(
      db
        .select({ branchId: transactions.branchId, amount: returnRevenueExpr, cogs: returnCogsExpr })
        .from(returnItems)
        .$dynamic()
    )
      .where(returnPeriodFilter(params.startDate, params.endDate))
      .groupBy(transactions.branchId),

    // Query 8: Penjualan per cabang × kelas harga — basis baris nota, untuk rincian per tier.
    db
      .select({
        branchId: transactions.branchId,
        priceTier: transactionItems.priceTier,
        qtyBase: qtyBaseExpr,
        transactionCount: sql<number>`COUNT(DISTINCT ${transactions.id})::integer`,
        revenue: revenueExpr,
        cogs: cogsExpr,
      })
      .from(transactionItems)
      .innerJoin(transactions, and(eq(transactionItems.transactionId, transactions.id), dateFilter))
      .leftJoin(products, eq(transactionItems.productId, products.id))
      .leftJoin(
        productUomCosts,
        and(
          eq(productUomCosts.productId, transactionItems.productId),
          eq(productUomCosts.branchId, transactions.branchId),
          eq(productUomCosts.uomId, products.baseUomId)
        )
      )
      .leftJoin(
        productUomConversions,
        and(
          eq(productUomConversions.productId, transactionItems.productId),
          eq(productUomConversions.uomId, transactionItems.uomId)
        )
      )
      .groupBy(transactions.branchId, transactionItems.priceTier),

    // Query 9: Retur per cabang × kelas harga — pengurang omzet & HPP tiap tier.
    withReturnJoins(
      db
        .select({
          branchId: transactions.branchId,
          priceTier: transactionItems.priceTier,
          qtyBase: returnQtyBaseExpr,
          revenue: returnRevenueExpr,
          cogs: returnCogsExpr,
        })
        .from(returnItems)
        .$dynamic()
    )
      .where(returnPeriodFilter(params.startDate, params.endDate))
      .groupBy(transactions.branchId, transactionItems.priceTier),
  ])

  // Rincian per kelas harga, pakai ulang perakit tahap 1. Dua "produk semu": id = branchId untuk
  // pecahan per cabang, id 0 untuk gabungan Semua Cabang. Keduanya ikut mengurangi retur per tier.
  const tiersByBranch = buildProductTierRows(
    saleTierRows.map((r) => ({ productId: r.branchId, priceTier: r.priceTier, qtyBase: r.qtyBase, transactionCount: r.transactionCount, revenue: r.revenue, cogs: r.cogs })),
    returnTierRows.map((r) => ({ productId: r.branchId, priceTier: r.priceTier, qtyBase: r.qtyBase, revenue: r.revenue, cogs: r.cogs })),
  )
  const tiersAllBranches = buildProductTierRows(
    saleTierRows.map((r) => ({ productId: 0, priceTier: r.priceTier, qtyBase: r.qtyBase, transactionCount: r.transactionCount, revenue: r.revenue, cogs: r.cogs })),
    returnTierRows.map((r) => ({ productId: 0, priceTier: r.priceTier, qtyBase: r.qtyBase, revenue: r.revenue, cogs: r.cogs })),
  ).get('0') ?? []

  // Revisi Harga Beli kiriman internal (RI8): koreksi omzet pengirim & Penyesuaian Modal penerima.
  const revisionMap = new Map(
    (await getInternalReturnPLAdjustments(params.startDate, params.endDate)).map((r) => [r.branchId, r])
  )
  const returnMap = new Map(returnRows.map((r) => [r.branchId, r]))
  const revenueMap = new Map(revenueRows.map((r) => [r.branchId, r]))
  const cogsMap = new Map(cogsRows.map((r) => [r.branchId, r]))
  const damagedMap = new Map(damagedRows.map((r) => [r.branchId, r]))
  const debtSalesMap = new Map(debtSalesRows.map((r) => [r.branchId, r]))
  const debtCollectedMap = new Map(debtCollectedRows.map((r) => [r.branchId, r]))

  let totalRevenue = new Big(0)
  let totalCogs = new Big(0)
  let totalReturnAmount = new Big(0)
  let totalReturnCogs = new Big(0)
  let totalDamagedLoss = new Big(0)
  let totalPriceRevisionRevenue = new Big(0)
  let totalCostAdjustment = new Big(0)
  let totalTransactionCount = 0
  let totalDebtSales = new Big(0)
  // Dijumlah dari baris query, bukan dari total per cabang, agar pelunasan yang cabangnya
  // masih NULL (hutang lama) tetap terhitung walau tidak muncul di baris cabang manapun.
  const totalDebtCollected = debtCollectedRows.reduce(
    (sum, r) => sum.plus(new Big(r.amount ?? '0')),
    new Big(0)
  )

  const items: PLReportItem[] = branchRows.map((branch) => {
    const rev = revenueMap.get(branch.id)
    const cog = cogsMap.get(branch.id)
    const dmg = damagedMap.get(branch.id)
    const ret = returnMap.get(branch.id)
    const returnAmount = new Big(ret?.amount ?? '0')
    const returnCogs = new Big(ret?.cogs ?? '0')
    const revision = revisionMap.get(branch.id)
    const priceRevisionRevenue = new Big(revision?.revenueCorrection ?? 0)
    const costAdjustment = new Big(revision?.costAdjustment ?? 0)
    const revenue = new Big(rev?.revenue ?? '0').minus(returnAmount).minus(priceRevisionRevenue)
    const cogs = new Big(cog?.cogs ?? '0').minus(returnCogs)
    const grossProfit = revenue.minus(cogs)
    const damagedLoss = new Big(dmg?.loss ?? '0')
    const netProfit = grossProfit.minus(damagedLoss).plus(costAdjustment)
    const transactionCount = rev?.transactionCount ?? 0
    const debtSales = new Big(debtSalesMap.get(branch.id)?.amount ?? '0')
    const debtCollected = new Big(debtCollectedMap.get(branch.id)?.amount ?? '0')

    totalRevenue = totalRevenue.plus(revenue)
    totalCogs = totalCogs.plus(cogs)
    totalReturnAmount = totalReturnAmount.plus(returnAmount)
    totalReturnCogs = totalReturnCogs.plus(returnCogs)
    totalDamagedLoss = totalDamagedLoss.plus(damagedLoss)
    totalPriceRevisionRevenue = totalPriceRevisionRevenue.plus(priceRevisionRevenue)
    totalCostAdjustment = totalCostAdjustment.plus(costAdjustment)
    totalTransactionCount += transactionCount
    totalDebtSales = totalDebtSales.plus(debtSales)

    return {
      branchId: branch.id,
      branchName: branch.name,
      revenue: revenue.toString(),
      cogs: cogs.toString(),
      returnAmount: returnAmount.toString(),
      returnCogs: returnCogs.toString(),
      grossProfit: grossProfit.toString(),
      damagedLoss: damagedLoss.toString(),
      priceRevisionRevenue: priceRevisionRevenue.toString(),
      costAdjustment: costAdjustment.toString(),
      netProfit: netProfit.toString(),
      transactionCount,
      debtSales: debtSales.toString(),
      debtCollected: debtCollected.toString(),
    }
  })

  const totalGrossProfit = totalRevenue.minus(totalCogs)
  const totalNetProfit = totalGrossProfit.minus(totalDamagedLoss).plus(totalCostAdjustment)

  // Rakit cakupan rincian tier: "Semua Cabang" dulu, lalu tiap cabang yang punya tier. `plRevenue`
  // diambil dari baris Laba Rugi cabang (basis payableAmount) untuk catatan rekonsiliasi di UI.
  const scopeTotals = (tiers: SalesByProductTierRow[]) => {
    let rev = new Big(0)
    let cogs = new Big(0)
    for (const t of tiers) {
      rev = rev.plus(t.revenue)
      cogs = cogs.plus(t.cogs)
    }
    return { totalRevenue: rev.toString(), totalCogs: cogs.toString(), totalGrossProfit: rev.minus(cogs).toString() }
  }
  const tierScopes: PLTierScope[] = [
    { branchId: null, branchName: 'Semua Cabang', tiers: tiersAllBranches, ...scopeTotals(tiersAllBranches), plRevenue: totalRevenue.toString() },
    ...items
      .map((it) => {
        const tiers = tiersByBranch.get(String(it.branchId)) ?? []
        return { branchId: it.branchId, branchName: it.branchName, tiers, ...scopeTotals(tiers), plRevenue: it.revenue }
      })
      .filter((scope) => scope.tiers.length > 0),
  ]

  return {
    startDate: params.startDate,
    endDate: params.endDate,
    items,
    totalRevenue: totalRevenue.toString(),
    totalCogs: totalCogs.toString(),
    totalReturnAmount: totalReturnAmount.toString(),
    totalReturnCogs: totalReturnCogs.toString(),
    totalGrossProfit: totalGrossProfit.toString(),
    totalDamagedLoss: totalDamagedLoss.toString(),
    totalPriceRevisionRevenue: totalPriceRevisionRevenue.toString(),
    totalCostAdjustment: totalCostAdjustment.toString(),
    totalNetProfit: totalNetProfit.toString(),
    totalDebtSales: totalDebtSales.toString(),
    totalDebtCollected: totalDebtCollected.toString(),
    totalTransactionCount,
    tierScopes,
  }
}

export interface DamagedReportEntryItem {
  productName: string
  sku: string | null
  uomCode: string
  qty: number
  costPrice: string
  lossValue: string
}

export interface DamagedReportEntry {
  id: number
  branchId: number
  branchName: string
  reportedByName: string
  reportedAt: string
  reason: string
  notes: string | null
  totalLossValue: string
  items: DamagedReportEntryItem[]
}

export interface DamagedReportReasonSummary {
  reason: string
  entryCount: number
  lossValue: string
}

export interface DamagedReportData {
  startDate: string
  endDate: string
  branchId: number | null
  entries: DamagedReportEntry[]
  totalLossValue: string
  totalEntries: number
  byReason: DamagedReportReasonSummary[]
}

export async function getDamagedGoodsReport(params: {
  startDate: string
  endDate: string
  branchId?: number | null
}): Promise<DamagedReportData> {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/
  if (!dateRegex.test(params.startDate) || !dateRegex.test(params.endDate)) {
    throw new Error('Format tanggal harus YYYY-MM-DD')
  }

  if (params.startDate > params.endDate) {
    throw new Error('Tanggal mulai tidak boleh lebih besar dari tanggal selesai')
  }

  // Cuma yang APPROVED — laporan ini nilai kerugian (HPP) yang benar-benar terjadi & memotong
  // stok. PENDING belum final (stok belum dipotong) dan REJECTED tidak pernah terjadi sama
  // sekali; keduanya cuma bikin totalnya menyesatkan kalau ikut dihitung di sini. Lihat
  // /inventory/damaged-goods-approval untuk laporan yang masih menunggu keputusan.
  const dateFilter = and(
    sql`(COALESCE(${damagedGoods.resolvedAt}, ${damagedGoods.reportedAt}) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date >= ${params.startDate}::date`,
    sql`(COALESCE(${damagedGoods.resolvedAt}, ${damagedGoods.reportedAt}) AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date <= ${params.endDate}::date`,
    eq(damagedGoods.status, 'APPROVED'),
    params.branchId != null ? eq(damagedGoods.branchId, params.branchId) : undefined
  )

  const headerRows = await db
    .select({
      id: damagedGoods.id,
      branchId: damagedGoods.branchId,
      branchName: branches.name,
      reportedByName: users.name,
      hrisEmployeeName: damagedGoods.hrisEmployeeName,
      reportedAt: damagedGoods.reportedAt,
      reason: damagedGoods.reason,
      notes: damagedGoods.notes,
      totalLossValue: damagedGoods.totalLossValue,
    })
    .from(damagedGoods)
    .innerJoin(branches, eq(damagedGoods.branchId, branches.id))
    .leftJoin(users, eq(damagedGoods.reportedById, users.id))
    .where(dateFilter)
    .orderBy(desc(damagedGoods.reportedAt))

  const entryIds = headerRows.map((row) => row.id)

  const itemRows = entryIds.length
    ? await db
        .select({
          damagedGoodsId: damagedGoodsItems.damagedGoodsId,
          productName: products.name,
          sku: products.sku,
          uomCode: unitsOfMeasure.code,
          qty: damagedGoodsItems.qty,
          costPrice: damagedGoodsItems.costPrice,
          lossValue: damagedGoodsItems.lossValue,
        })
        .from(damagedGoodsItems)
        .leftJoin(products, eq(damagedGoodsItems.productId, products.id))
        .leftJoin(unitsOfMeasure, eq(damagedGoodsItems.uomId, unitsOfMeasure.id))
        .where(inArray(damagedGoodsItems.damagedGoodsId, entryIds))
    : []

  const itemsByEntry = new Map<number, DamagedReportEntryItem[]>()
  for (const row of itemRows) {
    const list = itemsByEntry.get(row.damagedGoodsId) ?? []
    list.push({
      productName: row.productName ?? 'Produk Dihapus',
      sku: row.sku ?? null,
      uomCode: row.uomCode ?? '-',
      qty: row.qty,
      costPrice: new Big(row.costPrice ?? 0).toString(),
      lossValue: new Big(row.lossValue ?? 0).toString(),
    })
    itemsByEntry.set(row.damagedGoodsId, list)
  }

  let totalLossValue = new Big(0)
  const reasonMap = new Map<string, { entryCount: number; lossValue: Big }>()

  const entries: DamagedReportEntry[] = headerRows.map((row) => {
    const loss = new Big(row.totalLossValue ?? 0)
    totalLossValue = totalLossValue.plus(loss)

    const reasonAgg = reasonMap.get(row.reason) ?? { entryCount: 0, lossValue: new Big(0) }
    reasonAgg.entryCount += 1
    reasonAgg.lossValue = reasonAgg.lossValue.plus(loss)
    reasonMap.set(row.reason, reasonAgg)

    return {
      id: row.id,
      branchId: row.branchId,
      branchName: row.branchName,
      reportedByName: row.reportedByName ?? (row.hrisEmployeeName ? `${row.hrisEmployeeName} (lewat HRIS)` : 'Tidak diketahui'),
      reportedAt:
        row.reportedAt instanceof Date ? row.reportedAt.toISOString() : String(row.reportedAt),
      reason: row.reason,
      notes: row.notes,
      totalLossValue: loss.toString(),
      items: itemsByEntry.get(row.id) ?? [],
    }
  })

  const byReason: DamagedReportReasonSummary[] = Array.from(reasonMap.entries()).map(
    ([reason, agg]) => ({
      reason,
      entryCount: agg.entryCount,
      lossValue: agg.lossValue.toString(),
    })
  )

  return {
    startDate: params.startDate,
    endDate: params.endDate,
    branchId: params.branchId ?? null,
    entries,
    totalLossValue: totalLossValue.toString(),
    totalEntries: headerRows.length,
    byReason,
  }
}

export interface StockValuationItem {
  productId: number
  productName: string
  sku: string | null
  categoryName: string | null
  brandName: string | null
  branchId: number
  branchName: string
  totalQty: string
  totalValue: string
  /** Breakdown qty ke satuan produk (terbesar->terkecil), mis. "5 Dus 0 Box 0 Pcs". */
  stockDisplay: string
}

export const STOCK_VALUATION_SORTS = [
  'branch',
  'value_desc',
  'value_asc',
  'qty_desc',
  'name',
] as const

export type StockValuationSort = (typeof STOCK_VALUATION_SORTS)[number]

/**
 * `available` = stok bersisa (dari batch FIFO, bernilai). `empty` = stok habis/minus menurut
 * stok POS (`product_stocks`), untuk daftar barang yang perlu dipesan ke supplier — produk
 * seperti ini tidak punya batch bersisa sehingga tak pernah muncul di mode `available`.
 */
export type StockValuationStatus = 'available' | 'empty'

export interface StockValuationFilters {
  branchId: number | null
  categoryId: number | null
  brandId: number | null
  search: string | null
  minValue: number | null
  includeInactive: boolean
  sort: StockValuationSort
  stockStatus: StockValuationStatus
}

export interface StockValuationData {
  generatedAt: string
  items: StockValuationItem[]
  totalValue: string
  /** Jumlah baris hasil (produk × cabang), bukan jumlah produk unik. */
  totalRows: number
  /** Produk unik yang lolos filter — satu produk bisa muncul di beberapa cabang. */
  totalProducts: number
  filters: StockValuationFilters
}

export function parseStockValuationFilters(params: {
  branchId?: string | null
  categoryId?: string | null
  brandId?: string | null
  search?: string | null
  minValue?: string | null
  includeInactive?: string | null
  sort?: string | null
  stockStatus?: string | null
}): StockValuationFilters {
  const toId = (raw?: string | null) => (raw && /^\d+$/.test(raw) ? Number(raw) : null)
  const search = params.search?.trim()
  const sort = params.sort as StockValuationSort | undefined

  return {
    branchId: toId(params.branchId),
    categoryId: toId(params.categoryId),
    brandId: toId(params.brandId),
    search: search ? search : null,
    minValue: toId(params.minValue),
    includeInactive: params.includeInactive === '1' || params.includeInactive === 'true',
    sort: sort && STOCK_VALUATION_SORTS.includes(sort) ? sort : 'branch',
    stockStatus: params.stockStatus === 'empty' ? 'empty' : 'available',
  }
}

/**
 * Sisa stok satu batch, sudah dalam satuan dasar.
 *
 * `product_stock_batches.qty_remaining` **sudah disimpan dalam satuan dasar** — lihat
 * `StockService.addStock`, yang menulis `qtyRemaining: qtyBase`, dan `deductStock`, yang
 * memotongnya dengan qty base tanpa rasio apa pun. Kolom `uom_id` di tabel itu hanya jejak
 * audit satuan penerimaan, bukan satuan penyimpanan qty.
 *
 * Jadi mengalikannya dengan `product_uom_conversions.ratio` adalah konversi dobel: batch
 * yang diterima 25 SAK (= 625 PCS) akan terbaca 625 × 25. Jangan di-join ke tabel konversi
 * di sini.
 */
const batchQtyBase = sql<string>`COALESCE(SUM(${productStockBatches.qtyRemaining}), '0')`

/**
 * Baris stok habis (≤ 0) dari stok POS, baris satuan dasar saja — bentuk kolomnya sama dengan
 * hasil query batch supaya pemformatan di bawah dipakai ulang. Nilai selalu 0; filter nilai
 * minimum tidak berlaku.
 */
async function getEmptyStockRows(applied: StockValuationFilters, searchPattern: string | null) {
  const orderBy = {
    name: [asc(products.name), asc(branches.name)],
    qty_desc: [asc(productStocks.qty), asc(products.name)],
  }[applied.sort as string] ?? [asc(branches.name), asc(products.name)]

  return db
    .select({
      productId: products.id,
      productName: products.name,
      sku: products.sku,
      categoryName: categories.name,
      brandName: brands.name,
      branchId: branches.id,
      branchName: branches.name,
      baseUomId: products.baseUomId,
      baseUomCode: unitsOfMeasure.code,
      totalQty: sql<string>`${productStocks.qty}::text`,
      totalValue: sql<string>`'0'`,
    })
    .from(productStocks)
    .innerJoin(products, and(eq(productStocks.productId, products.id), eq(productStocks.uomId, products.baseUomId)))
    .innerJoin(branches, eq(productStocks.branchId, branches.id))
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .leftJoin(unitsOfMeasure, eq(products.baseUomId, unitsOfMeasure.id))
    .where(
      and(
        sql`${productStocks.qty} <= 0`,
        eq(branches.isActive, true),
        applied.includeInactive ? undefined : eq(products.isActive, true),
        applied.branchId != null ? eq(productStocks.branchId, applied.branchId) : undefined,
        applied.categoryId != null ? eq(products.categoryId, applied.categoryId) : undefined,
        applied.brandId != null ? eq(products.brandId, applied.brandId) : undefined,
        searchPattern
          ? or(ilike(products.name, searchPattern), ilike(products.sku, searchPattern))
          : undefined
      )
    )
    .orderBy(...orderBy)
}

export async function getStockValuationReport(
  filters: Partial<StockValuationFilters> = {}
): Promise<StockValuationData> {
  const applied: StockValuationFilters = {
    branchId: filters.branchId ?? null,
    categoryId: filters.categoryId ?? null,
    brandId: filters.brandId ?? null,
    search: filters.search?.trim() || null,
    minValue: filters.minValue ?? null,
    includeInactive: filters.includeInactive ?? false,
    sort: filters.sort ?? 'branch',
    stockStatus: filters.stockStatus ?? 'available',
  }

  const totalQtyExpr = batchQtyBase
  // cost_price batch juga per satuan dasar, jadi qty_base × cost_base = nilai total
  const totalValueExpr = sql<string>`COALESCE(SUM(${productStockBatches.qtyRemaining} * ${productStockBatches.costPrice}), '0')`

  // Wildcard LIKE di-escape supaya '%' yang diketik kasir dicari sebagai karakter biasa.
  const searchPattern = applied.search
    ? `%${applied.search.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`
    : null

  const orderBy = {
    branch: [asc(branches.name), asc(products.name)],
    name: [asc(products.name), asc(branches.name)],
    value_desc: [desc(totalValueExpr), asc(products.name)],
    value_asc: [asc(totalValueExpr), asc(products.name)],
    qty_desc: [desc(totalQtyExpr), asc(products.name)],
  }[applied.sort]

  const query = db
    .select({
      productId: products.id,
      productName: products.name,
      sku: products.sku,
      categoryName: categories.name,
      brandName: brands.name,
      branchId: branches.id,
      branchName: branches.name,
      baseUomId: products.baseUomId,
      baseUomCode: unitsOfMeasure.code,
      totalQty: totalQtyExpr,
      totalValue: totalValueExpr,
    })
    .from(productStockBatches)
    .innerJoin(products, eq(productStockBatches.productId, products.id))
    .innerJoin(branches, eq(productStockBatches.branchId, branches.id))
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .leftJoin(unitsOfMeasure, eq(products.baseUomId, unitsOfMeasure.id))
    .where(
      and(
        gt(productStockBatches.qtyRemaining, 0),
        applied.includeInactive ? undefined : eq(products.isActive, true),
        applied.branchId != null ? eq(productStockBatches.branchId, applied.branchId) : undefined,
        applied.categoryId != null ? eq(products.categoryId, applied.categoryId) : undefined,
        applied.brandId != null ? eq(products.brandId, applied.brandId) : undefined,
        searchPattern
          ? or(ilike(products.name, searchPattern), ilike(products.sku, searchPattern))
          : undefined
      )
    )
    .groupBy(
      products.id,
      products.name,
      products.sku,
      categories.name,
      brands.name,
      branches.id,
      branches.name,
      products.baseUomId,
      unitsOfMeasure.code
    )

  // Nilai minimum menyaring hasil agregat, jadi harus HAVING — bukan WHERE.
  const rows = applied.stockStatus === 'empty'
    ? await getEmptyStockRows(applied, searchPattern)
    : await (applied.minValue != null && applied.minValue > 0
        ? query.having(sql`${totalValueExpr} >= ${applied.minValue}`)
        : query
      ).orderBy(...orderBy)

  const productIds = Array.from(new Set(rows.map((r) => r.productId)))

  // Satuan per produk untuk breakdown qty (base + semua konversi), diambil sekali untuk
  // semua produk hasil filter — bukan N+1 per baris.
  const conversionRows = productIds.length > 0
    ? await db
        .select({
          productId: productUomConversions.productId,
          uomId: productUomConversions.uomId,
          code: unitsOfMeasure.code,
          ratio: productUomConversions.ratio,
        })
        .from(productUomConversions)
        .innerJoin(unitsOfMeasure, eq(productUomConversions.uomId, unitsOfMeasure.id))
        .where(inArray(productUomConversions.productId, productIds))
    : []

  const unitsByProduct = new Map<number, UomUnit[]>()
  for (const row of rows) {
    if (!unitsByProduct.has(row.productId)) {
      unitsByProduct.set(row.productId, [{ uomId: row.baseUomId, code: row.baseUomCode ?? '?', ratio: 1 }])
    }
  }
  for (const c of conversionRows) {
    unitsByProduct.get(c.productId)?.push({ uomId: c.uomId, code: c.code, ratio: c.ratio })
  }

  let grandTotal = new Big(0)

  const items: StockValuationItem[] = rows.map((row) => {
    const value = new Big(row.totalValue)
    grandTotal = grandTotal.plus(value)
    const qtyBase = new Big(row.totalQty).toNumber()
    const units = unitsByProduct.get(row.productId) ?? [{ uomId: row.baseUomId, code: row.baseUomCode ?? '?', ratio: 1 }]
    return {
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      categoryName: row.categoryName,
      brandName: row.brandName,
      branchId: row.branchId,
      branchName: row.branchName,
      totalQty: new Big(row.totalQty).toString(),
      totalValue: value.toString(),
      stockDisplay: formatQtyBreakdown(breakdownQty(qtyBase, units)),
    }
  })

  return {
    generatedAt: new Date().toISOString(),
    items,
    totalValue: grandTotal.toString(),
    totalRows: items.length,
    totalProducts: productIds.length,
    filters: applied,
  }
}

export const STOCK_OVERVIEW_SORTS = [
  'value_desc',
  'value_asc',
  'qty_desc',
  'shortfall_desc',
  'name',
] as const

export type StockOverviewSort = (typeof STOCK_OVERVIEW_SORTS)[number]

export interface StockOverviewFilters {
  branchId: number | null
  categoryId: number | null
  brandId: number | null
  search: string | null
  minValue: number | null
  includeInactive: boolean
  sort: StockOverviewSort
}

export interface StockOverviewItem {
  productId: number
  productName: string
  sku: string | null
  categoryName: string | null
  brandName: string | null
  totalQty: string
  totalValue: string
  stockDisplay: string
  branchCount: number
  batchCount: number
  shortfallQty: string
  shortfallValue: string
  activeShortfallQty: string
  writtenOffQty: string
}

export interface StockOverviewData {
  generatedAt: string
  items: StockOverviewItem[]
  totalValue: string
  totalShortfallValue: string
  totalProducts: number
  filters: StockOverviewFilters
}

export function parseStockOverviewFilters(params: {
  branchId?: string | null
  categoryId?: string | null
  brandId?: string | null
  search?: string | null
  minValue?: string | null
  includeInactive?: string | null
  sort?: string | null
}): StockOverviewFilters {
  const toId = (raw?: string | null) => (raw && /^\d+$/.test(raw) ? Number(raw) : null)
  const search = params.search?.trim()
  const sort = params.sort as StockOverviewSort | undefined

  return {
    branchId: toId(params.branchId),
    categoryId: toId(params.categoryId),
    brandId: toId(params.brandId),
    search: search ? search : null,
    minValue: toId(params.minValue),
    includeInactive: params.includeInactive === '1' || params.includeInactive === 'true',
    sort: sort && STOCK_OVERVIEW_SORTS.includes(sort) ? sort : 'value_desc',
  }
}

/**
 * Ringkasan stok per produk, diagregasi lintas cabang (kebalikan dari
 * `getStockValuationReport` yang satu baris per produk×cabang). `shortfallQty`/`shortfallValue`
 * mencakup seluruh residual defisit (`closedAt IS NULL`, termasuk write-off),
 * dengan qty aktif dan write-off terpisah.
 * lewat query TERPISAH dari agregasi batch, lalu digabung di JS by productId — kalau
 * digabung lewat JOIN dalam satu query, fan-out antara baris batch × baris shortfall akan
 * melipatgandakan SUM masing-masing (bug klasik join-lalu-agregat).
 *
 * Produk dengan residual defisit tetap muncul meskipun seluruh batch sudah habis.
 */
export async function getStockOverviewReport(
  filters: Partial<StockOverviewFilters> = {}
): Promise<StockOverviewData> {
  const applied: StockOverviewFilters = {
    branchId: filters.branchId ?? null,
    categoryId: filters.categoryId ?? null,
    brandId: filters.brandId ?? null,
    search: filters.search?.trim() || null,
    minValue: filters.minValue ?? null,
    includeInactive: filters.includeInactive ?? false,
    sort: filters.sort ?? 'value_desc',
  }

  const totalValueExpr = sql<string>`COALESCE(SUM(${productStockBatches.qtyRemaining} * ${productStockBatches.costPrice}), '0')`

  const searchPattern = applied.search
    ? `%${applied.search.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`
    : null

  const query = db
    .select({
      productId: products.id,
      productName: products.name,
      sku: products.sku,
      categoryName: categories.name,
      brandName: brands.name,
      baseUomId: products.baseUomId,
      baseUomCode: unitsOfMeasure.code,
      totalQty: batchQtyBase,
      totalValue: totalValueExpr,
      branchCount: sql<number>`COUNT(DISTINCT ${productStockBatches.branchId})`,
      batchCount: sql<number>`COUNT(${productStockBatches.id})`,
    })
    .from(products)
    .leftJoin(productStockBatches, and(eq(productStockBatches.productId, products.id), gt(productStockBatches.qtyRemaining, 0), applied.branchId != null ? eq(productStockBatches.branchId, applied.branchId) : undefined))
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(brands, eq(products.brandId, brands.id))
    .leftJoin(unitsOfMeasure, eq(products.baseUomId, unitsOfMeasure.id))
    .where(
      and(
        or(sql`${productStockBatches.id} IS NOT NULL`, sql`EXISTS (SELECT 1 FROM petshop.stock_shortfalls sf WHERE sf.product_id = ${products.id} AND sf.closed_at IS NULL AND sf.qty_remaining > 0 ${applied.branchId != null ? sql`AND sf.branch_id = ${applied.branchId}` : sql``})`),
        applied.includeInactive ? undefined : eq(products.isActive, true),
        applied.categoryId != null ? eq(products.categoryId, applied.categoryId) : undefined,
        applied.brandId != null ? eq(products.brandId, applied.brandId) : undefined,
        searchPattern
          ? or(ilike(products.name, searchPattern), ilike(products.sku, searchPattern))
          : undefined
      )
    )
    .groupBy(products.id, products.name, products.sku, categories.name, brands.name, products.baseUomId, unitsOfMeasure.code)

  // Nilai minimum menyaring hasil agregat, jadi harus HAVING — bukan WHERE.
  const batchRows = await (applied.minValue != null && applied.minValue > 0
    ? query.having(sql`${totalValueExpr} >= ${applied.minValue}`)
    : query
  )

  const productIds = batchRows.map((r) => r.productId)

  const [conversionRows, shortfallRows] = await Promise.all([
    productIds.length > 0
      ? db
          .select({
            productId: productUomConversions.productId,
            uomId: productUomConversions.uomId,
            code: unitsOfMeasure.code,
            ratio: productUomConversions.ratio,
          })
          .from(productUomConversions)
          .innerJoin(unitsOfMeasure, eq(productUomConversions.uomId, unitsOfMeasure.id))
          .where(inArray(productUomConversions.productId, productIds))
      : Promise.resolve([]),
    productIds.length > 0
      ? db
          .select({
            productId: stockShortfalls.productId,
            shortfallQty: sql<string>`COALESCE(SUM(${stockShortfalls.qtyRemaining}), '0')`,
            activeShortfallQty: sql<string>`COALESCE(SUM(CASE WHEN ${stockShortfalls.writtenOffAt} IS NULL THEN ${stockShortfalls.qtyRemaining} ELSE 0 END), '0')`,
            writtenOffQty: sql<string>`COALESCE(SUM(CASE WHEN ${stockShortfalls.writtenOffAt} IS NOT NULL THEN ${stockShortfalls.qtyRemaining} ELSE 0 END), '0')`,
            shortfallValue: sql<string>`COALESCE(SUM(${stockShortfalls.qtyRemaining} * ${stockShortfalls.costPricePerUnit}), '0')`,
          })
          .from(stockShortfalls)
          .where(
            and(
              inArray(stockShortfalls.productId, productIds),
              isNull(stockShortfalls.closedAt),
              gt(stockShortfalls.qtyRemaining, 0),
              applied.branchId != null ? eq(stockShortfalls.branchId, applied.branchId) : undefined
            )
          )
          .groupBy(stockShortfalls.productId)
      : Promise.resolve([]),
  ])

  const unitsByProduct = new Map<number, UomUnit[]>()
  for (const row of batchRows) {
    if (!unitsByProduct.has(row.productId)) {
      unitsByProduct.set(row.productId, [{ uomId: row.baseUomId, code: row.baseUomCode ?? '?', ratio: 1 }])
    }
  }
  for (const c of conversionRows) {
    unitsByProduct.get(c.productId)?.push({ uomId: c.uomId, code: c.code, ratio: c.ratio })
  }

  const shortfallByProduct = new Map(shortfallRows.map((r) => [r.productId, r]))

  let grandTotal = new Big(0)
  let grandShortfallValue = new Big(0)

  const items: StockOverviewItem[] = batchRows.map((row) => {
    const value = new Big(row.totalValue)
    grandTotal = grandTotal.plus(value)
    const shortfall = shortfallByProduct.get(row.productId)
    const shortfallValue = new Big(shortfall?.shortfallValue ?? '0')
    grandShortfallValue = grandShortfallValue.plus(shortfallValue)
    const qtyBase = new Big(row.totalQty).toNumber()
    const units = unitsByProduct.get(row.productId) ?? [{ uomId: row.baseUomId, code: row.baseUomCode ?? '?', ratio: 1 }]
    return {
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      categoryName: row.categoryName,
      brandName: row.brandName,
      totalQty: new Big(row.totalQty).toString(),
      totalValue: value.toString(),
      stockDisplay: formatQtyBreakdown(breakdownQty(qtyBase, units)),
      branchCount: Number(row.branchCount),
      batchCount: Number(row.batchCount),
      shortfallQty: new Big(shortfall?.shortfallQty ?? '0').toString(),
      shortfallValue: shortfallValue.toString(),
      activeShortfallQty: new Big(shortfall?.activeShortfallQty ?? shortfall?.shortfallQty ?? '0').toString(),
      writtenOffQty: new Big(shortfall?.writtenOffQty ?? '0').toString(),
    }
  })

  const sortFns: Record<StockOverviewSort, (a: StockOverviewItem, b: StockOverviewItem) => number> = {
    name: (a, b) => a.productName.localeCompare(b.productName),
    value_desc: (a, b) => new Big(b.totalValue).cmp(new Big(a.totalValue)),
    value_asc: (a, b) => new Big(a.totalValue).cmp(new Big(b.totalValue)),
    qty_desc: (a, b) => new Big(b.totalQty).cmp(new Big(a.totalQty)),
    shortfall_desc: (a, b) => new Big(b.shortfallValue).cmp(new Big(a.shortfallValue)),
  }
  items.sort(sortFns[applied.sort])

  return {
    generatedAt: new Date().toISOString(),
    items,
    totalValue: grandTotal.toString(),
    totalShortfallValue: grandShortfallValue.toString(),
    totalProducts: items.length,
    filters: applied,
  }
}

export interface StockOverviewBatchDetail {
  id: number
  displayCode: string
  poNumber: string | null
  qtyReceived: string
  qtyRemaining: string
  costPrice: string
  receivedAt: string
  expiryDate: string | null
}

export interface StockOverviewBranchDetail {
  branchId: number
  branchName: string
  totalQty: string
  totalValue: string
  batchCount: number
  shortfallQty: string
  shortfallValue: string
  activeShortfallQty: string
  writtenOffQty: string
  batches: StockOverviewBatchDetail[]
}

export interface StockOverviewDetail {
  productId: number
  productName: string
  sku: string | null
  branches: StockOverviewBranchDetail[]
}

/**
 * Drill-down satu produk: breakdown per cabang + daftar batch mentah per cabang.
 * `scopeBranchId` membatasi ke satu cabang saja (dipakai API route untuk user yang
 * branch-scope-nya bukan 'ALL', mis. MANAGER cabang) — `null`/`undefined` = semua cabang.
 */
export async function getStockOverviewDetail(
  productId: number,
  scopeBranchId?: number | null
): Promise<StockOverviewDetail | null> {
  const [product] = await db
    .select({ id: products.id, name: products.name, sku: products.sku })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1)

  if (!product) return null

  const totalValueExpr = sql<string>`COALESCE(SUM(${productStockBatches.qtyRemaining} * ${productStockBatches.costPrice}), '0')`
  const branchScopeFilter = scopeBranchId != null ? eq(productStockBatches.branchId, scopeBranchId) : undefined
  const shortfallScopeFilter = scopeBranchId != null ? eq(stockShortfalls.branchId, scopeBranchId) : undefined

  const [branchAgg, shortfallAgg, batchRows] = await Promise.all([
    db
      .select({
        branchId: productStockBatches.branchId,
        branchName: branches.name,
        totalQty: batchQtyBase,
        totalValue: totalValueExpr,
        batchCount: sql<number>`COUNT(*)`,
      })
      .from(productStockBatches)
      .innerJoin(branches, eq(productStockBatches.branchId, branches.id))
      .where(and(eq(productStockBatches.productId, productId), gt(productStockBatches.qtyRemaining, 0), branchScopeFilter))
      .groupBy(productStockBatches.branchId, branches.name),
    db
      .select({
        branchId: stockShortfalls.branchId,
        branchName: branches.name,
        shortfallQty: sql<string>`COALESCE(SUM(${stockShortfalls.qtyRemaining}), '0')`,
        activeShortfallQty: sql<string>`COALESCE(SUM(CASE WHEN ${stockShortfalls.writtenOffAt} IS NULL THEN ${stockShortfalls.qtyRemaining} ELSE 0 END), '0')`,
        writtenOffQty: sql<string>`COALESCE(SUM(CASE WHEN ${stockShortfalls.writtenOffAt} IS NOT NULL THEN ${stockShortfalls.qtyRemaining} ELSE 0 END), '0')`,
        shortfallValue: sql<string>`COALESCE(SUM(${stockShortfalls.qtyRemaining} * ${stockShortfalls.costPricePerUnit}), '0')`,
      })
      .from(stockShortfalls)
      .innerJoin(branches, eq(stockShortfalls.branchId, branches.id))
      .where(
        and(
          eq(stockShortfalls.productId, productId),
          isNull(stockShortfalls.closedAt),
          gt(stockShortfalls.qtyRemaining, 0),
          shortfallScopeFilter
        )
      )
      .groupBy(stockShortfalls.branchId, branches.name),
    db
      .select({
        id: productStockBatches.id,
        branchId: productStockBatches.branchId,
        batchCode: productStockBatches.batchCode,
        poNumber: purchaseOrders.poNumber,
        qtyReceived: productStockBatches.qtyReceived,
        qtyRemaining: productStockBatches.qtyRemaining,
        costPrice: productStockBatches.costPrice,
        receivedAt: productStockBatches.receivedAt,
        expiryDate: productStockBatches.expiryDate,
      })
      .from(productStockBatches)
      .leftJoin(purchaseOrders, eq(productStockBatches.purchaseOrderId, purchaseOrders.id))
      .where(and(eq(productStockBatches.productId, productId), gt(productStockBatches.qtyRemaining, 0), branchScopeFilter))
      .orderBy(asc(productStockBatches.receivedAt)),
  ])

  const shortfallByBranch = new Map(shortfallAgg.map((r) => [r.branchId, r]))
  const batchesByBranch = new Map<number, StockOverviewBatchDetail[]>()
  for (const row of batchRows) {
    const list = batchesByBranch.get(row.branchId) ?? []
    list.push({
      id: row.id,
      displayCode: row.batchCode ?? `Batch #${row.id}`,
      poNumber: row.poNumber,
      qtyReceived: new Big(row.qtyReceived).toString(),
      qtyRemaining: new Big(row.qtyRemaining).toString(),
      costPrice: new Big(row.costPrice).toString(),
      receivedAt: row.receivedAt.toISOString(),
      expiryDate: row.expiryDate ? row.expiryDate.toISOString() : null,
    })
    batchesByBranch.set(row.branchId, list)
  }

  // Union branchAgg (batch aktif) dengan shortfallAgg (utang stok terbuka) — sebuah cabang bisa
  // kehabisan SEMUA batch (qty_remaining = 0 di semua batch) tapi masih punya utang stok
  // terbuka. Kalau cuma pakai branchAgg (inner join ke batch), cabang begini hilang total dari
  // drill-down padahal shortfall-nya sudah ikut dijumlah di getStockOverviewReport — angkanya
  // jadi tidak nyambung antara ringkasan produk dan breakdown cabangnya.
  const branchAggById = new Map(branchAgg.map((r) => [r.branchId, r]))
  const branchIds = new Set<number>([...branchAgg.map((r) => r.branchId), ...shortfallAgg.map((r) => r.branchId)])

  const branchDetails: StockOverviewBranchDetail[] = Array.from(branchIds).map((branchId) => {
    const batchRow = branchAggById.get(branchId)
    const shortfall = shortfallByBranch.get(branchId)
    return {
      branchId,
      branchName: batchRow?.branchName ?? shortfall?.branchName ?? '?',
      totalQty: new Big(batchRow?.totalQty ?? '0').toString(),
      totalValue: new Big(batchRow?.totalValue ?? '0').toString(),
      batchCount: Number(batchRow?.batchCount ?? 0),
      shortfallQty: new Big(shortfall?.shortfallQty ?? '0').toString(),
      shortfallValue: new Big(shortfall?.shortfallValue ?? '0').toString(),
      activeShortfallQty: new Big(shortfall?.activeShortfallQty ?? shortfall?.shortfallQty ?? '0').toString(),
      writtenOffQty: new Big(shortfall?.writtenOffQty ?? '0').toString(),
      batches: batchesByBranch.get(branchId) ?? [],
    }
  }).sort((a, b) => a.branchName.localeCompare(b.branchName))

  return {
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    branches: branchDetails,
  }
}

/**
 * Rasio satuan item terhadap satuan dasar produk.
 *
 * Satuan dasar dipaksa ke 1 alih-alih memercayai baris konversinya: menurut aturan repo
 * `base_uom_id` selalu satuan terkecil, jadi baris konversi untuk satuan dasar dengan ratio
 * selain 1 adalah data rusak — dan mengalikannya di sini persis pola yang dulu meledakkan
 * HPP LOQY KLG TUNA jadi 24× lipat.
 */
const uomRatioToBase = sql<number>`CASE
  WHEN ${transactionItems.uomId} = ${products.baseUomId} THEN 1
  ELSE COALESCE(${productUomConversions.ratio}, 1)
END`

/**
 * HPP memakai snapshot FIFO saat jual (transactionItems.cogs) — sumber yang sama dengan Laba Rugi,
 * sehingga kedua laporan sepakat dan koreksi HPP (true-up shortfall, perbaikan audit) ikut terbaca.
 * Modal master per satuan dasar saat ini (product_uom_costs base → default_cost_price) × qty base
 * hanya cadangan bila snapshot kosong. Dulu urutannya terbalik demi menambal snapshot korup
 * pra-Juli 2026; itu sudah dibersihkan, sementara modal master yang basi membuat HPP terlalu rendah.
 */
const cogsExpr = sql<string | null>`COALESCE(SUM(
  COALESCE(
    ${transactionItems.cogs},
    ${transactionItems.qty} * ${uomRatioToBase} * COALESCE(${productUomCosts.costPrice}, ${products.defaultCostPrice}, 0)
  )
), '0')`

// total_price sudah bersih dari diskon baris (= qty × harga − diskon baris), jadi diskon baris TIDAK
// dikurangi lagi. Rumus lama mengurangi dua kali — tak terlihat selama diskon baris selalu 0, tetapi
// gratis ongkir (mesin ongkir) memakai diskon baris penuh.
const revenueExpr = sql<string | null>`COALESCE(SUM(${transactionItems.totalPrice}), '0')`

const qtyBaseExpr = sql<number>`COALESCE(SUM(${transactionItems.qty} * ${uomRatioToBase}), 0)::integer`

/**
 * Retur penjualan dalam periode — dihitung pada TANGGAL RETUR (praktik akuntansi standar: laporan
 * periode yang sudah lewat tidak berubah), retur yang dibatalkan tidak ikut, dan hanya untuk
 * transaksi yang masih COMPLETED (transaksi yang di-void sudah keluar seluruhnya dari laporan).
 */
function returnPeriodFilter(startDate: string, endDate: string) {
  return and(
    isNull(returns.cancelledAt),
    eq(transactions.status, 'COMPLETED'),
    sql`(${returns.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date >= ${startDate}::date`,
    sql`(${returns.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date <= ${endDate}::date`
  )
}

/** Nilai retur = refund yang dikembalikan/dipotongkan ke pelanggan. */
const returnRevenueExpr = sql<string | null>`COALESCE(SUM(${returnItems.refundAmount}), '0')`

/**
 * HPP porsi yang diretur. `return_items.cogs` lama menyimpan HPP SELURUH baris transaksi, jadi
 * porsinya dihitung ulang dari snapshot transaksi: HPP baris × qty retur ÷ qty baris — sama
 * dengan modal batch yang dikembalikan ke stok saat retur.
 */
const returnCogsExpr = sql<string | null>`COALESCE(ROUND(SUM(
  COALESCE(
    ${transactionItems.cogs}::numeric * ${returnItems.qty} / NULLIF(${transactionItems.qty}, 0),
    ${returnItems.qty} * ${uomRatioToBase} * COALESCE(${productUomCosts.costPrice}, ${products.defaultCostPrice}, 0)
  )
)), '0')`

const returnQtyBaseExpr = sql<number>`COALESCE(SUM(${returnItems.qty} * ${uomRatioToBase}), 0)::integer`

/** Join yang dibutuhkan ekspresi retur di atas (modal cadangan per satuan dasar & rasio satuan). */
function withReturnJoins<T extends PgSelect>(qb: T) {
  return qb
    .innerJoin(returns, eq(returnItems.returnId, returns.id))
    .innerJoin(transactions, eq(returns.transactionId, transactions.id))
    .innerJoin(transactionItems, eq(returnItems.transactionItemId, transactionItems.id))
    .leftJoin(products, eq(transactionItems.productId, products.id))
    .leftJoin(
      productUomCosts,
      and(
        eq(productUomCosts.productId, transactionItems.productId),
        eq(productUomCosts.branchId, transactions.branchId),
        eq(productUomCosts.uomId, products.baseUomId)
      )
    )
    .leftJoin(
      productUomConversions,
      and(
        eq(productUomConversions.productId, transactionItems.productId),
        eq(productUomConversions.uomId, transactionItems.uomId)
      )
    )
}

export type {
  SalesByProductItem,
  SalesByProductUomRow,
  SalesByProductData,
} from './sales-by-product-uom'

export interface SalesByProductFilter {
  productIds?: number[] | null
  categoryId?: number | null
  brandId?: number | null
  priceTier?: SalesPriceTier | null
}

/** Filter tingkat item: produk, kategori/brand master produk, dan tier harga yang dipakai nota. */
function salesItemFilter(params: SalesByProductFilter) {
  return and(
    params.productIds && params.productIds.length > 0
      ? inArray(transactionItems.productId, params.productIds)
      : undefined,
    params.categoryId != null ? eq(products.categoryId, params.categoryId) : undefined,
    params.brandId != null ? eq(products.brandId, params.brandId) : undefined,
    params.priceTier != null ? eq(transactionItems.priceTier, params.priceTier) : undefined
  )
}

export async function getSalesByProductReport(params: SalesByProductFilter & {
  startDate: string
  endDate: string
  branchId?: number | null
  customerId?: number | null
}): Promise<SalesByProductData> {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/
  if (!dateRegex.test(params.startDate) || !dateRegex.test(params.endDate)) {
    throw new Error('Format tanggal harus YYYY-MM-DD')
  }

  if (params.startDate > params.endDate) {
    throw new Error('Tanggal mulai tidak boleh lebih besar dari tanggal selesai')
  }

  const dateFilter = and(
    eq(transactions.status, 'COMPLETED'),
    params.branchId != null ? eq(transactions.branchId, params.branchId) : undefined,
    params.customerId != null ? eq(transactions.customerId, params.customerId) : undefined,
    sql`(${transactions.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date >= ${params.startDate}::date`,
    sql`(${transactions.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date <= ${params.endDate}::date`
  )

  const productFilter = salesItemFilter(params)

  // Dua agregasi terpisah, bukan satu: jumlah transaksi induk harus COUNT(DISTINCT) per produk.
  // Menjumlahkan hitungan per satuan akan mendobel transaksi yang membeli PCS dan DUS sekaligus.
  const [productRows, uomRows, saleTierRows] = await Promise.all([
    db
      .select({
        productId: transactionItems.productId,
        productName: sql<string>`COALESCE(${products.name}, MAX(${transactionItems.productName}), 'Produk Dihapus')`,
        sku: sql<string | null>`COALESCE(${products.sku}, MAX(${transactionItems.productSku}))`,
        baseUomCode: unitsOfMeasure.code,
        qtyBase: qtyBaseExpr,
        transactionCount: sql<number>`COUNT(DISTINCT ${transactions.id})::integer`,
        revenue: revenueExpr,
        cogs: cogsExpr,
        masterBasePriceMin: sql<string | number | null>`MIN(${productPrices.price})`,
        masterBasePriceMax: sql<string | number | null>`MAX(${productPrices.price})`,
      })
      .from(transactionItems)
      .innerJoin(transactions, and(eq(transactionItems.transactionId, transactions.id), dateFilter))
      .leftJoin(products, eq(transactionItems.productId, products.id))
      .leftJoin(unitsOfMeasure, eq(products.baseUomId, unitsOfMeasure.id))
      .leftJoin(
        productUomCosts,
        and(
          eq(productUomCosts.productId, transactionItems.productId),
          eq(productUomCosts.branchId, transactions.branchId),
          eq(productUomCosts.uomId, products.baseUomId)
        )
      )
      .leftJoin(
        productUomConversions,
        and(
          eq(productUomConversions.productId, transactionItems.productId),
          eq(productUomConversions.uomId, transactionItems.uomId)
        )
      )
      // Harga master per satuan dasar, hanya di cabang yang benar-benar menjual dan di tier
      // yang dipakai nota itu (RETAIL/RESELLER/GROSIR). Kuncinya unik (produk, cabang, satuan, tier) sehingga join ini tidak melipatgandakan baris.
      .leftJoin(
        productPrices,
        and(
          eq(productPrices.productId, transactionItems.productId),
          eq(productPrices.branchId, transactions.branchId),
          eq(productPrices.uomId, products.baseUomId),
          eq(productPrices.tierType, transactionItems.priceTier)
        )
      )
      .where(productFilter)
      .groupBy(transactionItems.productId, products.name, products.sku, unitsOfMeasure.code)
      .orderBy(desc(sql`SUM(${transactionItems.totalPrice})`)),

    db
      .select({
        productId: transactionItems.productId,
        uomId: transactionItems.uomId,
        uomCode: unitsOfMeasure.code,
        uomName: unitsOfMeasure.name,
        ratioToBase: uomRatioToBase,
        qty: sql<number>`COALESCE(SUM(${transactionItems.qty}), 0)::integer`,
        qtyBase: qtyBaseExpr,
        transactionCount: sql<number>`COUNT(DISTINCT ${transactions.id})::integer`,
        revenue: revenueExpr,
        cogs: cogsExpr,
        masterPriceMin: sql<string | number | null>`MIN(${productPrices.price})`,
        masterPriceMax: sql<string | number | null>`MAX(${productPrices.price})`,
      })
      .from(transactionItems)
      .innerJoin(transactions, and(eq(transactionItems.transactionId, transactions.id), dateFilter))
      .leftJoin(products, eq(transactionItems.productId, products.id))
      .leftJoin(unitsOfMeasure, eq(transactionItems.uomId, unitsOfMeasure.id))
      .leftJoin(
        productUomCosts,
        and(
          eq(productUomCosts.productId, transactionItems.productId),
          eq(productUomCosts.branchId, transactions.branchId),
          eq(productUomCosts.uomId, products.baseUomId)
        )
      )
      .leftJoin(
        productUomConversions,
        and(
          eq(productUomConversions.productId, transactionItems.productId),
          eq(productUomConversions.uomId, transactionItems.uomId)
        )
      )
      .leftJoin(
        productPrices,
        and(
          eq(productPrices.productId, transactionItems.productId),
          eq(productPrices.branchId, transactions.branchId),
          eq(productPrices.uomId, transactionItems.uomId),
          eq(productPrices.tierType, transactionItems.priceTier)
        )
      )
      .where(productFilter)
      .groupBy(
        transactionItems.productId,
        transactionItems.uomId,
        unitsOfMeasure.code,
        unitsOfMeasure.name,
        products.baseUomId,
        productUomConversions.ratio
      ),

    // Agregasi per produk × kelas harga (RETAIL/RESELLER/GROSIR/MEMBER) — dikelompokkan dari kolom
    // price_tier yang tercatat per baris nota. Join sama dengan agregasi produk agar HPP & qty setara.
    db
      .select({
        productId: transactionItems.productId,
        priceTier: transactionItems.priceTier,
        qtyBase: qtyBaseExpr,
        transactionCount: sql<number>`COUNT(DISTINCT ${transactions.id})::integer`,
        revenue: revenueExpr,
        cogs: cogsExpr,
      })
      .from(transactionItems)
      .innerJoin(transactions, and(eq(transactionItems.transactionId, transactions.id), dateFilter))
      .leftJoin(products, eq(transactionItems.productId, products.id))
      .leftJoin(
        productUomCosts,
        and(
          eq(productUomCosts.productId, transactionItems.productId),
          eq(productUomCosts.branchId, transactions.branchId),
          eq(productUomCosts.uomId, products.baseUomId)
        )
      )
      .leftJoin(
        productUomConversions,
        and(
          eq(productUomConversions.productId, transactionItems.productId),
          eq(productUomConversions.uomId, transactionItems.uomId)
        )
      )
      .where(productFilter)
      .groupBy(transactionItems.productId, transactionItems.priceTier),
  ])

  // Retur dengan filter yang sama (cabang, pelanggan, produk/kategori/brand/tier) — tanggal retur.
  const returnFilter = and(
    returnPeriodFilter(params.startDate, params.endDate),
    params.branchId != null ? eq(transactions.branchId, params.branchId) : undefined,
    params.customerId != null ? eq(transactions.customerId, params.customerId) : undefined,
    productFilter
  )
  const [returnProductRows, returnUomRows, returnTierRows] = await Promise.all([
    withReturnJoins(
      db
        .select({
          productId: transactionItems.productId,
          productName: sql<string>`COALESCE(${products.name}, MAX(${transactionItems.productName}), 'Produk Dihapus')`,
          sku: sql<string | null>`COALESCE(${products.sku}, MAX(${transactionItems.productSku}))`,
          baseUomCode: sql<string | null>`(SELECT ${unitsOfMeasure.code} FROM ${unitsOfMeasure} WHERE ${unitsOfMeasure.id} = ${products.baseUomId})`,
          qtyBase: returnQtyBaseExpr,
          revenue: returnRevenueExpr,
          cogs: returnCogsExpr,
        })
        .from(returnItems)
        .$dynamic()
    )
      .where(returnFilter)
      .groupBy(transactionItems.productId, products.name, products.sku, products.baseUomId),
    withReturnJoins(
      db
        .select({
          productId: transactionItems.productId,
          uomId: transactionItems.uomId,
          uomCode: sql<string | null>`(SELECT ${unitsOfMeasure.code} FROM ${unitsOfMeasure} WHERE ${unitsOfMeasure.id} = ${transactionItems.uomId})`,
          uomName: sql<string | null>`(SELECT ${unitsOfMeasure.name} FROM ${unitsOfMeasure} WHERE ${unitsOfMeasure.id} = ${transactionItems.uomId})`,
          ratioToBase: uomRatioToBase,
          qty: sql<number>`COALESCE(SUM(${returnItems.qty}), 0)::integer`,
          qtyBase: returnQtyBaseExpr,
          revenue: returnRevenueExpr,
          cogs: returnCogsExpr,
        })
        .from(returnItems)
        .$dynamic()
    )
      .where(returnFilter)
      .groupBy(transactionItems.productId, transactionItems.uomId, products.baseUomId, productUomConversions.ratio),
    withReturnJoins(
      db
        .select({
          productId: transactionItems.productId,
          priceTier: transactionItems.priceTier,
          qtyBase: returnQtyBaseExpr,
          revenue: returnRevenueExpr,
          cogs: returnCogsExpr,
        })
        .from(returnItems)
        .$dynamic()
    )
      .where(returnFilter)
      .groupBy(transactionItems.productId, transactionItems.priceTier),
  ])

  const afterReturns = applyReturnsToSalesRows(productRows, uomRows, returnProductRows, returnUomRows)
  const tiersByProduct = buildProductTierRows(saleTierRows, returnTierRows)
  // Revisi Harga Beli kiriman internal (RI8): koreksi omzet cabang pengirim, sama dengan Laba Rugi.
  const adjusted = applyPriceRevisionsToSalesRows(
    afterReturns.productRows,
    afterReturns.uomRows,
    await getInternalReturnProductAdjustments(params)
  )
  const items = buildSalesByProductItems(adjusted.productRows, adjusted.uomRows, tiersByProduct)

  // Satuan master produk (satuan dasar + konversi) agar qty dasar bisa ditampilkan sebagai
  // satuan besar→kecil (mis. 723 PCS → "28 SAK 23 PCS"). Produk dihapus (id null) dilewati.
  const resultProductIds = items
    .map((it) => it.productId)
    .filter((id): id is number => id != null)
  const [conversionRows, baseUnitRows] = resultProductIds.length > 0
    ? await Promise.all([
        db
          .select({
            productId: productUomConversions.productId,
            uomId: productUomConversions.uomId,
            code: unitsOfMeasure.code,
            ratio: productUomConversions.ratio,
          })
          .from(productUomConversions)
          .innerJoin(unitsOfMeasure, eq(productUomConversions.uomId, unitsOfMeasure.id))
          .where(inArray(productUomConversions.productId, resultProductIds)),
        db
          .select({ productId: products.id, uomId: products.baseUomId, code: unitsOfMeasure.code })
          .from(products)
          .innerJoin(unitsOfMeasure, eq(products.baseUomId, unitsOfMeasure.id))
          .where(inArray(products.id, resultProductIds)),
      ])
    : [[], []]
  const unitsByProduct = new Map<number, { uomId: number; code: string; ratio: number }[]>()
  for (const b of baseUnitRows) unitsByProduct.set(b.productId, [{ uomId: b.uomId, code: b.code ?? '?', ratio: 1 }])
  for (const c of conversionRows) unitsByProduct.get(c.productId)?.push({ uomId: c.uomId, code: c.code ?? '?', ratio: c.ratio })
  const itemsWithUnits = items.map((it) => ({
    ...it,
    uomUnits: it.productId != null ? unitsByProduct.get(it.productId) ?? [] : [],
  }))

  return {
    startDate: params.startDate,
    endDate: params.endDate,
    productIds: params.productIds ?? [],
    categoryId: params.categoryId ?? null,
    brandId: params.brandId ?? null,
    priceTier: params.priceTier ?? null,
    branchId: params.branchId ?? null,
    customerId: params.customerId ?? null,
    items: itemsWithUnits,
    ...sumSalesTotals(itemsWithUnits),
  }
}

export interface ProductStockValueBranch {
  branchId: number
  branchName: string
  totalQty: string
  totalValue: string
}

export interface ProductStockValueData {
  productId: number
  totalQty: string
  totalValue: string
  branches: ProductStockValueBranch[]
}

export async function getProductStockValue(params: {
  productId: number
  branchId?: number | null
}): Promise<ProductStockValueData> {
  const rows = await db
    .select({
      branchId: branches.id,
      branchName: branches.name,
      totalQty: batchQtyBase,
      totalValue: sql<string>`COALESCE(SUM(${productStockBatches.qtyRemaining} * ${productStockBatches.costPrice}), '0')`,
    })
    .from(productStockBatches)
    .innerJoin(branches, eq(productStockBatches.branchId, branches.id))
    .where(
      and(
        eq(productStockBatches.productId, params.productId),
        gt(productStockBatches.qtyRemaining, 0),
        params.branchId != null ? eq(productStockBatches.branchId, params.branchId) : undefined
      )
    )
    .groupBy(branches.id, branches.name)
    .orderBy(branches.name)

  let totalQty = new Big(0)
  let totalValue = new Big(0)

  const branchItems: ProductStockValueBranch[] = rows.map((row) => {
    totalQty = totalQty.plus(new Big(row.totalQty))
    totalValue = totalValue.plus(new Big(row.totalValue))
    return {
      branchId: row.branchId,
      branchName: row.branchName,
      totalQty: new Big(row.totalQty).toString(),
      totalValue: new Big(row.totalValue).toString(),
    }
  })

  return {
    productId: params.productId,
    totalQty: totalQty.toString(),
    totalValue: totalValue.toString(),
    branches: branchItems,
  }
}

export interface ProductTransactionUomQty {
  uomCode: string
  qty: number
}

export interface ProductTransactionRow {
  transactionId: number
  trxNumber: string
  createdAt: string
  branchName: string
  /** Qty apa adanya per satuan yang dipakai di nota — tidak dijumlahkan lintas satuan. */
  uoms: ProductTransactionUomQty[]
  /** Qty seluruh baris nota ini dalam satuan dasar produk. */
  qtyBase: number
  revenue: string
}

export async function getTransactionsWithProduct(params: {
  startDate: string
  endDate: string
  productId: number
  branchId?: number | null
  customerId?: number | null
  priceTier?: SalesPriceTier | null
  limit?: number
}): Promise<ProductTransactionRow[]> {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/
  if (!dateRegex.test(params.startDate) || !dateRegex.test(params.endDate)) {
    throw new Error('Format tanggal harus YYYY-MM-DD')
  }

  const filter = and(
    eq(transactions.status, 'COMPLETED'),
    eq(transactionItems.productId, params.productId),
    params.priceTier != null ? eq(transactionItems.priceTier, params.priceTier) : undefined,
    params.branchId != null ? eq(transactions.branchId, params.branchId) : undefined,
    params.customerId != null ? eq(transactions.customerId, params.customerId) : undefined,
    sql`(${transactions.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date >= ${params.startDate}::date`,
    sql`(${transactions.createdAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date <= ${params.endDate}::date`
  )

  const rows = await db
    .select({
      transactionId: transactions.id,
      trxNumber: transactions.trxNumber,
      createdAt: transactions.createdAt,
      branchName: branches.name,
      revenue: sql<string | null>`COALESCE(SUM(${transactionItems.totalPrice}), '0')`,
    })
    .from(transactionItems)
    .innerJoin(transactions, eq(transactionItems.transactionId, transactions.id))
    .innerJoin(branches, eq(transactions.branchId, branches.id))
    .where(filter)
    .groupBy(transactions.id, transactions.trxNumber, transactions.createdAt, branches.name)
    .orderBy(desc(transactions.createdAt))
    .limit(params.limit ?? 200)

  if (rows.length === 0) return []

  // Rincian satuan diambil terpisah supaya batas jumlah transaksi di atas tetap utuh —
  // satu nota bisa memuat produk yang sama dalam PCS dan DUS sekaligus.
  const uomRows = await db
    .select({
      transactionId: transactionItems.transactionId,
      uomCode: unitsOfMeasure.code,
      ratioToBase: uomRatioToBase,
      qty: sql<number>`COALESCE(SUM(${transactionItems.qty}), 0)::integer`,
    })
    .from(transactionItems)
    .leftJoin(products, eq(transactionItems.productId, products.id))
    .leftJoin(unitsOfMeasure, eq(transactionItems.uomId, unitsOfMeasure.id))
    .leftJoin(
      productUomConversions,
      and(
        eq(productUomConversions.productId, transactionItems.productId),
        eq(productUomConversions.uomId, transactionItems.uomId)
      )
    )
    .where(
      and(
        eq(transactionItems.productId, params.productId),
        params.priceTier != null ? eq(transactionItems.priceTier, params.priceTier) : undefined,
        inArray(
          transactionItems.transactionId,
          rows.map((row) => row.transactionId)
        )
      )
    )
    .groupBy(
      transactionItems.transactionId,
      transactionItems.uomId,
      unitsOfMeasure.code,
      products.baseUomId,
      productUomConversions.ratio
    )

  const uomsByTransaction = new Map<number, { uoms: ProductTransactionUomQty[]; qtyBase: number }>()
  for (const row of uomRows) {
    const entry = uomsByTransaction.get(row.transactionId) ?? { uoms: [], qtyBase: 0 }
    entry.uoms.push({ uomCode: row.uomCode ?? '—', qty: row.qty })
    entry.qtyBase += row.qty * row.ratioToBase
    uomsByTransaction.set(row.transactionId, entry)
  }
  for (const entry of uomsByTransaction.values()) {
    entry.uoms.sort((a, b) => a.uomCode.localeCompare(b.uomCode))
  }

  return rows.map((row) => {
    const detail = uomsByTransaction.get(row.transactionId)
    return {
      transactionId: row.transactionId,
      trxNumber: row.trxNumber,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      branchName: row.branchName,
      uoms: detail?.uoms ?? [],
      qtyBase: detail?.qtyBase ?? 0,
      revenue: new Big(row.revenue ?? '0').toString(),
    }
  })
}
