import { db, auditLogs, driverMoneyMarks, sql } from '@/lib/db'
import { lockCustomerDeposit } from './customer-deposit-service'
import { DepositError } from './deposit-error'
import { CORRECTION_REASON_MIN, depositLeftoverProblem, spreadCash, type CashReceiptLine, type StoreDeposit } from './driver-money-rules'
import { openStoreDeposits } from './driver-money-source'
import { oldNotesOf, type OldNote } from './driver-money-corrections'
import { audit, receiveCashParts, type DriverMoneyActor } from './driver-money'

// Titipan toko untuk nota lama (spec docs/work/specs/2026-12-16-kunci-piutang-lewat-driver-design.md §Tahap 2). Driver mencatat uang yang
// dititip toko di luar tagihan nota yang diantar (logistics.store_deposits). Finance menerimanya di sini: nota tertua dulu, sisanya
// Deposit Pelanggan. Sejak Tahap 2 titipan tidak lagi diperiksa di HRIS lalu dicatat ulang sebagai Isi Deposit.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`
const wholeRupiah = (n: number) => Number.isInteger(n) && n >= 0

/** Titipan yang siap diubah: dikunci, masih terbuka, dan tripnya sudah Selesai. */
async function lockStoreDeposit(tx: Tx, id: number, actor: DriverMoneyActor) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`store_deposit:${id}`}))`)
  const [deposit] = await openStoreDeposits(tx, { depositId: id })
  if (!deposit) throw new DepositError('Titipan ini sudah diterima atau ditutup — muat ulang', 409)
  if (!deposit.tripDone) throw new DepositError('Trip belum Selesai — minta driver menyelesaikan trip (Sampai Garasi) dulu', 409)
  if (actor.branchScope !== 'ALL' && !deposit.branches.some((b) => b.id === actor.branchId)) {
    throw new DepositError('Titipan cabang lain — minta Finance pusat', 403)
  }
  return deposit
}

export type StoreDepositOptions = { notes: OldNote[]; carried: OldNote[] }

/** Nota terbuka toko itu, tertua dulu. `carried` = uangnya sendiri masih dibawa driver, jadi belum bisa dibayar titipan ini. */
export async function storeDepositOptions(id: number, actor: DriverMoneyActor): Promise<StoreDepositOptions> {
  const [deposit] = await openStoreDeposits(db, { depositId: id })
  if (!deposit) throw new DepositError('Titipan ini sudah diterima atau ditutup — muat ulang', 409)
  const { notes, carried } = await oldNotesOf(db, deposit.customerId, null)
  const mine = (n: OldNote) => actor.branchScope === 'ALL' || n.branchId === actor.branchId
  return { notes: notes.filter(mine), carried: carried.filter(mine) }
}

export type ReceiveStoreDepositInput = {
  depositId: number
  /** Uang dari toko (bawaan = catatan driver; beda = alasan wajib) dan uang yang benar-benar dihitung. */
  amount: number
  cash: number
  moneyPlaceId: number | null
  allocations: { debtId: number; amount: number }[]
  /** Cabang Deposit Pelanggan untuk sisanya; wajib hanya bila ada sisa. */
  depositBranchId: number | null
  reason?: string | null
}

export async function receiveStoreDeposit(input: ReceiveStoreDepositInput, actor: DriverMoneyActor) {
  if (!wholeRupiah(input.amount) || input.amount <= 0) throw new DepositError('Uang dari toko harus rupiah bulat lebih dari 0')
  if (!wholeRupiah(input.cash) || input.cash > input.amount) throw new DepositError('Uang dihitung tidak boleh melebihi uang dari toko')
  if (input.allocations.some((a) => !wholeRupiah(a.amount) || a.amount <= 0)) throw new DepositError('Bagian tiap nota harus rupiah bulat lebih dari 0')
  if (new Set(input.allocations.map((a) => a.debtId)).size !== input.allocations.length) throw new DepositError('Nota yang sama terpilih dua kali')
  const allocated = input.allocations.reduce((a, l) => a + l.amount, 0)
  const toDeposit = input.amount - allocated
  if (toDeposit < 0) throw new DepositError(`Pembagian ke nota (${rp(allocated)}) melebihi uangnya (${rp(input.amount)})`)
  const reason = input.reason?.trim().slice(0, 255) || null
  return db.transaction(async (tx) => {
    const titipan = await lockStoreDeposit(tx, input.depositId, actor)
    if (input.amount !== titipan.amount && (reason?.length ?? 0) < CORRECTION_REASON_MIN) {
      throw new DepositError(`Uang dari toko berbeda dengan catatan driver (${rp(titipan.amount)}): alasan wajib diisi (minimal ${CORRECTION_REASON_MIN} huruf)`)
    }
    const depositBranchId = toDeposit > 0 ? input.depositBranchId : null
    if (toDeposit > 0) {
      if (depositBranchId == null || !titipan.branches.some((b) => b.id === depositBranchId)) throw new DepositError('Pilih cabang Deposit Pelanggan untuk sisa uangnya')
      // Deposit dikunci sebelum piutang, sama dengan Isi Deposit.
      await lockCustomerDeposit(tx, titipan.customerId, depositBranchId)
    }
    // Semua piutang terbuka toko ini dikunci: nota baru yang masuk bersamaan tidak boleh hidup bersama depositnya.
    await tx.execute(sql`SELECT id FROM petshop.customer_debts
      WHERE customer_id = ${titipan.customerId} AND status NOT IN ('PAID', 'VOIDED') AND remaining_amount > 0 ORDER BY id FOR UPDATE`)
    const { notes, carried } = await oldNotesOf(tx, titipan.customerId, null)
    const plan = input.allocations.map((a) => {
      const target = notes.find((n) => n.debtId === a.debtId)
      if (!target) throw new DepositError('Salah satu nota sudah lunas, bukan milik toko ini, atau uangnya sendiri masih dibawa driver — muat ulang', 409)
      if (a.amount > target.remaining) throw new DepositError(`Nota ${target.trxNumber}: paling banyak ${rp(target.remaining)}`)
      if (actor.branchScope !== 'ALL' && target.branchId !== actor.branchId) throw new DepositError('Ada nota cabang lain — minta Finance pusat', 403)
      return { target, paid: a.amount }
    })
    if (depositBranchId != null) {
      const paidOf = (debtId: number) => plan.find((p) => p.target.debtId === debtId)?.paid ?? 0
      const problem = depositLeftoverProblem(depositBranchId, [
        ...notes.map((n) => ({ ...n, remaining: n.remaining - paidOf(n.debtId), carried: false })),
        ...carried.map((n) => ({ ...n, carried: true })),
      ])
      if (problem) throw new DepositError(problem, 409)
    }
    // Kurang serah dipotong dari baris terakhir: deposit dulu, lalu nota termuda.
    const parts = spreadCash([...plan.map((p) => ({ ...p })), ...(depositBranchId != null ? [{ target: null, paid: toDeposit }] : [])], input.cash)
    const lines = parts.flatMap(({ target, paid, cash }): CashReceiptLine[] => target == null ? [] : [{
      paymentId: titipan.id, store: titipan.store, transactionId: target.transactionId, trxNumber: target.trxNumber, debtId: target.debtId,
      branchId: target.branchId, paid, cash,
    }])
    const { receipt, summary } = await receiveCashParts(tx, {
      source: 'DEPOSIT', paymentId: titipan.id, store: titipan.store, tripId: titipan.tripId, tripNumber: titipan.tripNumber,
      carrierEmployeeId: titipan.carrierEmployeeId, carrierName: titipan.carrierName, depositTransactionId: null,
    }, {
      lines, moneyPlaceId: input.moneyPlaceId, reason, label: `titipan ${titipan.store} untuk nota lama`,
      deposit: depositBranchId == null ? null : {
        customerId: titipan.customerId, branchId: depositBranchId, amount: toDeposit, cash: parts[parts.length - 1].cash,
      },
    }, actor)
    await audit(tx, actor, 'DRIVER_MONEY_RECEIVE', receipt.id, null, {
      kind: 'DEPOSIT', depositId: titipan.id, store: titipan.store, trip: titipan.tripNumber, driver: titipan.carrierName, recorded: titipan.amount, ...summary, reason,
    })
    return { receiptNumber: receipt.receiptNumber, depositEntered: toDeposit, shortfall: receipt.shortfallAmount }
  })
}

/** Titipan salah catat: uangnya memang tidak ada. Catatan driver tidak dihapus; dibuka lagi lewat Batalkan di daftar penutupan. */
export async function closeWrongStoreDeposit(id: number, rawReason: string, actor: DriverMoneyActor): Promise<StoreDeposit> {
  const reason = rawReason.trim().slice(0, 255)
  if (reason.length < CORRECTION_REASON_MIN) throw new DepositError(`Alasan wajib diisi (minimal ${CORRECTION_REASON_MIN} huruf)`)
  return db.transaction(async (tx) => {
    const titipan = await lockStoreDeposit(tx, id, actor)
    const [mark] = await tx.insert(driverMoneyMarks).values({
      source: 'DEPOSIT', paymentId: titipan.id, transactionId: null, trxNumber: 'Titipan', store: titipan.store.slice(0, 200), tripNumber: titipan.tripNumber,
      carrierName: titipan.carrierName?.slice(0, 120) ?? null, branchId: titipan.branches[0]?.id ?? null, kind: 'DEPOSIT_WRONG', amount: titipan.amount,
      reason, createdBy: actor.userId,
    }).returning({ id: driverMoneyMarks.id })
    await tx.insert(auditLogs).values({
      branchId: actor.branchId, userId: actor.userId, action: 'DRIVER_MONEY_CORRECT', tableName: 'driver_money_marks', recordId: String(mark.id),
      newData: JSON.stringify({ kind: 'DEPOSIT_WRONG', store: titipan.store, trip: titipan.tripNumber, driver: titipan.carrierName, amount: titipan.amount, reason }),
    })
    return titipan
  })
}

/** Peringatan di layar pelunasan: titipan toko ini yang masih dibawa driver atau belum diterima Finance. */
export async function customerStoreDeposits(customerId: number): Promise<{ id: number; amount: number; tripNumber: string; carrierName: string | null; recordedAt: string }[]> {
  const rows = await openStoreDeposits(db, { customerId })
  return rows.map(({ id, amount, tripNumber, carrierName, recordedAt }) => ({ id, amount, tripNumber, carrierName, recordedAt }))
}
