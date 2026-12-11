import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { receiveDriverTransfer } from '@/lib/services/driver-money'
import { depositErrorResponse, requireDepositVerifier } from '../../_http'

export const dynamic = 'force-dynamic'

const schema = z.object({
  source: z.enum(['TRUCK', 'SELF'], { message: 'Sumber transfer tidak valid' }),
  paymentId: z.number().int().positive('Transfer tidak valid'),
  paymentMethodId: z.number({ message: 'Pilih rekening penerima' }).int().positive('Pilih rekening penerima'),
  receivedAmount: z.number({ message: 'Uang masuk wajib diisi' }).int('Uang masuk harus rupiah bulat').positive('Uang masuk harus lebih dari 0'),
  note: z.string().trim().max(255, 'Catatan maksimal 255 karakter').nullable().optional(),
})

/** Uang Driver tahap 3: Terima transfer satu toko sesudah dicocokkan dengan mutasi (Owner, GM, Finance). */
export async function POST(req: NextRequest) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    const result = await receiveDriverTransfer(parsed.data, {
      userId: gate.userId, branchId: gate.branchId, role: gate.role, branchScope: gate.branchScope ?? 'BRANCH',
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return depositErrorResponse(error, 'POST /api/bo/deposits/driver-money/receive-transfer')
  }
}
