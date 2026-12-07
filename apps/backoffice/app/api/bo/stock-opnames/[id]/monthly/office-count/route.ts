import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import { db, stockOpnames, eq } from '@/lib/db'
import { InsufficientStockError } from '@/lib/services/stock-service'
import { StockConflictError } from '@/lib/services/stock-validation'
import { officeCountMonthly, SoMonthlyError } from '@/lib/services/so-monthly'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  itemId: z.number().int().positive().optional(),
  productId: z.number().int().positive().optional(),
  physicalQty: z.number().int().min(0),
  witnesses: z.array(z.string().max(150)).max(20),
  note: z.string().max(500).optional(),
})

// SO Bulanan — verifikasi kantor Tahap 2a: Hitung Kantor disaksikan. Simpan = langsung Disetujui (stok dibetulkan ke angka kantor).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requirePermission('stock_opname.approve')
  if (gate instanceof NextResponse) return gate
  const id = Number((await params).id)
  const userId = Number(gate.userId)
  if (!Number.isInteger(id) || id <= 0 || Number.isNaN(userId)) return NextResponse.json({ error: 'Data tidak valid' }, { status: 400 })
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid' }, { status: 400 })
  const [so] = await db.select({ branchId: stockOpnames.branchId }).from(stockOpnames).where(eq(stockOpnames.id, id)).limit(1)
  if (!so) return NextResponse.json({ error: 'SO tidak ditemukan' }, { status: 404 })
  if (gate.branchScope !== 'ALL' && gate.branchId !== so.branchId) return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  try {
    const result = await officeCountMonthly({
      soId: id, userId, itemId: parsed.data.itemId, productId: parsed.data.productId,
      physicalBaseQty: parsed.data.physicalQty, witnesses: parsed.data.witnesses, note: parsed.data.note,
    })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    if (error instanceof SoMonthlyError) return NextResponse.json({ error: error.message }, { status: error.status })
    if (error instanceof StockConflictError) return NextResponse.json({ error: error.message }, { status: 409 })
    if (error instanceof InsufficientStockError) {
      return NextResponse.json({ error: `Stok tidak cukup untuk penyesuaian — kemungkinan barang terjual saat dihitung. ${error.message} Coba simpan lagi.` }, { status: 422 })
    }
    console.error('Hitung kantor SO Bulanan gagal:', error)
    return NextResponse.json({ error: 'Gagal menyimpan hitung kantor.' }, { status: 500 })
  }
}
