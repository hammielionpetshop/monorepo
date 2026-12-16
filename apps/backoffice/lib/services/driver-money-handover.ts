import {
  db, auditLogs, customerDepositEntries, debtPayments, driverMoneyHandoverReports, driverMoneyReceiptLines, driverMoneyReceipts, shifts, and, asc, eq, inArray, isNull, sql,
} from '@/lib/db'
import { DepositError } from './deposit-error'
import { handoverReportOf } from './driver-money'
import { utcIso } from './driver-money-source'
import {
  HANDOVER_NOTE_MAX, HANDOVER_NOTE_MIN, type HandoverReportKind, type PendingHandover,
} from './driver-money-rules'
import { requireCashierShiftForPos } from './pos-debt-service'

// Uang driver yang diserahkan Finance ke cabang (spec docs/work/specs/2026-12-16-uang-driver-per-nota-design.md). Piutangnya sudah
// lunas saat Finance menyerahkan; di sini uangnya baru masuk hitungan laci saat kasir menerima. Tutup shift ditahan sampai tiap
// serahan diterima atau dilaporkan di shift itu, supaya uang fisik di laci selalu sama dengan catatan.

type Executor = Pick<typeof db, 'execute'>
export type HandoverActor = { userId: number; branchId: number }

/** Serahan ke cabang ini yang belum diterima kasir. `report` = laporan terakhir di `shiftId` (shift lain harus menjawab lagi). */
export async function listPendingHandovers(executor: Executor, branchId: number, shiftId: number | null): Promise<PendingHandover[]> {
  const rows = (await executor.execute(sql`
    SELECT r.id, r.receipt_number, r.received_amount, r.carrier_name, r.note, r.created_at, u.name AS handed_by_name,
      (SELECT json_agg(json_build_object('trxNumber', l.trx_number, 'store', l.store, 'cash', l.cash_amount) ORDER BY l.id)
        FROM petshop.driver_money_receipt_lines l WHERE l.receipt_id = r.id AND l.released_at IS NULL) AS notes,
      (SELECT json_build_object('kind', p.kind, 'note', p.note, 'byName', pu.name, 'at', p.reported_at)
        FROM petshop.driver_money_handover_reports p JOIN petshop.users pu ON pu.id = p.reported_by
        WHERE p.receipt_id = r.id AND p.shift_id = ${shiftId}::int ORDER BY p.id DESC LIMIT 1) AS report
    FROM petshop.driver_money_receipts r
    LEFT JOIN petshop.users u ON u.id = r.created_by
    WHERE r.status = 'ACTIVE' AND r.handover_branch_id = ${branchId} AND r.handover_accepted_at IS NULL
    ORDER BY r.created_at, r.id`)) as Record<string, unknown>[]
  return rows.map((r) => ({
    id: Number(r.id), receiptNumber: String(r.receipt_number), amount: Number(r.received_amount),
    carrierName: (r.carrier_name as string | null) ?? null, handedByName: (r.handed_by_name as string | null) ?? null,
    handedAt: utcIso(r.created_at)!, financeNote: (r.note as string | null) ?? null,
    notes: ((typeof r.notes === 'string' ? JSON.parse(r.notes) : r.notes) as PendingHandover['notes'] | null ?? [])
      .map((n) => ({ trxNumber: n.trxNumber, store: n.store, cash: Number(n.cash) })),
    report: handoverReportOf(r.report),
  }))
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** Kunci serahan lalu shift kasir. Tutup shift memakai kunci shift yang sama, jadi uang tidak masuk ke shift yang sedang ditutup. */
async function lockForCashier(tx: Tx, receiptId: number, shiftId: number, branchId: number) {
  const [receipt] = await tx.select().from(driverMoneyReceipts).where(eq(driverMoneyReceipts.id, receiptId)).for('update')
  if (!receipt || receipt.handoverBranchId !== branchId) throw new DepositError('Uang driver ini tidak ditemukan di cabang Anda — muat ulang', 404)
  if (receipt.status !== 'ACTIVE') throw new DepositError('Serahan ini sudah dibatalkan Finance — muat ulang', 409)
  if (receipt.handoverAcceptedAt != null) throw new DepositError('Uang ini sudah diterima kasir — muat ulang', 409)
  const [shift] = await tx.select({ status: shifts.status }).from(shifts).where(eq(shifts.id, shiftId)).for('update')
  if (shift?.status !== 'OPEN') throw new DepositError('Shift sudah ditutup — muat ulang', 409)
  return receipt
}

/** Kasir menerima uang fisik: pelunasan notanya menempel ke shift ini sehingga kas yang harus ada ikut naik. */
export async function acceptDriverMoneyHandover(input: { receiptId: number; countedAmount: number }, actor: HandoverActor) {
  const shiftId = await requireCashierShiftForPos(actor.branchId, actor.userId)
  return db.transaction(async (tx) => {
    const receipt = await lockForCashier(tx, input.receiptId, shiftId, actor.branchId)
    if (input.countedAmount !== receipt.receivedAmount) {
      throw new DepositError('Hitungan Anda tidak sama dengan uang yang diserahkan Finance. Hitung lagi. Bila tetap beda, jangan masukkan uangnya ke laci dan tekan "Jumlah tidak cocok".', 409, 'MISMATCH')
    }
    const lines = await tx.select({ debtPaymentId: driverMoneyReceiptLines.debtPaymentId, depositEntryId: driverMoneyReceiptLines.depositEntryId }).from(driverMoneyReceiptLines)
      .where(and(eq(driverMoneyReceiptLines.receiptId, receipt.id), isNull(driverMoneyReceiptLines.releasedAt)))
      .orderBy(asc(driverMoneyReceiptLines.id))
    const paymentIds = lines.flatMap((l) => (l.debtPaymentId == null ? [] : [l.debtPaymentId]))
    const entryIds = lines.flatMap((l) => (l.depositEntryId == null ? [] : [l.depositEntryId]))
    const attached = [
      ...(paymentIds.length ? await tx.update(debtPayments).set({ shiftId })
        .where(and(inArray(debtPayments.id, paymentIds), isNull(debtPayments.voidedAt), isNull(debtPayments.shiftId)))
        .returning({ amount: debtPayments.amount }) : []),
      ...(entryIds.length ? await tx.update(customerDepositEntries).set({ shiftId })
        .where(and(inArray(customerDepositEntries.id, entryIds), isNull(customerDepositEntries.voidedAt), isNull(customerDepositEntries.shiftId)))
        .returning({ amount: customerDepositEntries.amount }) : []),
    ]
    // Penjaga terakhir: yang masuk hitungan laci harus persis uang yang dihitung kasir.
    if (attached.reduce((a, p) => a + p.amount, 0) !== receipt.receivedAmount) {
      throw new DepositError('Catatan pelunasan serahan ini berubah — minta Finance memeriksa Uang Driver', 409)
    }
    const now = new Date()
    await tx.update(driverMoneyReceipts)
      .set({ handoverShiftId: shiftId, handoverAcceptedBy: actor.userId, handoverAcceptedAt: now })
      .where(eq(driverMoneyReceipts.id, receipt.id))
    await tx.insert(auditLogs).values({
      branchId: actor.branchId, userId: actor.userId, action: 'DRIVER_MONEY_HANDOVER_ACCEPT', tableName: 'driver_money_receipts',
      recordId: String(receipt.id), newData: JSON.stringify({ receiptNumber: receipt.receiptNumber, amount: receipt.receivedAmount, shiftId }),
    })
    return { receiptNumber: receipt.receiptNumber, amount: receipt.receivedAmount }
  })
}

/** Kasir melaporkan uangnya belum sampai / jumlahnya beda. Laci tidak berubah; Finance melihat laporannya di Uang Driver. */
export async function reportDriverMoneyHandover(input: { receiptId: number; kind: HandoverReportKind; note: string }, actor: HandoverActor) {
  const note = input.note.trim().slice(0, HANDOVER_NOTE_MAX)
  if (note.length < HANDOVER_NOTE_MIN) throw new DepositError(`Laporan wajib diisi, minimal ${HANDOVER_NOTE_MIN} huruf`)
  const shiftId = await requireCashierShiftForPos(actor.branchId, actor.userId)
  return db.transaction(async (tx) => {
    const receipt = await lockForCashier(tx, input.receiptId, shiftId, actor.branchId)
    await tx.insert(driverMoneyHandoverReports).values({ receiptId: receipt.id, shiftId, kind: input.kind, note, reportedBy: actor.userId })
    await tx.insert(auditLogs).values({
      branchId: actor.branchId, userId: actor.userId, action: 'DRIVER_MONEY_HANDOVER_REPORT', tableName: 'driver_money_receipts',
      recordId: String(receipt.id), newData: JSON.stringify({ receiptNumber: receipt.receiptNumber, kind: input.kind, note, shiftId }),
    })
    return { receiptNumber: receipt.receiptNumber }
  })
}
