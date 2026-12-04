import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import { BranchDrawerError, saveBranchDrawerSettings } from '@/lib/services/branch-drawer-service'

export const dynamic = 'force-dynamic'

// Multi laci Tahap 1: simpan Jumlah laci, nama laci, dan laci uang Backoffice satu cabang.
const bodySchema = z.object({
  drawerCount: z.union([z.literal(1), z.literal(2)]),
  backofficeDrawerSlot: z.union([z.literal(1), z.literal(2)]),
  names: z.object({ 1: z.string().max(100).optional(), 2: z.string().max(100).optional() }).partial().optional(),
})

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requirePermission('branch.manage')
  if (gate instanceof NextResponse) return gate

  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Format request tidak valid' }, { status: 400 })
  }
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
  }

  try {
    const result = await saveBranchDrawerSettings(Number(id), parsed.data, { userId: gate.userId, branchId: gate.branchId })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof BranchDrawerError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('PUT /api/bo/settings/branches/[id]/drawers error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat menyimpan pengaturan laci' }, { status: 500 })
  }
}
