import { db, monthEndPositions, sql, eq, and } from '@/lib/db'
import { dueAutoPositionDate, isLateAutoCapture, wibDate } from '@/lib/month-end-position-time'

/**
 * Posisi Akhir Bulan (spec docs/work/specs/2026-12-08-posisi-akhir-bulan-design.md).
 * Mencatat angka yang tidak bisa dihitung ulang untuk tanggal lampau: stok per cabang × produk (rumus layar
 * Nilai & Stok Produk: Σ sisa batch × modal batch) dan ringkasan piutang/hutang/titipan/aset/barang di jalan.
 * Saldo Tempat Uang, setoran, dan gaji TIDAK dicatat di sini: web Finance menghitungnya untuk tanggal mana pun.
 */

export type PositionKind = 'AUTOMATIC' | 'MANUAL'

export type AmountCount = { amount: number; count: number }

export type PositionSummary = {
  version: 1
  stock: {
    value: number
    lines: number
    /** Bagian nilai dari produk yang sudah nonaktif (layar Nilai & Stok bawaannya menyembunyikan produk nonaktif). */
    inactiveValue: number
    /** Baris yang sebagian jumlahnya bermodal 0 — nilainya belum lengkap. */
    zeroCostLines: number
    branches: { branchId: number; name: string; value: number; lines: number }[]
  }
  /** Kiriman antar cabang IN_TRANSIT: dikirim belum diterima × modal saat kirim. */
  inTransit: AmountCount
  /** Utang stok terbuka (belum lunas, belum dihentikan) × modal saat terjadi. */
  stockShortfalls: AmountCount
  receivables: { external: AmountCount; internal: AmountCount }
  supplierPayables: AmountCount & { suppliers: number }
  /** Saldo lebih di supplier (hasil retur). */
  supplierCredit: AmountCount
  /** Titipan/deposit pelanggan yang belum dipakai. */
  customerDeposits: AmountCount
  /** Aset Dipakai: harga beli (nilai buku dihitung Finance dari tanggal beli). */
  fixedAssets: AmountCount
}

const n = (v: unknown) => Number(v ?? 0)

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function buildSummary(tx: Tx): Promise<PositionSummary> {
  const branchRows = await tx.execute<{ branch_id: number; name: string; value: string; lines: number; inactive_value: string; zero_lines: number }>(sql`
    select s.branch_id, br.name, sum(s.value)::text as value, count(*)::int as lines,
      sum(case when s.active then 0 else s.value end)::text as inactive_value,
      count(*) filter (where s.zero_qty > 0)::int as zero_lines
    from (
      select b.branch_id, b.product_id, p.is_active as active,
        sum(b.qty_remaining::bigint * b.cost_price) as value,
        sum(case when b.cost_price = 0 then b.qty_remaining else 0 end) as zero_qty
      from petshop.product_stock_batches b join petshop.products p on p.id = b.product_id
      where b.qty_remaining > 0
      group by b.branch_id, b.product_id, p.is_active
    ) s join petshop.branches br on br.id = s.branch_id
    group by s.branch_id, br.name order by br.name`)

  const [other] = await tx.execute<Record<string, string>>(sql`
    select
      (select coalesce(sum(greatest(i.qty_shipped - i.qty_received, 0)::bigint * i.cost_price_at_transfer), 0)
         from petshop.inter_branch_transfer_items i join petshop.inter_branch_transfers t on t.id = i.transfer_id
         where t.status = 'IN_TRANSIT')::text as transit_amount,
      (select count(*) from petshop.inter_branch_transfers t where t.status = 'IN_TRANSIT')::text as transit_count,
      (select coalesce(sum(qty_remaining::bigint * cost_price_per_unit), 0) from petshop.stock_shortfalls
         where closed_at is null and written_off_at is null and qty_remaining > 0)::text as shortfall_amount,
      (select count(*) from petshop.stock_shortfalls
         where closed_at is null and written_off_at is null and qty_remaining > 0)::text as shortfall_count,
      (select coalesce(sum(d.remaining_amount), 0) from petshop.customer_debts d join petshop.customers c on c.id = d.customer_id
         where d.remaining_amount > 0 and not c.is_internal_branch)::text as ext_amount,
      (select count(*) from petshop.customer_debts d join petshop.customers c on c.id = d.customer_id
         where d.remaining_amount > 0 and not c.is_internal_branch)::text as ext_count,
      (select coalesce(sum(d.remaining_amount), 0) from petshop.customer_debts d join petshop.customers c on c.id = d.customer_id
         where d.remaining_amount > 0 and c.is_internal_branch)::text as int_amount,
      (select count(*) from petshop.customer_debts d join petshop.customers c on c.id = d.customer_id
         where d.remaining_amount > 0 and c.is_internal_branch)::text as int_count,
      (select coalesce(sum(total_amount - paid_amount), 0) from petshop.supplier_payables
         where status in ('UNPAID', 'PARTIAL'))::text as payable_amount,
      (select count(*) from petshop.supplier_payables where status in ('UNPAID', 'PARTIAL'))::text as payable_count,
      (select count(distinct supplier_id) from petshop.supplier_payables where status in ('UNPAID', 'PARTIAL'))::text as payable_suppliers,
      (select coalesce(sum(balance), 0) from (select sum(amount) as balance from petshop.supplier_credit_entries
         group by supplier_id having sum(amount) <> 0) x)::text as credit_amount,
      (select count(*) from (select 1 from petshop.supplier_credit_entries
         group by supplier_id having sum(amount) <> 0) x)::text as credit_count,
      (select coalesce(sum(balance), 0) from (select sum(amount) as balance from petshop.customer_deposit_entries
         where voided_at is null group by customer_id, branch_id having sum(amount) <> 0) x)::text as deposit_amount,
      (select count(*) from (select 1 from petshop.customer_deposit_entries
         where voided_at is null group by customer_id, branch_id having sum(amount) <> 0) x)::text as deposit_count,
      (select coalesce(sum(purchase_price), 0) from petshop.fixed_assets
         where status = 'IN_USE' and cancelled_at is null)::text as asset_amount,
      (select count(*) from petshop.fixed_assets where status = 'IN_USE' and cancelled_at is null)::text as asset_count`)

  const branches = branchRows.map((r) => ({ branchId: n(r.branch_id), name: r.name, value: n(r.value), lines: n(r.lines) }))
  return {
    version: 1,
    stock: {
      value: branches.reduce((s, b) => s + b.value, 0),
      lines: branches.reduce((s, b) => s + b.lines, 0),
      inactiveValue: branchRows.reduce((s, r) => s + n(r.inactive_value), 0),
      zeroCostLines: branchRows.reduce((s, r) => s + n(r.zero_lines), 0),
      branches,
    },
    inTransit: { amount: n(other.transit_amount), count: n(other.transit_count) },
    stockShortfalls: { amount: n(other.shortfall_amount), count: n(other.shortfall_count) },
    receivables: {
      external: { amount: n(other.ext_amount), count: n(other.ext_count) },
      internal: { amount: n(other.int_amount), count: n(other.int_count) },
    },
    supplierPayables: { amount: n(other.payable_amount), count: n(other.payable_count), suppliers: n(other.payable_suppliers) },
    supplierCredit: { amount: n(other.credit_amount), count: n(other.credit_count) },
    customerDeposits: { amount: n(other.deposit_amount), count: n(other.deposit_count) },
    fixedAssets: { amount: n(other.asset_amount), count: n(other.asset_count) },
  }
}

export type CaptureInput =
  | { kind: 'AUTOMATIC'; positionDate: string; now?: Date }
  | { kind: 'MANUAL'; takenBy: number; reason: string; now?: Date }

/**
 * Catat satu Posisi. Semua angka dibaca dalam satu potret database (REPEATABLE READ), jadi penjualan yang masuk
 * selama pencatatan tidak membuat stok dan ringkasan saling tidak cocok. AUTOMATIC yang sudah ada → null.
 */
export async function captureMonthEndPosition(input: CaptureInput): Promise<{ id: number } | null> {
  const now = input.now ?? new Date()
  const positionDate = input.kind === 'AUTOMATIC' ? input.positionDate : wibDate(now)
  const reason = input.kind === 'MANUAL' ? input.reason.trim() : null
  if (input.kind === 'MANUAL' && !reason) throw new Error('Alasan wajib diisi')

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('month_end_position'))`)
    if (input.kind === 'AUTOMATIC') {
      const [exists] = await tx.select({ id: monthEndPositions.id }).from(monthEndPositions)
        .where(and(eq(monthEndPositions.kind, 'AUTOMATIC'), eq(monthEndPositions.positionDate, positionDate)))
      if (exists) return null
    }
    const summary = await buildSummary(tx)
    const [header] = await tx.insert(monthEndPositions).values({
      positionDate,
      kind: input.kind,
      takenAt: now,
      takenBy: input.kind === 'MANUAL' ? input.takenBy : null,
      isLate: input.kind === 'AUTOMATIC' && isLateAutoCapture(positionDate, now),
      reason,
      summary,
    }).returning({ id: monthEndPositions.id })

    await tx.execute(sql`
      insert into petshop.month_end_position_stocks
        (position_id, branch_id, product_id, branch_name, product_name, sku, base_uom_code, product_active, qty_base, value, qty_zero_cost)
      select ${header.id}, b.branch_id, b.product_id, br.name, p.name, p.sku, u.code, p.is_active,
        sum(b.qty_remaining), sum(b.qty_remaining::bigint * b.cost_price),
        sum(case when b.cost_price = 0 then b.qty_remaining else 0 end)
      from petshop.product_stock_batches b
        join petshop.products p on p.id = b.product_id
        join petshop.branches br on br.id = b.branch_id
        left join petshop.units_of_measure u on u.id = p.base_uom_id
      where b.qty_remaining > 0
      group by b.branch_id, b.product_id, br.name, p.name, p.sku, u.code, p.is_active`)
    return header
  }, { isolationLevel: 'repeatable read' })
}

/** Jalan bila produksi, atau `MONTH_END_POSITION_AUTO=true`; `false` mematikan. Sama dengan pola tutup shift otomatis. */
export function isMonthEndPositionAutoEnabled(): boolean {
  if (process.env.MONTH_END_POSITION_AUTO === 'false') return false
  return process.env.NODE_ENV === 'production' || process.env.MONTH_END_POSITION_AUTO === 'true'
}

let lastDoneDate: string | null = null

/**
 * Dipanggil tiap menit. Bila posisi bulan lalu belum tercatat (tanggal 1 sejak 00.05 WIB, atau server baru
 * menyala sesudahnya) → catat sekarang. Hanya bulan terakhir yang dikejar; bulan yang lebih lama tidak bisa
 * dicatat ulang dengan benar.
 */
export async function runMonthEndPositionCheck(now: Date = new Date()): Promise<number | null> {
  const due = dueAutoPositionDate(now)
  if (!due || due === lastDoneDate) return null
  const created = await captureMonthEndPosition({ kind: 'AUTOMATIC', positionDate: due, now })
  lastDoneDate = due
  if (created) console.info(`[posisi-akhir-bulan] posisi ${due} tercatat (id ${created.id})`)
  return created?.id ?? null
}

const TIMER_KEY = Symbol.for('hammielion.monthEndPositionTimer')

export function startMonthEndPositionTimer(): void {
  const g = globalThis as unknown as Record<symbol, NodeJS.Timeout | undefined>
  if (g[TIMER_KEY] || !isMonthEndPositionAutoEnabled()) return
  g[TIMER_KEY] = setInterval(() => {
    runMonthEndPositionCheck().catch((error) => console.error('[posisi-akhir-bulan] gagal mencatat:', error))
  }, 60_000)
  g[TIMER_KEY]?.unref?.()
}
