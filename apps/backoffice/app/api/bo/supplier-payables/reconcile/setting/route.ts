import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import { setSupplierReconcileEnabled } from '@/lib/services/supplier-reconcile'

export const dynamic = 'force-dynamic'

const schema = z.object({ enabled: z.boolean() })

/** Saklar fitur Cocokkan Hutang (exit plan): mati = tombol & tanda hilang, catatan tetap tersimpan. */
export async function PUT(req: NextRequest) {
  const gate = await requirePermission('payable.reconcile')
  if (gate instanceof NextResponse) return gate
  const parsed = schema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid' }, { status: 400 })
  await setSupplierReconcileEnabled(parsed.data.enabled, gate.userId)
  return NextResponse.json({ enabled: parsed.data.enabled })
}
