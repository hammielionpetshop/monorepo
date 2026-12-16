import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { verifyAccessToken } from '@/lib/auth'
import { db, customerDebts, debtPayments, paymentMethods, eq, and, notInArray, asc } from '@/lib/db'
import { findOpenShiftId, resolveShiftId } from '@/lib/services/shift-resolver'
import { BranchDrawerError } from '@/lib/services/branch-drawer-service'
import { driverMoneyAnswerSchema, driverMoneyQuestionResponse } from '@/lib/driver-money-answer'
import { recordDriverMoneyAnswer, requireDriverMoneyAnswer } from '@/lib/services/driver-money-marks'
import { proofPhotoUrlSchema } from '@/lib/proof-photo'
import { alokasiPembayaranHutang, pickSelectedDebts } from '@/lib/debt-payment-alloc'
import { DebtWriteOffError, WRITE_OFF_ROLES, writeOffDebtsInTx } from '@/lib/services/debt-write-off-service'
import { CustomerDepositError, topUpCustomerDepositInTx } from '@/lib/services/customer-deposit-service'

export const dynamic = 'force-dynamic'

const IDR = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const paySchema = z.object({
  amount: z.number().int('Nominal harus berupa bilangan bulat').positive('Nominal harus lebih dari 0'),
  paymentMethodId: z.number().int('Metode pembayaran tidak valid').positive('Metode pembayaran tidak valid'),
  note: z.string().trim().max(255, 'Keterangan maksimal 255 karakter').optional(),
  proofPhotoUrl: proofPhotoUrlSchema,
  // Layar kerja Laporan Piutang: hanya nota yang dicentang. Kosong = semua hutang aktif (FIFO).
  debtIds: z
    .array(z.number().int('Nota tidak valid').positive('Nota tidak valid'))
    .min(1, 'Centang minimal satu nota')
    .max(500, 'Terlalu banyak nota sekaligus')
    .optional(),
  // Tahap 3: "Simpan & putihkan sisanya" — sisa nota dicentang sesudah pembayaran jadi beban (Owner/GM).
  writeOffRemainder: z
    .object({ reason: z.string().trim().min(1, 'Alasan pemutihan wajib diisi').max(255, 'Alasan maksimal 255 karakter') })
    .optional(),
  // Tahap 4a deposit: uang melebihi nota dicentang → lunasi nota terbuka lain cabang ini (tertua), sisanya
  // jadi deposit cabang itu. Wajib dengan debtIds; semua nota dicentang harus dari cabang ini.
  overpayToDeposit: z
    .object({ branchId: z.number().int('Cabang tidak valid').positive('Cabang tidak valid') })
    .optional(),
  driverMoney: driverMoneyAnswerSchema,
})

const GLOBAL_ROLES = ['OWNER', 'GM']

const activeColumns = {
  id: customerDebts.id,
  transactionId: customerDebts.transactionId,
  branchId: customerDebts.branchId,
  createdAt: customerDebts.createdAt,
  totalAmount: customerDebts.totalAmount,
  paidAmount: customerDebts.paidAmount,
  remainingAmount: customerDebts.remainingAmount,
  status: customerDebts.status,
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('accessToken')?.value
    const payload = token ? await verifyAccessToken(token) : null
    if (!payload) {
      return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
    }

    const contentType = req.headers.get('content-type')
    if (!contentType?.includes('application/json')) {
      return NextResponse.json({ error: 'Content-Type harus application/json' }, { status: 415 })
    }

    const { id } = await params
    if (!/^\d+$/.test(id)) {
      return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    }
    const customerId = Number(id)

    let body: unknown
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Format request tidak valid' }, { status: 400 })
    }

    const parsed = paySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 })
    }
    const { amount, paymentMethodId, note, proofPhotoUrl, debtIds, writeOffRemainder, overpayToDeposit, driverMoney } = parsed.data
    const isGlobal = GLOBAL_ROLES.includes(payload.role)
    if (writeOffRemainder) {
      if (!WRITE_OFF_ROLES.includes(payload.role)) {
        return NextResponse.json({ error: 'Hanya Owner/GM yang boleh memutihkan piutang' }, { status: 403 })
      }
      if (!debtIds) {
        return NextResponse.json({ error: 'Pemutihan hanya untuk nota yang dicentang' }, { status: 400 })
      }
    }
    if (overpayToDeposit) {
      if (!debtIds) {
        return NextResponse.json({ error: 'Kelebihan ke deposit hanya untuk nota yang dicentang' }, { status: 400 })
      }
      if (writeOffRemainder) {
        return NextResponse.json({ error: 'Uang lebih tidak bisa sekaligus memutihkan sisa' }, { status: 400 })
      }
      if (!isGlobal && overpayToDeposit.branchId !== payload.branchId) {
        return NextResponse.json({ error: 'Deposit cabang lain tidak bisa diisi dari akun ini' }, { status: 403 })
      }
    }

    // Validasi & penentuan shift dilakukan sebelum transaksi DB dibuka: resolveShiftId
    // membuka transaksinya sendiri, jadi tidak boleh dipanggil sambil memegang lock baris.
    const allActive = await db
      .select(activeColumns)
      .from(customerDebts)
      .where(and(eq(customerDebts.customerId, customerId), notInArray(customerDebts.status, ['PAID', 'VOIDED'])))
      .orderBy(asc(customerDebts.createdAt), asc(customerDebts.id))

    let active = allActive
    if (debtIds) {
      const picked = pickSelectedDebts(allActive, debtIds)
      if (picked.missingIds.length > 0) {
        return NextResponse.json(
          { error: 'Ada nota yang sudah lunas atau berubah. Muat ulang halaman.' },
          { status: 409 }
        )
      }
      // Karyawan cabang hanya boleh melunasi nota cabangnya sendiri (hutang lama tanpa cabang
      // tetap boleh, mengikuti Laporan Piutang yang menampilkannya untuk Owner/GM saja).
      if (!isGlobal && picked.selected.some((d) => d.branchId !== payload.branchId)) {
        return NextResponse.json({ error: 'Nota cabang lain tidak bisa dilunasi dari akun ini' }, { status: 403 })
      }
      active = picked.selected
    }

    if (active.length === 0) {
      return NextResponse.json({ error: 'Tidak ada hutang aktif untuk dilunasi' }, { status: 400 })
    }

    const totalOutstanding = active.reduce((sum, d) => sum + d.remainingAmount, 0)
    if (overpayToDeposit && active.some((d) => d.branchId !== overpayToDeposit.branchId)) {
      return NextResponse.json({ error: 'Uang lebih hanya bisa jadi deposit bila semua nota dicentang dari cabang yang sama' }, { status: 400 })
    }
    if (amount > totalOutstanding && !overpayToDeposit) {
      return NextResponse.json(
        { error: `Nominal melebihi total ${debtIds ? 'nota yang dicentang' : 'hutang'} (${IDR.format(totalOutstanding)})` },
        { status: 400 }
      )
    }

    const [method] = await db
      .select({ id: paymentMethods.id, type: paymentMethods.type })
      .from(paymentMethods)
      .where(eq(paymentMethods.id, paymentMethodId))
      .limit(1)
    if (!method) {
      return NextResponse.json({ error: 'Metode pembayaran tidak ditemukan' }, { status: 400 })
    }

    // Cabang penerima uang per baris: cabang asal hutang, atau cabang user bila hutang lama
    // belum bercabang. Pelunasan tunai wajib menempel ke shift; buka shift BACKOFFICE bila
    // cabang itu belum menjalankan shift. Non-tunai hanya menempel bila ada shift terbuka.
    const activeById = new Map(active.map((d) => [d.id, d]))
    const preAlloc = alokasiPembayaranHutang(active, amount)
    const touchedBranches = new Set<number>()
    if (overpayToDeposit && amount > totalOutstanding) touchedBranches.add(overpayToDeposit.branchId)
    for (const a of preAlloc.alokasi) {
      const debt = activeById.get(a.debtId)
      if (debt) touchedBranches.add(debt.branchId ?? payload.branchId)
    }

    const shiftByBranch = new Map<number, number | null>()
    try {
      for (const branchId of touchedBranches) {
        const shiftId = method.type === 'CASH'
          ? await resolveShiftId(branchId, payload.userId)
          : await findOpenShiftId(db, branchId)
        shiftByBranch.set(branchId, shiftId)
      }
    } catch (e) {
      if (e instanceof BranchDrawerError) {
        return NextResponse.json({ error: e.message }, { status: e.status })
      }
      throw e
    }

    const result = await db.transaction(async (trx) => {
      const locked = await trx
        .select(activeColumns)
        .from(customerDebts)
        .where(and(eq(customerDebts.customerId, customerId), notInArray(customerDebts.status, ['PAID', 'VOIDED'])))
        .orderBy(asc(customerDebts.createdAt), asc(customerDebts.id))
        .for('update')

      let lockedTarget = locked
      if (debtIds) {
        const picked = pickSelectedDebts(locked, debtIds)
        if (picked.missingIds.length > 0) throw new Error('SELECTED_DEBT_CHANGED')
        lockedTarget = picked.selected
      }

      const outstandingNow = lockedTarget.reduce((sum, d) => sum + d.remainingAmount, 0)
      if (amount > outstandingNow && !overpayToDeposit) throw new Error('AMOUNT_EXCEEDS_REMAINING')
      const excess = overpayToDeposit ? Math.max(0, amount - outstandingNow) : 0
      if (excess > 0 && !shiftByBranch.has(overpayToDeposit!.branchId)) throw new Error('SHIFT_RESOLUTION_STALE')

      const { alokasi } = alokasiPembayaranHutang(lockedTarget, amount - excess)
      if (alokasi.length === 0) throw new Error('NO_ACTIVE_DEBT')

      const lockedById = new Map(locked.map((d) => [d.id, d]))
      const hits = await requireDriverMoneyAnswer(
        trx, customerId, alokasi.map((a) => ({ debtId: a.debtId, transactionId: lockedById.get(a.debtId)?.transactionId ?? null, amount: a.bayar })), driverMoney,
      )
      const payments = []
      for (const a of alokasi) {
        const debt = lockedById.get(a.debtId)
        if (!debt) throw new Error('SHIFT_RESOLUTION_STALE')
        const branchId = debt.branchId ?? payload.branchId
        if (!shiftByBranch.has(branchId)) throw new Error('SHIFT_RESOLUTION_STALE')

        const [createdPayment] = await trx
          .insert(debtPayments)
          .values({
            debtId: a.debtId,
            branchId,
            shiftId: shiftByBranch.get(branchId) ?? null,
            amount: a.bayar,
            paymentMethodId,
            note: note ?? null,
            // Satu foto bukti untuk seluruh baris pelunasan sekaligus ini (non-tunai saja).
            proofPhotoUrl: method.type === 'CASH' ? null : proofPhotoUrl ?? null,
            createdBy: payload.userId,
          })
          .returning()

        await trx
          .update(customerDebts)
          .set({
            paidAmount: a.paidAmountBaru,
            remainingAmount: a.remainingAmountBaru,
            status: a.statusBaru,
          })
          .where(eq(customerDebts.id, a.debtId))

        payments.push(createdPayment)
      }
      await recordDriverMoneyAnswer(trx, hits, payments, driverMoney, { userId: payload.userId, branchId: payload.branchId })

      const deposit = excess > 0
        ? await topUpCustomerDepositInTx(trx, {
            customerId,
            branchId: overpayToDeposit!.branchId,
            amount: excess,
            paymentMethodId,
            methodType: method.type,
            shiftId: shiftByBranch.get(overpayToDeposit!.branchId) ?? null,
            note: note ?? null,
            proofPhotoUrl: proofPhotoUrl ?? null,
            userId: payload.userId,
          })
        : null

      const writeOff = writeOffRemainder && debtIds
        ? await writeOffDebtsInTx(trx, { customerId, debtIds, reason: writeOffRemainder.reason, userId: payload.userId })
        : null

      return {
        writtenOffCount: writeOff?.count ?? 0,
        // Kelebihan: nota terbuka lain cabang itu yang ikut dilunasi + yang masuk saldo deposit.
        otherDebtsPaid: deposit?.paidToDebts ?? 0,
        deposited: deposit?.deposited ?? 0,
        depositBalance: deposit?.balance ?? null,
        writtenOffTotal: writeOff?.total ?? 0,
        totalPaid: alokasi.reduce((sum, a) => sum + a.bayar, 0),
        settledCount: alokasi.filter((a) => a.statusBaru === 'PAID').length,
        touchedCount: alokasi.length,
        debts: alokasi.map((a) => ({
          id: a.debtId,
          paidAmount: a.paidAmountBaru,
          remainingAmount: a.remainingAmountBaru,
          status: a.statusBaru,
        })),
        payments,
      }
    })

    return NextResponse.json(result, { status: 201 })
  } catch (error: unknown) {
    const question = driverMoneyQuestionResponse(error)
    if (question) return question
    if (error instanceof DebtWriteOffError) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    if (error instanceof CustomerDepositError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    if (error instanceof Error) {
      if (error.message === 'AMOUNT_EXCEEDS_REMAINING') {
        return NextResponse.json(
          { error: 'Total hutang berubah, nominal kini melebihi sisa. Muat ulang halaman.' },
          { status: 409 }
        )
      }
      if (error.message === 'SELECTED_DEBT_CHANGED') {
        return NextResponse.json(
          { error: 'Ada nota yang sudah lunas atau berubah. Muat ulang halaman.' },
          { status: 409 }
        )
      }
      if (error.message === 'NO_ACTIVE_DEBT') {
        return NextResponse.json({ error: 'Tidak ada hutang aktif untuk dilunasi' }, { status: 400 })
      }
      if (error.message === 'SHIFT_RESOLUTION_STALE') {
        return NextResponse.json({ error: 'Data hutang berubah saat diproses, coba lagi' }, { status: 409 })
      }
    }
    console.error('POST /api/bo/customers/[id]/debts/pay-bulk error:', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat mencatat pembayaran hutang' }, { status: 500 })
  }
}
