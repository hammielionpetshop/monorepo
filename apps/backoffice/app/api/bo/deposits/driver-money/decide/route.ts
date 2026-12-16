import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { decideDirectPayment } from '@/lib/services/driver-money-marks'
import { depositErrorResponse, requireDepositVerifier } from '../../_http'

export const dynamic = 'force-dynamic'

const note = {
  source: z.enum(['TRUCK', 'SELF']),
  paymentId: z.number().int().positive(),
  transactionId: z.number().int().positive(),
}

const schema = z.object({
  ...note,
  choice: z.enum(['SAME', 'OTHER'], { message: 'Pilih uang yang sama atau uang lain' }),
  keys: z.array(z.string().max(40)).min(1).max(100),
})

/** Uang Driver: pilihan Finance atas pembayaran kasir/BO nota ini, uang yang sama atau uang lain (Owner, GM, Finance). */
export async function POST(req: NextRequest) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    const result = await decideDirectPayment(parsed.data, {
      userId: gate.userId, branchId: gate.branchId, role: gate.role, branchScope: gate.branchScope ?? 'BRANCH',
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return depositErrorResponse(error, 'POST /api/bo/deposits/driver-money/decide')
  }
}
