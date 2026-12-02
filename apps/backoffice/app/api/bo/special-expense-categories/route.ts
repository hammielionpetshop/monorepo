import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import {
  SpecialExpenseError, getSpecialExpenseSettings, setSpecialExpenseSettings,
} from '@/lib/services/special-expense-service'

export const dynamic = 'force-dynamic'

// Pengaturan kategori Pengeluaran Kasir khusus (Pinjaman Gudang & Barter Cash PG-1).
// Lihat: Owner/GM/Finance (`shift.deposit.verify`); ubah: Owner/GM (dicek di service).

const settingsSchema = z.object({
  loans: z.array(z.object({
    categoryId: z.number().int().positive('Pilih kategori pinjaman'),
    borrowerBranchId: z.number().int().positive('Pilih cabang peminjam'),
  })).max(10),
  loanStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal mulai tidak valid'),
  barters: z.array(z.object({
    categoryId: z.number().int().positive('Pilih kategori barter'),
    paymentMethodId: z.number().int().positive('Pilih metode bayar'),
  })).max(20),
})

export async function GET() {
  const gate = await requirePermission('shift.deposit.verify')
  if (gate instanceof NextResponse) return gate
  try {
    return NextResponse.json(await getSpecialExpenseSettings())
  } catch (error) {
    console.error('GET /api/bo/special-expense-categories error:', error)
    return NextResponse.json({ error: 'Gagal mengambil pengaturan' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const gate = await requirePermission('shift.deposit.verify')
  if (gate instanceof NextResponse) return gate
  const parsed = settingsSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
  }
  try {
    const saved = await setSpecialExpenseSettings(parsed.data, { userId: gate.userId, branchId: gate.branchId, role: gate.role })
    return NextResponse.json(saved)
  } catch (error) {
    if (error instanceof SpecialExpenseError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('PUT /api/bo/special-expense-categories error:', error)
    return NextResponse.json({ error: 'Gagal menyimpan pengaturan' }, { status: 500 })
  }
}
