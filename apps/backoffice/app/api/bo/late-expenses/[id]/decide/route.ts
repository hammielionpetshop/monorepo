import { NextResponse } from 'next/server'
import { requireShiftAccess } from '../../../shifts/_access'
import { decideLateExpense } from '@/lib/services/shift-late-expense-service'
import { lateExpenseFailure } from '../../_http'

export const dynamic = 'force-dynamic'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireShiftAccess()
  if (gate instanceof NextResponse) return gate
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
  const body = (await req.json().catch(() => null)) as { approve?: unknown; reason?: unknown } | null
  if (typeof body?.approve !== 'boolean') return NextResponse.json({ error: 'Pilih Setujui atau Tolak' }, { status: 400 })
  try {
    return NextResponse.json(await decideLateExpense(gate, id, { approve: body.approve, reason: typeof body.reason === 'string' ? body.reason : '' }))
  } catch (error) {
    return lateExpenseFailure(error, 'Late expense decide error:')
  }
}
