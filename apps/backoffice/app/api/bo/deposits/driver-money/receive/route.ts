import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { receiveDriverCash } from '@/lib/services/driver-money'
import { depositErrorResponse, requireDepositVerifier } from '../../_http'

export const dynamic = 'force-dynamic'

const schema = z.object({
  tripId: z.number().int().positive('Trip tidak valid'),
  // null = diserahkan ke laci kasir cabang pemilik nota.
  moneyPlaceId: z.number({ message: 'Pilih tujuan uang' }).int().positive('Pilih tujuan uang').nullable(),
  lines: z.array(z.object({
    paymentId: z.number().int().positive(),
    transactionId: z.number().int().positive(),
    paid: z.number({ message: 'Bagian nota wajib diisi' }).int('Bagian nota harus rupiah bulat').positive('Bagian nota harus lebih dari 0'),
    cash: z.number({ message: 'Uang diterima wajib diisi' }).int('Uang diterima harus rupiah bulat').min(0, 'Uang diterima tidak boleh negatif'),
  })).min(1, 'Pilih minimal satu nota').max(100),
  note: z.string().trim().max(255, 'Catatan maksimal 255 karakter').nullable().optional(),
})

/** Uang Driver: terima tunai nota pilihan dari trip truk Selesai, ke Tempat Uang Finance atau ke cabang (Owner, GM, Finance). */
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
