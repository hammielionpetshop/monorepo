import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { listPendingHandovers } from '@/lib/services/driver-money-handover'
import { findCashierOpenShift } from '@/lib/services/pos-drawer-shift'
import { handoverErrorResponse, requireHandoverCashier } from './_http'

export const dynamic = 'force-dynamic'

/** Uang driver yang diserahkan Finance ke cabang ini dan belum diterima kasir. */
export async function GET() {
  try {
    const actor = await requireHandoverCashier()
    if (actor instanceof NextResponse) return actor
    const { shift } = await findCashierOpenShift(db, actor.branchId, actor.userId)
    return NextResponse.json({ items: await listPendingHandovers(db, actor.branchId, shift?.id ?? null) })
  } catch (error) {
    return handoverErrorResponse(error, 'GET /api/pos/driver-money')
  }
}
