import { NextRequest, NextResponse } from 'next/server'
import { listDriverMoney } from '@/lib/services/driver-money'
import { depositErrorResponse, requireDepositVerifier, scopedBranch } from '../_http'

export const dynamic = 'force-dynamic'

/** Uang Driver (tahap 1, baca-saja): uang trip truk & antar sendiri, siap diterima dan trip belum selesai. */
export async function GET(req: NextRequest) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    return NextResponse.json(await listDriverMoney({ branchId: scopedBranch(gate, req.nextUrl.searchParams.get('branchId')) }))
  } catch (error) {
    return depositErrorResponse(error, 'GET /api/bo/deposits/driver-money')
  }
}
