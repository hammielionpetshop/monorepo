import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { verifyAccessToken } from '@/lib/auth'
import { DebtWriteOffError, WRITE_OFF_ROLES, writeOffDebts } from '@/lib/services/debt-write-off-service'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  debtIds: z
    .array(z.number().int('Nota tidak valid').positive('Nota tidak valid'))
    .min(1, 'Centang minimal satu nota')
    .max(500, 'Terlalu banyak nota sekaligus'),
  reason: z.string().trim().min(1, 'Alasan pemutihan wajib diisi').max(255, 'Alasan maksimal 255 karakter'),
})

/** Tombol "Putihkan nota dicentang" (tanpa uang masuk) — Owner/GM saja. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('accessToken')?.value
    const payload = token ? await verifyAccessToken(token) : null
    if (!payload) {
      return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
    }
    if (!WRITE_OFF_ROLES.includes(payload.role)) {
      return NextResponse.json({ error: 'Hanya Owner/GM yang boleh memutihkan piutang' }, { status: 403 })
    }

    const { id } = await params
    if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })

    const body = await req.json().catch(() => null)
    const parsed = bodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }

    const result = await writeOffDebts({
      customerId: Number(id),
      debtIds: parsed.data.debtIds,
      reason: parsed.data.reason,
      userId: payload.userId,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    if (error instanceof DebtWriteOffError) {
      return NextResponse.json({ error: error.message }, { status: error.code === 'DEBT_NOT_FOUND' ? 404 : 409 })
    }
    console.error('POST /api/bo/customers/[id]/debts/write-off error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat memutihkan piutang' }, { status: 500 })
  }
}
