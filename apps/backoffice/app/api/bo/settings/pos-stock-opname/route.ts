import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import { auditLogs, db } from '@/lib/db'
import { isPosStockOpnameHidden, setPosStockOpnameHidden } from '@/lib/pos-stock-opname-switch'

export const dynamic = 'force-dynamic'

const schema = z.object({ hidden: z.boolean() })

// Saklar "Sembunyikan SO di POS" (Penjaga Produk SO-6, B5): satu saklar semua cabang; hanya Pemilik/GM.
export async function GET() {
  const gate = await requirePermission('stock_opname.approve')
  if (gate instanceof NextResponse) return gate
  return NextResponse.json({ hidden: await isPosStockOpnameHidden() })
}

export async function PUT(req: NextRequest) {
  const gate = await requirePermission('stock_opname.approve')
  if (gate instanceof NextResponse) return gate
  if (gate.role !== 'OWNER' && gate.role !== 'GM') {
    return NextResponse.json({ error: 'Hanya Pemilik atau GM yang bisa mengubah saklar ini.' }, { status: 403 })
  }
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 })
  await setPosStockOpnameHidden(parsed.data.hidden, gate.userId)
  await db.insert(auditLogs).values({
    branchId: gate.branchId,
    userId: gate.userId,
    action: 'POS_SO_SWITCH',
    tableName: 'app_settings',
    recordId: 'pos.hide_stock_opname',
    newData: JSON.stringify({ hidden: parsed.data.hidden }),
  })
  return NextResponse.json({ hidden: parsed.data.hidden })
}
