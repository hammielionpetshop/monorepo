import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { verifyAccessToken } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  CustomerDepositError,
  DEPOSIT_VOID_ROLES,
  voidCustomerDepositTopUpInTx,
} from '@/lib/services/customer-deposit-service'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  reason: z.string().trim().min(1, 'Alasan pembatalan wajib diisi').max(255, 'Alasan maksimal 255 karakter'),
})

/** Batalkan satu Isi Deposit (selama saldonya belum terpakai) atau satu Pengembalian Deposit — Owner/GM, beralasan. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; entryId: string }> }) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('accessToken')?.value
    const payload = token ? await verifyAccessToken(token) : null
    if (!payload) {
      return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
    }
    if (!DEPOSIT_VOID_ROLES.includes(payload.role)) {
      return NextResponse.json({ error: 'Hanya Owner/GM yang boleh membatalkan isi/pengembalian deposit' }, { status: 403 })
    }

    const { id, entryId } = await params
    if (!/^\d+$/.test(id) || !/^\d+$/.test(entryId)) {
      return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    }

    const body = await req.json().catch(() => null)
    const parsed = bodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }

    const result = await db.transaction((tx) =>
      voidCustomerDepositTopUpInTx(tx, {
        customerId: Number(id),
        entryId: Number(entryId),
        reason: parsed.data.reason,
        userId: payload.userId,
      })
    )
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof CustomerDepositError) {
      return NextResponse.json({ error: error.message }, { status: error.code === 'ENTRY_NOT_FOUND' ? 404 : 409 })
    }
    console.error('POST /api/bo/customers/[id]/deposit/[entryId]/void error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat membatalkan catatan deposit' }, { status: 500 })
  }
}
