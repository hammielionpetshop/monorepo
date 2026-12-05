import { NextResponse } from 'next/server'
import { hasPermission } from '@/lib/authz'
import { db, expenseCategories, shifts, eq } from '@/lib/db'
import { requireShiftAccess } from '../../_access'
import {
  listLateExpenses, parseRequestInput, requestLateExpense, shiftCashierOptions,
} from '@/lib/services/shift-late-expense-service'
import { LATE_EXPENSE_DECIDER_ROLES } from '@/lib/services/shift-late-expense-rules'
import { lateExpenseFailure } from '../../../late-expenses/_http'

export const dynamic = 'force-dynamic'

async function shiftIdOf(params: Promise<{ id: string }>) {
  const { id } = await params
  const shiftId = Number(id)
  return Number.isInteger(shiftId) && shiftId > 0 ? shiftId : null
}

/** Pengeluaran Susulan satu shift + pilihan kasir/kategori untuk formulir ajuan. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireShiftAccess()
  if (gate instanceof NextResponse) return gate
  const shiftId = await shiftIdOf(params)
  if (!shiftId) return NextResponse.json({ error: 'ID shift tidak valid' }, { status: 400 })
  try {
    const [shift] = await db.select({ branchId: shifts.branchId }).from(shifts).where(eq(shifts.id, shiftId)).limit(1)
    if (!shift || (gate.branchScope !== 'ALL' && shift.branchId !== gate.branchId)) {
      return NextResponse.json({ error: 'Shift tidak ditemukan' }, { status: 404 })
    }
    const [items, cashiers, categories] = await Promise.all([
      listLateExpenses({ shiftId }, gate),
      shiftCashierOptions(shiftId),
      db.select({ id: expenseCategories.id, name: expenseCategories.name }).from(expenseCategories).orderBy(expenseCategories.name),
    ])
    return NextResponse.json({
      items,
      cashiers,
      categories,
      canRequest: hasPermission(gate, 'shift.late_expense.request'),
      canDecide: LATE_EXPENSE_DECIDER_ROLES.includes(gate.role),
      userId: gate.userId,
    })
  } catch (error) {
    return lateExpenseFailure(error, 'Late expense list error:')
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireShiftAccess()
  if (gate instanceof NextResponse) return gate
  if (!hasPermission(gate, 'shift.late_expense.request')) {
    return NextResponse.json({ error: 'Anda tidak berhak mengajukan Pengeluaran Susulan' }, { status: 403 })
  }
  const shiftId = await shiftIdOf(params)
  if (!shiftId) return NextResponse.json({ error: 'ID shift tidak valid' }, { status: 400 })
  const input = parseRequestInput(await req.json().catch(() => null))
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 })
  try {
    const created = await requestLateExpense(gate, shiftId, input)
    return NextResponse.json({ id: created.id })
  } catch (error) {
    return lateExpenseFailure(error, 'Late expense request error:')
  }
}
