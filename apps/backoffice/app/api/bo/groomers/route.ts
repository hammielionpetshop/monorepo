import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from '@/lib/authz'
import { listGroomers } from '@/lib/services/grooming-master-service'
import { GROOMER_FROM_HRIS_MESSAGE, groomingMasterErrorResponse } from '@/lib/grooming-master-http'

export const dynamic = 'force-dynamic'

// Daftar groomer dibaca siapa pun yang login (kasir memilihnya saat menerima kucing);
// `?active=1` hanya yang aktif; `?role=groomer` = karyawan HRIS ber-Izin Groomer (kurir tahap 4).
export async function GET(req: NextRequest) {
  try {
    const payload = await getAuth()
    if (!payload) return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
    const role = req.nextUrl.searchParams.get('role')
    return NextResponse.json(await listGroomers({
      activeOnly: req.nextUrl.searchParams.get('active') === '1',
      role: role === 'groomer' || role === 'courier' ? role : undefined,
    }))
  } catch (error) {
    return groomingMasterErrorResponse(error, 'GET /api/bo/groomers')
  }
}

// Tambah groomer di Back Office dibuang (kurir tahap 4): groomer = karyawan HRIS ber-Izin Groomer.
export async function POST() {
  return NextResponse.json({ error: GROOMER_FROM_HRIS_MESSAGE }, { status: 410 })
}
