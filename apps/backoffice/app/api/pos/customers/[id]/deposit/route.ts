import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { getAuth, requirePermission } from '@/lib/authz'
import { getPosBranchId } from '@/lib/pos-branch'
import { db, customers, eq } from '@/lib/db'
import {
  CustomerDepositError,
  customerDepositBalance,
  topUpCustomerDepositInTx,
  transactionDepositInfo,
} from '@/lib/services/customer-deposit-service'
import { getPaymentMethodForDebt, PosShiftError, requireCashierShiftForPos } from '@/lib/services/pos-debt-service'

export const dynamic = 'force-dynamic'

/**
 * Saldo Deposit Pelanggan di cabang POS (Tahap 4b) — tanda "Deposit Rp X" di kasir. Dengan
 * `?transactionId=` ikut dikembalikan bagian deposit nota itu, untuk baris "Dibayar dari deposit" di struk.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Semua pengguna POS yang login boleh melihat saldo (tanda di layar bayar); mengisi butuh debt.pay.
  const gate = await getAuth()
  if (!gate) return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })

  const { id } = await params
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID pelanggan tidak valid' }, { status: 400 })
  const trxParam = req.nextUrl.searchParams.get('transactionId')
  if (trxParam !== null && !/^\d+$/.test(trxParam)) {
    return NextResponse.json({ error: 'ID transaksi tidak valid' }, { status: 400 })
  }

  try {
    const branchId = getPosBranchId(gate, await cookies())
    const balance = await customerDepositBalance(db, Number(id), branchId)
    const info = trxParam !== null ? await transactionDepositInfo(db, Number(trxParam)) : null
    return NextResponse.json({ balance, transactionApplied: info?.applied ?? 0 })
  } catch (error: unknown) {
    console.error('GET /api/pos/customers/[id]/deposit error:', error)
    return NextResponse.json({ error: 'Gagal memuat saldo deposit' }, { status: 500 })
  }
}

const topUpSchema = z.object({
  amount: z.number().int('Nominal harus berupa bilangan bulat').positive('Nominal harus lebih dari 0'),
  paymentMethodId: z.number().int('Metode pembayaran tidak valid').positive('Metode pembayaran tidak valid'),
  note: z.string().trim().max(255, 'Keterangan maksimal 255 karakter').optional(),
})

/**
 * "Isi Deposit" dari menu Piutang kasir (Tahap 4b; owner 5 Des: semua kasir yang bergabung di shift).
 * Sama dengan Back Office: uang melunasi nota terbuka pelanggan di cabang ini dulu (tertua), sisanya jadi
 * saldo deposit. Uangnya menempel ke shift kasir sehingga ikut laci/settlement.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requirePermission('debt.pay')
  if (gate instanceof NextResponse) return gate
  const payload = gate

  try {
    const { id } = await params
    if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'ID pelanggan tidak valid' }, { status: 400 })
    const customerId = Number(id)

    const body = await req.json().catch(() => null)
    const parsed = topUpSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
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

    const method = await getPaymentMethodForDebt(parsed.data.paymentMethodId)
    if (!method) return NextResponse.json({ error: 'Metode pembayaran tidak ditemukan' }, { status: 400 })

    const branchId = getPosBranchId(payload, await cookies())
    const shiftId = await requireCashierShiftForPos(branchId, payload.userId)

    const result = await db.transaction((tx) =>
      topUpCustomerDepositInTx(tx, {
        customerId,
        branchId,
        amount: parsed.data.amount,
        paymentMethodId: method.id,
        methodType: method.type,
        shiftId,
        note: parsed.data.note || null,
        userId: payload.userId,
      })
    )
    return NextResponse.json(result, { status: 201 })
  } catch (error: unknown) {
    if (error instanceof PosShiftError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof CustomerDepositError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    console.error('POST /api/pos/customers/[id]/deposit error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat mengisi deposit' }, { status: 500 })
  }
}
