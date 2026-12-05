import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { verifyAccessToken } from '@/lib/auth'
import { db, paymentMethods, customers, eq } from '@/lib/db'
import { proofPhotoUrlSchema } from '@/lib/proof-photo'
import {
  CustomerDepositError,
  DEPOSIT_REFUND_ROLES,
  refundCustomerDepositInTx,
  resolveDepositShiftId,
} from '@/lib/services/customer-deposit-service'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  branchId: z.number().int('Cabang tidak valid').positive('Cabang tidak valid'),
  amount: z.number().int('Nominal harus berupa bilangan bulat').positive('Nominal harus lebih dari 0'),
  paymentMethodId: z.number().int('Metode pembayaran tidak valid').positive('Metode pembayaran tidak valid'),
  reason: z.string().trim().min(1, 'Alasan pengembalian wajib diisi').max(255, 'Alasan maksimal 255 karakter'),
  proofPhotoUrl: proofPhotoUrlSchema,
})

/**
 * Tombol "Kembalikan Deposit" di layar Pelunasan Piutang (Tahap 4c, Owner/GM). Uang keluar dari laci shift
 * (tunai) atau rekening toko (non-tunai); saldo deposit cabang itu berkurang.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('accessToken')?.value
    const payload = token ? await verifyAccessToken(token) : null
    if (!payload) {
      return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
    }
    if (!DEPOSIT_REFUND_ROLES.includes(payload.role)) {
      return NextResponse.json({ error: 'Hanya Owner/GM yang boleh mengembalikan deposit' }, { status: 403 })
    }

    const { id } = await params
    if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    const customerId = Number(id)

    const body = await req.json().catch(() => null)
    const parsed = bodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }
    const { branchId, amount, paymentMethodId, reason, proofPhotoUrl } = parsed.data

    const [customer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1)
    if (!customer) return NextResponse.json({ error: 'Pelanggan tidak ditemukan' }, { status: 404 })

    const [method] = await db
      .select({ id: paymentMethods.id, type: paymentMethods.type })
      .from(paymentMethods)
      .where(eq(paymentMethods.id, paymentMethodId))
      .limit(1)
    if (!method) return NextResponse.json({ error: 'Metode pembayaran tidak ditemukan' }, { status: 400 })

    let shiftId: number | null
    try {
      shiftId = await resolveDepositShiftId(method.type, branchId, payload.userId)
    } catch (e) {
      if (e instanceof Error && e.message === 'MULTIPLE_OPEN_SHIFTS') {
        return NextResponse.json(
          { error: 'Ada lebih dari satu shift aktif di cabang ini, tutup salah satunya dulu' },
          { status: 409 }
        )
      }
      throw e
    }

    const result = await db.transaction((tx) =>
      refundCustomerDepositInTx(tx, {
        customerId,
        branchId,
        amount,
        paymentMethodId,
        methodType: method.type,
        shiftId,
        reason,
        proofPhotoUrl,
        userId: payload.userId,
      })
    )
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    if (error instanceof CustomerDepositError) {
      return NextResponse.json({ error: error.message }, { status: error.code === 'INSUFFICIENT_BALANCE' ? 409 : 400 })
    }
    console.error('POST /api/bo/customers/[id]/deposit/refund error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat mengembalikan deposit' }, { status: 500 })
  }
}
