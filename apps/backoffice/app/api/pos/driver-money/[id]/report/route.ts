import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { reportDriverMoneyHandover } from '@/lib/services/driver-money-handover'
import { HANDOVER_NOTE_MAX, HANDOVER_NOTE_MIN } from '@/lib/services/driver-money-rules'
import { idParam } from '../../../../bo/deposits/_http'
import { handoverErrorResponse, requireHandoverCashier } from '../../_http'

export const dynamic = 'force-dynamic'

const schema = z.object({
  kind: z.enum(['NOT_RECEIVED', 'AMOUNT_MISMATCH'], { message: 'Jenis laporan tidak valid' }),
  note: z.string({ message: 'Laporan wajib diisi' }).trim()
    .min(HANDOVER_NOTE_MIN, `Laporan wajib diisi, minimal ${HANDOVER_NOTE_MIN} huruf`)
    .max(HANDOVER_NOTE_MAX, `Laporan maksimal ${HANDOVER_NOTE_MAX} huruf`),
})

/** Kasir melaporkan uang driver dari Finance belum diterima atau jumlahnya tidak cocok. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireHandoverCashier()
    if (actor instanceof NextResponse) return actor
    const id = idParam.safeParse((await params).id)
    const body = schema.safeParse(await req.json().catch(() => null))
    if (!id.success || !body.success) {
      return NextResponse.json({ error: (id.error ?? body.error)?.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }
    return NextResponse.json(await reportDriverMoneyHandover({ receiptId: Number(id.data), ...body.data }, actor), { status: 201 })
  } catch (error) {
    return handoverErrorResponse(error, 'POST /api/pos/driver-money/[id]/report')
  }
}
