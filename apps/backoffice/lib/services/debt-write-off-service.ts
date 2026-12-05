import { db, customerDebts, customerDebtWriteOffs, eq, and, inArray } from '../db'
import { applyDepositToOpenDebtsInTx, debtStatusAfterCover } from './customer-deposit-service'
import type { Tx } from '../stock-adjustment'

/**
 * Putihkan sisa piutang pelanggan jadi beban (Tahap 3, spec docs/work/specs/2026-12-04-putihkan-piutang-design.md).
 *
 * Keputusan owner 4 Des: hanya Owner/GM, alasan wajib, batasnya = seluruh sisa nota itu (bukan nominal tetap).
 * Nota yang diputihkan tertutup (status 'PAID', sisa 0); bagian yang diputihkan disimpan di
 * `customer_debts.written_off_amount` dan dicatat di buku `customer_debt_write_offs` untuk Laba Rugi.
 */

export const WRITE_OFF_ROLES = ['OWNER', 'GM']

export class DebtWriteOffError extends Error {
  constructor(
    public readonly code: 'DEBT_NOT_FOUND' | 'DEBT_CHANGED' | 'NOTHING_TO_WRITE_OFF' | 'WRITE_OFF_NOT_FOUND' | 'ALREADY_VOIDED' | 'CUT_BY_RETURN' | 'DEBT_VOIDED',
    message: string,
  ) {
    super(message)
    this.name = 'DebtWriteOffError'
  }
}

export type WriteOffInput = {
  customerId: number
  debtIds: number[]
  reason: string
  userId: number
}

/**
 * Putihkan seluruh sisa tiap nota terpilih. Dipanggil di dalam transaksi DB yang sama dengan
 * pembayaran (pilihan "Simpan & putihkan sisanya") atau sendiri (tombol "Putihkan nota dicentang").
 * Nota yang sisanya sudah 0 sesudah pembayaran dilewati.
 */
export async function writeOffDebtsInTx(tx: Tx, input: WriteOffInput) {
  const reason = input.reason.trim()
  const ids = [...new Set(input.debtIds)]
  const rows = await tx
    .select({
      id: customerDebts.id,
      customerId: customerDebts.customerId,
      branchId: customerDebts.branchId,
      totalAmount: customerDebts.totalAmount,
      paidAmount: customerDebts.paidAmount,
      remainingAmount: customerDebts.remainingAmount,
      writtenOffAmount: customerDebts.writtenOffAmount,
      status: customerDebts.status,
    })
    .from(customerDebts)
    .where(inArray(customerDebts.id, ids))
    .for('update')

  if (rows.length !== ids.length || rows.some((r) => r.customerId !== input.customerId)) {
    throw new DebtWriteOffError('DEBT_NOT_FOUND', 'Nota tidak ditemukan untuk pelanggan ini')
  }
  if (rows.some((r) => r.status === 'VOIDED')) {
    throw new DebtWriteOffError('DEBT_CHANGED', 'Ada nota yang sudah dibatalkan. Muat ulang halaman.')
  }

  const targets = rows.filter((r) => r.status !== 'PAID' && r.remainingAmount > 0)
  const written: { debtId: number; amount: number }[] = []
  for (const r of targets) {
    await tx.insert(customerDebtWriteOffs).values({
      debtId: r.id,
      customerId: r.customerId,
      branchId: r.branchId,
      kind: 'WRITE_OFF',
      amount: r.remainingAmount,
      reason,
      createdBy: input.userId,
    })
    await tx
      .update(customerDebts)
      .set({
        writtenOffAmount: r.writtenOffAmount + r.remainingAmount,
        remainingAmount: 0,
        status: 'PAID',
      })
      .where(eq(customerDebts.id, r.id))
    written.push({ debtId: r.id, amount: r.remainingAmount })
  }

  return { count: written.length, total: written.reduce((n, w) => n + w.amount, 0), written }
}

export async function writeOffDebts(input: WriteOffInput) {
  return db.transaction(async (tx) => {
    const result = await writeOffDebtsInTx(tx, input)
    if (result.count === 0) {
      throw new DebtWriteOffError('NOTHING_TO_WRITE_OFF', 'Nota yang dicentang tidak punya sisa untuk diputihkan. Muat ulang halaman.')
    }
    return result
  })
}

/**
 * Batalkan satu pemutihan (Owner/GM, beralasan): sisanya kembali jadi piutang nota itu.
 * Ditolak bila sebagian sudah terpotong retur — batalkan returnya dulu supaya angka tetap jujur.
 */
export async function voidWriteOff(input: { customerId: number; writeOffId: number; reason: string; userId: number }) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(customerDebtWriteOffs)
      .where(and(eq(customerDebtWriteOffs.id, input.writeOffId), eq(customerDebtWriteOffs.customerId, input.customerId)))
      .for('update')
      .limit(1)
    if (!row || row.kind !== 'WRITE_OFF') {
      throw new DebtWriteOffError('WRITE_OFF_NOT_FOUND', 'Catatan pemutihan tidak ditemukan')
    }
    if (row.voidedAt) throw new DebtWriteOffError('ALREADY_VOIDED', 'Pemutihan ini sudah dibatalkan')

    const [debt] = await tx
      .select()
      .from(customerDebts)
      .where(eq(customerDebts.id, row.debtId))
      .for('update')
      .limit(1)
    if (!debt) throw new DebtWriteOffError('DEBT_NOT_FOUND', 'Nota tidak ditemukan')
    if (debt.status === 'VOIDED') throw new DebtWriteOffError('DEBT_VOIDED', 'Nota ini sudah dibatalkan')
    if (debt.writtenOffAmount < row.amount) {
      throw new DebtWriteOffError(
        'CUT_BY_RETURN',
        'Sebagian pemutihan ini sudah terpotong retur barang. Batalkan returnya dulu bila memang perlu.',
      )
    }

    const remainingAmount = debt.remainingAmount + row.amount
    await tx
      .update(customerDebts)
      .set({
        writtenOffAmount: debt.writtenOffAmount - row.amount,
        remainingAmount,
        status: debtStatusAfterCover(remainingAmount, debt.paidAmount, debt.depositAppliedAmount),
      })
      .where(eq(customerDebts.id, debt.id))
    await tx
      .update(customerDebtWriteOffs)
      .set({ voidedAt: new Date(), voidedBy: input.userId, voidReason: input.reason.trim() })
      .where(eq(customerDebtWriteOffs.id, row.id))
    // Deposit Pelanggan 4b: nota yang terbuka lagi langsung dibayar dari saldo deposit bila ada.
    if (debt.branchId != null) {
      await applyDepositToOpenDebtsInTx(tx, { customerId: debt.customerId, branchId: debt.branchId, userId: input.userId })
    }

    return { debtId: debt.id, amount: row.amount, remainingAmount }
  })
}
