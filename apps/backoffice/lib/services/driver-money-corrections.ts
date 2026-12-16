import { db, auditLogs, customerDepositEntries, driverMoneyMarks, driverMoneyReceiptLines, driverMoneyReceipts, sql } from '@/lib/db'
import { todayWibDate } from '../payment-date'
import { lockCustomerDeposit } from './customer-deposit-service'
import { DepositError } from './deposit-error'
import { CORRECTION_REASON_MIN, spreadCash, type CashReceiptLine, type DriverMoneyMarkKind } from './driver-money-rules'
import { utcIso, type Executor } from './driver-money-source'
import { findDriverMoneyHits, lockDriverNote, markBase, type LockedDriverNote, type NoteKey } from './driver-money-marks'
import {
  audit, cashMethodId, financePlace, handoverBranch, nextReceiptNumber, payCashLine, payTransferLine, postBranchCash, transferMethod,
  type DriverMoneyActor,
} from './driver-money'

// Koreksi Finance atas catatan driver (spec docs/work/specs/2026-12-16-kunci-piutang-lewat-driver-design.md §B dan §C). Catatan asli
// driver tidak diubah: koreksinya disimpan di driver_money_marks, dan uang yang memang ada diterima lewat penerimaan UD biasa
// (`is_correction`). Batal: penerimaan lewat Batalkan UD, "uangnya belum ada" lewat Batalkan penanda.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`
const wholeRupiah = (n: number) => Number.isInteger(n) && n >= 0

function cleanReason(reason: string): string {
  const clean = reason.trim().slice(0, 255)
  if (clean.length < CORRECTION_REASON_MIN) throw new DepositError(`Alasan wajib diisi (minimal ${CORRECTION_REASON_MIN} huruf)`)
  return clean
}

const shareOf = ({ note, open }: LockedDriverNote) => Math.min(note.bill, open.left)

async function insertMark(tx: Tx, locked: LockedDriverNote, kind: DriverMoneyMarkKind, amount: number, receiptId: number | null, reason: string, actor: DriverMoneyActor) {
  const [mark] = await tx.insert(driverMoneyMarks).values({ ...markBase(locked, actor.userId), kind, amount, receiptId, reason })
    .returning({ id: driverMoneyMarks.id })
  return mark.id
}

/** Nota yang akan diterima lewat koreksi: piutangnya harus cukup dan tidak menunggu pilihan Finance. */
function receivableNote(locked: LockedDriverNote) {
  const { note } = locked
  if (note.hold) throw new DepositError(`Belum bisa diterima: ${note.hold}`, 409, 'HOLD')
  if (note.debtId == null || note.branchId == null) throw new DepositError('Nota ini tidak punya piutang di kasir — muat ulang', 409)
  return { ...note, debtId: note.debtId, branchId: note.branchId }
}

const receiptBase = (locked: LockedDriverNote, receiptNumber: string, today: string, reason: string, userId: number) => ({
  receiptNumber, source: locked.payment.source, tripId: locked.trip.tripId, tripNumber: locked.trip.tripNumber,
  carrierEmployeeId: locked.carrierEmployeeId, carrierName: locked.trip.carrierName?.slice(0, 120) ?? null, receivedOn: today,
  note: reason, isCorrection: true, createdBy: userId,
})

// ── B. Catatan driver salah ──────────────────────────────────────────────────

export type CorrectNoteInput = NoteKey & { reason: string } & (
  /** Driver mencatat tunai, ternyata konsumen transfer dan uangnya ada di mutasi. */
  | { kind: 'TO_TRANSFER'; paymentMethodId: number; amount: number }
  /** Driver mencatat transfer, uangnya tidak ada di mutasi: nota kembali jadi piutang biasa. */
  | { kind: 'NOT_ARRIVED' }
  /** Driver mencatat transfer, ternyata tunai: `amount` dari toko, `cash` yang dihitung. `moneyPlaceId` kosong = laci cabang nota. */
  | { kind: 'TO_CASH'; amount: number; cash: number; moneyPlaceId: number | null }
)

export async function correctDriverNote(input: CorrectNoteInput, actor: DriverMoneyActor): Promise<{ receiptNumber: string | null; amount: number }> {
  const reason = cleanReason(input.reason)
  return db.transaction(async (tx) => {
    const locked = await lockDriverNote(tx, input, actor)
    const share = shareOf(locked)
    const { payment, note, trip } = locked
    if (input.kind === 'TO_TRANSFER' ? payment.kind !== 'CASH' : payment.kind !== 'TRANSFER') {
      throw new DepositError('Cara bayar yang dicatat driver sudah berubah — muat ulang', 409)
    }

    if (input.kind === 'NOT_ARRIVED') {
      const markId = await insertMark(tx, locked, 'NOT_ARRIVED', share, null, reason, actor)
      await tx.insert(auditLogs).values({
        branchId: actor.branchId, userId: actor.userId, action: 'DRIVER_MONEY_CORRECT', tableName: 'driver_money_marks', recordId: String(markId),
        newData: JSON.stringify({
          kind: input.kind, trxNumber: note.trxNumber, store: payment.store, trip: trip.tripNumber, driver: trip.carrierName, amount: share, reason,
        }),
      })
      return { receiptNumber: null, amount: share }
    }

    if (!wholeRupiah(input.amount) || input.amount <= 0) throw new DepositError('Jumlah uang harus rupiah bulat lebih dari 0')
    if (input.amount > share) throw new DepositError(`Jumlah uang melebihi yang dicatat driver untuk nota ini (${rp(share)})`)
    const target = receivableNote(locked)
    const today = todayWibDate()
    const line: CashReceiptLine = {
      paymentId: payment.paymentId, store: payment.store, transactionId: target.transactionId, trxNumber: target.trxNumber, debtId: target.debtId,
      branchId: target.branchId, paid: input.amount, cash: input.amount,
    }

    if (input.kind === 'TO_TRANSFER') {
      const method = await transferMethod(tx, input.paymentMethodId, [line.branchId])
      const receiptNumber = await nextReceiptNumber(tx, today)
      const [receipt] = await tx.insert(driverMoneyReceipts).values({
        ...receiptBase(locked, receiptNumber, today, reason, actor.userId), kind: 'TRANSFER', paymentId: payment.paymentId, paymentMethodId: method.id,
        expectedAmount: input.amount, receivedAmount: input.amount, shortfallAmount: 0,
      }).returning()
      const debtNote = `Uang Driver ${receiptNumber} · ternyata transfer ${payment.store} · trip ${trip.tripNumber}`.slice(0, 255)
      await payTransferLine(tx, { receiptId: receipt.id, source: payment.source, methodId: method.id, note: debtNote, isCorrection: true, userId: actor.userId }, line)
      await insertMark(tx, locked, 'TO_TRANSFER', input.amount, receipt.id, reason, actor)
      await audit(tx, actor, 'DRIVER_MONEY_CORRECT', receipt.id, null, {
        kind: input.kind, receiptNumber, trxNumber: note.trxNumber, store: payment.store, trip: trip.tripNumber, driver: trip.carrierName,
        paymentMethodId: method.id, amount: input.amount, reason,
      })
      return { receiptNumber, amount: input.amount }
    }

    if (!wholeRupiah(input.cash) || input.cash > input.amount) throw new DepositError('Uang dihitung tidak boleh melebihi uang dari toko')
    const result = await receiveCash(tx, locked, {
      kind: 'TO_CASH', lines: [{ ...line, cash: input.cash }], deposit: null, moneyPlaceId: input.moneyPlaceId, reason, label: 'ternyata tunai',
    }, actor)
    return { receiptNumber: result.receiptNumber, amount: input.amount }
  })
}

type DepositPart = { customerId: number; branchId: number; amount: number; cash: number }

/** Penerimaan tunai koreksi: pelunasan per nota, sisa ke deposit, tujuan Tempat Uang Finance atau laci cabang pemilik nota. */
async function receiveCash(
  tx: Tx, locked: LockedDriverNote,
  input: { kind: 'TO_CASH' | 'TO_OLD_NOTE'; lines: CashReceiptLine[]; deposit: DepositPart | null; moneyPlaceId: number | null; reason: string; label: string },
  actor: DriverMoneyActor,
) {
  const { payment, trip, note } = locked
  const { deposit } = input
  const targets = [
    ...input.lines.map((l) => ({ branchId: l.branchId, trxNumber: l.trxNumber, paid: l.paid, cash: l.cash })),
    ...(deposit ? [{ branchId: deposit.branchId, trxNumber: 'deposit', paid: deposit.amount, cash: deposit.cash }] : []),
  ]
  const place = input.moneyPlaceId == null ? null : await financePlace(tx, input.moneyPlaceId)
  const branch = place ? null : await handoverBranch(tx, targets)
  const expected = targets.reduce((a, l) => a + l.paid, 0)
  const received = targets.reduce((a, l) => a + l.cash, 0)
  const today = todayWibDate()
  const receiptNumber = await nextReceiptNumber(tx, today)
  const [receipt] = await tx.insert(driverMoneyReceipts).values({
    ...receiptBase(locked, receiptNumber, today, input.reason, actor.userId), kind: 'CASH',
    moneyPlaceId: place?.id ?? null, heldBy: place?.heldBy ?? null, handoverBranchId: branch?.id ?? null,
    expectedAmount: expected, receivedAmount: received, shortfallAmount: expected - received,
  }).returning()
  const methodId = await cashMethodId(tx)
  const moneyNote = `Uang Driver ${receiptNumber} · ${input.label} · trip ${trip.tripNumber}${branch ? ` · diserahkan ke ${branch.name}` : ''}`.slice(0, 255)
  for (const line of input.lines) {
    await payCashLine(tx, {
      receiptId: receipt.id, source: payment.source, methodId, note: moneyNote, toBranch: branch != null, isCorrection: true, userId: actor.userId,
    }, line)
  }
  if (deposit) {
    // Tanpa shift, sama dengan pelunasannya: uang di Finance, atau baru masuk laci saat kasir menekan Terima.
    const [entry] = await tx.insert(customerDepositEntries).values({
      customerId: deposit.customerId, branchId: deposit.branchId, kind: 'TOPUP', amount: deposit.amount, paymentMethodId: methodId, shiftId: null,
      note: moneyNote, createdBy: actor.userId,
    }).returning({ id: customerDepositEntries.id })
    await tx.insert(driverMoneyReceiptLines).values({
      receiptId: receipt.id, source: payment.source, paymentId: payment.paymentId, store: payment.store.slice(0, 200), transactionId: note.transactionId,
      trxNumber: 'Deposit Pelanggan', branchId: deposit.branchId, paidAmount: deposit.amount, cashAmount: deposit.cash, depositEntryId: entry.id,
      isCorrection: true,
    })
  }
  await insertMark(tx, locked, input.kind, expected, receipt.id, input.reason, actor)
  const settlements = place ? await postBranchCash(tx, receipt, targets.map((l) => ({ branchId: l.branchId, cashAmount: l.cash })), actor) : []
  await audit(tx, actor, 'DRIVER_MONEY_CORRECT', receipt.id, null, {
    kind: input.kind, receiptNumber, trxNumber: note.trxNumber, store: payment.store, trip: trip.tripNumber, driver: trip.carrierName, expected, received,
    moneyPlaceId: place?.id ?? null, handoverBranchId: branch?.id ?? null,
    lines: input.lines.map((l) => ({ trxNumber: l.trxNumber, paid: l.paid, cash: l.cash })), deposit: deposit?.amount ?? 0, reason: input.reason, settlements,
  })
  return { receiptNumber, depositEntered: deposit?.amount ?? 0 }
}

// ── C. Uang ini untuk nota lama ──────────────────────────────────────────────

export type OldNote = {
  debtId: number; transactionId: number | null; trxNumber: string; branchId: number; branchName: string; remaining: number; createdAt: string
}

/** Nota terbuka pelanggan selain nota baru ini, tertua dulu. Nota yang uangnya sendiri masih dibawa driver tidak ikut. */
async function oldNotesOf(executor: Executor, customerId: number, exceptTransactionId: number): Promise<{ notes: OldNote[]; carried: OldNote[] }> {
  const rows = (await executor.execute(sql`
    SELECT d.id, d.transaction_id, COALESCE(t.trx_number, 'Piutang manual #' || d.id) AS trx_number, d.branch_id, b.name AS branch_name,
      d.remaining_amount, d.created_at
    FROM petshop.customer_debts d
    JOIN petshop.branches b ON b.id = d.branch_id
    LEFT JOIN petshop.transactions t ON t.id = d.transaction_id
    WHERE d.customer_id = ${customerId} AND d.status NOT IN ('PAID', 'VOIDED') AND d.remaining_amount > 0
      AND d.transaction_id IS DISTINCT FROM ${exceptTransactionId}
    ORDER BY d.created_at, d.id`)) as Record<string, unknown>[]
  const notes = rows.map((r): OldNote => ({
    debtId: Number(r.id), transactionId: r.transaction_id == null ? null : Number(r.transaction_id), trxNumber: String(r.trx_number),
    branchId: Number(r.branch_id), branchName: String(r.branch_name), remaining: Number(r.remaining_amount), createdAt: utcIso(r.created_at)!,
  }))
  const hits = await findDriverMoneyHits(executor, customerId, notes.map((n) => ({ debtId: n.debtId, transactionId: n.transactionId, amount: n.remaining })))
  const carried = new Set(hits.map((h) => h.debtId))
  return { notes: notes.filter((n) => !carried.has(n.debtId)), carried: notes.filter((n) => carried.has(n.debtId)) }
}

async function debtOwner(executor: Executor, transactionId: number): Promise<{ customerId: number; branchId: number; remaining: number }> {
  const [row] = (await executor.execute(sql`
    SELECT customer_id, branch_id, remaining_amount FROM petshop.customer_debts
    WHERE transaction_id = ${transactionId} AND customer_id IS NOT NULL ORDER BY (status = 'VOIDED'), id LIMIT 1`)) as Record<string, unknown>[]
  if (!row) throw new DepositError('Nota ini tidak punya piutang pelanggan di kasir', 409)
  return { customerId: Number(row.customer_id), branchId: Number(row.branch_id), remaining: Number(row.remaining_amount) }
}

/** Deposit dan piutang tidak hidup bersamaan di satu cabang (keputusan owner 5 Des): sebab sisa uang belum boleh jadi deposit. */
function depositBlock(branchId: number, original: { branchId: number; remaining: number }, left: { branchId: number; trxNumber: string; remaining: number }[]): string | null {
  const open = left.find((n) => n.branchId === branchId && n.remaining > 0)
  if (open) return `Nota ${open.trxNumber} di cabang yang sama masih terbuka ${rp(open.remaining)}. Lunasi nota itu dulu sebelum sisanya masuk deposit.`
  if (original.branchId === branchId && original.remaining > 0) {
    return `Nota baru itu sendiri masih piutang ${rp(original.remaining)}. Kurangi uang untuk nota lama, lalu terima sisanya untuk nota baru.`
  }
  return null
}

/** Pilihan untuk jendela "Untuk nota lama". */
export async function oldNoteOptions(transactionId: number, actor: DriverMoneyActor): Promise<{ notes: OldNote[]; carried: OldNote[] }> {
  const owner = await debtOwner(db, transactionId)
  const { notes, carried } = await oldNotesOf(db, owner.customerId, transactionId)
  const mine = (n: OldNote) => actor.branchScope === 'ALL' || n.branchId === actor.branchId
  return { notes: notes.filter(mine), carried: carried.filter(mine) }
}

export type RedirectInput = NoteKey & {
  reason: string
  /** Uang toko yang dialihkan (menutup catatan driver sebesar ini) dan uang yang benar-benar dihitung. */
  amount: number
  cash: number
  moneyPlaceId: number | null
  allocations: { debtId: number; amount: number }[]
}

export async function redirectToOldNotes(input: RedirectInput, actor: DriverMoneyActor): Promise<{ receiptNumber: string; depositEntered: number }> {
  const reason = cleanReason(input.reason)
  if (!wholeRupiah(input.amount) || input.amount <= 0) throw new DepositError('Jumlah uang harus rupiah bulat lebih dari 0')
  if (!wholeRupiah(input.cash) || input.cash > input.amount) throw new DepositError('Uang dihitung tidak boleh melebihi uang dari toko')
  if (input.allocations.some((a) => !wholeRupiah(a.amount) || a.amount <= 0)) throw new DepositError('Bagian tiap nota lama harus rupiah bulat lebih dari 0')
  if (new Set(input.allocations.map((a) => a.debtId)).size !== input.allocations.length) throw new DepositError('Nota yang sama terpilih dua kali')
  const allocated = input.allocations.reduce((a, l) => a + l.amount, 0)
  const toDeposit = input.amount - allocated
  if (toDeposit < 0) throw new DepositError(`Pembagian ke nota lama (${rp(allocated)}) melebihi uangnya (${rp(input.amount)})`)
  return db.transaction(async (tx) => {
    // Deposit dikunci sebelum piutang, sama dengan Isi Deposit.
    if (toDeposit > 0) {
      const before = await debtOwner(tx, input.transactionId)
      await lockCustomerDeposit(tx, before.customerId, before.branchId)
    }
    const locked = await lockDriverNote(tx, input, actor)
    if (input.allocations.length) {
      await tx.execute(sql`SELECT id FROM petshop.customer_debts
        WHERE id IN (${sql.join(input.allocations.map((a) => sql`${a.debtId}`), sql`, `)}) ORDER BY id FOR UPDATE`)
    }
    const { payment, note } = locked
    if (payment.kind !== 'CASH') throw new DepositError('Hanya uang tunai yang bisa dialihkan ke nota lama', 409)
    if (locked.direct.some((d) => d.pending)) {
      throw new DepositError('Sudah ada pembayaran nota ini di kasir/BO. Pilih dulu "Uang yang sama" atau "Uang lain".', 409)
    }
    const share = shareOf(locked)
    if (input.amount > share) throw new DepositError(`Uangnya melebihi yang dicatat driver untuk nota ini (${rp(share)})`)

    const owner = await debtOwner(tx, input.transactionId)
    const { notes, carried } = await oldNotesOf(tx, owner.customerId, input.transactionId)
    const plan = input.allocations.map((a) => {
      const target = notes.find((n) => n.debtId === a.debtId)
      if (!target) throw new DepositError('Salah satu nota lama sudah lunas, bukan milik toko ini, atau uangnya sendiri masih dibawa driver — muat ulang', 409)
      if (a.amount > target.remaining) throw new DepositError(`Nota ${target.trxNumber}: paling banyak ${rp(target.remaining)}`)
      if (actor.branchScope !== 'ALL' && target.branchId !== actor.branchId) throw new DepositError('Ada nota cabang lain — minta Finance pusat', 403)
      return { target, paid: a.amount }
    })
    if (toDeposit > 0) {
      const left = [...notes, ...carried].map((n) => ({ ...n, remaining: n.remaining - (plan.find((p) => p.target.debtId === n.debtId)?.paid ?? 0) }))
      const block = depositBlock(owner.branchId, owner, left)
      if (block) throw new DepositError(block, 409)
      if (input.cash < input.amount) {
        // Kurang serah = utang driver atas nota; bagian deposit tidak punya nota untuk menampungnya.
        throw new DepositError('Uangnya kurang, jadi belum bisa ada sisa untuk deposit. Samakan jumlah uang dengan yang dihitung, sisanya terima sebagai kurang serah.')
      }
    }
    const lines = spreadCash(plan, input.cash - toDeposit).map(({ target, paid, cash }): CashReceiptLine => ({
      paymentId: payment.paymentId, store: payment.store, transactionId: target.transactionId ?? note.transactionId, trxNumber: target.trxNumber,
      debtId: target.debtId, branchId: target.branchId, paid, cash,
    }))
    return receiveCash(tx, locked, {
      kind: 'TO_OLD_NOTE', lines, moneyPlaceId: input.moneyPlaceId, reason, label: `untuk nota lama, bukan ${note.trxNumber}`,
      deposit: toDeposit > 0 ? { customerId: owner.customerId, branchId: owner.branchId, amount: toDeposit, cash: toDeposit } : null,
    }, actor)
  })
}
