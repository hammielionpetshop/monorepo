import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { closeWrongStoreDeposit, receiveStoreDeposit, storeDepositOptions } from '@/lib/services/driver-money-deposits'
import { CORRECTION_REASON_MIN } from '@/lib/services/driver-money-rules'
import { depositErrorResponse, idParam, requireDepositVerifier } from '../../../_http'

export const dynamic = 'force-dynamic'

const amount = z.number({ message: 'Jumlah uang wajib diisi' }).int('Jumlah uang harus rupiah bulat').positive('Jumlah uang harus lebih dari 0')
const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('RECEIVE'), amount,
    cash: z.number({ message: 'Uang dihitung wajib diisi' }).int('Uang dihitung harus rupiah bulat').min(0, 'Uang dihitung tidak boleh negatif'),
    // null = diserahkan ke laci kasir cabang pemilik nota.
    moneyPlaceId: z.number({ message: 'Pilih tujuan uang' }).int().positive('Pilih tujuan uang').nullable(),
    allocations: z.array(z.object({ debtId: z.number().int().positive(), amount })).max(100),
    depositBranchId: z.number().int().positive().nullable(),
    reason: z.string().trim().max(255, 'Alasan maksimal 255 karakter').nullable().optional(),
  }),
  z.object({
    action: z.literal('CLOSE'),
    reason: z.string().trim().min(CORRECTION_REASON_MIN, `Alasan wajib diisi (minimal ${CORRECTION_REASON_MIN} huruf)`).max(255, 'Alasan maksimal 255 karakter'),
  }),
])

type Params = { params: Promise<{ id: string }> }
const actorOf = (gate: { userId: number; branchId: number; role: string; branchScope?: string | null }) =>
  ({ userId: gate.userId, branchId: gate.branchId, role: gate.role, branchScope: gate.branchScope ?? 'BRANCH' })

/** Uang Driver: nota terbuka toko yang bisa dibayar titipan ini (Owner, GM, Finance). */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const id = idParam.safeParse((await params).id)
    if (!id.success) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    return NextResponse.json(await storeDepositOptions(Number(id.data), actorOf(gate)))
  } catch (error) {
    return depositErrorResponse(error, 'GET /api/bo/deposits/driver-money/store-deposits/[id]')
  }
}

/** Uang Driver: terima titipan toko untuk nota lama, atau tutup karena salah catat (Owner, GM, Finance). */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const id = idParam.safeParse((await params).id)
    if (!id.success) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    const depositId = Number(id.data)
    if (parsed.data.action === 'CLOSE') return NextResponse.json(await closeWrongStoreDeposit(depositId, parsed.data.reason, actorOf(gate)))
    const { action: _action, ...input } = parsed.data
    return NextResponse.json(await receiveStoreDeposit({ ...input, depositId }, actorOf(gate)), { status: 201 })
  } catch (error) {
    return depositErrorResponse(error, 'POST /api/bo/deposits/driver-money/store-deposits/[id]')
  }
}
