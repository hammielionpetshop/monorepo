import { NextResponse } from 'next/server'
import { requireShiftAccess } from '../shifts/_access'
import { listLateExpenses } from '@/lib/services/shift-late-expense-service'
import { lateExpenseFailure } from './_http'

export const dynamic = 'force-dynamic'

/** Pengeluaran Susulan yang menunggu keputusan (cakupan cabang pengguna). */
export async function GET() {
  const gate = await requireShiftAccess()
  if (gate instanceof NextResponse) return gate
  try {
    return NextResponse.json({ items: await listLateExpenses({ pendingOnly: true }, gate) })
  } catch (error) {
    return lateExpenseFailure(error, 'Late expense pending list error:')
  }
}
