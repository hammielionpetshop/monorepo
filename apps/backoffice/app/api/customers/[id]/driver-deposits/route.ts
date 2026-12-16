import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyAccessToken } from '@/lib/auth'
import { customerStoreDeposits } from '@/lib/services/driver-money-deposits'

export const dynamic = 'force-dynamic'

/** Titipan toko yang masih dibawa driver / belum diterima Finance, untuk peringatan di layar pelunasan POS dan Back Office. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get('accessToken')?.value
  if (!token || !(await verifyAccessToken(token))) return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
  const { id } = await params
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: 'ID pelanggan tidak valid' }, { status: 400 })
  try {
    return NextResponse.json({ deposits: await customerStoreDeposits(Number(id)) })
  } catch (error) {
    console.error('GET /api/customers/[id]/driver-deposits error:', error)
    return NextResponse.json({ error: 'Gagal memuat titipan toko' }, { status: 500 })
  }
}
