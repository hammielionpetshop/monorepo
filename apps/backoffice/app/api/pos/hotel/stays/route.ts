import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createHotelStay, listHotelStays } from '@/lib/services/hotel-stay-service'
import { groomingOrderErrorResponse, requireGroomingPos, wibDayStart } from '@/lib/grooming-order-http'
import { HOTEL_REASON_MAX, HOTEL_TEXT_MAX } from '@/lib/hotel-stay-rules'

export const dynamic = 'force-dynamic'

const DAY_MS = 24 * 60 * 60 * 1000
const dateField = (message: string) => z.string().refine((v) => wibDayStart(v) !== null, message)

const createSchema = z.object({
  customerId: z.number().int().positive('Pilih pemilik kucing dulu'),
  petId: z.number().int().positive('Pilih kucingnya dulu'),
  productId: z.number().int().positive('Pilih jasa hotelnya'),
  checkedInOn: dateField('Tanggal masuk tidak valid').nullable().optional(),
  backdateReason: z.string().trim().max(HOTEL_REASON_MAX, 'Alasan terlalu panjang').nullable().optional(),
  plannedOutOn: dateField('Rencana keluar tidak valid'),
  condition: z.string().trim().min(1, 'Kondisi kucing wajib diisi').max(HOTEL_TEXT_MAX, 'Kondisi kucing terlalu panjang'),
  foodSource: z.enum(['PEMILIK', 'TOKO'], { message: 'Pilih asal makanannya' }),
  foodNote: z.string().trim().max(HOTEL_TEXT_MAX, 'Catatan makanan terlalu panjang').nullable().optional(),
  groomingProductId: z.number().int().positive().nullable().optional(),
})

// Hotel Kucing di kasir (docs/work/specs/2026-12-22-hotel-kucing-design.md).
//   GET  ?view=aktif   → sedang menginap + perlu nota ulang
//   GET  ?view=selesai → riwayat; ?from=&to= (YYYY-MM-DD, WIB, menurut tanggal masuk)
//   POST               → terima kucing (tanpa shift, belum ada uang)
export async function GET(req: NextRequest) {
  try {
    const gate = await requireGroomingPos()
    if (gate instanceof NextResponse) return gate
    const { searchParams } = req.nextUrl
    const toDay = wibDayStart(searchParams.get('to'))
    return NextResponse.json(await listHotelStays({
      branchId: gate.branchId,
      view: searchParams.get('view') === 'selesai' ? 'SELESAI' : 'AKTIF',
      q: (searchParams.get('q') ?? '').slice(0, 100) || undefined,
      from: wibDayStart(searchParams.get('from')) ?? undefined,
      to: toDay ? new Date(toDay.getTime() + DAY_MS) : undefined,
    }))
  } catch (error) {
    return groomingOrderErrorResponse(error, 'GET /api/pos/hotel/stays')
  }
}

export async function POST(req: NextRequest) {
  try {
    const gate = await requireGroomingPos()
    if (gate instanceof NextResponse) return gate
    const parsed = createSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data hotel tidak valid' }, { status: 400 })
    }
    return NextResponse.json(await createHotelStay(parsed.data, gate), { status: 201 })
  } catch (error) {
    return groomingOrderErrorResponse(error, 'POST /api/pos/hotel/stays')
  }
}
