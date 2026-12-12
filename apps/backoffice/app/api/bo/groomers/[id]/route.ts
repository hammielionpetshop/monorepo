import { NextResponse } from 'next/server'
import { GROOMER_FROM_HRIS_MESSAGE } from '@/lib/grooming-master-http'

export const dynamic = 'force-dynamic'

// Ubah/nonaktifkan groomer di Back Office dibuang (kurir tahap 4): nama ikut HRIS, aktif = Izin Groomer masih berlaku.
export async function PATCH() {
  return NextResponse.json({ error: GROOMER_FROM_HRIS_MESSAGE }, { status: 410 })
}
