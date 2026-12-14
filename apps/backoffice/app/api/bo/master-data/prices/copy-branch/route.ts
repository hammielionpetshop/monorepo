import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { requirePermission } from '@/lib/authz'
import { db, branches, eq } from '@/lib/db'
import { copyAllBranchPrices, PriceCopyError } from '@/lib/services/price-copy-service'

export const dynamic = 'force-dynamic'

const schema = z.object({
  sourceBranchId: z.number().int().positive('sourceBranchId wajib diisi'),
  targetBranchId: z.number().int().positive('targetBranchId wajib diisi'),
  markupPercent:  z.number().min(-99, 'Markup minimal -99%').max(999, 'Markup maksimal 999%').default(0),
  includeCost: z.boolean().default(false),
}).refine(d => d.sourceBranchId !== d.targetBranchId, {
  message: 'Cabang sumber dan tujuan tidak boleh sama',
})

export async function POST(req: NextRequest) {
  try {
    const gate = await requirePermission('master.price.manage')
    if (gate instanceof NextResponse) return gate

    const contentType = req.headers.get('content-type')
    if (!contentType?.includes('application/json')) {
      return NextResponse.json({ error: 'Content-Type harus application/json' }, { status: 415 })
    }

    let body: unknown
    try { body = await req.json() } catch {
      return NextResponse.json({ error: 'Format request tidak valid' }, { status: 400 })
    }

    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }

    const { sourceBranchId, targetBranchId, markupPercent, includeCost } = parsed.data

    const [source, target] = await Promise.all([
      db.select({ id: branches.id, name: branches.name }).from(branches).where(eq(branches.id, sourceBranchId)).limit(1),
      db.select({ id: branches.id }).from(branches).where(eq(branches.id, targetBranchId)).limit(1),
    ])
    if (source.length === 0) return NextResponse.json({ error: 'Cabang sumber tidak ditemukan' }, { status: 404 })
    if (target.length === 0) return NextResponse.json({ error: 'Cabang tujuan tidak ditemukan' }, { status: 404 })

    // Hitung jumlah harga yang akan disalin (untuk preview count)
    const countPreview = req.nextUrl.searchParams.get('preview') === '1'
    if (countPreview) {
      const [priceResult, costResult] = await Promise.all([
        db.execute(sql`SELECT COUNT(*) AS total FROM petshop.product_prices WHERE branch_id = ${sourceBranchId}`),
        db.execute(sql`SELECT COUNT(*) AS total FROM petshop.product_uom_costs WHERE branch_id = ${sourceBranchId}`),
      ])
      return NextResponse.json({
        total: Number((priceResult[0] as { total: string }).total),
        costTotal: Number((costResult[0] as { total: string }).total),
      })
    }

    return NextResponse.json(await copyAllBranchPrices({
      sourceBranchId, sourceBranchName: source[0].name, targetBranchId, markupPercent, includeCost, userId: gate.userId,
    }))
  } catch (error) {
    if (error instanceof PriceCopyError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('POST /api/bo/master-data/prices/copy-branch error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat menyalin harga' }, { status: 500 })
  }
}
