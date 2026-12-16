import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { oldNoteOptions, redirectToOldNotes } from '@/lib/services/driver-money-corrections'
import { CORRECTION_REASON_MIN } from '@/lib/services/driver-money-rules'
import { depositErrorResponse, idParam, requireDepositVerifier } from '../../_http'

export const dynamic = 'force-dynamic'

const note = {
  source: z.enum(['TRUCK', 'SELF']),
  paymentId: z.number().int().positive(),
  transactionId: z.number().int().positive(),
}
const reason = z.string().trim().min(CORRECTION_REASON_MIN, `Alasan wajib diisi (minimal ${CORRECTION_REASON_MIN} huruf)`).max(255, 'Alasan maksimal 255 karakter')
const amount = z.number({ message: 'Jumlah uang wajib diisi' }).int('Jumlah uang harus rupiah bulat').positive('Jumlah uang harus lebih dari 0')
const cash = z.number({ message: 'Uang dihitung wajib diisi' }).int('Uang dihitung harus rupiah bulat').min(0, 'Uang dihitung tidak boleh negatif')
// null = diserahkan ke laci kasir cabang pemilik nota.
const moneyPlaceId = z.number({ message: 'Pilih tujuan uang' }).int().positive('Pilih tujuan uang').nullable()

const schema = z.object({
  ...note, reason, amount, cash, moneyPlaceId,
  allocations: z.array(z.object({ debtId: z.number().int().positive(), amount })).max(100),
})

/** Uang Driver: nota lama toko ini yang bisa dibayar dengan uang driver (Owner, GM, Finance). */
export async function GET(req: NextRequest) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const id = idParam.safeParse(req.nextUrl.searchParams.get('transactionId'))
    if (!id.success) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    return NextResponse.json(await oldNoteOptions(Number(id.data), {
      userId: gate.userId, branchId: gate.branchId, role: gate.role, branchScope: gate.branchScope ?? 'BRANCH',
    }))
  } catch (error) {
    return depositErrorResponse(error, 'GET /api/bo/deposits/driver-money/old-notes')
  }
}

/** Uang Driver: uang yang dicatat untuk nota baru dipakai membayar nota lama toko itu (Owner, GM, Finance). */
export async function POST(req: NextRequest) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    const result = await redirectToOldNotes(parsed.data, {
      userId: gate.userId, branchId: gate.branchId, role: gate.role, branchScope: gate.branchScope ?? 'BRANCH',
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return depositErrorResponse(error, 'POST /api/bo/deposits/driver-money/old-notes')
  }
}
