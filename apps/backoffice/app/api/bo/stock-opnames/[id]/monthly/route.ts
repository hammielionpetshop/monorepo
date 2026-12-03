import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import { db, stockOpnames, eq } from '@/lib/db'
import { monthlyReview, requestMonthlyRecount, SoMonthlyError } from '@/lib/services/so-monthly'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({ itemId: z.number().int().positive(), note: z.string().max(500) })

async function soBranch(id: number) {
  const [so] = await db.select({ branchId: stockOpnames.branchId }).from(stockOpnames).where(eq(stockOpnames.id, id)).limit(1)
  return so?.branchId ?? null
}

// SO Bulanan (Penjaga Produk SO-3): data pemeriksaan kantor + peringatan per barang.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requirePermission('stock_opname.approve')
  if (gate instanceof NextResponse) return gate
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
  const branchId = await soBranch(id)
  if (branchId == null) return NextResponse.json({ error: 'SO tidak ditemukan' }, { status: 404 })
  if (gate.branchScope !== 'ALL' && gate.branchId !== branchId) return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  const data = await monthlyReview(id)
  if (!data) return NextResponse.json({ error: 'Bukan SO Bulanan' }, { status: 404 })
  return NextResponse.json(data)
}

// Kantor meminta Hitung Ulang satu barang (maksimal sekali; hitungan ke-2 = terakhir).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requirePermission('stock_opname.approve')
  if (gate instanceof NextResponse) return gate
  const id = Number((await params).id)
  const userId = Number(gate.userId)
  if (!Number.isInteger(id) || id <= 0 || Number.isNaN(userId)) return NextResponse.json({ error: 'Data tidak valid' }, { status: 400 })
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid' }, { status: 400 })
  const branchId = await soBranch(id)
  if (branchId == null) return NextResponse.json({ error: 'SO tidak ditemukan' }, { status: 404 })
  if (gate.branchScope !== 'ALL' && gate.branchId !== branchId) return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  try {
    const result = await requestMonthlyRecount({ soId: id, itemId: parsed.data.itemId, userId, note: parsed.data.note })
    return NextResponse.json({ ok: true, dueOn: result.dueOn })
  } catch (error) {
    if (error instanceof SoMonthlyError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('Minta hitung ulang SO Bulanan gagal:', error)
    return NextResponse.json({ error: 'Gagal meminta hitung ulang.' }, { status: 500 })
  }
}
