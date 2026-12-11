import { NextRequest, NextResponse } from 'next/server'
import { cancelDriverMoneyReceipt } from '@/lib/services/driver-money'
import { depositErrorResponse, idParam, reasonSchema, requireDepositVerifier } from '../../../_http'

export const dynamic = 'force-dynamic'

/** Uang Driver tahap 2: Batalkan penerimaan beralasan (Owner/GM; diperiksa di service). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const id = idParam.safeParse((await params).id)
    if (!id.success) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    const parsed = reasonSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    const result = await cancelDriverMoneyReceipt(Number(id.data), parsed.data.reason, {
      userId: gate.userId, branchId: gate.branchId, role: gate.role, branchScope: gate.branchScope ?? 'BRANCH',
    })
    return NextResponse.json(result)
  } catch (error) {
    return depositErrorResponse(error, 'POST /api/bo/deposits/driver-money/[id]/cancel')
  }
}
