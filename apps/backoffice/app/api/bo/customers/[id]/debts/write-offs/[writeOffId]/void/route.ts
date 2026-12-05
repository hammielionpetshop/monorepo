import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { verifyAccessToken } from '@/lib/auth'
import { DebtWriteOffError, WRITE_OFF_ROLES, voidWriteOff } from '@/lib/services/debt-write-off-service'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  reason: z.string().trim().min(1, 'Alasan pembatalan wajib diisi').max(255, 'Alasan maksimal 255 karakter'),
})

/** Batalkan pemutihan (Owner/GM, beralasan): sisanya kembali jadi piutang. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; writeOffId: string }> }
) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('accessToken')?.value
    const payload = token ? await verifyAccessToken(token) : null
    if (!payload) {
      return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
    }
    if (!WRITE_OFF_ROLES.includes(payload.role)) {
      return NextResponse.json({ error: 'Hanya Owner/GM yang boleh membatalkan pemutihan' }, { status: 403 })
    }

    const { id, writeOffId } = await params
    if (!/^\d+$/.test(id) || !/^\d+$/.test(writeOffId)) {
      return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    }

    const body = await req.json().catch(() => null)
    const parsed = bodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }

    const result = await voidWriteOff({
      customerId: Number(id),
      writeOffId: Number(writeOffId),
      reason: parsed.data.reason,
      userId: payload.userId,
    })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof DebtWriteOffError) {
      const status = error.code === 'WRITE_OFF_NOT_FOUND' || error.code === 'DEBT_NOT_FOUND' ? 404 : 409
      return NextResponse.json({ error: error.message }, { status })
    }
    console.error('POST /api/bo/customers/[id]/debts/write-offs/[writeOffId]/void error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat membatalkan pemutihan' }, { status: 500 })
  }
}
