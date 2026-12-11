import {
  db, auditLogs, branches, customerDebts, debtPayments, driverMoneyReceiptLines, driverMoneyReceipts, moneyMovements, moneyPlaces,
  paymentMethods, and, asc, eq, inArray, isNull, sql,
} from '@/lib/db'
import { webUrlsFromEnv } from '@/lib/web-access'
import { todayWibDate } from '../payment-date'
import { DepositError } from './deposit-error'
import { DEPOSIT_CORRECTOR_ROLES } from './deposit-rules'
import { reverseSettlements, settleFromVerifiedSource } from './deposit-settlement-service'
import { debtStatusAfterCover } from './customer-deposit-service'
import {
  allocateReceived, buildDriverMoneyTrips, driverMoneyReceiptPrefix, planCashReceipt,
  type DebtNow, type DriverMoneyNote, type DriverMoneyRow, type DriverMoneyTrip,
} from './driver-money-rules'

// Uang Driver (Setoran; spec docs/work/specs/2026-12-11-uang-driver-setoran-design.md).
// Tahap 1 baca-saja dari view `logistics.bo_driver_money` (migrasi logistics 0031). bo_app tidak membaca tabel logistics lain.
// Tahap 2 Terima tunai trip truk: penerimaan petshop.driver_money_receipts (migrasi 0091) → pelunasan piutang per nota,
// uang ke Tempat Uang dipegang Finance (money_movements DRIVER_MONEY) + pelunasan otomatis utang antar cabang per cabang
// nota (sama dengan Terima Setoran), kurang serah atas nama pembawa. Batal = pembalikan, tanpa hapus.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Executor = Pick<typeof db, 'execute'>

export type DriverMoneyActor = { userId: number; branchId: number; role: string; branchScope: string }

const SOURCE = 'DRIVER_MONEY' as const

function selectRows(executor: Executor, tripId: number | null) {
  // Nama karyawan dari hris.employees (izin kolom id, name saja; roles.sql).
  return executor.execute(sql`
    SELECT m.source, m.payment_id, m.trip_id, m.trip_number, m.trip_done, m.trip_finished_at, m.store, m.kasir_branch_id,
      m.method, m.bill_amount, m.received_amount, m.proof_file_id, m.stop_id, m.recorded_at, m.notes,
      m.carrier_employee_id, ce.name AS carrier_name,
      (SELECT string_agg(e.name, ', ' ORDER BY u.ord) FROM unnest(m.crew_employee_ids) WITH ORDINALITY AS u(id, ord)
        JOIN hris.employees e ON e.id = u.id) AS crew_names,
      m.branch_cash_received_at, re.name AS branch_cash_receiver_name
    FROM logistics.bo_driver_money m
    LEFT JOIN hris.employees ce ON ce.id = m.carrier_employee_id
    LEFT JOIN hris.employees re ON re.id = m.branch_cash_receiver_employee_id
    ${tripId == null ? sql`` : sql`WHERE m.source = 'TRUCK' AND m.trip_id = ${tripId}`}
    ORDER BY m.recorded_at`) as unknown as Promise<(DriverMoneyRow & { carrier_employee_id: number | null })[]>
}

/** Piutang kasir sekarang per nota (transaction_id). `lock` = FOR UPDATE di dalam transaksi Terima. */
async function debtsOf(executor: Executor, transactionIds: number[], lock: boolean): Promise<Map<number, DebtNow>> {
  const map = new Map<number, DebtNow>()
  if (!transactionIds.length) return map
  const rows = (await executor.execute(sql`
    SELECT id, transaction_id, branch_id, remaining_amount, status FROM petshop.customer_debts
    WHERE transaction_id IN (${sql.join(transactionIds.map((t) => sql`${t}`), sql`, `)})
    ORDER BY id ${lock ? sql`FOR UPDATE` : sql``}`)) as Record<string, unknown>[]
  for (const t of transactionIds) map.set(t, null)
  for (const r of rows) {
    // Satu nota satu piutang; bila ada lebih dari satu, yang belum batal dipakai.
    const cur = map.get(Number(r.transaction_id))
    if (cur && cur.status !== 'VOIDED') continue
    map.set(Number(r.transaction_id), {
      debtId: Number(r.id), branchId: r.branch_id == null ? null : Number(r.branch_id),
      remaining: Number(r.remaining_amount), status: String(r.status),
    })
  }
  return map
}

const cashPayments = (trip: DriverMoneyTrip) =>
  trip.payments.filter((p) => p.kind === 'CASH').map((p) => ({ paymentId: p.paymentId, store: p.store, received: p.received, notes: p.notes }))

export type ReceivedReceipt = {
  id: number; receiptNumber: string; tripId: number; tripNumber: string; carrierName: string | null; placeName: string
  receivedOn: string; expected: number; received: number; shortfall: number; note: string | null; createdByName: string | null
  createdAt: string; status: 'ACTIVE' | 'CANCELLED'; cancelReason: string | null; cancelledAt: string | null
  lines: { trxNumber: string; store: string; branchName: string; paid: number; cash: number }[]
}

export type DriverMoneyCashState =
  | { state: 'RECEIVED'; receiptNumber: string; receiptId: number }
  | { state: 'READY'; expected: number }
  | { state: 'HOLD'; expected: number; holds: string[] }

export type DriverMoneyList = {
  ready: (DriverMoneyTrip & { cash: DriverMoneyCashState | null })[]
  running: DriverMoneyTrip[]
  received: ReceivedReceipt[]
}

/** Penerimaan 30 hari terakhir (berlaku dan batal), terbaru di atas. */
async function listReceipts(branchId: number | null): Promise<ReceivedReceipt[]> {
  const since = todayWibDate(new Date(Date.now() - 30 * 86_400_000))
  const rows = (await db.execute(sql`
    SELECT r.*, mp.name AS place_name, u.name AS created_by_name,
      COALESCE((SELECT json_agg(json_build_object('trxNumber', l.trx_number, 'store', l.store, 'branchName', b.name,
        'paid', l.paid_amount, 'cash', l.cash_amount, 'branchId', l.branch_id) ORDER BY l.id)
        FROM petshop.driver_money_receipt_lines l JOIN petshop.branches b ON b.id = l.branch_id
        WHERE l.receipt_id = r.id), '[]'::json) AS lines
    FROM petshop.driver_money_receipts r
    JOIN petshop.money_places mp ON mp.id = r.money_place_id
    LEFT JOIN petshop.users u ON u.id = r.created_by
    WHERE r.received_on >= ${since}::date
    ORDER BY r.created_at DESC`)) as Record<string, unknown>[]
  const list: ReceivedReceipt[] = []
  for (const r of rows) {
    const lines = (typeof r.lines === 'string' ? JSON.parse(r.lines) : r.lines) as (ReceivedReceipt['lines'][number] & { branchId: number })[]
    if (branchId != null && !lines.some((l) => Number(l.branchId) === branchId)) continue
    list.push({
      id: Number(r.id), receiptNumber: String(r.receipt_number), tripId: Number(r.trip_id), tripNumber: String(r.trip_number),
      carrierName: (r.carrier_name as string | null) ?? null, placeName: String(r.place_name),
      receivedOn: String(r.received_on).slice(0, 10), expected: Number(r.expected_amount), received: Number(r.received_amount),
      shortfall: Number(r.shortfall_amount), note: (r.note as string | null) ?? null, createdByName: (r.created_by_name as string | null) ?? null,
      createdAt: new Date(r.created_at as string).toISOString(), status: r.status as 'ACTIVE' | 'CANCELLED',
      cancelReason: (r.cancel_reason as string | null) ?? null,
      cancelledAt: r.cancelled_at ? new Date(r.cancelled_at as string).toISOString() : null,
      lines: lines.map((l) => ({ trxNumber: l.trxNumber, store: l.store, branchName: l.branchName, paid: Number(l.paid), cash: Number(l.cash) })),
    })
  }
  return list
}

/** Uang driver truk & antar sendiri: siap diterima, trip belum selesai (terkunci), dan yang sudah diterima. */
export async function listDriverMoney(params: { branchId: number | null; now?: Date }): Promise<DriverMoneyList> {
  const [rows, branchRows, received] = await Promise.all([
    selectRows(db, null),
    db.select({ id: branches.id, name: branches.name }).from(branches),
    listReceipts(params.branchId),
  ])
  const urls = webUrlsFromEnv()
  const built = buildDriverMoneyTrips(rows, {
    branchNames: new Map(branchRows.map((b) => [b.id, b.name])),
    webBase: urls.logistik ?? urls.hris ?? null,
    branchId: params.branchId,
    now: params.now ?? new Date(),
  })
  const activeByTrip = new Map(received.filter((r) => r.status === 'ACTIVE').map((r) => [r.tripId, r]))
  const truckReady = built.ready.filter((t) => t.source === 'TRUCK' && t.cashTotal > 0 && !activeByTrip.has(t.tripId))
  const trxIds = [...new Set(truckReady.flatMap((t) => cashPayments(t).flatMap((p) => p.notes.map((n) => n.transactionId))))]
  const debts = await debtsOf(db, trxIds, false)
  const ready = built.ready.map((t) => {
    if (t.source !== 'TRUCK' || t.cashTotal <= 0) return { ...t, cash: null }
    const done = activeByTrip.get(t.tripId)
    if (done) return { ...t, cash: { state: 'RECEIVED' as const, receiptNumber: done.receiptNumber, receiptId: done.id } }
    const plan = planCashReceipt(cashPayments(t), debts)
    return {
      ...t,
      cash: plan.holds.length
        ? { state: 'HOLD' as const, expected: plan.expected, holds: plan.holds }
        : { state: 'READY' as const, expected: plan.expected },
    }
  })
  // Yang tunainya sudah beres tidak menumpuk di Belum diterima: tunai truk yang sudah diterima dan tunai antar sendiri yang
  // sudah masuk laci cabang dilepas; transfer tetap tampil (menunggu tahap 3).
  const open = ready.flatMap((t) => {
    const done = (p: DriverMoneyTrip['payments'][number]) =>
      p.kind === 'CASH' && (t.cash?.state === 'RECEIVED' || (t.source === 'SELF' && p.branchCash != null))
    const payments = t.payments.filter((p) => !done(p))
    if (!payments.length) return []
    if (payments.length === t.payments.length) return [t]
    const sum = (k: 'CASH' | 'TRANSFER') => payments.filter((p) => p.kind === k).reduce((a, p) => a + p.received, 0)
    return [{ ...t, payments, cashTotal: sum('CASH'), transferTotal: sum('TRANSFER') }]
  })
  return { ready: open, running: built.running, received }
}

/** Tempat Uang tujuan: Tunai atau Rekening yang aktif dan dipegang Finance (keputusan owner 2026-12-11). */
async function financePlace(tx: Tx, id: number) {
  const [place] = await tx.select().from(moneyPlaces).where(eq(moneyPlaces.id, id)).limit(1)
  if (!place) throw new DepositError('Tempat Uang tujuan tidak ditemukan', 404)
  if (place.kind !== 'CASH' && place.kind !== 'BANK') throw new DepositError('Tujuan uang driver harus Tunai atau Rekening, bukan Laci kasir')
  if (place.heldBy !== 'FINANCE') throw new DepositError(`"${place.name}" tidak dipegang Finance — pilih Tempat Uang Finance`)
  if (!place.isActive) throw new DepositError(`Tempat Uang "${place.name}" sedang nonaktif`)
  return place
}

async function cashMethodId(tx: Tx): Promise<number> {
  const [m] = await tx.select({ id: paymentMethods.id }).from(paymentMethods).where(eq(paymentMethods.type, 'CASH')).orderBy(asc(paymentMethods.id)).limit(1)
  if (!m) throw new DepositError('Metode bayar Tunai tidak ditemukan', 500)
  return m.id
}

async function nextReceiptNumber(tx: Tx, date: string): Promise<string> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('driver_money_receipt_number'))`)
  const prefix = driverMoneyReceiptPrefix(date)
  const [row] = (await tx.execute(sql`
    SELECT COALESCE(MAX(substring(receipt_number FROM ${prefix.length + 1}::int)::int), 0) AS last
    FROM petshop.driver_money_receipts WHERE receipt_number LIKE ${prefix + '%'}`)) as Record<string, unknown>[]
  return `${prefix}${String(Number(row?.last ?? 0) + 1).padStart(2, '0')}`
}

function audit(tx: Tx, actor: DriverMoneyActor, action: string, recordId: number, oldData: unknown, newData: unknown) {
  return tx.insert(auditLogs).values({
    branchId: actor.branchId, userId: actor.userId, action, tableName: 'driver_money_receipts', recordId: String(recordId),
    oldData: oldData == null ? null : JSON.stringify(oldData), newData: newData == null ? null : JSON.stringify(newData),
  })
}

const isUniqueViolation = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505'

export type ReceiveDriverCashInput = { tripId: number; moneyPlaceId: number; receivedAmount: number; note?: string | null }

/** Finance menerima tunai satu trip truk Selesai (sekali Terima = semua tunai trip itu). */
export async function receiveDriverCash(input: ReceiveDriverCashInput, actor: DriverMoneyActor) {
  if (!Number.isInteger(input.receivedAmount) || input.receivedAmount < 0) throw new DepositError('Uang diterima harus rupiah bulat ≥ 0')
  const note = input.note?.trim() ? input.note.trim().slice(0, 255) : null
  try {
    return await db.transaction(async (tx) => {
      const place = await financePlace(tx, input.moneyPlaceId)
      const rows = await selectRows(tx, input.tripId)
      if (!rows.length) throw new DepositError('Trip tidak ditemukan atau tidak membawa uang', 404)
      const trips = buildDriverMoneyTrips(rows, { branchNames: new Map(), webBase: null, branchId: null, now: new Date() })
      const trip = trips.ready[0]
      if (!trip) throw new DepositError('Trip belum Selesai — minta driver menyelesaikan trip (Sampai Garasi) dulu', 409)
      const payments = cashPayments(trip)
      if (!payments.some((p) => p.received > 0)) throw new DepositError('Trip ini tidak membawa uang tunai', 409)

      const transactionIds = [...new Set(payments.flatMap((p) => p.notes.map((n: DriverMoneyNote) => n.transactionId)))]
      const plan = planCashReceipt(payments, await debtsOf(tx, transactionIds, true))
      if (plan.holds.length) throw new DepositError(`Belum bisa diterima: ${plan.holds[0]}`, 409, 'HOLD')
      if (actor.branchScope !== 'ALL' && plan.lines.some((l) => l.branchId !== actor.branchId)) {
        throw new DepositError('Ada nota cabang lain di trip ini — minta Finance pusat yang menerima', 403)
      }
      const cash = allocateReceived(plan.lines.map((l) => l.paid), input.receivedAmount)
      const today = todayWibDate()
      const receiptNumber = await nextReceiptNumber(tx, today)
      const carrierId = (rows[0] as { carrier_employee_id: number | null }).carrier_employee_id
      const [receipt] = await tx.insert(driverMoneyReceipts).values({
        receiptNumber, source: 'TRUCK', tripId: trip.tripId, tripNumber: trip.tripNumber,
        carrierEmployeeId: carrierId == null ? null : Number(carrierId), carrierName: trip.carrierName?.slice(0, 120) ?? null,
        moneyPlaceId: place.id, heldBy: place.heldBy, receivedOn: today,
        expectedAmount: plan.expected, receivedAmount: input.receivedAmount, shortfallAmount: plan.expected - input.receivedAmount,
        note, createdBy: actor.userId,
      }).returning()

      const methodId = await cashMethodId(tx)
      const debtNote = `Uang Driver ${receiptNumber} · trip ${trip.tripNumber}`
      for (const [i, line] of plan.lines.entries()) {
        const [debt] = await tx.select().from(customerDebts).where(eq(customerDebts.id, line.debtId)).limit(1)
        // Pelunasan tunai tanpa shift: uangnya tidak di laci mana pun, langsung di Tempat Uang Finance.
        const [payment] = await tx.insert(debtPayments).values({
          debtId: line.debtId, branchId: line.branchId, shiftId: null, amount: line.paid, paymentMethodId: methodId,
          note: debtNote, createdBy: actor.userId,
        }).returning({ id: debtPayments.id })
        const paid = debt.paidAmount + line.paid
        const remaining = debt.remainingAmount - line.paid
        await tx.update(customerDebts)
          .set({ paidAmount: paid, remainingAmount: remaining, status: debtStatusAfterCover(remaining, paid, debt.depositAppliedAmount) })
          .where(eq(customerDebts.id, line.debtId))
        await tx.insert(driverMoneyReceiptLines).values({
          receiptId: receipt.id, paymentId: line.paymentId, store: line.store.slice(0, 200), transactionId: line.transactionId,
          trxNumber: line.trxNumber.slice(0, 60), debtId: line.debtId, branchId: line.branchId, paidAmount: line.paid,
          cashAmount: cash[i], debtPaymentId: payment.id,
        })
      }

      // Per cabang nota: uang masuk Tempat Uang + pelunasan otomatis utang antar cabang (seperti setoran cabang itu).
      const byBranch = new Map<number, number>()
      plan.lines.forEach((l, i) => byBranch.set(l.branchId, (byBranch.get(l.branchId) ?? 0) + cash[i]))
      const settlements = []
      for (const [branchId, amount] of byBranch) {
        if (amount <= 0) continue
        await tx.insert(moneyMovements).values({
          fromMoneyPlaceId: null, toMoneyPlaceId: place.id, amount, occurredOn: today, sourceType: SOURCE, sourceId: receipt.id, createdBy: actor.userId,
        })
        settlements.push(await settleFromVerifiedSource(tx, {
          sourceType: SOURCE, sourceId: receipt.id, branchId, amount, heldBy: place.heldBy, reference: receiptNumber, userId: actor.userId,
        }))
      }
      await audit(tx, actor, 'DRIVER_MONEY_RECEIVE', receipt.id, null, {
        receiptNumber, tripId: trip.tripId, moneyPlaceId: place.id, expected: plan.expected, received: input.receivedAmount,
        shortfall: plan.expected - input.receivedAmount, lines: plan.lines.map((l, i) => ({ ...l, cash: cash[i] })), settlements,
      })
      return { ...receipt, settlements }
    })
  } catch (e) {
    if (isUniqueViolation(e)) throw new DepositError('Uang trip ini sudah diterima — muat ulang', 409)
    if (e instanceof Error && !(e instanceof DepositError) && /Uang diterima/.test(e.message)) throw new DepositError(e.message)
    throw e
  }
}

/** Batalkan penerimaan (Owner/GM, beralasan): piutang kembali, uang & pelunasan otomatis dibalik, baris dilepas. */
export async function cancelDriverMoneyReceipt(id: number, reason: string, actor: DriverMoneyActor) {
  if (!DEPOSIT_CORRECTOR_ROLES.includes(actor.role)) throw new DepositError('Hanya Owner/GM yang boleh membatalkan penerimaan uang driver', 403)
  const cleanReason = reason.trim().slice(0, 255)
  if (!cleanReason) throw new DepositError('Alasan batal wajib diisi')
  return db.transaction(async (tx) => {
    const [receipt] = await tx.select().from(driverMoneyReceipts).where(eq(driverMoneyReceipts.id, id)).for('update')
    if (!receipt) throw new DepositError('Penerimaan tidak ditemukan', 404)
    if (receipt.status !== 'ACTIVE') throw new DepositError('Penerimaan ini sudah dibatalkan', 409)
    const now = new Date()
    const lines = await tx.select().from(driverMoneyReceiptLines)
      .where(and(eq(driverMoneyReceiptLines.receiptId, id), isNull(driverMoneyReceiptLines.releasedAt)))
    const debtIds = [...new Set(lines.map((l) => l.debtId))]
    if (debtIds.length) await tx.select({ id: customerDebts.id }).from(customerDebts).where(inArray(customerDebts.id, debtIds)).for('update')
    for (const l of lines) {
      await tx.update(debtPayments)
        .set({ voidedAt: now, voidedBy: actor.userId, voidReason: `Batal ${receipt.receiptNumber}: ${cleanReason}`.slice(0, 255) })
        .where(and(eq(debtPayments.id, l.debtPaymentId), isNull(debtPayments.voidedAt)))
    }
    for (const debtId of debtIds) {
      const [debt] = await tx.select().from(customerDebts).where(eq(customerDebts.id, debtId)).limit(1)
      const [{ paid }] = await tx.select({ paid: sql<number>`COALESCE(SUM(${debtPayments.amount}), 0)` }).from(debtPayments)
        .where(and(eq(debtPayments.debtId, debtId), isNull(debtPayments.voidedAt)))
      const newPaid = Number(paid)
      const remaining = debt.totalAmount - newPaid - debt.writtenOffAmount - debt.depositAppliedAmount
      await tx.update(customerDebts)
        .set({ paidAmount: newPaid, remainingAmount: remaining, status: debtStatusAfterCover(remaining, newPaid, debt.depositAppliedAmount) })
        .where(eq(customerDebts.id, debtId))
    }
    const movements = await tx.select().from(moneyMovements)
      .where(and(eq(moneyMovements.sourceType, SOURCE), eq(moneyMovements.sourceId, id), isNull(moneyMovements.reversalOfId)))
    for (const m of movements) {
      await tx.insert(moneyMovements).values({
        fromMoneyPlaceId: m.fromMoneyPlaceId, toMoneyPlaceId: m.toMoneyPlaceId, amount: -m.amount, occurredOn: m.occurredOn,
        sourceType: SOURCE, sourceId: id, reversalOfId: m.id, createdBy: actor.userId,
      })
    }
    const reversed = await reverseSettlements(tx, {
      sourceType: SOURCE, sourceId: id, reference: receipt.receiptNumber, reason: cleanReason, userId: actor.userId, now,
      notes: `Batal pelunasan otomatis uang driver ${receipt.receiptNumber}: ${cleanReason}`,
    })
    await tx.update(driverMoneyReceiptLines).set({ releasedAt: now })
      .where(and(eq(driverMoneyReceiptLines.receiptId, id), isNull(driverMoneyReceiptLines.releasedAt)))
    const [updated] = await tx.update(driverMoneyReceipts)
      .set({ status: 'CANCELLED', cancelledBy: actor.userId, cancelledAt: now, cancelReason: cleanReason })
      .where(eq(driverMoneyReceipts.id, id)).returning()
    await audit(tx, actor, 'DRIVER_MONEY_CANCEL', id, { status: 'ACTIVE' }, { status: 'CANCELLED', reason: cleanReason, settlementsReversed: reversed })
    return updated
  })
}

/** Pelunasan piutang milik penerimaan Uang Driver yang masih berlaku (tidak boleh dibatalkan satu-satu). */
export async function driverMoneyReceiptOfPayment(executor: Executor, debtPaymentId: number): Promise<string | null> {
  const [row] = (await executor.execute(sql`
    SELECT r.receipt_number FROM petshop.driver_money_receipt_lines l
    JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
    WHERE l.debt_payment_id = ${debtPaymentId} AND l.released_at IS NULL AND r.status = 'ACTIVE' LIMIT 1`)) as Record<string, unknown>[]
  return row ? String(row.receipt_number) : null
}
