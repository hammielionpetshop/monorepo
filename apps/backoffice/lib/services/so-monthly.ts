import { db, stockOpnames, stockOpnameItems, products, branches, eq, and } from '@/lib/db'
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
  const items = await db.select({ productId: stockOpnameItems.productId, itemStatus: stockOpnameItems.itemStatus, countedBy: stockOpnameItems.countedByHrisEmployeeId })
    .from(stockOpnameItems).where(eq(stockOpnameItems.soId, so.id))
  return {
    open: true as const, soId: so.id, soNumber: so.soNumber, status: so.status,
    // MATCHED/APPROVED = selesai; PENDING = menunggu kantor; REJECTED = ditolak kantor. Selisih tidak dikirim.
    items: items.map((i) => ({ productId: i.productId, done: i.itemStatus === 'MATCHED' || i.itemStatus === 'APPROVED', status: i.itemStatus, countedBy: i.countedBy })),
  }
}
