import { NextResponse } from 'next/server'
import { serviceProductMessage } from '@/lib/service-product-guard'
import { cookies } from 'next/headers'
import { z } from 'zod'
import {
  db,
  damagedGoods,
  damagedGoodsItems,
  shifts,
  products,
  unitsOfMeasure,
  users,
  eq,
  and,
  desc,
  inArray,
  sql,
} from '@/lib/db'
import { verifyAccessToken } from '@/lib/auth'
import { getPosBranchId } from '@/lib/pos-branch'
import { createDamagedReport, DamagedReportError, NEW_DAMAGED_REASONS } from '@/lib/services/damaged-goods-report'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  // "HILANG" tidak diterima lagi untuk laporan baru (Penjaga Produk SO-6): barang hilang = minus SO penjaganya.
  reason: z.enum(NEW_DAMAGED_REASONS, { message: 'Alasan tidak valid' }),
  notes: z.string().max(500, 'Catatan maksimal 500 karakter').optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        uomId: z.number().int().positive(),
        qty: z.number().int().positive('Qty harus lebih dari 0'),
        photoUrl: z.string().min(1, 'Foto wajib diisi untuk setiap item').max(500),
      }),
    )
    .min(1, 'Minimal satu item barang rusak'),
})

export async function POST(req: Request) {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessToken(token) : null
  if (!payload) {
    return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
  }

  if (!req.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Content-Type harus application/json' }, { status: 415 })
  }

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json({ error: 'Format request tidak valid' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
  }

  const branchId = getPosBranchId(payload, cookieStore)
  const { reason, notes, items } = parsed.data

  try {
    const serviceMessage = await serviceProductMessage(items.map((item) => item.productId))
    if (serviceMessage) return NextResponse.json({ error: serviceMessage }, { status: 400 })

    // TIDAK memotong stok di sini — laporan masuk PENDING, menunggu approval OWNER/GM.
    const { header } = await createDamagedReport({
      branchId,
      reason,
      notes: notes ?? null,
      items,
      reporter: { kind: 'POS', userId: payload.userId },
    })
    return NextResponse.json({ success: true, data: header }, { status: 201 })
  } catch (error: unknown) {
    if (error instanceof DamagedReportError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[damaged-goods] POST error:', error)
    return NextResponse.json({ error: 'Gagal mencatat barang rusak' }, { status: 500 })
  }
}

export async function GET() {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessToken(token) : null
  if (!payload) {
    return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
  }

  const branchId = getPosBranchId(payload, cookieStore)

  try {
    // Multi laci: toko 2 laci bisa punya 2 shift OPEN. Barang rusak urusan toko (bukan uang laci),
    // jadi entri semua shift OPEN cabang ditampilkan.
    const openShifts = await db
      .select({ id: shifts.id })
      .from(shifts)
      .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN')))

    // Prioritas: entri shift aktif. Bila tidak ada shift OPEN, tampilkan entri hari ini (WIB).
    const scopeFilter = openShifts.length > 0
      ? inArray(damagedGoods.shiftId, openShifts.map((s) => s.id))
      : and(
          eq(damagedGoods.branchId, branchId),
          sql`(${damagedGoods.reportedAt} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date`,
        )

    const headers = await db
      .select({
        id: damagedGoods.id,
        reason: damagedGoods.reason,
        notes: damagedGoods.notes,
        totalLossValue: damagedGoods.totalLossValue,
        reportedAt: damagedGoods.reportedAt,
        reportedByName: users.name,
        hrisEmployeeName: damagedGoods.hrisEmployeeName,
        status: damagedGoods.status,
        resolutionAction: damagedGoods.resolutionAction,
        rejectionReason: damagedGoods.rejectionReason,
      })
      .from(damagedGoods)
      .leftJoin(users, eq(damagedGoods.reportedById, users.id))
      .where(scopeFilter)
      .orderBy(desc(damagedGoods.reportedAt))
      .limit(100)

    const ids = headers.map((h) => h.id)
    const itemRows = ids.length
      ? await db
          .select({
            damagedGoodsId: damagedGoodsItems.damagedGoodsId,
            productName: products.name,
            uomCode: unitsOfMeasure.code,
            qty: damagedGoodsItems.qty,
            lossValue: damagedGoodsItems.lossValue,
            photoUrl: damagedGoodsItems.photoUrl,
          })
          .from(damagedGoodsItems)
          .leftJoin(products, eq(damagedGoodsItems.productId, products.id))
          .leftJoin(unitsOfMeasure, eq(damagedGoodsItems.uomId, unitsOfMeasure.id))
          .where(inArray(damagedGoodsItems.damagedGoodsId, ids))
      : []

    const itemsByHeader = new Map<number, { productName: string; uomCode: string; qty: number; lossValue: number; photoUrl: string | null }[]>()
    for (const row of itemRows) {
      const list = itemsByHeader.get(row.damagedGoodsId) ?? []
      list.push({
        productName: row.productName ?? 'Produk Dihapus',
        uomCode: row.uomCode ?? '-',
        qty: row.qty,
        lossValue: row.lossValue,
        photoUrl: row.photoUrl,
      })
      itemsByHeader.set(row.damagedGoodsId, list)
    }

    const data = headers.map((h) => ({
      id: h.id,
      reason: h.reason,
      notes: h.notes,
      totalLossValue: h.totalLossValue,
      reportedAt: h.reportedAt instanceof Date ? h.reportedAt.toISOString() : String(h.reportedAt),
      reportedByName: h.reportedByName ?? (h.hrisEmployeeName ? `${h.hrisEmployeeName} (lewat HRIS)` : '-'),
      status: h.status,
      resolutionAction: h.resolutionAction,
      rejectionReason: h.rejectionReason,
      items: itemsByHeader.get(h.id) ?? [],
    }))

    return NextResponse.json({ hasActiveShift: openShifts.length > 0, data })
  } catch (error) {
    console.error('[damaged-goods] GET error:', error)
    return NextResponse.json({ error: 'Gagal mengambil data barang rusak' }, { status: 500 })
  }
}
