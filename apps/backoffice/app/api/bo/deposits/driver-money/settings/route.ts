import { NextRequest, NextResponse } from 'next/server'
import { setDriverMoneyStartDate } from '@/lib/services/driver-money'
import { depositErrorResponse, isoDate, reasonSchema, requireDepositVerifier } from '../../_http'

export const dynamic = 'force-dynamic'

const schema = reasonSchema.extend({ startDate: isoDate })

/** Uang Driver tahap 5: Owner/GM mengisi tanggal mulai (diperiksa di service). */
export async function PUT(req: NextRequest) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    const settings = await setDriverMoneyStartDate(parsed.data, {
      userId: gate.userId, branchId: gate.branchId, role: gate.role, branchScope: gate.branchScope ?? 'BRANCH',
    })
    return NextResponse.json({ settings })
  } catch (error) {
    return depositErrorResponse(error, 'PUT /api/bo/deposits/driver-money/settings')
  }
}
