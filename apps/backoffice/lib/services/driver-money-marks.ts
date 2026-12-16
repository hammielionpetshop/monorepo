import { db, auditLogs, driverMoneyMarks, eq, sql } from '@/lib/db'
import { todayWibDate } from '../payment-date'
import { DepositError } from './deposit-error'
import {
  CANCELLABLE_MARKS, DRIVER_MONEY_METHOD_LABEL, buildDriverMoneyTrips, openCashPayment, splitDriverAnswer,
  type DirectPayment, type DriverMoneyAnswerInput, type DriverMoneyHit, type DriverMoneyMarkKind, type DriverMoneyPayment, type DriverMoneyTrip,
} from './driver-money-rules'
import {
  activePayments, beforeStart, debtsOf, getDriverMoneySettings, openRows, receiptOfNote, receivedNotes, selectRows, transferKey,
  transactionIdsOf, utcIso, type Executor,
} from './driver-money-source'
import type { DriverMoneyActor } from './driver-money'

// Tanya + tandai (spec docs/work/specs/2026-12-16-kunci-piutang-lewat-driver-design.md §A). Pelunasan di kasir/BO TIDAK PERNAH
// ditolak karena driver: penerima uang cukup menjawab uangnya dari konsumen atau dari driver. Jawaban "dari driver" menutup catatan
// driver sebesar itu; selain itu Finance memilih "Uang yang sama" / "Uang lain" sebelum menerima nota itu di Uang Driver.
// Penutupan bersandar pada pelunasannya: pelunasan batal lewat pintu mana pun → catatan driver terbuka lagi (view
// petshop.driver_money_active_marks).

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** Penerima uang belum menjawab (atau keadaannya berubah): layar menampilkan pertanyaan lalu menyimpan ulang. Bukan penolakan. */
export class DriverMoneyQuestion extends Error {
  constructor(readonly hits: DriverMoneyHit[]) {
    super('Driver mencatat menerima uang untuk nota ini. Pilih dulu uangnya dari siapa, lalu simpan lagi.')
    this.name = 'DriverMoneyQuestion'
  }
}

export type PaidDebtLine = { debtId: number; transactionId: number | null; amount: number }

/** Nota yang akan dibayar dan uangnya masih tercatat dibawa driver. Panggil sesudah piutangnya dikunci (FOR UPDATE). */
export async function findDriverMoneyHits(executor: Executor, customerId: number, lines: PaidDebtLine[]): Promise<DriverMoneyHit[]> {
  const byTransaction = new Map(lines.filter((l) => l.transactionId != null && l.amount > 0).map((l) => [l.transactionId!, l]))
  if (!byTransaction.size) return []
  const { startDate } = await getDriverMoneySettings(executor)
  const raw = (await selectRows(executor, { customerId }, startDate))
    // Tunai antar sendiri memang lewat laci kasir cabang, jadi tidak ditanyakan.
    .filter((r) => (r.source !== 'SELF' || r.method === 'TRANSFER') && transactionIdsOf([r]).some((id) => byTransaction.has(id)))
  if (!raw.length) return []
  const trips = buildDriverMoneyTrips(await openRows(executor, raw), { branchNames: new Map(), webBase: null, branchId: null, now: new Date() })
  const [transfers, notesDone] = await Promise.all([activePayments(executor), receivedNotes(executor)])
  return [...trips.ready, ...trips.running].flatMap((trip) => trip.payments.flatMap((p) => {
    if (transfers.has(p.key)) return []
    const open = openCashPayment(p, notesDone.get(p.key) ?? [], new Map())
    return open.notes.flatMap((n): DriverMoneyHit[] => {
      const line = byTransaction.get(n.transactionId)
      const amount = Math.min(n.bill, open.left)
      if (!line || amount <= 0) return []
      return [{
        key: `${p.key}-${n.transactionId}-${amount}`, source: p.source, paymentId: p.paymentId, transactionId: n.transactionId, debtId: line.debtId,
        trxNumber: n.trxNumber, branchId: n.branchId, store: p.store, tripNumber: trip.tripNumber, carrierName: trip.carrierName,
        methodLabel: DRIVER_MONEY_METHOD_LABEL[p.method], recordedAt: p.recordedAt, open: amount, paymentOpen: open.left, paying: line.amount,
      }]
    })
  }))
}

/**
 * Dipakai semua pintu pelunasan yang bertanya (POS, Back Office satu nota, Back Office banyak nota): pastikan pertanyaannya sudah
 * dijawab untuk keadaan sekarang. Mengembalikan nota yang terkena, untuk dicatat sesudah pelunasannya tersimpan.
 */
export async function requireDriverMoneyAnswer(
  tx: Tx, customerId: number, lines: PaidDebtLine[], input: DriverMoneyAnswerInput | null | undefined,
): Promise<DriverMoneyHit[]> {
  const hits = await findDriverMoneyHits(tx, customerId, lines)
  if (hits.length && (!input || hits.some((h) => !input.keys.includes(h.key)))) throw new DriverMoneyQuestion(hits)
  return hits
}

/** Simpan jawaban penerima uang, menempel ke pelunasan yang baru dibuat. */
export async function recordDriverMoneyAnswer(
  tx: Tx, hits: DriverMoneyHit[], payments: { debtId: number; id: number; amount: number }[], input: DriverMoneyAnswerInput | null | undefined,
  actor: { userId: number; branchId: number },
) {
  if (!hits.length || !input) return
  const rows = input.answer === 'DRIVER'
    ? splitDriverAnswer(hits, payments).map((x) => ({ ...x, kind: 'DIRECT_DRIVER' as const }))
    : payments.flatMap((p) => hits.filter((h) => h.debtId === p.debtId)
      .map((hit) => ({ hit, debtPaymentId: p.id, amount: 0, kind: 'DIRECT_CUSTOMER' as const })))
  if (!rows.length) return
  await tx.insert(driverMoneyMarks).values(rows.map(({ hit, debtPaymentId, amount, kind }) => ({
    source: hit.source, paymentId: hit.paymentId, transactionId: hit.transactionId, trxNumber: hit.trxNumber.slice(0, 60),
    store: hit.store.slice(0, 200), tripNumber: hit.tripNumber, carrierName: hit.carrierName?.slice(0, 120) ?? null, branchId: hit.branchId,
    kind, amount, debtPaymentId, createdBy: actor.userId,
  })))
  await tx.insert(auditLogs).values({
    branchId: actor.branchId, userId: actor.userId, action: 'DRIVER_MONEY_ANSWER', tableName: 'debt_payments',
    recordId: payments.map((p) => p.id).join(',').slice(0, 50),
    newData: JSON.stringify({
      answer: input.answer,
      notes: rows.map((r) => ({ trxNumber: r.hit.trxNumber, trip: r.hit.tripNumber, driver: r.hit.carrierName, closed: r.amount, debtPaymentId: r.debtPaymentId })),
    }),
  })
}

type RawDirect = Omit<DirectPayment, 'choice' | 'pending' | 'answer'> & {
  transactionId: number; marks: { kind: DriverMoneyMarkKind; source: string; paymentId: number }[]
}

/** Pembayaran nota yang tidak lewat Uang Driver: pelunasan kasir/BO dan potongan deposit, per nota. */
async function directPaymentsOf(executor: Executor, transactionIds: number[]): Promise<RawDirect[]> {
  if (!transactionIds.length) return []
  const ids = sql.join(transactionIds.map((t) => sql`${t}`), sql`, `)
  const rows = (await executor.execute(sql`
    SELECT 'PAYMENT' AS kind, p.id, d.transaction_id, p.amount, p.created_at, u.name AS by_name, pm.name AS method_name,
      (SELECT json_agg(json_build_object('kind', m.kind, 'source', m.source, 'paymentId', m.payment_id))
        FROM petshop.driver_money_active_marks m WHERE m.debt_payment_id = p.id) AS marks
    FROM petshop.debt_payments p
    JOIN petshop.customer_debts d ON d.id = p.debt_id
    JOIN petshop.payment_methods pm ON pm.id = p.payment_method_id
    LEFT JOIN petshop.users u ON u.id = p.created_by
    WHERE d.transaction_id IN (${ids}) AND d.status <> 'VOIDED' AND p.voided_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM petshop.driver_money_receipt_lines l WHERE l.debt_payment_id = p.id OR l.short_debt_payment_id = p.id)
    UNION ALL
    SELECT 'DEPOSIT', e.id, d.transaction_id, -e.amount, e.created_at, u.name, 'potong deposit',
      (SELECT json_agg(json_build_object('kind', m.kind, 'source', m.source, 'paymentId', m.payment_id))
        FROM petshop.driver_money_active_marks m WHERE m.deposit_entry_id = e.id)
    FROM petshop.customer_deposit_entries e
    JOIN petshop.customer_debts d ON d.id = e.debt_id
    LEFT JOIN petshop.users u ON u.id = e.created_by
    WHERE d.transaction_id IN (${ids}) AND d.status <> 'VOIDED' AND e.kind = 'USE' AND e.voided_at IS NULL AND d.deposit_applied_amount > 0
    ORDER BY 5, 2`)) as Record<string, unknown>[]
  return rows.map((r) => ({
    key: `${String(r.kind)}-${Number(r.id)}`, kind: r.kind as 'PAYMENT' | 'DEPOSIT', id: Number(r.id), transactionId: Number(r.transaction_id),
    amount: Number(r.amount), at: utcIso(r.created_at)!, byName: (r.by_name as string | null) ?? null, methodName: String(r.method_name),
    marks: ((typeof r.marks === 'string' ? JSON.parse(r.marks) : r.marks) as RawDirect['marks'] | null) ?? [],
  }))
}

/**
 * Tempelkan pembayaran langsung ke nota tiap cara bayar. Hanya yang dibuat sesudah driver pertama kali mencatat; pembayaran
 * sebelumnya sudah mengurangi tagihan yang dibawa driver.
 */
export async function attachDirectPayments(executor: Executor, payments: DriverMoneyPayment[]) {
  const direct = await directPaymentsOf(executor, [...new Set(payments.flatMap((p) => p.notes.map((n) => n.transactionId)))])
  for (const p of payments) {
    for (const n of p.notes) {
      const later = direct.filter((d) => d.transactionId === n.transactionId && Date.parse(d.at) > Date.parse(p.firstRecordedAt))
      n.direct = later.map((d): DirectPayment => {
        const has = (kind: DriverMoneyMarkKind) => d.marks.some((m) => m.kind === kind)
        const other = d.marks.some((m) => m.kind === 'OTHER' && m.source === p.source && m.paymentId === p.paymentId)
        const same = has('SAME')
        return {
          key: d.key, kind: d.kind, id: d.id, amount: d.amount, at: d.at, byName: d.byName, methodName: d.methodName,
          answer: has('DIRECT_DRIVER') ? 'DRIVER' : has('DIRECT_CUSTOMER') ? 'CUSTOMER' : null,
          choice: same ? 'SAME' : other ? 'OTHER' : null,
          pending: !same && !other && !has('DIRECT_DRIVER'),
        }
      })
    }
  }
}

export type NoteKey = { source: 'TRUCK' | 'SELF'; paymentId: number; transactionId: number }

/**
 * Catatan driver satu nota untuk diubah Finance: piutang notanya dikunci dulu, baru sisa catatannya dihitung, sehingga tidak bisa
 * berlomba dengan kasir atau penerimaan lain.
 */
export async function lockDriverNote(tx: Tx, key: NoteKey, actor: DriverMoneyActor) {
  const { startDate } = await getDriverMoneySettings(tx)
  const raw = await selectRows(tx, { source: key.source, paymentId: key.paymentId }, startDate)
  if (!raw.length) throw new DepositError(`Catatan driver ini tidak ditemukan — muat ulang${beforeStart(startDate)}`, 404)
  if (key.source === 'TRUCK') await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`driver_money_trip:${Number(raw[0].trip_id)}`}))`)
  const debts = await debtsOf(tx, transactionIdsOf(raw), true)
  const trips = buildDriverMoneyTrips(await openRows(tx, raw), { branchNames: new Map(), webBase: null, branchId: null, now: new Date() })
  const trip: DriverMoneyTrip | undefined = trips.ready[0]
  if (!trip && trips.running.length) throw new DepositError('Trip belum Selesai — minta driver menyelesaikan trip dulu', 409)
  const payment = trip?.payments[0]
  if (!trip || !payment || (await activePayments(tx)).has(transferKey(key.source, key.paymentId))) {
    throw new DepositError('Uang toko ini sudah diterima atau ditutup — muat ulang', 409)
  }
  if (payment.source === 'SELF' && payment.kind === 'CASH') {
    throw new DepositError('Tunai antar sendiri lewat laci kasir cabang. Betulkan cara bayarnya di Logistik › Antar Sendiri.', 409)
  }
  await attachDirectPayments(tx, [payment])
  const open = openCashPayment(payment, (await receivedNotes(tx)).get(payment.key) ?? [], debts)
  const note = open.notes.find((n) => n.transactionId === key.transactionId)
  const recorded = payment.notes.find((n) => n.transactionId === key.transactionId)
  if (!note || !recorded || open.left <= 0) throw new DepositError('Uang nota ini sudah diterima atau ditutup — muat ulang', 409)
  if (actor.branchScope !== 'ALL' && note.branchId !== actor.branchId) throw new DepositError('Nota cabang lain — minta Finance pusat', 403)
  const carrierId = raw[0].carrier_employee_id
  return { trip, payment, open, note, direct: recorded.direct ?? [], debts, carrierEmployeeId: carrierId == null ? null : Number(carrierId) }
}

export type LockedDriverNote = Awaited<ReturnType<typeof lockDriverNote>>

/** Isi bersama baris penanda untuk satu nota. */
export const markBase = ({ trip, payment, note }: LockedDriverNote, userId: number) => ({
  source: payment.source, paymentId: payment.paymentId, transactionId: note.transactionId, trxNumber: note.trxNumber.slice(0, 60),
  store: payment.store.slice(0, 200), tripNumber: trip.tripNumber, carrierName: trip.carrierName?.slice(0, 120) ?? null, branchId: note.branchId,
  createdBy: userId,
})

export type DecideInput = NoteKey & { choice: 'SAME' | 'OTHER'; keys: string[] }

/** Finance memilih: pembayaran kasir/BO itu uang yang sama dengan catatan driver, atau uang lain. */
export async function decideDirectPayment(input: DecideInput, actor: DriverMoneyActor): Promise<{ closed: number; trxNumber: string }> {
  return db.transaction(async (tx) => {
    const locked = await lockDriverNote(tx, input, actor)
    const pending = locked.direct.filter((d) => d.pending)
    if (!pending.length) throw new DepositError('Nota ini tidak menunggu pilihan lagi — muat ulang', 409)
    if (pending.length !== input.keys.length || pending.some((d) => !input.keys.includes(d.key))) {
      throw new DepositError('Pembayaran nota ini berubah — muat ulang lalu pilih lagi', 409)
    }
    let left = Math.min(locked.note.bill, locked.open.left)
    const rows = pending.flatMap((d) => {
      const amount = input.choice === 'SAME' ? Math.min(d.amount, left) : 0
      left -= amount
      if (input.choice === 'SAME' && amount <= 0) return []
      return [{
        ...markBase(locked, actor.userId), kind: input.choice, amount,
        debtPaymentId: d.kind === 'PAYMENT' ? d.id : null, depositEntryId: d.kind === 'DEPOSIT' ? d.id : null,
      }]
    })
    const inserted = await tx.insert(driverMoneyMarks).values(rows).returning({ id: driverMoneyMarks.id })
    const closed = rows.reduce((a, r) => a + r.amount, 0)
    await tx.insert(auditLogs).values({
      branchId: actor.branchId, userId: actor.userId, action: 'DRIVER_MONEY_DECIDE', tableName: 'driver_money_marks', recordId: String(inserted[0].id),
      newData: JSON.stringify({
        choice: input.choice, trxNumber: locked.note.trxNumber, trip: locked.trip.tripNumber, driver: locked.trip.carrierName, closed,
        payments: pending.map((d) => ({ key: d.key, amount: d.amount })),
      }),
    })
    return { closed, trxNumber: locked.note.trxNumber }
  })
}

/** Buka lagi satu penutupan / pilihan (beralasan). Yang membuat penerimaan UD dibatalkan lewat penerimaannya. */
export async function cancelDriverMoneyMark(id: number, reason: string, actor: DriverMoneyActor) {
  const cleanReason = reason.trim().slice(0, 255)
  if (!cleanReason) throw new DepositError('Alasan wajib diisi')
  return db.transaction(async (tx) => {
    const [mark] = await tx.select().from(driverMoneyMarks).where(eq(driverMoneyMarks.id, id)).limit(1)
    if (!mark) throw new DepositError('Catatan ini tidak ditemukan', 404)
    if (!CANCELLABLE_MARKS.includes(mark.kind as DriverMoneyMarkKind)) {
      throw new DepositError('Yang ini dibatalkan lewat Batalkan di Sudah diterima', 409)
    }
    if (actor.branchScope !== 'ALL' && mark.branchId !== actor.branchId) throw new DepositError('Nota cabang lain — minta Finance pusat', 403)
    // Kunci yang sama dengan penerimaan dan pelunasan, supaya sisa catatan driver tidak berubah di tengah jalan.
    if (mark.transactionId == null) await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`store_deposit:${mark.paymentId}`}))`)
    else await debtsOf(tx, [mark.transactionId], true)
    const [active] = (await tx.execute(sql`SELECT id FROM petshop.driver_money_active_marks WHERE id = ${id}`)) as Record<string, unknown>[]
    if (!active) throw new DepositError('Catatan ini sudah dibatalkan — muat ulang', 409)
    const receipt = mark.transactionId == null ? null : await receiptOfNote(tx, mark.source, mark.paymentId, mark.transactionId)
    if (receipt) throw new DepositError(`Uang nota ini sudah diterima (${receipt}). Batalkan penerimaan itu dulu.`, 409)
    await tx.update(driverMoneyMarks).set({ voidedAt: new Date(), voidedBy: actor.userId, voidReason: cleanReason }).where(eq(driverMoneyMarks.id, id))
    await tx.insert(auditLogs).values({
      branchId: actor.branchId, userId: actor.userId, action: 'DRIVER_MONEY_MARK_CANCEL', tableName: 'driver_money_marks', recordId: String(id),
      oldData: JSON.stringify({ kind: mark.kind, amount: mark.amount, trxNumber: mark.trxNumber }), newData: JSON.stringify({ reason: cleanReason }),
    })
    return { trxNumber: mark.trxNumber, amount: mark.amount }
  })
}

/** Pelunasan kasir tidak boleh dibatalkan bila menutup catatan driver yang sisanya sudah diterima: nomor UD yang harus batal dulu. */
export async function receiptBlockingPaymentVoid(tx: Tx, debtPaymentId: number): Promise<string | null> {
  const marks = (await tx.execute(sql`
    SELECT source, payment_id, transaction_id FROM petshop.driver_money_active_marks
    WHERE debt_payment_id = ${debtPaymentId} AND amount > 0`)) as Record<string, unknown>[]
  for (const m of marks) {
    const receipt = await receiptOfNote(tx, String(m.source), Number(m.payment_id), Number(m.transaction_id))
    if (receipt) return receipt
  }
  return null
}

export type DriverMoneyMarkRow = {
  id: number; source: string; kind: DriverMoneyMarkKind; amount: number; trxNumber: string; store: string; tripNumber: string; carrierName: string | null
  reason: string | null; byName: string | null; at: string; receiptNumber: string | null
  /** ACTIVE · CANCELLED (beralasan) · RELEASED (gugur karena pelunasan / penerimaannya dibatalkan). */
  status: 'ACTIVE' | 'CANCELLED' | 'RELEASED'; voidReason: string | null; voidedByName: string | null; canCancel: boolean
}

/** Rentang riwayat tab Uang Driver (tanggal WIB, termasuk kedua ujungnya). */
export type DriverMoneyPeriod = { from?: string | null; to?: string | null }

/** Tanpa tanggal sama sekali = 30 hari terakhir. */
export function historyPeriod(period: DriverMoneyPeriod, now: Date = new Date()): { from: string | null; to: string | null } {
  if (!period.from && !period.to) return { from: todayWibDate(new Date(now.getTime() - 30 * 86_400_000)), to: null }
  return { from: period.from || null, to: period.to || null }
}

/** Penutupan & koreksi catatan driver pada rentang tanggal, terbaru di atas. Jawaban "dari konsumen" tampil di notanya, bukan di sini. */
export async function listDriverMoneyMarks(branchId: number | null, period: DriverMoneyPeriod = {}): Promise<DriverMoneyMarkRow[]> {
  const { from, to } = historyPeriod(period)
  const day = sql`(m.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date`
  const rows = (await db.execute(sql`
    SELECT m.id, m.source, m.kind, m.amount, m.trx_number, m.store, m.trip_number, m.carrier_name, m.reason, m.created_at, m.voided_at, m.void_reason,
      u.name AS by_name, vu.name AS voided_by_name, r.receipt_number, (a.id IS NOT NULL) AS active
    FROM petshop.driver_money_marks m
    LEFT JOIN petshop.driver_money_active_marks a ON a.id = m.id
    LEFT JOIN petshop.users u ON u.id = m.created_by
    LEFT JOIN petshop.users vu ON vu.id = m.voided_by
    LEFT JOIN petshop.driver_money_receipts r ON r.id = m.receipt_id
    WHERE m.kind <> 'DIRECT_CUSTOMER'
      ${from == null ? sql`` : sql`AND ${day} >= ${from}::date`}
      ${to == null ? sql`` : sql`AND ${day} <= ${to}::date`}
      ${branchId == null ? sql`` : sql`AND m.branch_id = ${branchId}`}
    ORDER BY m.id DESC`)) as Record<string, unknown>[]
  return rows.map((r) => {
    const kind = r.kind as DriverMoneyMarkKind
    const status = r.active ? 'ACTIVE' : r.voided_at != null ? 'CANCELLED' : 'RELEASED'
    return {
      id: Number(r.id), source: String(r.source), kind, amount: Number(r.amount), trxNumber: String(r.trx_number), store: String(r.store), tripNumber: String(r.trip_number),
      carrierName: (r.carrier_name as string | null) ?? null, reason: (r.reason as string | null) ?? null, byName: (r.by_name as string | null) ?? null,
      at: utcIso(r.created_at)!, receiptNumber: (r.receipt_number as string | null) ?? null, status,
      voidReason: (r.void_reason as string | null) ?? null, voidedByName: (r.voided_by_name as string | null) ?? null,
      canCancel: status === 'ACTIVE' && CANCELLABLE_MARKS.includes(kind),
    }
  })
}
