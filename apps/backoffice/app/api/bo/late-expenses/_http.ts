import { NextResponse } from 'next/server'
import { LateExpenseError } from '@/lib/services/shift-late-expense-service'

export function lateExpenseFailure(error: unknown, label: string) {
  if (error instanceof LateExpenseError) return NextResponse.json({ error: error.message }, { status: error.status })
  console.error(label, error)
  return NextResponse.json({ error: 'Terjadi kesalahan, coba lagi' }, { status: 500 })
}
