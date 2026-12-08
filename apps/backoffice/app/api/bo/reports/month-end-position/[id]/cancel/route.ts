import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuth } from '@/lib/authz'
import { cancelMonthEndPosition, MonthEndPositionCancelError } from '@/lib/services/month-end-position'
import { MONTH_END_POSITION_ROLES } from '@/lib/month-end-position-time'

export const dynamic = 'force-dynamic'

const postSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan minimal 5 huruf').max(500, 'Alasan maksimal 500 huruf'),
})

/** Batalkan catatan Posisi MANUAL — Owner/GM, alasan wajib. Catatan asli tetap ada. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await getAuth()
  if (!payload) return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
  if (!MONTH_END_POSITION_ROLES.includes(payload.role)) {
    return NextResponse.json({ error: 'Hanya Owner dan GM yang bisa membatalkan catatan' }, { status: 403 })
  }
  const positionId = Number((await params).id)
  if (!Number.isInteger(positionId) || positionId <= 0) {
    return NextResponse.json({ error: 'Catatan tidak ditemukan' }, { status: 404 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Format request tidak valid' }, { status: 400 })
  }
  const parsed = postSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
  }

  try {
    await cancelMonthEndPosition({ positionId, cancelledBy: payload.userId, reason: parsed.data.reason })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof MonthEndPositionCancelError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    console.error('POST /api/bo/reports/month-end-position/[id]/cancel error:', error)
    return NextResponse.json({ error: 'Gagal membatalkan catatan' }, { status: 500 })
  }
}
