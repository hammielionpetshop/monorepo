import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { receiveDriverCash } from '@/lib/services/driver-money'
import { depositErrorResponse, requireDepositVerifier } from '../../_http'

export const dynamic = 'force-dynamic'

const schema = z.object({
  tripId: z.number().int().positive('Trip tidak valid'),
  moneyPlaceId: z.number({ message: 'Pilih Tempat Uang tujuan' }).int().positive('Pilih Tempat Uang tujuan'),
  receivedAmount: z.number({ message: 'Uang diterima wajib diisi' }).int('Uang diterima harus rupiah bulat').min(0, 'Uang diterima tidak boleh negatif'),
  note: z.string().trim().max(255, 'Catatan maksimal 255 karakter').nullable().optional(),
})

/** Uang Driver tahap 2: Terima tunai satu trip truk Selesai (Owner, GM, Finance). */
export async function POST(req: NextRequest) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    const result = await receiveDriverCash(parsed.data, {
      userId: gate.userId, branchId: gate.branchId, role: gate.role, branchScope: gate.branchScope ?? 'BRANCH',
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return depositErrorResponse(error, 'POST /api/bo/deposits/driver-money/receive')
  }
}
