import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { requirePermission } from '@/lib/authz'
import { getPosBranchId } from '@/lib/pos-branch'
import { PosShiftError } from '@/lib/services/pos-debt-service'
import type { HandoverActor } from '@/lib/services/driver-money-handover'
import { depositErrorResponse } from '../../bo/deposits/_http'

/** Kasir yang boleh menerima pelunasan piutang di cabang POS-nya. */
export async function requireHandoverCashier(): Promise<HandoverActor | NextResponse> {
  const gate = await requirePermission('debt.pay')
  if (gate instanceof NextResponse) return gate
  return { userId: gate.userId, branchId: getPosBranchId(gate, await cookies()) }
}

export function handoverErrorResponse(error: unknown, context: string): NextResponse {
  if (error instanceof PosShiftError) return NextResponse.json({ error: error.message }, { status: error.status })
  return depositErrorResponse(error, context)
}
