import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import {
  SupplierReconcileError,
  createSupplierReconciliation,
  isSupplierReconcileEnabled,
  loadReconcileSnapshot,
} from '@/lib/services/supplier-reconcile'

export const dynamic = 'force-dynamic'

// Cocokkan Hutang Supplier (spec docs/work/specs/2026-12-09-cocokkan-hutang-design.md).
// GET = sisa hutang menurut sistem per tanggal rekap; POST = simpan catatan Cocok / Selisih.

function scopeError(payload: { branchScope?: string; branchId: number }, branchId: number) {
  if (payload.branchScope !== 'ALL' && payload.branchId !== branchId) {
    return NextResponse.json({ error: 'Akses ditolak. Cabang ini bukan cabang Anda.' }, { status: 403 })
  }
  return null
}

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof SupplierReconcileError) return NextResponse.json({ error: err.message }, { status: err.status })
  console.error(fallback, err)
  return NextResponse.json({ error: fallback }, { status: 500 })
}

export async function GET(req: NextRequest) {
  const gate = await requirePermission('payable.reconcile')
  if (gate instanceof NextResponse) return gate
  if (!(await isSupplierReconcileEnabled())) {
    return NextResponse.json({ error: 'Fitur Cocokkan Hutang sedang dimatikan' }, { status: 409 })
  }
  const sp = req.nextUrl.searchParams
  const supplierId = Number(sp.get('supplierId'))
  const branchId = Number(sp.get('branchId'))
  const asOfDate = sp.get('asOf') ?? ''
  if (!Number.isInteger(supplierId) || supplierId <= 0 || !Number.isInteger(branchId) || branchId <= 0) {
    return NextResponse.json({ error: 'Supplier atau cabang tidak valid' }, { status: 400 })
  }
  const denied = scopeError(gate, branchId)
  if (denied) return denied
  try {
    const snap = await loadReconcileSnapshot({ supplierId, branchId, asOfDate })
    return NextResponse.json({
      asOfDate: snap.asOfDate,
      systemBalance: snap.systemBalance,
      lines: snap.lines.map(l => ({ ...l, createdAt: l.createdAt.toISOString() })),
    })
  } catch (err) {
    return errorResponse(err, 'Gagal menghitung sisa hutang')
  }
}

const createSchema = z.object({
  supplierId: z.number().int().positive(),
  branchId: z.number().int().positive(),
  asOfDate: z.string(),
  supplierBalance: z.number({ message: 'Saldo menurut supplier wajib diisi' }).int('Saldo harus angka rupiah bulat').min(0, 'Saldo tidak boleh minus'),
  note: z.string().max(1000, 'Catatan maksimal 1000 karakter').optional().nullable(),
  proofPhotoUrl: z.string().max(1000).optional().nullable(),
  inRecapPayableIds: z.array(z.number().int().positive()).max(1000).optional(),
  invoiceNumbers: z.array(z.object({ payableId: z.number().int().positive(), invoiceNumber: z.string().max(100, 'No. Faktur maksimal 100 karakter') })).max(1000).optional(),
})

export async function POST(req: NextRequest) {
  const gate = await requirePermission('payable.reconcile')
  if (gate instanceof NextResponse) return gate
  if (!(await isSupplierReconcileEnabled())) {
    return NextResponse.json({ error: 'Fitur Cocokkan Hutang sedang dimatikan' }, { status: 409 })
  }
  const parsed = createSchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
  }
  const denied = scopeError(gate, parsed.data.branchId)
  if (denied) return denied
  try {
    const result = await createSupplierReconciliation({ ...parsed.data, actorUserId: gate.userId })
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return errorResponse(err, 'Gagal menyimpan catatan cocok')
  }
}
