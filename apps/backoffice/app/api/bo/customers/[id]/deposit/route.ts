import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { verifyAccessToken } from '@/lib/auth'
import { db, paymentMethods, customers, eq } from '@/lib/db'
import { proofPhotoUrlSchema } from '@/lib/proof-photo'
import {
  CustomerDepositError,
  resolveDepositShiftId,
  topUpCustomerDepositInTx,
} from '@/lib/services/customer-deposit-service'

export const dynamic = 'force-dynamic'

const GLOBAL_ROLES = ['OWNER', 'GM']

const bodySchema = z.object({
  branchId: z.number().int('Cabang tidak valid').positive('Cabang tidak valid'),
  amount: z.number().int('Nominal harus berupa bilangan bulat').positive('Nominal harus lebih dari 0'),
  paymentMethodId: z.number().int('Metode pembayaran tidak valid').positive('Metode pembayaran tidak valid'),
  note: z.string().trim().max(255, 'Keterangan maksimal 255 karakter').optional(),
  proofPhotoUrl: proofPhotoUrlSchema,
})

/**
 * Tombol "Isi Deposit" di layar Pelunasan Piutang (Tahap 4a). Uang melunasi nota terbuka pelanggan di
 * cabang itu dulu (tertua), sisanya jadi saldo deposit cabang itu.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('accessToken')?.value
    const payload = token ? await verifyAccessToken(token) : null
    if (!payload) {
      return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
    }

    const { id } = await params
    if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    const customerId = Number(id)

    const body = await req.json().catch(() => null)
    const parsed = bodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }
    const { branchId, amount, paymentMethodId, note, proofPhotoUrl } = parsed.data

    if (!GLOBAL_ROLES.includes(payload.role) && branchId !== payload.branchId) {
      return NextResponse.json({ error: 'Deposit cabang lain tidak bisa diisi dari akun ini' }, { status: 403 })
    }

    const [customer] = await db
      .select({ id: customers.id, isInternalBranch: customers.isInternalBranch })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1)
    if (!customer) return NextResponse.json({ error: 'Pelanggan tidak ditemukan' }, { status: 404 })
    if (customer.isInternalBranch) {
      return NextResponse.json({ error: 'Cabang internal tidak memakai deposit pelanggan' }, { status: 400 })
    }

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
      topUpCustomerDepositInTx(tx, {
        customerId,
        branchId,
        amount,
        paymentMethodId,
        methodType: method.type,
        shiftId,
        note,
        proofPhotoUrl,
        userId: payload.userId,
      })
    )
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    if (error instanceof CustomerDepositError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    console.error('POST /api/bo/customers/[id]/deposit error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat mengisi deposit' }, { status: 500 })
  }
}
