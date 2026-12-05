import { db, debtPayments, customerDebts, customerDepositEntries, customers, paymentMethods, transactions, users, eq, and, inArray, isNull } from '@/lib/db'
import type { ShiftDebtPaymentReceived } from '@petshop/shared'

export interface ShiftDebtCash {
  payments: ShiftDebtPaymentReceived[]
  /** Hanya pelunasan tunai — inilah yang menambah isi laci dan masuk rekonsiliasi. */
  totalCash: number
}

// Pelunasan piutang yang diterima selama satu shift. Yang sudah di-void diabaikan agar
// pembatalan otomatis mengurangi kas yang harus ada, tanpa perlu koreksi manual.
export async function getShiftDebtCash(
  runner: Pick<typeof db, 'select'>,
  shiftId: number
): Promise<ShiftDebtCash> {
  const rows = await runner
    .select({
      createdAt: debtPayments.createdAt,
      amount: debtPayments.amount,
      paymentMethodName: paymentMethods.name,
      paymentMethodType: paymentMethods.type,
      customerName: customers.name,
      trxNumber: transactions.trxNumber,
      receivedByName: users.name,
    })
    .from(debtPayments)
    .innerJoin(paymentMethods, eq(debtPayments.paymentMethodId, paymentMethods.id))
    .innerJoin(customerDebts, eq(debtPayments.debtId, customerDebts.id))
    .leftJoin(customers, eq(customerDebts.customerId, customers.id))
    // Hutang bisa dicatat manual tanpa transaksi, jadi nota tidak selalu ada.
    .leftJoin(transactions, eq(customerDebts.transactionId, transactions.id))
    .leftJoin(users, eq(debtPayments.createdBy, users.id))
    .where(and(eq(debtPayments.shiftId, shiftId), isNull(debtPayments.voidedAt)))
    .orderBy(debtPayments.createdAt)

  // Isi Deposit Pelanggan (Tahap 4a) juga uang nyata yang diterima di shift ini (pengembalian 4c = keluar). Ditampilkan sebagai
  // baris "Isi deposit" di daftar pelunasan supaya laci, struk settlement, dan Riwayat Shift ikut benar.
  const depositRows = await runner
    .select({
      createdAt: customerDepositEntries.createdAt,
      amount: customerDepositEntries.amount,
      kind: customerDepositEntries.kind,
      paymentMethodName: paymentMethods.name,
      paymentMethodType: paymentMethods.type,
      customerName: customers.name,
      receivedByName: users.name,
    })
    .from(customerDepositEntries)
    .innerJoin(paymentMethods, eq(customerDepositEntries.paymentMethodId, paymentMethods.id))
    .leftJoin(customers, eq(customerDepositEntries.customerId, customers.id))
    .leftJoin(users, eq(customerDepositEntries.createdBy, users.id))
    .where(and(
      eq(customerDepositEntries.shiftId, shiftId),
      inArray(customerDepositEntries.kind, ['TOPUP', 'REFUND']),
      isNull(customerDepositEntries.voidedAt),
    ))

  const merged = [
    ...rows.map((r) => ({ ...r, isDeposit: false })),
    // Pengembalian deposit (Tahap 4c) = uang keluar: nominal negatif sehingga laci berkurang.
    ...depositRows.map(({ kind, ...r }) => ({
      ...r,
      trxNumber: (kind === 'REFUND' ? 'Kembali deposit' : 'Isi deposit') as string | null,
      isDeposit: true,
    })),
  ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

  let totalCash = 0
  const payments: ShiftDebtPaymentReceived[] = merged.map((r) => {
    const isCash = r.paymentMethodType === 'CASH'
    const amount = Number(r.amount)
    if (isCash) totalCash += amount
    return {
      createdAt: r.createdAt,
      amount,
      paymentMethodName: r.paymentMethodName,
      isCash,
      customerName: r.customerName ?? null,
      trxNumber: r.trxNumber ?? null,
      receivedByName: r.receivedByName ?? null,
      ...(r.isDeposit ? { isDeposit: true } : {}),
    }
  })

  return { payments, totalCash }
}
