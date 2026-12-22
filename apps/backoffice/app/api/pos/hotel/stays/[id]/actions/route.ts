import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  cancelHotelGrooming, cancelHotelStay, changePlannedOut, declineHotelGrooming, recordHotelGrooming, recordHotelTicketPrint,
} from '@/lib/services/hotel-stay-service'
import { groomingOrderErrorResponse, requireGroomingPos, wibDayStart } from '@/lib/grooming-order-http'
import { HOTEL_REASON_MAX, HOTEL_REASON_MIN, HOTEL_TEXT_MAX } from '@/lib/hotel-stay-rules'

export const dynamic = 'force-dynamic'

const reason = z.string().trim()
  .min(HOTEL_REASON_MIN, `Tulis alasannya (minimal ${HOTEL_REASON_MIN} huruf)`).max(HOTEL_REASON_MAX, 'Alasan terlalu panjang')
const id = z.number().int().positive()

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('change-plan'), plannedOutOn: z.string().refine((v) => wibDayStart(v) !== null, 'Rencana keluar tidak valid') }),
  z.object({ action: z.literal('cancel'), reason }),
  z.object({
    action: z.literal('record-grooming'),
    productId: id,
    groomerId: id,
    condition: z.string().trim().min(1, 'Kondisi kucing wajib diisi').max(HOTEL_TEXT_MAX, 'Kondisi kucing terlalu panjang'),
  }),
  z.object({ action: z.literal('cancel-grooming'), groomingId: id, reason }),
  z.object({ action: z.literal('decline-grooming') }),
  z.object({ action: z.literal('ticket-printed'), groomingId: id.nullable() }),
])

// Tindakan atas satu catatan menginap. Keluar & Bayar tidak di sini: itu lewat POST /api/pos/transactions.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireGroomingPos()
    if (gate instanceof NextResponse) return gate
    const raw = (await params).id
    if (!/^\d{1,9}$/.test(raw)) return NextResponse.json({ error: 'ID catatan menginap tidak valid' }, { status: 400 })
    const stayId = Number(raw)
    const parsed = schema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Permintaan tidak valid' }, { status: 400 })
    }
    const body = parsed.data
    switch (body.action) {
      case 'change-plan':
        return NextResponse.json(await changePlannedOut(stayId, body.plannedOutOn, gate))
      case 'cancel':
        return NextResponse.json(await cancelHotelStay(stayId, body.reason, gate))
      case 'record-grooming':
        return NextResponse.json(await recordHotelGrooming(stayId, body, gate))
      case 'cancel-grooming':
        return NextResponse.json(await cancelHotelGrooming(stayId, body.groomingId, body.reason, gate))
      case 'decline-grooming':
        return NextResponse.json(await declineHotelGrooming(stayId, gate))
      case 'ticket-printed': {
        const printCount = await recordHotelTicketPrint(stayId, body.groomingId, gate)
        return NextResponse.json({ printCount, isReprint: printCount > 1 })
      }
    }
  } catch (error) {
    return groomingOrderErrorResponse(error, 'POST /api/pos/hotel/stays/[id]/actions')
  }
}
