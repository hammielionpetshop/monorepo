import { NextRequest, NextResponse } from 'next/server'
import { listDriverMoney } from '@/lib/services/driver-money'
import { depositErrorResponse, isoDate, requireDepositVerifier, scopedBranch } from '../_http'

export const dynamic = 'force-dynamic'

/**
 * Uang Driver (tahap 1, baca-saja): uang trip truk & antar sendiri, siap diterima dan trip belum selesai.
 * `from`/`to` hanya membatasi riwayat (Sudah diterima & catatan yang ditutup); uang yang belum diterima selalu dikirim semua.
 */
export async function GET(req: NextRequest) {
  try {
    const gate = await requireDepositVerifier()
    if (gate instanceof NextResponse) return gate
    const params = req.nextUrl.searchParams
    const from = params.get('from') || null
    const to = params.get('to') || null
    if ([from, to].some((d) => d != null && !isoDate.safeParse(d).success)) {
      return NextResponse.json({ error: 'Tanggal tidak valid' }, { status: 400 })
    }
    return NextResponse.json(await listDriverMoney({ branchId: scopedBranch(gate, params.get('branchId')), from, to }))
  } catch (error) {
    return depositErrorResponse(error, 'GET /api/bo/deposits/driver-money')
  }
}
