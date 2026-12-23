import { db, sql } from '@/lib/db'
import {
  counterpartyNameSql,
  requesterNameSql,
  resolveCounterparty,
  resolveLedgerLink,
  stockLedgerUnion,
  wibDateRangeFilters,
  type StockLedgerLinkKind,
  type StockLedgerMovementType,
} from './stock-ledger'

export type StockMutationMovements = Partial<Record<StockLedgerMovementType, number>>

export interface StockMutationBranchSummary {
  branchId: number
  branchName: string
  openingQty: number
  closingQty: number
  currentQty: number
  movements: StockMutationMovements
}

/** Satuan produk (termasuk satuan dasar, rasio 1), terbesar dulu — dipakai menulis "1 sak 5 pcs". */
export interface StockUnit {
  uomId: number
  code: string
  ratio: number
}

export interface StockMutationSummary {
  productId: number
  baseUomCode: string | null
  units: StockUnit[]
  startDate: string
  endDate: string
  branches: StockMutationBranchSummary[]
  total: Omit<StockMutationBranchSummary, 'branchId' | 'branchName'>
}

export interface MovementAggregateRow {
  branchId: number
  movementType: string
  inPeriod: number
  afterPeriod: number
}

export interface CurrentStockRow {
  branchId: number
  qty: number
}

function sumMovements(movements: StockMutationMovements): number {
  return Object.values(movements).reduce((acc, qty) => acc + (qty ?? 0), 0)
}

/**
 * Tidak ada snapshot stok historis, jadi stok akhir periode dihitung mundur dari stok
 * sistem saat ini dikurangi mutasi sesudah periode, lalu stok awal = stok akhir −
 * mutasi dalam periode. Mutasi yang tidak tercatat di buku besar ikut "terserap" ke
 * stok awal — itulah sebabnya UI menandainya sebagai hasil hitung mundur.
 */
export function summarizeStockMutations(
  movementRows: MovementAggregateRow[],
  currentStocks: CurrentStockRow[],
  branchNames: Map<number, string>,
): Pick<StockMutationSummary, 'branches' | 'total'> {
  const byBranch = new Map<number, { movements: StockMutationMovements; after: number; current: number }>()
  const ensure = (branchId: number) => {
    let entry = byBranch.get(branchId)
    if (!entry) {
      entry = { movements: {}, after: 0, current: 0 }
      byBranch.set(branchId, entry)
    }
    return entry
  }

  for (const row of currentStocks) ensure(row.branchId).current += row.qty
  for (const row of movementRows) {
    const entry = ensure(row.branchId)
    entry.after += row.afterPeriod
    if (row.inPeriod !== 0) {
      const type = row.movementType as StockLedgerMovementType
      entry.movements[type] = (entry.movements[type] ?? 0) + row.inPeriod
    }
  }

  const branches: StockMutationBranchSummary[] = [...byBranch.entries()]
    .map(([branchId, entry]) => {
      const closingQty = entry.current - entry.after
      return {
        branchId,
        branchName: branchNames.get(branchId) ?? `Cabang #${branchId}`,
        openingQty: closingQty - sumMovements(entry.movements),
        closingQty,
        currentQty: entry.current,
        movements: entry.movements,
      }
    })
    .filter((b) => b.openingQty !== 0 || b.closingQty !== 0 || b.currentQty !== 0 || Object.keys(b.movements).length > 0)
    .sort((a, b) => a.branchName.localeCompare(b.branchName, 'id'))

  const totalMovements: StockMutationMovements = {}
  for (const b of branches) {
    for (const [type, qty] of Object.entries(b.movements) as [StockLedgerMovementType, number][]) {
      totalMovements[type] = (totalMovements[type] ?? 0) + qty
    }
  }

  return {
    branches,
    total: {
      openingQty: branches.reduce((acc, b) => acc + b.openingQty, 0),
      closingQty: branches.reduce((acc, b) => acc + b.closingQty, 0),
      currentQty: branches.reduce((acc, b) => acc + b.currentQty, 0),
      movements: totalMovements,
    },
  }
}

export async function getStockMutationSummary(params: {
  productId: number
  startDate: string
  endDate: string
  branchId?: number | null
}): Promise<StockMutationSummary | null> {
  const { productId, startDate, endDate, branchId } = params

  const [product] = (await db.execute(sql`
    SELECT p.id, p.base_uom_id, u.code AS base_uom_code
    FROM petshop.products p
    LEFT JOIN petshop.units_of_measure u ON u.id = p.base_uom_id
    WHERE p.id = ${productId}
  `)) as Record<string, unknown>[]
  if (!product) return null

  const ledgerBranchFilter = branchId != null ? sql`AND sm.branch_id = ${branchId}` : sql``
  const stockBranchFilter = branchId != null ? sql`AND ps.branch_id = ${branchId}` : sql``

  // qty_change dalam satuan baris (uom_id) → dikali rasio ke satuan dasar.
  // product_stocks sudah satuan dasar, jadi tidak dikonversi.
  const [movementRows, stockRows, branchRows, unitRows] = await Promise.all([
    db.execute(sql`
      WITH sm AS (${stockLedgerUnion}),
      mv AS (
        SELECT
          sm.branch_id,
          sm.movement_type,
          (sm.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date AS d,
          sm.qty_change * CASE WHEN sm.uom_id = p.base_uom_id THEN 1 ELSE COALESCE(c.ratio, 1) END AS qty_base
        FROM sm
        JOIN petshop.products p ON p.id = sm.product_id
        LEFT JOIN petshop.product_uom_conversions c
          ON c.product_id = sm.product_id AND c.uom_id = sm.uom_id
        WHERE sm.product_id = ${productId} ${ledgerBranchFilter}
      )
      SELECT
        branch_id,
        movement_type,
        COALESCE(SUM(qty_base) FILTER (WHERE d BETWEEN ${startDate}::date AND ${endDate}::date), 0)::float8 AS in_period,
        COALESCE(SUM(qty_base) FILTER (WHERE d > ${endDate}::date), 0)::float8 AS after_period
      FROM mv
      GROUP BY branch_id, movement_type
    `) as Promise<Record<string, unknown>[]>,
    db.execute(sql`
      SELECT ps.branch_id, SUM(ps.qty)::float8 AS qty
      FROM petshop.product_stocks ps
      WHERE ps.product_id = ${productId} ${stockBranchFilter}
      GROUP BY ps.branch_id
    `) as Promise<Record<string, unknown>[]>,
    db.execute(sql`SELECT id, name FROM petshop.branches`) as Promise<Record<string, unknown>[]>,
    db.execute(sql`
      SELECT c.uom_id, u.code, c.ratio
      FROM petshop.product_uom_conversions c
      JOIN petshop.units_of_measure u ON u.id = c.uom_id
      WHERE c.product_id = ${productId} AND c.ratio > 1 AND c.uom_id <> ${product.base_uom_id}
      ORDER BY c.ratio DESC
    `) as Promise<Record<string, unknown>[]>,
  ])

  const summary = summarizeStockMutations(
    movementRows.map((r) => ({
      branchId: Number(r.branch_id),
      movementType: String(r.movement_type),
      inPeriod: Number(r.in_period),
      afterPeriod: Number(r.after_period),
    })),
    stockRows.map((r) => ({ branchId: Number(r.branch_id), qty: Number(r.qty) })),
    new Map(branchRows.map((r) => [Number(r.id), String(r.name)])),
  )

  return {
    productId,
    baseUomCode: product.base_uom_code != null ? String(product.base_uom_code) : null,
    units: [
      ...unitRows.map((u) => ({ uomId: Number(u.uom_id), code: String(u.code), ratio: Number(u.ratio) })),
      { uomId: Number(product.base_uom_id), code: String(product.base_uom_code ?? 'unit'), ratio: 1 },
    ],
    startDate,
    endDate,
    ...summary,
  }
}

export const TIMELINE_PAGE_SIZE = 100

export type StockMutationLinkKind = StockLedgerLinkKind

export interface StockMutationTimelineEntry {
  seq: number
  id: string
  createdAt: string
  movementType: StockLedgerMovementType
  referenceNumber: string
  link: { kind: StockMutationLinkKind; id: string; number: string } | null
  counterparty: string | null
  /** Pengaju Retur Internal / Retur Supplier; null untuk jenis lain. */
  requesterName: string | null
  actorName: string
  notes: string | null
  qtyBase: number
  qtyOriginal: number
  uomCode: string
  isBaseUom: boolean
  balance: number
  /** Nota penjualan yang kemudian dibatalkan. */
  voided: boolean
  /** Angka hitungan yang dipakai opname, dalam satuan dasar; null untuk jenis lain. */
  opname: { systemQty: number; physicalQty: number; countedBy: string | null } | null
}

export interface StockMutationDailyEntry {
  date: string
  qtyIn: number
  qtyOut: number
  movementCount: number
  balance: number
}

interface TimelineHeader {
  productId: number
  productName: string
  baseUomCode: string | null
  branchId: number
  branchName: string
  startDate: string
  endDate: string
  units: StockUnit[]
  openingQty: number
  closingQty: number
  movements: StockMutationMovements
}

export type StockMutationTimeline =
  | (TimelineHeader & { mode: 'transaction'; total: number; entries: StockMutationTimelineEntry[]; nextCursor: number | null })
  | (TimelineHeader & { mode: 'daily'; entries: StockMutationDailyEntry[] })

// Resolver tautan & pihak lawan dipakai bersama halaman Mutasi Stok — sumbernya di stock-ledger.
export { resolveCounterparty, resolveLedgerLink as resolveTimelineLink } from './stock-ledger'

export async function getStockMutationTimeline(params: {
  productId: number
  branchId: number
  startDate: string
  endDate: string
  mode: 'transaction' | 'daily'
  types?: StockLedgerMovementType[]
  /** Hanya barang masuk / keluar; kosong = semua. */
  direction?: 'in' | 'out'
  cursor?: number | null
}): Promise<StockMutationTimeline | null> {
  const { productId, branchId, startDate, endDate, mode, types, direction, cursor } = params

  const summary = await getStockMutationSummary({ productId, startDate, endDate, branchId })
  if (!summary) return null

  const [info] = (await db.execute(sql`
    SELECT p.name AS product_name, b.name AS branch_name
    FROM petshop.products p, petshop.branches b
    WHERE p.id = ${productId} AND b.id = ${branchId}
  `)) as Record<string, unknown>[]
  if (!info) return null

  const branch = summary.branches.find((b) => b.branchId === branchId)
  const header: TimelineHeader = {
    productId,
    productName: String(info.product_name),
    baseUomCode: summary.baseUomCode,
    branchId,
    branchName: String(info.branch_name),
    startDate,
    endDate,
    units: summary.units,
    openingQty: branch?.openingQty ?? 0,
    closingQty: branch?.closingQty ?? 0,
    movements: branch?.movements ?? {},
  }

  // Saldo dihitung atas SEMUA mutasi periode (sebelum filter jenis & halaman), jadi saldo
  // tiap baris tetap benar walau yang ditampilkan cuma sebagian.
  const period = sql`
    WITH sm AS (${stockLedgerUnion}),
    mv AS (
      SELECT
        sm.*,
        (sm.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta') AS wib,
        sm.uom_id = p.base_uom_id AS is_base_uom,
        sm.qty_change * CASE WHEN sm.uom_id = p.base_uom_id THEN 1 ELSE COALESCE(c.ratio, 1) END AS qty_base
      FROM sm
      JOIN petshop.products p ON p.id = sm.product_id
      LEFT JOIN petshop.product_uom_conversions c
        ON c.product_id = sm.product_id AND c.uom_id = sm.uom_id
      WHERE sm.product_id = ${productId} AND sm.branch_id = ${branchId}
        AND ${sql.join(wibDateRangeFilters(startDate, endDate), sql` AND `)}
    )
  `
  const typeFilter = types && types.length > 0
    ? sql`movement_type IN (${sql.join(types.map((t) => sql`${t}`), sql`, `)})`
    : sql`TRUE`

  const directionFilter =
    direction === 'in' ? sql`qty_base > 0` : direction === 'out' ? sql`qty_base < 0` : sql`TRUE`

  if (mode === 'daily') {
    const rows = (await db.execute(sql`
      ${period},
      days AS (
        SELECT
          wib::date AS d,
          SUM(qty_base) AS net_all,
          COALESCE(SUM(qty_base) FILTER (WHERE qty_base > 0 AND ${typeFilter}), 0) AS qty_in,
          COALESCE(SUM(qty_base) FILTER (WHERE qty_base < 0 AND ${typeFilter}), 0) AS qty_out,
          COUNT(*) FILTER (WHERE ${typeFilter}) AS movement_count
        FROM mv
        GROUP BY wib::date
      )
      SELECT
        d::text AS date,
        qty_in::float8, qty_out::float8, movement_count::int,
        (${header.openingQty} + SUM(net_all) OVER (ORDER BY d))::float8 AS balance
      FROM days
      ORDER BY d
    `)) as Record<string, unknown>[]

    return {
      ...header,
      mode: 'daily',
      entries: rows
        .map((r) => ({
          date: String(r.date),
          qtyIn: Number(r.qty_in),
          qtyOut: Number(r.qty_out),
          movementCount: Number(r.movement_count),
          balance: Number(r.balance),
        }))
        .filter((r) => r.movementCount > 0),
    }
  }

  const rows = (await db.execute(sql`
    ${period},
    bal AS (
      SELECT
        mv.*,
        ROW_NUMBER() OVER (ORDER BY created_at, id) AS seq,
        ${header.openingQty} + SUM(qty_base) OVER (ORDER BY created_at, id ROWS UNBOUNDED PRECEDING) AS balance
      FROM mv
    ),
    filtered AS (SELECT * FROM bal WHERE ${typeFilter} AND ${directionFilter})
    SELECT
      f.seq::int, f.id, f.movement_type, f.reference_number, f.reference_id, f.notes,
      to_char(f.wib, 'YYYY-MM-DD"T"HH24:MI:SS"+07:00"') AS created_at,
      f.qty_change::float8 AS qty_original, f.qty_base::float8, f.is_base_uom,
      f.balance::float8,
      u.code AS uom_code,
      COALESCE(usr.name, 'Sistem') AS actor_name,
      ${counterpartyNameSql(sql`f`)} AS counterparty_name,
      ${requesterNameSql(sql`f`)} AS requester_name,
      (f.id LIKE 'SALE\\_%' AND EXISTS (SELECT 1 FROM petshop.transactions vt
        WHERE vt.id::text = f.reference_id AND vt.status = 'VOIDED')) AS voided,
      op.system_qty::float8 AS opname_system, op.physical_qty::float8 AS opname_physical, op.counted_by AS opname_counted_by,
      (SELECT COUNT(*) FROM filtered)::int AS total
    FROM filtered f
    JOIN petshop.units_of_measure u ON u.id = f.uom_id
    LEFT JOIN petshop.users usr ON usr.id = f.actor_id
    LEFT JOIN LATERAL (
      SELECT
        CASE WHEN soi.is_recounted THEN soi.recount_system_qty ELSE soi.system_qty END * f.qty_base / NULLIF(f.qty_change, 0) AS system_qty,
        CASE WHEN soi.is_recounted THEN soi.recount_physical_qty ELSE soi.physical_qty END * f.qty_base / NULLIF(f.qty_change, 0) AS physical_qty,
        CASE WHEN soi.is_recounted THEN soi.recounted_by_name ELSE soi.counted_by_name END AS counted_by
      FROM petshop.stock_opname_items soi
      WHERE f.movement_type = 'OPNAME' AND 'SO_' || soi.id::text = f.id
    ) op ON TRUE
    WHERE ${cursor != null ? sql`f.seq < ${cursor}` : sql`TRUE`}
    ORDER BY f.seq DESC
    LIMIT ${TIMELINE_PAGE_SIZE + 1}
  `)) as Record<string, unknown>[]

  const page = rows.slice(0, TIMELINE_PAGE_SIZE)
  return {
    ...header,
    mode: 'transaction',
    total: rows.length > 0 ? Number(rows[0].total) : 0,
    nextCursor: rows.length > TIMELINE_PAGE_SIZE ? Number(page[page.length - 1].seq) : null,
    entries: page.map((r) => {
      const referenceNumber = String(r.reference_number ?? '-')
      return {
        seq: Number(r.seq),
        id: String(r.id),
        createdAt: String(r.created_at),
        movementType: String(r.movement_type) as StockLedgerMovementType,
        referenceNumber,
        link: resolveLedgerLink(String(r.id), r.reference_id != null ? String(r.reference_id) : null, referenceNumber),
        counterparty: resolveCounterparty(String(r.id), r.counterparty_name != null ? String(r.counterparty_name) : null),
        requesterName: r.requester_name != null ? String(r.requester_name) : null,
        actorName: String(r.actor_name),
        notes: r.notes != null ? String(r.notes) : null,
        qtyBase: Number(r.qty_base),
        qtyOriginal: Number(r.qty_original),
        uomCode: String(r.uom_code),
        isBaseUom: Boolean(r.is_base_uom),
        balance: Number(r.balance),
        voided: Boolean(r.voided),
        opname:
          r.opname_system != null && r.opname_physical != null
            ? {
                systemQty: Number(r.opname_system),
                physicalQty: Number(r.opname_physical),
                countedBy: r.opname_counted_by != null ? String(r.opname_counted_by) : null,
              }
            : null,
      }
    }),
  }
}
