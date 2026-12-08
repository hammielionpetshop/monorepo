import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuth } from '@/lib/authz'
import { captureMonthEndPosition } from '@/lib/services/month-end-position'
import { MONTH_END_POSITION_ROLES } from '@/lib/month-end-position-time'

export const dynamic = 'force-dynamic'

const postSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan minimal 5 huruf').max(500, 'Alasan maksimal 500 huruf'),
})

/** Catat Posisi Sekarang (MANUAL) — Owner/GM, alasan wajib. */
export async function POST(req: NextRequest) {
  const payload = await getAuth()
  if (!payload) return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
  if (!MONTH_END_POSITION_ROLES.includes(payload.role)) {
    return NextResponse.json({ error: 'Hanya Owner dan GM yang bisa mencatat posisi' }, { status: 403 })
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
    const created = await captureMonthEndPosition({ kind: 'MANUAL', takenBy: payload.userId, reason: parsed.data.reason })
    return NextResponse.json({ id: created?.id })
  } catch (error) {
    console.error('POST /api/bo/reports/month-end-position error:', error)
    return NextResponse.json({ error: 'Gagal mencatat posisi' }, { status: 500 })
  }
}
