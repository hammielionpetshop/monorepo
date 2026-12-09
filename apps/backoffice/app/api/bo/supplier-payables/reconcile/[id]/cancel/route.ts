import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import { SupplierReconcileError, cancelSupplierReconciliation } from '@/lib/services/supplier-reconcile'

export const dynamic = 'force-dynamic'

const schema = z.object({
  reason: z.string({ message: 'Alasan wajib diisi' }).trim().min(5, 'Alasan wajib diisi (minimal 5 huruf)').max(500, 'Alasan maksimal 500 karakter'),
})

/** Batalkan catatan Cocokkan Hutang: catatan asli tetap ada & ditandai Dibatalkan. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requirePermission('payable.reconcile')
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  const recId = Number.parseInt(id, 10)
  if (!Number.isInteger(recId) || recId <= 0) return NextResponse.json({ error: 'ID catatan tidak valid' }, { status: 400 })
  const parsed = schema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
  try {
    await cancelSupplierReconciliation({
      id: recId,
      reason: parsed.data.reason,
      actorUserId: gate.userId,
      branchScope: gate.branchScope === 'ALL' ? 'ALL' : gate.branchId,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof SupplierReconcileError) return NextResponse.json({ error: err.message }, { status: err.status })
    console.error('Gagal membatalkan catatan cocok', err)
    return NextResponse.json({ error: 'Gagal membatalkan catatan cocok' }, { status: 500 })
  }
}
