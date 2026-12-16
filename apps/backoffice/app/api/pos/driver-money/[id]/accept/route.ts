import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { acceptDriverMoneyHandover } from '@/lib/services/driver-money-handover'
import { idParam } from '../../../../bo/deposits/_http'
import { handoverErrorResponse, requireHandoverCashier } from '../../_http'

export const dynamic = 'force-dynamic'

const schema = z.object({
  countedAmount: z.number({ message: 'Uang yang dihitung wajib diisi' }).int('Uang harus rupiah bulat').positive('Uang yang dihitung wajib diisi'),
})

/** Kasir menerima uang driver dari Finance: masuk hitungan laci shift-nya. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireHandoverCashier()
    if (actor instanceof NextResponse) return actor
    const id = idParam.safeParse((await params).id)
    const body = schema.safeParse(await req.json().catch(() => null))
    if (!id.success || !body.success) {
      return NextResponse.json({ error: (id.error ?? body.error)?.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }
    return NextResponse.json(await acceptDriverMoneyHandover({ receiptId: Number(id.data), countedAmount: body.data.countedAmount }, actor))
  } catch (error) {
    return handoverErrorResponse(error, 'POST /api/pos/driver-money/[id]/accept')
  }
}
