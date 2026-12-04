import { NextResponse } from 'next/server'
import { requireShiftAccess } from '../../../shifts/_access'
import { cancelLateExpense } from '@/lib/services/shift-late-expense-service'
import { lateExpenseFailure } from '../../_http'

export const dynamic = 'force-dynamic'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireShiftAccess()
  if (gate instanceof NextResponse) return gate
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
  const body = (await req.json().catch(() => null)) as { reason?: unknown } | null
  try {
    return NextResponse.json(await cancelLateExpense(gate, id, body?.reason))
  } catch (error) {
    return lateExpenseFailure(error, 'Late expense cancel error:')
  }
}
