import { pendingDamagedProductIds } from '@/lib/services/damaged-goods-report'
import {
  db, sql, stockOpnames, stockOpnameItems, products, branches, unitsOfMeasure, auditLogs, eq, and, asc,
  users, roles, userBranchAssignments, inArray, or,
} from '@/lib/db'
import { applySOStockAdjustment } from '@/lib/stock-adjustment'
import { lockProductStocks } from './stock-lock'
import { computeItemVariance, readSystemQty, resolveItemStatus } from './stock-opname'
import { isServiceKind } from '@/lib/product-kind'

/**
 * SO Bulanan (Penjaga Produk SO-2, spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md):
 * SO Besar (type FULL) per cabang per periode gaji yang dihitung karyawan lewat HRIS. Otak stok tetap di sini:
 * systemQty dibaca saat hitungan diterima (karyawan mengirim per barang segera sesudah menghitung), selisih
 * disimpan dan baru menyentuh stok saat kantor menyetujui per item (/items/decide, delta). HRIS tidak pernah
 * menerima angka stok atau selisih (hitung buta).
 */

export class SoMonthlyError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) {
    super(message)
  }
}

const PERIOD = /^\d{4}-\d{2}-26$/

function checkPeriod(periodStart: string) {
  if (!PERIOD.test(periodStart)) throw new SoMonthlyError(400, 'Periode harus tanggal 26 awal periode gaji.')
}

/** Nomor SO Bulanan: SOB-<tahun><bulan akhir periode>-<id cabang>, mis. SOB-202701-3 untuk 26 Des – 25 Jan. */
export function monthlySoNumber(periodStart: string, branchId: number): string {
  const [y, m] = periodStart.split('-').map(Number)
  const end = new Date(Date.UTC(y, m, 1))
  return `SOB-${end.getUTCFullYear()}${String(end.getUTCMonth() + 1).padStart(2, '0')}-${branchId}`
}

type MonthlySo = typeof stockOpnames.$inferSelect

async function findMonthly(executor: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0], branchId: number, periodStart: string, lock = false): Promise<MonthlySo | null> {
  const query = executor.select().from(stockOpnames)
    .where(and(eq(stockOpnames.branchId, branchId), eq(stockOpnames.periodStart, periodStart))).limit(1)
  const [row] = lock ? await query.for('update') : await query
  return row ?? null
}

/** Buka SO Bulanan cabang + periode (idempoten). Pelaku = pengguna kasir kantor yang bertaut ke akun HRIS-nya. */
export async function openMonthlySo(input: { branchId: number; periodStart: string; userId: number }) {
  checkPeriod(input.periodStart)
  const [branch] = await db.select({ id: branches.id }).from(branches).where(eq(branches.id, input.branchId)).limit(1)
  if (!branch) throw new SoMonthlyError(404, 'Cabang kasir tidak ditemukan.')
  const existing = await findMonthly(db, input.branchId, input.periodStart)
  if (existing) return { soId: existing.id, soNumber: existing.soNumber, status: existing.status, created: false }
  const [row] = await db.insert(stockOpnames).values({
    soNumber: monthlySoNumber(input.periodStart, input.branchId),
    branchId: input.branchId,
    type: 'FULL',
    method: 'MONTHLY',
    status: 'DRAFT',
    periodStart: input.periodStart,
    createdById: input.userId,
    notes: `SO Bulanan periode mulai ${input.periodStart} (dihitung penjaga produk lewat HRIS)`,
  }).onConflictDoNothing().returning({ id: stockOpnames.id, soNumber: stockOpnames.soNumber, status: stockOpnames.status })
  if (!row) {
    const again = await findMonthly(db, input.branchId, input.periodStart)
    return { soId: again!.id, soNumber: again!.soNumber, status: again!.status, created: false }
  }
  return { soId: row.id, soNumber: row.soNumber, status: row.status, created: true }
}

export type MonthlyCountInput = {
  branchId: number
  periodStart: string
  productId: number
  /** Jumlah fisik dalam satuan dasar produk. */
  physicalBaseQty: number
  employeeId: number
  employeeName: string
}

/**
 * Terima satu hitungan buta. Hitungan pertama per barang disimpan; kiriman ulang yang sama persis (orang + angka)
 * dianggap ulangan aman; angka berbeda ditolak — mengubah hitungan hanya lewat Hitung Ulang dari kantor (SO-3).
 */
export async function recordMonthlyCount(input: MonthlyCountInput): Promise<{ itemId: number; repeated: boolean }> {
  checkPeriod(input.periodStart)
  if (!Number.isInteger(input.physicalBaseQty) || input.physicalBaseQty < 0) throw new SoMonthlyError(400, 'Jumlah hitungan harus bilangan bulat 0 atau lebih.')
  const [product] = await db.select({ id: products.id, baseUomId: products.baseUomId, productKind: products.productKind, name: products.name })
    .from(products).where(eq(products.id, input.productId)).limit(1)
  if (!product) throw new SoMonthlyError(404, 'Barang tidak ditemukan di kasir.')
  if (isServiceKind(product.productKind)) throw new SoMonthlyError(400, `${product.name} adalah produk jasa — tidak dihitung.`)

  return db.transaction(async (tx) => {
    const so = await findMonthly(tx, input.branchId, input.periodStart, true)
    if (!so) throw new SoMonthlyError(404, 'SO Bulanan periode ini belum dibuka kantor.')
    if (so.status !== 'DRAFT' && so.status !== 'PENDING') throw new SoMonthlyError(409, 'SO Bulanan periode ini sudah ditutup.')

    const [existing] = await tx.select().from(stockOpnameItems)
      .where(and(eq(stockOpnameItems.soId, so.id), eq(stockOpnameItems.productId, input.productId))).limit(1)
    if (existing) {
      if (existing.countedByHrisEmployeeId === input.employeeId && existing.physicalQty === input.physicalBaseQty) {
        return { itemId: existing.id, repeated: true }
      }
      throw new SoMonthlyError(409, 'Barang ini sudah dihitung dan dikirim. Hitungan hanya bisa diulang bila kantor meminta Hitung Ulang.')
    }

    await lockProductStocks(tx, so.branchId, [input.productId])
    const { systemQty } = await readSystemQty(tx, so.branchId, input.productId, product.baseUomId)
    const variance = await computeItemVariance(tx, so.branchId, {
      productId: input.productId, uomId: product.baseUomId, physicalQty: input.physicalBaseQty, systemQtyOverride: systemQty,
    })
    const [item] = await tx.insert(stockOpnameItems).values({
      soId: so.id,
      productId: input.productId,
      uomId: product.baseUomId,
      systemQty: variance.systemQty,
      physicalQty: variance.physicalQty,
      varianceQty: variance.varianceQty,
      varianceCostValue: variance.varianceCostValue,
      itemStatus: resolveItemStatus('FULL', variance.varianceQty),
      countedByHrisEmployeeId: input.employeeId,
      countedByName: input.employeeName.slice(0, 150),
      countedAt: new Date(),
    }).returning({ id: stockOpnameItems.id })
    if (so.status === 'DRAFT') await tx.update(stockOpnames).set({ status: 'PENDING' }).where(eq(stockOpnames.id, so.id))
    return { itemId: item.id, repeated: false }
  })
}

/** Kemajuan untuk HRIS: barang mana yang sudah masuk dan statusnya — TANPA angka stok/selisih (hitung buta). */
export async function monthlyProgress(input: { branchId: number; periodStart: string }) {
  checkPeriod(input.periodStart)
  const so = await findMonthly(db, input.branchId, input.periodStart)
  if (!so) return { open: false as const }
  const items = await db.select({
    productId: stockOpnameItems.productId, itemStatus: stockOpnameItems.itemStatus, countedBy: stockOpnameItems.countedByHrisEmployeeId,
    recountRequestedAt: stockOpnameItems.recountRequestedAt, recountDueOn: stockOpnameItems.recountDueOn,
    recountNote: stockOpnameItems.recountRequestNote, isRecounted: stockOpnameItems.isRecounted,
  }).from(stockOpnameItems).where(eq(stockOpnameItems.soId, so.id))
  // SO-6: tanda (tanpa angka) barang yang laporan barang rusaknya masih menunggu — penjaga ikut menghitung barang rusak itu.
  const damagedPending = await pendingDamagedProductIds(input.branchId, items.map((i) => i.productId))
  return {
    open: true as const, soId: so.id, soNumber: so.soNumber, status: so.status, damagedPendingProductIds: [...damagedPending],
    // MATCHED/APPROVED = selesai; PENDING = menunggu kantor; REJECTED = ditolak kantor. Selisih tidak dikirim.
    items: items.map((i) => ({
      productId: i.productId, done: i.itemStatus === 'MATCHED' || i.itemStatus === 'APPROVED', status: i.itemStatus, countedBy: i.countedBy,
      // Hitung Ulang diminta kantor dan belum dikirim (SO-3).
      recountWanted: !!i.recountRequestedAt && !i.isRecounted && i.itemStatus === 'PENDING',
      recountDueOn: i.recountDueOn, recountNote: i.recountNote, recounted: i.isRecounted,
    })),
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// SO-3: kantor memeriksa per barang — Setujui (stok dikoreksi) atau Hitung Ulang (maksimal 2 kali hitung, K7).

/** Tenggat hitung ulang: 3 hari sesudah diminta, tidak lewat tanggal 25 akhir periode (K7). */
export function recountDueOn(today: string, periodStart: string): string {
  const [y, m, d] = today.split('-').map(Number)
  const plus3 = new Date(Date.UTC(y, m - 1, d + 3)).toISOString().slice(0, 10)
  const [py, pm] = periodStart.split('-').map(Number)
  const end = new Date(Date.UTC(py, pm, 25)).toISOString().slice(0, 10)
  return plus3 < end ? plus3 : end
}

const todayWib = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)

/** Kantor meminta Hitung Ulang satu barang SO Bulanan. Hanya sekali (hitungan ke-2 = terakhir). */
export async function requestMonthlyRecount(input: { soId: number; itemId: number; userId: number; note: string; today?: string }) {
  const note = input.note.trim()
  if (note.length < 5) throw new SoMonthlyError(400, 'Tulis alasan hitung ulang (paling sedikit 5 huruf).')
  return db.transaction(async (tx) => {
    const [so] = await tx.select().from(stockOpnames).where(eq(stockOpnames.id, input.soId)).for('update').limit(1)
    if (!so?.periodStart) throw new SoMonthlyError(404, 'SO Bulanan tidak ditemukan.')
    if (so.status !== 'PENDING' && so.status !== 'DRAFT') throw new SoMonthlyError(409, 'SO Bulanan ini sudah ditutup.')
    const [item] = await tx.select().from(stockOpnameItems).where(and(eq(stockOpnameItems.id, input.itemId), eq(stockOpnameItems.soId, so.id))).limit(1)
    if (!item) throw new SoMonthlyError(404, 'Barang tidak ada di SO ini.')
    if (item.itemStatus !== 'PENDING') throw new SoMonthlyError(409, 'Barang ini sudah diputuskan.')
    if (item.isRecounted) throw new SoMonthlyError(409, 'Barang ini sudah dihitung 2 kali. Hitungan ke-2 adalah yang terakhir — pilih Setujui.')
    if (item.recountRequestedAt) throw new SoMonthlyError(409, 'Hitung ulang barang ini sudah diminta.')
    const due = recountDueOn(input.today ?? todayWib(), so.periodStart)
    await tx.update(stockOpnameItems).set({
      recountRequestedAt: new Date(), recountRequestedById: input.userId, recountRequestNote: note, recountDueOn: due,
    }).where(eq(stockOpnameItems.id, item.id))
    await tx.insert(auditLogs).values({
      branchId: so.branchId, userId: input.userId, action: 'STOCK_OPNAME_ITEM_RECOUNT_REQUEST', tableName: 'stock_opname_items',
      recordId: String(item.id), oldData: null, newData: JSON.stringify({ recountDueOn: due, note }),
    })
    return { dueOn: due }
  })
}

/** Hitungan ke-2 dari HRIS (hitung buta lagi). Stok dibaca ulang saat diterima; keputusan tetap di kantor. */
export async function recordMonthlyRecount(input: MonthlyCountInput): Promise<{ itemId: number; repeated: boolean }> {
  checkPeriod(input.periodStart)
  if (!Number.isInteger(input.physicalBaseQty) || input.physicalBaseQty < 0) throw new SoMonthlyError(400, 'Jumlah hitungan harus bilangan bulat 0 atau lebih.')
  return db.transaction(async (tx) => {
    const so = await findMonthly(tx, input.branchId, input.periodStart, true)
    if (!so) throw new SoMonthlyError(404, 'SO Bulanan periode ini belum dibuka kantor.')
    if (so.status !== 'DRAFT' && so.status !== 'PENDING') throw new SoMonthlyError(409, 'SO Bulanan periode ini sudah ditutup.')
    const [item] = await tx.select().from(stockOpnameItems)
      .where(and(eq(stockOpnameItems.soId, so.id), eq(stockOpnameItems.productId, input.productId))).limit(1)
    if (!item) throw new SoMonthlyError(404, 'Barang ini belum pernah dihitung.')
    if (item.isRecounted) {
      if (item.recountedByHrisEmployeeId === input.employeeId && item.recountPhysicalQty === input.physicalBaseQty) return { itemId: item.id, repeated: true }
      throw new SoMonthlyError(409, 'Hitungan ulang barang ini sudah dikirim.')
    }
    if (!item.recountRequestedAt || item.itemStatus !== 'PENDING') throw new SoMonthlyError(409, 'Kantor tidak meminta hitung ulang barang ini.')
    await lockProductStocks(tx, so.branchId, [input.productId])
    const { systemQty } = await readSystemQty(tx, so.branchId, input.productId, item.uomId)
    const variance = await computeItemVariance(tx, so.branchId, {
      productId: input.productId, uomId: item.uomId, physicalQty: input.physicalBaseQty, systemQtyOverride: systemQty,
    })
    await tx.update(stockOpnameItems).set({
      isRecounted: true, recountSystemQty: variance.systemQty, recountPhysicalQty: variance.physicalQty, recountVarianceQty: variance.varianceQty,
      // Nilai selisih mengikuti hitungan terakhir (yang dipakai saat disetujui).
      varianceCostValue: variance.varianceCostValue,
      recountedAt: new Date(), recountedByHrisEmployeeId: input.employeeId, recountedByName: input.employeeName.slice(0, 150),
    }).where(eq(stockOpnameItems.id, item.id))
    return { itemId: item.id, repeated: false }
  })
}

export type MonthlyWarning = { kind: 'IN_TRANSIT' | 'SALES_NEAR_COUNT' | 'DAMAGED_PENDING'; text: string }

/**
 * Peringatan per barang (K15) untuk keputusan kantor: kiriman antar cabang ke cabang ini yang belum diterima (risiko
 * plus dobel), penjualan dalam 2 jam sebelum hitungan dikirim (risiko plus palsu), laporan barang rusak menunggu (K12).
 */
async function monthlyWarnings(branchId: number, items: { productId: number; countedAt: Date | null; recountedAt: Date | null }[]) {
  const out = new Map<number, MonthlyWarning[]>()
  if (!items.length) return out
  const list = sql.join(items.map((i) => sql`${i.productId}`), sql`, `)
  const push = (productId: number, w: MonthlyWarning) => out.set(productId, [...(out.get(productId) ?? []), w])
  const transit = await db.execute<{ product_id: number; numbers: string }>(sql`
    select i.product_id, string_agg(distinct t.ibt_number, ', ') as numbers
    from petshop.inter_branch_transfer_items i join petshop.inter_branch_transfers t on t.id = i.transfer_id
    where t.destination_branch_id = ${branchId} and t.status = 'IN_TRANSIT' and i.product_id in (${list})
    group by i.product_id`)
  for (const r of transit) push(Number(r.product_id), { kind: 'IN_TRANSIT', text: `Kiriman belum diterima: ${r.numbers}. Bila barangnya sudah ikut terhitung, hasilnya bisa plus dobel.` })
  const damaged = await db.execute<{ product_id: number; n: number }>(sql`
    select i.product_id, count(*)::int as n
    from petshop.damaged_goods_items i join petshop.damaged_goods d on d.id = i.damaged_goods_id
    where d.branch_id = ${branchId} and d.status = 'PENDING' and i.product_id in (${list})
    group by i.product_id`)
  for (const r of damaged) push(Number(r.product_id), { kind: 'DAMAGED_PENDING', text: `${r.n} laporan barang rusak masih menunggu keputusan — DITAHAN: putuskan laporannya dulu (menu Approval Barang Rusak), baru Setujui.` })
  for (const item of items) {
    const at = item.recountedAt ?? item.countedAt
    if (!at) continue
    const rows = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from petshop.transaction_items ti join petshop.transactions t on t.id = ti.transaction_id
      where t.branch_id = ${branchId} and t.status = 'COMPLETED' and ti.product_id = ${item.productId}
        and t.created_at between ${new Date(at.getTime() - 2 * 3600_000).toISOString()}::timestamp and ${at.toISOString()}::timestamp`)
    const n = Number(rows[0]?.n ?? 0)
    if (n > 0) push(item.productId, { kind: 'SALES_NEAR_COUNT', text: `${n} penjualan dalam 2 jam sebelum hitungan dikirim — bisa membuat hitungan tampak lebih.` })
  }
  return out
}

export type MonthlyReviewItem = {
  id: number; productId: number; productName: string; uomCode: string; itemStatus: string | null
  countedByName: string | null; countedAt: string | null
  systemQty: number; physicalQty: number; varianceQty: number; varianceCostValue: number | null
  recountRequestedAt: string | null; recountRequestNote: string | null; recountDueOn: string | null
  isRecounted: boolean; recountSystemQty: number | null; recountPhysicalQty: number | null; recountVarianceQty: number | null
  recountedByName: string | null; decisionNote: string | null
  /** Hitung Kantor disaksikan (Tahap 2a): terisi bila angka kantor yang dipakai. */
  officeCountedAt: string | null; officeSystemQty: number | null; officePhysicalQty: number | null; officeVarianceQty: number | null
  officeWitnesses: string | null; officeNote: string | null
  warnings: MonthlyWarning[]
}

/** Barang toko yang belum dihitung penjaga sama sekali — kantor boleh menghitungnya sendiri (Tahap 2a). */
export type MonthlyUncounted = { productId: number; productName: string; sku: string | null; category: string | null; uomCode: string }

export type MonthlyReview = {
  header: { id: number; soNumber: string; branchId: number; branchName: string; status: string; periodStart: string; periodEnd: string }
  items: MonthlyReviewItem[]
  uncounted: MonthlyUncounted[]
  /** Nama karyawan cabang (akun kasir aktif) untuk dipilih sebagai saksi Hitung Kantor. */
  witnessChoices: string[]
}

/** Data halaman Back Office › SO Bulanan. Kantor boleh melihat angka stok; karyawan HRIS tidak. */
export async function monthlyReview(soId: number): Promise<MonthlyReview | null> {
  const [so] = await db.select({
    id: stockOpnames.id, soNumber: stockOpnames.soNumber, branchId: stockOpnames.branchId, branchName: branches.name, status: stockOpnames.status,
    periodStart: stockOpnames.periodStart,
  }).from(stockOpnames).innerJoin(branches, eq(branches.id, stockOpnames.branchId)).where(eq(stockOpnames.id, soId)).limit(1)
  if (!so?.periodStart) return null
  const rows = await db.select({ item: stockOpnameItems, productName: products.name, uomCode: unitsOfMeasure.code })
    .from(stockOpnameItems)
    .innerJoin(products, eq(products.id, stockOpnameItems.productId))
    .innerJoin(unitsOfMeasure, eq(unitsOfMeasure.id, stockOpnameItems.uomId))
    .where(eq(stockOpnameItems.soId, so.id)).orderBy(asc(products.name))
  const warnings = await monthlyWarnings(so.branchId, rows.filter((r) => r.item.itemStatus === 'PENDING')
    .map((r) => ({ productId: r.item.productId, countedAt: r.item.countedAt, recountedAt: r.item.recountedAt })))
  const iso = (d: Date | null) => (d ? d.toISOString() : null)
  const [py, pm] = so.periodStart.split('-').map(Number)
  return {
    header: { ...so, periodStart: so.periodStart, periodEnd: new Date(Date.UTC(py, pm, 25)).toISOString().slice(0, 10) },
    items: rows.map(({ item, productName, uomCode }): MonthlyReviewItem => ({
      id: item.id, productId: item.productId, productName, uomCode, itemStatus: item.itemStatus,
      countedByName: item.countedByName, countedAt: iso(item.countedAt),
      systemQty: item.systemQty, physicalQty: item.physicalQty, varianceQty: item.varianceQty, varianceCostValue: item.varianceCostValue,
      recountRequestedAt: iso(item.recountRequestedAt), recountRequestNote: item.recountRequestNote, recountDueOn: item.recountDueOn,
      isRecounted: item.isRecounted, recountSystemQty: item.recountSystemQty, recountPhysicalQty: item.recountPhysicalQty,
      recountVarianceQty: item.recountVarianceQty, recountedByName: item.recountedByName, decisionNote: item.decisionNote,
      officeCountedAt: iso(item.officeCountedAt), officeSystemQty: item.officeSystemQty, officePhysicalQty: item.officePhysicalQty,
      officeVarianceQty: item.officeVarianceQty, officeWitnesses: item.officeWitnesses, officeNote: item.officeNote,
      warnings: warnings.get(item.productId) ?? [],
    })),
    uncounted: await uncountedProducts(so.id, so.branchId),
    witnessChoices: await branchWitnessChoices(so.branchId),
  }
}

/**
 * Barang toko = barang aktif (bukan jasa) yang stoknya tidak nol atau terjual 90 hari terakhir di cabang itu — sama dengan
 * daftar barang penjagaan HRIS (view hris.pos_branch_products) — dikurangi barang yang sudah ada di SO ini.
 */
async function uncountedProducts(soId: number, branchId: number): Promise<MonthlyUncounted[]> {
  const rows = await db.execute<{ product_id: number; name: string; sku: string | null; category: string | null; uom_code: string }>(sql`
    with live as (
      select product_id from petshop.product_stocks where branch_id = ${branchId} and qty <> 0
      union
      select ti.product_id from petshop.transactions t join petshop.transaction_items ti on ti.transaction_id = t.id
      where t.branch_id = ${branchId} and t.status = 'COMPLETED' and ti.product_id is not null and not ti.is_removed
        and t.created_at >= (now() at time zone 'UTC') - interval '90 days'
    )
    select p.id as product_id, p.name, p.sku, c.name as category, u.code as uom_code
    from live l
    join petshop.products p on p.id = l.product_id and p.product_kind = 'BARANG' and p.is_active
    join petshop.units_of_measure u on u.id = p.base_uom_id
    left join petshop.categories c on c.id = p.category_id
    where not exists (select 1 from petshop.stock_opname_items i where i.so_id = ${soId} and i.product_id = p.id)
    order by c.name nulls last, p.name`)
  return rows.map((r) => ({ productId: Number(r.product_id), productName: r.name, sku: r.sku, category: r.category, uomCode: r.uom_code }))
}

/** Akun kasir aktif cabang itu (utama atau tambahan) — sama seperti daftar Mulai Shift — untuk pilihan saksi. */
async function branchWitnessChoices(branchId: number): Promise<string[]> {
  const assignedHere = db.select({ userId: userBranchAssignments.userId }).from(userBranchAssignments).where(eq(userBranchAssignments.branchId, branchId))
  const rows = await db.select({ name: users.name }).from(users).innerJoin(roles, eq(users.roleId, roles.id))
    .where(and(eq(users.isActive, true), or(eq(users.branchId, branchId), inArray(users.id, assignedHere)), or(eq(roles.name, 'KASIR'), eq(roles.name, 'MANAGER'))))
    .orderBy(asc(users.name))
  return [...new Set(rows.map((r) => r.name))]
}

// ---------------------------------------------------------------------------------------------------------------------
// Verifikasi kantor Tahap 2a: Hitung Kantor disaksikan.

export type OfficeCountInput = {
  soId: number
  userId: number
  /** Barang yang sudah dihitung penjaga (item SO) ... */
  itemId?: number
  /** ... atau barang yang belum dihitung penjaga sama sekali. */
  productId?: number
  /** Jumlah fisik dalam satuan dasar produk. */
  physicalBaseQty: number
  witnesses: string[]
  note?: string
}

/**
 * Kantor menghitung sendiri satu barang SO Bulanan dengan saksi. Boleh kapan saja selama barang belum diputuskan (juga saat
 * menunggu hitung ulang), dan boleh untuk barang yang belum dihitung penjaga. Simpan = langsung Disetujui: stok dibetulkan ke
 * angka kantor dan selisih kantor ini yang dibaca HRIS untuk tanggungan. Hitungan penjaga tidak diubah.
 */
export async function officeCountMonthly(input: OfficeCountInput): Promise<{ itemId: number; varianceQty: number; varianceCostValue: number }> {
  if (!Number.isInteger(input.physicalBaseQty) || input.physicalBaseQty < 0) throw new SoMonthlyError(400, 'Jumlah hitungan harus bilangan bulat 0 atau lebih.')
  const witnesses = [...new Set(input.witnesses.map((w) => w.trim()).filter(Boolean))]
  if (!witnesses.length) throw new SoMonthlyError(400, 'Pilih atau tulis minimal 1 saksi.')
  const witnessText = witnesses.join(', ')
  if (witnessText.length > 500) throw new SoMonthlyError(400, 'Daftar saksi terlalu panjang.')
  const note = input.note?.trim() || null
  if ((input.itemId == null) === (input.productId == null)) throw new SoMonthlyError(400, 'Pilih satu barang.')

  return db.transaction(async (tx) => {
    const [so] = await tx.select().from(stockOpnames).where(eq(stockOpnames.id, input.soId)).for('update').limit(1)
    if (!so?.periodStart) throw new SoMonthlyError(404, 'SO Bulanan tidak ditemukan.')
    if (so.status !== 'PENDING' && so.status !== 'DRAFT') throw new SoMonthlyError(409, 'SO Bulanan ini sudah ditutup.')

    let item: typeof stockOpnameItems.$inferSelect | null = null
    let productId: number
    if (input.itemId != null) {
      const [row] = await tx.select().from(stockOpnameItems)
        .where(and(eq(stockOpnameItems.id, input.itemId), eq(stockOpnameItems.soId, so.id))).for('update').limit(1)
      if (!row) throw new SoMonthlyError(404, 'Barang tidak ada di SO ini.')
      if (row.itemStatus !== 'PENDING') throw new SoMonthlyError(409, 'Barang ini sudah cocok atau sudah diputuskan.')
      item = row
      productId = row.productId
    } else {
      productId = input.productId!
      const [row] = await tx.select({ id: stockOpnameItems.id }).from(stockOpnameItems)
        .where(and(eq(stockOpnameItems.soId, so.id), eq(stockOpnameItems.productId, productId))).limit(1)
      if (row) throw new SoMonthlyError(409, 'Barang ini sudah masuk SO (penjaga baru saja mengirim hitungan). Muat ulang halaman.')
    }
    const [product] = await tx.select({ baseUomId: products.baseUomId, productKind: products.productKind, name: products.name })
      .from(products).where(eq(products.id, productId)).limit(1)
    if (!product) throw new SoMonthlyError(404, 'Barang tidak ditemukan di kasir.')
    if (isServiceKind(product.productKind)) throw new SoMonthlyError(400, `${product.name} adalah produk jasa — tidak dihitung.`)
    if ((await pendingDamagedProductIds(so.branchId, [productId])).has(productId)) {
      throw new SoMonthlyError(409, 'Barang ini masih punya Laporan Barang Rusak yang menunggu keputusan. Putuskan laporannya dulu (menu Approval Barang Rusak).')
    }
    const uomId = item?.uomId ?? product.baseUomId

    await lockProductStocks(tx, so.branchId, [productId])
    const { systemQty } = await readSystemQty(tx, so.branchId, productId, uomId)
    const variance = await computeItemVariance(tx, so.branchId, { productId, uomId, physicalQty: input.physicalBaseQty, systemQtyOverride: systemQty })
    await applySOStockAdjustment(tx, {
      productId, branchId: so.branchId, uomId, systemQty: variance.systemQty, physicalQty: variance.physicalQty, currentUserId: input.userId, soId: so.id,
    })

    const now = new Date()
    const office = {
      officeCountedAt: now, officeCountedById: input.userId, officeSystemQty: variance.systemQty, officePhysicalQty: variance.physicalQty,
      officeVarianceQty: variance.varianceQty, officeWitnesses: witnessText, officeNote: note,
      // Nilai selisih mengikuti angka yang dipakai (angka kantor).
      varianceCostValue: variance.varianceCostValue,
      itemStatus: 'APPROVED', decidedById: input.userId, decidedAt: now, decisionNote: `Hitung kantor, saksi: ${witnessText}`.slice(0, 500),
    }
    let itemId: number
    if (item) {
      await tx.update(stockOpnameItems).set(office).where(eq(stockOpnameItems.id, item.id))
      itemId = item.id
    } else {
      // Belum dihitung penjaga: kolom hitungan diisi angka kantor (wajib tidak kosong), penghitung HRIS dibiarkan kosong.
      const [row] = await tx.insert(stockOpnameItems).values({
        soId: so.id, productId, uomId, systemQty: variance.systemQty, physicalQty: variance.physicalQty, varianceQty: variance.varianceQty,
        ...office,
      }).returning({ id: stockOpnameItems.id })
      itemId = row.id
    }
    if (so.status === 'DRAFT') await tx.update(stockOpnames).set({ status: 'PENDING' }).where(eq(stockOpnames.id, so.id))
    await tx.insert(auditLogs).values({
      branchId: so.branchId, userId: input.userId, action: 'STOCK_OPNAME_ITEM_OFFICE_COUNT', tableName: 'stock_opname_items', recordId: String(itemId),
      oldData: JSON.stringify(item ? { itemStatus: item.itemStatus, physicalQty: item.isRecounted ? item.recountPhysicalQty : item.physicalQty } : null),
      newData: JSON.stringify({ itemStatus: 'APPROVED', systemQty: variance.systemQty, physicalQty: variance.physicalQty, varianceQty: variance.varianceQty, witnesses: witnessText, note }),
    })
    return { itemId, varianceQty: variance.varianceQty, varianceCostValue: variance.varianceCostValue }
  })
}
