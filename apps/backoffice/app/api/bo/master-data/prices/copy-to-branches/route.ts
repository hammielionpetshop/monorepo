import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import { copyProductPricesToBranches, getProductCopyPreview, PriceCopyError } from '@/lib/services/price-copy-service'

export const dynamic = 'force-dynamic'

const id = z.number().int().positive()

const querySchema = z.object({
  productId: z.coerce.number().int().positive('productId wajib diisi'),
  sourceBranchId: z.coerce.number().int().positive('sourceBranchId wajib diisi'),
})

const bodySchema = z.object({
  productId: id,
  sourceBranchId: id,
  targets: z
    .array(z.object({ branchId: id, uomIds: z.array(id).min(1).max(50) }))
    .min(1, 'Pilih minimal satu cabang tujuan')
    .max(100),
  // Harga sumber yang dilihat pengguna; ditolak bila sudah berubah di server
  expectedPrices: z
    .array(z.object({ uomId: id, tierType: z.string().max(20), price: z.number().int().min(0) }))
    .min(1)
    .max(500),
})

function errorResponse(error: unknown, method: string, message: string) {
  if (error instanceof PriceCopyError) return NextResponse.json({ error: error.message }, { status: error.status })
  console.error(`${method} /api/bo/master-data/prices/copy-to-branches error:`, error)
  return NextResponse.json({ error: message }, { status: 500 })
}

export async function GET(req: NextRequest) {
  try {
    const gate = await requirePermission('master.price.manage')
    if (gate instanceof NextResponse) return gate

    const parsed = querySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams))
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }
    return NextResponse.json(await getProductCopyPreview(parsed.data.productId, parsed.data.sourceBranchId))
  } catch (error) {
    return errorResponse(error, 'GET', 'Terjadi kesalahan saat memuat harga cabang lain')
  }
}

export async function POST(req: NextRequest) {
  try {
    const gate = await requirePermission('master.price.manage')
    if (gate instanceof NextResponse) return gate

    let body: unknown
    try { body = await req.json() } catch {
      return NextResponse.json({ error: 'Format request tidak valid' }, { status: 400 })
    }
    const parsed = bodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }
    return NextResponse.json(await copyProductPricesToBranches({ ...parsed.data, userId: gate.userId }))
  } catch (error) {
    return errorResponse(error, 'POST', 'Terjadi kesalahan saat menyalin harga')
  }
}
