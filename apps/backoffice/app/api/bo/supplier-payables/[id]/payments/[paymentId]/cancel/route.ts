import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/lib/authz'
import { cancelSupplierPayment, SupplierPaymentCancelError } from '@/lib/services/supplier-payment-cancel'

export const dynamic = 'force-dynamic'

const schema = z.object({
  reason: z
    .string({ message: 'Alasan pembatalan wajib diisi' })
    .trim()
    .min(5, 'Alasan pembatalan wajib diisi (minimal 5 huruf)')
    .max(500, 'Alasan maksimal 500 karakter'),
})

// Batalkan pembayaran Hutang Supplier (Owner/GM): ditandai Batal, tidak ada yang dihapus.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; paymentId: string }> }) {
  const gate = await requirePermission('payable.supplier_payment_cancel')
  if (gate instanceof NextResponse) return gate
  const payload = gate

  const { id, paymentId } = await params
  if (!/^[1-9]\d{0,8}$/.test(id) || !/^[1-9]\d{0,8}$/.test(paymentId)) {
    return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
  }
  const parsed = schema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
  }

  try {
    const result = await cancelSupplierPayment({
      payableId: Number(id),
      paymentId: Number(paymentId),
      reason: parsed.data.reason,
      userId: payload.userId,
      branchId: payload.branchScope === 'ALL' ? null : payload.branchId,
    })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof SupplierPaymentCancelError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('POST supplier-payables payment cancel error:', error)
    return NextResponse.json({ error: 'Gagal membatalkan pembayaran' }, { status: 500 })
  }
}
