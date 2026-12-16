import {
  db, appSettings, auditLogs, branches, customerDebts, debtPayments, driverMoneyReceiptLines, driverMoneyReceipts, moneyMovements, moneyPlaces,
  paymentMethodMoneyPlaces, paymentMethods, shifts, and, asc, eq, inArray, isNull, sql,
} from '@/lib/db'
import { webUrlsFromEnv } from '@/lib/web-access'
import { todayWibDate } from '../payment-date'
import { DepositError } from './deposit-error'
import { DEPOSIT_CORRECTOR_ROLES } from './deposit-rules'
import { reverseSettlements, settleFromVerifiedSource } from './deposit-settlement-service'
import { debtStatusAfterCover } from './customer-deposit-service'
import {
  DRIVER_MONEY_SETTINGS_KEY, buildDriverMoneyTrips, driverMoneyReceiptPrefix, driverMoneyStartProblem,
  openCashPayment, parseDriverMoneySettings, planCashReceipt, planNoteReceipt,
  type CashNoteChoice, type DebtNow, type HandoverReportKind, type OpenCashPayment, type ReceivedNote, type DriverMoneySettings, type DriverMoneyNote, type DriverMoneyRow, type DriverMoneyTrip,
} from './driver-money-rules'

// Uang Driver (Setoran; spec docs/work/specs/2026-12-11-uang-driver-setoran-design.md).
// Tahap 1 baca-saja dari view `logistics.bo_driver_money` (migrasi logistics 0031). bo_app tidak membaca tabel logistics lain.
// Tahap 2 Terima tunai trip truk: penerimaan petshop.driver_money_receipts (migrasi 0091) → pelunasan piutang per nota,
// uang ke Tempat Uang dipegang Finance (money_movements DRIVER_MONEY) + pelunasan otomatis utang antar cabang per cabang
// nota (sama dengan Terima Setoran), kurang serah atas nama pembawa. Batal = pembalikan, tanpa hapus.
// Tahap 3 Terima transfer per toko (truk & antar sendiri): pelunasan non-tunai tanpa shift sebesar yang masuk, dengan
// metode bayar pilihan Finance → antrean Non-tunai biasa (baris cabang per hari) yang mencocokkan mutasi dan rekening.
// Sisa yang tidak masuk tetap piutang toko, bukan kurang serah driver (keputusan owner 2026-12-11).
// Per nota (spec 2026-12-16-uang-driver-per-nota): tunai diterima nota demi nota, tujuannya Tempat Uang Finance atau laci
// kasir cabang pemilik nota. Serah ke cabang: piutang lunas saat itu juga, uang masuk shift saat kasir menekan Terima
// (driver-money-handover.ts); utang antar cabang baru terpotong saat setoran shift itu diverifikasi.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Executor = Pick<typeof db, 'execute'>

/** Kolom `timestamp` (UTC tanpa zona) dari kueri mentah → ISO. */
export const utcIso = (v: unknown): string | null => {
  if (v == null) return null
  if (v instanceof Date) return v.toISOString()
  const text = String(v).replace(' ', 'T')
  return new Date(/Z$|[+-]\d\d(:?\d\d)?$/.test(text) ? text : `${text}Z`).toISOString()
}

export type DriverMoneyActor = { userId: number; branchId: number; role: string; branchScope: string }

const SOURCE = 'DRIVER_MONEY' as const

type RowFilter = { tripId: number } | { source: 'TRUCK' | 'SELF'; paymentId: number } | null

/** Pengaturan Uang Driver (tanggal mulai). */
export async function getDriverMoneySettings(executor: Executor = db): Promise<DriverMoneySettings> {
  const rows = (await executor.execute(sql`
    SELECT value FROM petshop.app_settings WHERE key = ${DRIVER_MONEY_SETTINGS_KEY} LIMIT 1`)) as Record<string, unknown>[]
  return parseDriverMoneySettings((rows[0]?.value as string | undefined) ?? null)
}

const beforeStart = (startDate: string | null) =>
  startDate ? ` (uang yang dicatat sebelum tanggal mulai Uang Driver ${startDate} diurus di kasir)` : ''

export type SetDriverMoneyStartInput = { startDate: string; reason: string }

/** Owner/GM mengisi tanggal mulai Uang Driver (beralasan, tercatat di Log Aktivitas). */
export async function setDriverMoneyStartDate(input: SetDriverMoneyStartInput, actor: DriverMoneyActor): Promise<DriverMoneySettings> {
  if (!DEPOSIT_CORRECTOR_ROLES.includes(actor.role)) throw new DepositError('Hanya Owner/GM yang boleh mengubah tanggal mulai Uang Driver', 403)
  const problem = driverMoneyStartProblem(input.startDate, todayWibDate())
  if (problem) throw new DepositError(problem)
  const reason = input.reason.trim().slice(0, 255)
  if (!reason) throw new DepositError('Alasan wajib diisi')
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${DRIVER_MONEY_SETTINGS_KEY}))`)
    const before = await getDriverMoneySettings(tx)
    const next: DriverMoneySettings = { startDate: input.startDate }
    const value = JSON.stringify(next)
    await tx.insert(appSettings).values({ key: DRIVER_MONEY_SETTINGS_KEY, value, updatedBy: actor.userId })
      .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date(), updatedBy: actor.userId } })
    await tx.insert(auditLogs).values({
      branchId: actor.branchId, userId: actor.userId, action: 'DRIVER_MONEY_START_DATE', tableName: 'app_settings',
      recordId: DRIVER_MONEY_SETTINGS_KEY, oldData: JSON.stringify(before), newData: JSON.stringify({ ...next, reason }),
    })
    return next
  })
}

function selectRows(executor: Executor, filter: RowFilter, startDate: string | null) {
  const conditions = [
    filter == null ? null
      : 'tripId' in filter ? sql`m.source = 'TRUCK' AND m.trip_id = ${filter.tripId}`
      : sql`m.source = ${filter.source} AND m.payment_id = ${filter.paymentId} AND m.method = 'TRANSFER'`,
    // Tanggal mulai Uang Driver: cara bayar yang dicatat sebelumnya diurus cara lama (kasir).
    startDate == null ? null : sql`(m.recorded_at AT TIME ZONE 'Asia/Jakarta')::date >= ${startDate}::date`,
  ].filter((c) => c != null)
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
    ${conditions.length ? sql`WHERE ${sql.join(conditions, sql` AND `)}` : sql``}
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

const transferKey = (source: string, paymentId: number) => `${source}-${paymentId}`

type ActivePayment = { receiptId: number; receiptNumber: string; received: number }

/** Cara bayar (toko) yang uangnya sedang berlaku diterima, kunci `${source}-${paymentId}`. Tanpa batas tanggal. */
async function activePayments(executor: Executor): Promise<Map<string, ActivePayment>> {
  const rows = (await executor.execute(sql`
    SELECT DISTINCT l.source, l.payment_id, r.id, r.receipt_number, r.received_amount
    FROM petshop.driver_money_receipt_lines l JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
    WHERE l.released_at IS NULL AND r.status = 'ACTIVE'`)) as Record<string, unknown>[]
  return new Map(rows.map((r) => [transferKey(String(r.source), Number(r.payment_id)), {
    receiptId: Number(r.id), receiptNumber: String(r.receipt_number), received: Number(r.received_amount),
  }]))
}

/** Nota yang uangnya sedang berlaku diterima per cara bayar, kunci `${source}-${paymentId}`. Tanpa batas tanggal. */
async function receivedNotes(executor: Executor): Promise<Map<string, (ReceivedNote & { receiptNumber: string })[]>> {
  const rows = (await executor.execute(sql`
    SELECT l.source, l.payment_id, l.transaction_id, l.paid_amount, r.receipt_number
    FROM petshop.driver_money_receipt_lines l JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
    WHERE l.released_at IS NULL AND r.status = 'ACTIVE' AND r.kind = 'CASH'`)) as Record<string, unknown>[]
  const map = new Map<string, (ReceivedNote & { receiptNumber: string })[]>()
  for (const r of rows) {
    const key = transferKey(String(r.source), Number(r.payment_id))
    map.set(key, [...(map.get(key) ?? []), {
      transactionId: Number(r.transaction_id), paid: Number(r.paid_amount), receiptNumber: String(r.receipt_number),
    }])
  }
  return map
}

const isTruckCash = (p: DriverMoneyTrip['payments'][number]) => p.source === 'TRUCK' && p.kind === 'CASH' && p.received > 0

export type ReceivedReceipt = {
  id: number; receiptNumber: string; kind: 'CASH' | 'TRANSFER'; source: 'TRUCK' | 'SELF'; paymentId: number | null
  tripId: number; tripNumber: string; carrierName: string | null
  /** Tunai: Tempat Uang tujuan. Transfer: metode bayar (rekening penerima). */
  placeName: string
  receivedOn: string; expected: number; received: number; shortfall: number; note: string | null; createdByName: string | null
  createdAt: string; status: 'ACTIVE' | 'CANCELLED'; cancelReason: string | null; cancelledAt: string | null
  /** Batal satu toko: nomor penggantinya (di penerimaan lama) / nomor yang digantikan (di penerimaan baru). */
  replacedBy: string | null; replaces: string | null
  lines: { paymentId: number; trxNumber: string; store: string; branchName: string; paid: number; cash: number }[]
  /** Diserahkan ke laci kasir cabang; null = masuk Tempat Uang Finance. */
  handover: ReceiptHandover | null
}

export type ReceiptHandover = {
  branchName: string
  acceptedAt: string | null
  acceptedByName: string | null
  shiftNumber: number | null
  /** Laporan terakhir kasir selama uangnya belum diterima. */
  report: { kind: HandoverReportKind; note: string; byName: string | null; at: string } | null
}

/** Tunai truk satu toko: sisa uang, nota yang belum diterima, dan nota yang sudah (nomor UD). */
export type DriverMoneyCashState = OpenCashPayment & { received: { transactionId: number; paid: number; receiptNumber: string }[] }

export type DriverMoneyTransferState =
  | { state: 'RECEIVED'; receiptNumber: string; receiptId: number; received: number }
  | { state: 'READY'; expected: number; branchIds: number[] }
  | { state: 'HOLD'; expected: number; holds: string[] }

/** Metode bayar non-tunai yang ditautkan ke rekening di cabang tertentu (Pengaturan › Metode bayar per toko). */
export type TransferMethodChoice = { id: number; name: string; branchIds: number[] }

export type DriverMoneyList = {
  ready: (DriverMoneyTrip & { cash: Record<string, DriverMoneyCashState>; transfers: Record<string, DriverMoneyTransferState> })[]
  running: DriverMoneyTrip[]
  received: ReceivedReceipt[]
  transferMethods: TransferMethodChoice[]
  /** Cabang yang punya laci kasir aktif (boleh menerima serahan). */
  drawerBranchIds: number[]
  settings: DriverMoneySettings
}

/** Laporan kasir dari json_build_object (waktu UTC tanpa zona). */
export function handoverReportOf(raw: unknown): { kind: HandoverReportKind; note: string; byName: string | null; at: string } | null {
  const v = (typeof raw === 'string' ? JSON.parse(raw) : raw) as { kind: HandoverReportKind; note: string; byName: string | null; at: string } | null
  return v ? { kind: v.kind, note: v.note, byName: v.byName, at: utcIso(v.at)! } : null
}

/** Penerimaan 30 hari terakhir (berlaku dan batal), terbaru di atas. */
async function listReceipts(branchId: number | null): Promise<ReceivedReceipt[]> {
  const since = todayWibDate(new Date(Date.now() - 30 * 86_400_000))
  const rows = (await db.execute(sql`
    SELECT r.*, COALESCE(mp.name, pm.name, 'Laci kasir ' || hb.name) AS place_name, u.name AS created_by_name,
      hb.name AS handover_branch_name, hu.name AS handover_accepted_by_name, hs.shift_number AS handover_shift_number,
      (SELECT json_build_object('kind', p.kind, 'note', p.note, 'byName', pu.name, 'at', p.reported_at)
        FROM petshop.driver_money_handover_reports p JOIN petshop.users pu ON pu.id = p.reported_by
        WHERE p.receipt_id = r.id ORDER BY p.id DESC LIMIT 1) AS handover_report,
      (SELECT n.receipt_number FROM petshop.driver_money_receipts n WHERE n.replaces_receipt_id = r.id) AS replaced_by,
      (SELECT o.receipt_number FROM petshop.driver_money_receipts o WHERE o.id = r.replaces_receipt_id) AS replaces,
      COALESCE((SELECT json_agg(json_build_object('paymentId', l.payment_id, 'trxNumber', l.trx_number, 'store', l.store, 'branchName', b.name,
        'paid', l.paid_amount, 'cash', l.cash_amount, 'branchId', l.branch_id) ORDER BY l.id)
        FROM petshop.driver_money_receipt_lines l JOIN petshop.branches b ON b.id = l.branch_id
        WHERE l.receipt_id = r.id), '[]'::json) AS lines
    FROM petshop.driver_money_receipts r
    LEFT JOIN petshop.money_places mp ON mp.id = r.money_place_id
    LEFT JOIN petshop.payment_methods pm ON pm.id = r.payment_method_id
    LEFT JOIN petshop.users u ON u.id = r.created_by
    LEFT JOIN petshop.branches hb ON hb.id = r.handover_branch_id
    LEFT JOIN petshop.users hu ON hu.id = r.handover_accepted_by
    LEFT JOIN petshop.shifts hs ON hs.id = r.handover_shift_id
    -- Serahan yang belum diterima kasir tetap tampil walau sudah lewat 30 hari.
    WHERE r.received_on >= ${since}::date
      OR (r.status = 'ACTIVE' AND r.handover_branch_id IS NOT NULL AND r.handover_accepted_at IS NULL)
    ORDER BY r.created_at DESC, r.id DESC`)) as Record<string, unknown>[]
  const list: ReceivedReceipt[] = []
  for (const r of rows) {
    const lines = (typeof r.lines === 'string' ? JSON.parse(r.lines) : r.lines) as (ReceivedReceipt['lines'][number] & { branchId: number })[]
    if (branchId != null && !lines.some((l) => Number(l.branchId) === branchId)) continue
    list.push({
      id: Number(r.id), receiptNumber: String(r.receipt_number), kind: r.kind as 'CASH' | 'TRANSFER', source: r.source as 'TRUCK' | 'SELF',
      paymentId: r.payment_id == null ? null : Number(r.payment_id), tripId: Number(r.trip_id), tripNumber: String(r.trip_number),
      carrierName: (r.carrier_name as string | null) ?? null, placeName: String(r.place_name),
      receivedOn: String(r.received_on).slice(0, 10), expected: Number(r.expected_amount), received: Number(r.received_amount),
      shortfall: Number(r.shortfall_amount), note: (r.note as string | null) ?? null, createdByName: (r.created_by_name as string | null) ?? null,
      createdAt: new Date(r.created_at as string).toISOString(), status: r.status as 'ACTIVE' | 'CANCELLED',
      cancelReason: (r.cancel_reason as string | null) ?? null,
      cancelledAt: r.cancelled_at ? new Date(r.cancelled_at as string).toISOString() : null,
      replacedBy: (r.replaced_by as string | null) ?? null, replaces: (r.replaces as string | null) ?? null,
      lines: lines.map((l) => ({ paymentId: Number(l.paymentId), trxNumber: l.trxNumber, store: l.store, branchName: l.branchName, paid: Number(l.paid), cash: Number(l.cash) })),
      handover: r.handover_branch_id == null ? null : {
        branchName: String(r.handover_branch_name), acceptedAt: utcIso(r.handover_accepted_at),
        acceptedByName: (r.handover_accepted_by_name as string | null) ?? null,
        shiftNumber: r.handover_shift_number == null ? null : Number(r.handover_shift_number),
        report: r.handover_accepted_at != null ? null : handoverReportOf(r.handover_report),
      },
    })
  }
  return list
}

/** Uang driver truk & antar sendiri: siap diterima, trip belum selesai (terkunci), dan yang sudah diterima. */
export async function listDriverMoney(params: { branchId: number | null; now?: Date }): Promise<DriverMoneyList> {
  const settings = await getDriverMoneySettings(db)
  const [rows, branchRows, received, transferMethods, active, notesDone, drawers] = await Promise.all([
    selectRows(db, null, settings.startDate),
    db.select({ id: branches.id, name: branches.name }).from(branches),
    listReceipts(params.branchId),
    listTransferMethods(db),
    activePayments(db),
    receivedNotes(db),
    db.selectDistinct({ branchId: moneyPlaces.branchId }).from(moneyPlaces).where(and(eq(moneyPlaces.kind, 'DRAWER'), eq(moneyPlaces.isActive, true))),
  ])
  const urls = webUrlsFromEnv()
  const built = buildDriverMoneyTrips(rows, {
    branchNames: new Map(branchRows.map((b) => [b.id, b.name])),
    webBase: urls.logistik ?? urls.hris ?? null,
    branchId: params.branchId,
    now: params.now ?? new Date(),
  })
  const openTransfers = built.ready.flatMap((t) => t.payments.filter((p) => p.kind === 'TRANSFER' && !active.has(p.key)))
  const openCash = built.ready.flatMap((t) => t.payments.filter(isTruckCash))
  const trxIds = [...new Set([...openCash, ...openTransfers].flatMap((p) => p.notes.map((n) => n.transactionId)))]
  const debts = await debtsOf(db, trxIds, false)
  const ready = built.ready.map((t) => {
    const cash: Record<string, DriverMoneyCashState> = {}
    for (const p of t.payments.filter(isTruckCash)) {
      const done = notesDone.get(p.key) ?? []
      cash[p.key] = { ...openCashPayment(p, done, debts), received: done }
    }
    const transfers: Record<string, DriverMoneyTransferState> = {}
    for (const p of t.payments) {
      if (p.kind !== 'TRANSFER') continue
      const done = active.get(p.key)
      if (done) {
        transfers[p.key] = { state: 'RECEIVED', receiptNumber: done.receiptNumber, receiptId: done.receiptId, received: done.received }
        continue
      }
      const plan = planCashReceipt([{ paymentId: p.paymentId, store: p.store, received: p.received, notes: p.notes }], debts)
      transfers[p.key] = plan.holds.length
        ? { state: 'HOLD', expected: p.received, holds: plan.holds }
        : { state: 'READY', expected: p.received, branchIds: [...new Set(plan.lines.map((l) => l.branchId))] }
    }
    return { ...t, cash, transfers }
  })
  // Yang sudah beres tidak menumpuk di Belum diterima: tunai truk yang semua uangnya sudah diterima, tunai antar sendiri yang
  // sudah masuk laci cabang, dan transfer yang sudah diterima dilepas.
  const open = ready.flatMap((t) => {
    const leftOf = (p: DriverMoneyTrip['payments'][number]) => t.cash[p.key]?.left ?? p.received
    const done = (p: DriverMoneyTrip['payments'][number]) =>
      p.kind === 'CASH'
        ? (isTruckCash(p) && leftOf(p) <= 0) || (t.source === 'SELF' && p.branchCash != null)
        : t.transfers[p.key]?.state === 'RECEIVED'
    const payments = t.payments.filter((p) => !done(p))
    if (!payments.length) return []
    const sum = (k: 'CASH' | 'TRANSFER') => payments.filter((p) => p.kind === k).reduce((a, p) => a + leftOf(p), 0)
    return [{ ...t, payments, cashTotal: sum('CASH'), transferTotal: sum('TRANSFER') }]
  })
  return { ready: open, running: built.running, received, transferMethods, drawerBranchIds: drawers.map((d) => d.branchId), settings }
}

async function listTransferMethods(executor: Executor): Promise<TransferMethodChoice[]> {
  const rows = (await executor.execute(sql`
    SELECT pm.id, pm.name, array_agg(l.branch_id ORDER BY l.branch_id) AS branch_ids
    FROM petshop.payment_methods pm
    JOIN petshop.payment_method_money_places l ON l.payment_method_id = pm.id
    WHERE pm.type NOT IN ('CASH', 'DEBT')
    GROUP BY pm.id, pm.name ORDER BY pm.name`)) as Record<string, unknown>[]
  return rows.map((r) => ({ id: Number(r.id), name: String(r.name), branchIds: (r.branch_ids as number[]).map(Number) }))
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

export type ReceiveDriverCashInput = {
  tripId: number
  /** Tempat Uang Finance, atau null = diserahkan ke laci kasir cabang pemilik nota. */
  moneyPlaceId: number | null
  lines: CashNoteChoice[]
  note?: string | null
}

/** Pesan aturan murni (Error biasa) diteruskan ke Finance sebagai DepositError. */
function checked<T>(plan: () => T): T {
  try {
    return plan()
  } catch (e) {
    throw new DepositError(e instanceof Error ? e.message : 'Data tidak valid', 409)
  }
}

/** Cabang tujuan serahan: satu cabang untuk semua nota yang dipilih, dan cabangnya punya laci kasir. */
async function handoverBranch(tx: Tx, lines: { branchId: number; trxNumber: string; cash: number }[]) {
  const branchIds = [...new Set(lines.map((l) => l.branchId))]
  if (branchIds.length !== 1) throw new DepositError('Nota yang diserahkan sekaligus harus milik satu cabang — serahkan per cabang')
  const empty = lines.find((l) => l.cash <= 0)
  if (empty) throw new DepositError(`Uang nota ${empty.trxNumber} nol, tidak ada yang diserahkan. Terima nota itu ke Tempat Uang Finance supaya kurang serahnya tercatat.`)
  const [branch] = await tx.select({ id: branches.id, name: branches.name }).from(branches).where(eq(branches.id, branchIds[0])).limit(1)
  const [drawer] = await tx.select({ id: moneyPlaces.id }).from(moneyPlaces)
    .where(and(eq(moneyPlaces.branchId, branchIds[0]), eq(moneyPlaces.kind, 'DRAWER'), eq(moneyPlaces.isActive, true))).limit(1)
  if (!drawer) throw new DepositError(`${branch?.name ?? 'Cabang ini'} tidak punya laci kasir aktif — terima uangnya ke Tempat Uang Finance`)
  return branch
}

/** Finance menerima tunai nota-nota pilihan dari satu trip truk Selesai ke satu tujuan. */
export async function receiveDriverCash(input: ReceiveDriverCashInput, actor: DriverMoneyActor) {
  const note = input.note?.trim() ? input.note.trim().slice(0, 255) : null
  try {
    return await db.transaction(async (tx) => {
      const place = input.moneyPlaceId == null ? null : await financePlace(tx, input.moneyPlaceId)
      const { startDate } = await getDriverMoneySettings(tx)
      const rows = await selectRows(tx, { tripId: input.tripId }, startDate)
      if (!rows.length) throw new DepositError(`Trip tidak ditemukan atau tidak membawa uang${beforeStart(startDate)}`, 404)
      const trips = buildDriverMoneyTrips(rows, { branchNames: new Map(), webBase: null, branchId: null, now: new Date() })
      const trip = trips.ready[0]
      if (!trip) throw new DepositError('Trip belum Selesai — minta driver menyelesaikan trip (Sampai Garasi) dulu', 409)
      const payments = trip.payments.filter(isTruckCash)
      if (!payments.length) throw new DepositError('Trip ini tidak membawa uang tunai', 409)

      // Dua penerimaan bersamaan untuk trip yang sama tidak boleh membagi sisa titipan yang sama.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`driver_money_trip:${trip.tripId}`}))`)
      const transactionIds = [...new Set(payments.flatMap((p) => p.notes.map((n: DriverMoneyNote) => n.transactionId)))]
      const debts = await debtsOf(tx, transactionIds, true)
      const done = await receivedNotes(tx)
      const lines = checked(() => planNoteReceipt(
        payments.map((p) => ({ paymentId: p.paymentId, store: p.store, open: openCashPayment(p, done.get(p.key) ?? [], debts) })),
        input.lines,
      ))
      if (actor.branchScope !== 'ALL' && lines.some((l) => l.branchId !== actor.branchId)) {
        throw new DepositError('Ada nota cabang lain — minta Finance pusat yang menerima', 403)
      }
      const branch = place ? null : await handoverBranch(tx, lines)
      const expected = lines.reduce((a, l) => a + l.paid, 0)
      const received = lines.reduce((a, l) => a + l.cash, 0)
      const today = todayWibDate()
      const receiptNumber = await nextReceiptNumber(tx, today)
      const carrierId = (rows[0] as { carrier_employee_id: number | null }).carrier_employee_id
      const [receipt] = await tx.insert(driverMoneyReceipts).values({
        receiptNumber, kind: 'CASH', source: 'TRUCK', tripId: trip.tripId, tripNumber: trip.tripNumber,
        carrierEmployeeId: carrierId == null ? null : Number(carrierId), carrierName: trip.carrierName?.slice(0, 120) ?? null,
        moneyPlaceId: place?.id ?? null, heldBy: place?.heldBy ?? null, handoverBranchId: branch?.id ?? null, receivedOn: today,
        expectedAmount: expected, receivedAmount: received, shortfallAmount: expected - received,
        note, createdBy: actor.userId,
      }).returning()

      const methodId = await cashMethodId(tx)
      const debtNote = `Uang Driver ${receiptNumber} · trip ${trip.tripNumber}${branch ? ` · diserahkan ke ${branch.name}` : ''}`.slice(0, 255)
      // Pelunasan tunai tanpa shift: uangnya tidak di laci mana pun (Tempat Uang Finance, atau menunggu kasir cabang).
      const pay = async (line: (typeof lines)[number], amount: number, text: string) => {
        const [row] = await tx.insert(debtPayments).values({
          debtId: line.debtId, branchId: line.branchId, shiftId: null, amount, paymentMethodId: methodId, note: text, createdBy: actor.userId,
        }).returning({ id: debtPayments.id })
        return row.id
      }
      for (const line of lines) {
        const [debt] = await tx.select().from(customerDebts).where(eq(customerDebts.id, line.debtId)).limit(1)
        // Serah ke cabang dengan uang kurang: hanya uang yang sampai yang kelak masuk laci, jadi kurang serahnya dipisah.
        const split = branch != null && line.cash < line.paid
        const debtPaymentId = await pay(line, split ? line.cash : line.paid, debtNote)
        const shortDebtPaymentId = split ? await pay(line, line.paid - line.cash, `Kurang serah driver · ${debtNote}`.slice(0, 255)) : null
        const paid = debt.paidAmount + line.paid
        const remaining = debt.remainingAmount - line.paid
        await tx.update(customerDebts)
          .set({ paidAmount: paid, remainingAmount: remaining, status: debtStatusAfterCover(remaining, paid, debt.depositAppliedAmount) })
          .where(eq(customerDebts.id, line.debtId))
        await tx.insert(driverMoneyReceiptLines).values({
          receiptId: receipt.id, source: 'TRUCK', paymentId: line.paymentId, store: line.store.slice(0, 200), transactionId: line.transactionId,
          trxNumber: line.trxNumber.slice(0, 60), debtId: line.debtId, branchId: line.branchId, paidAmount: line.paid,
          cashAmount: line.cash, debtPaymentId, shortDebtPaymentId,
        })
      }

      const settlements = place ? await postBranchCash(tx, receipt, lines.map((l) => ({ branchId: l.branchId, cashAmount: l.cash })), actor) : []
      await audit(tx, actor, 'DRIVER_MONEY_RECEIVE', receipt.id, null, {
        receiptNumber, tripId: trip.tripId, moneyPlaceId: place?.id ?? null, handoverBranchId: branch?.id ?? null, expected, received,
        shortfall: expected - received, lines, settlements,
      })
      return { ...receipt, settlements, handoverBranchName: branch?.name ?? null }
    })
  } catch (e) {
    if (isUniqueViolation(e)) throw new DepositError('Uang nota ini sudah diterima — muat ulang', 409)
    throw e
  }
}

export type ReceiveDriverTransferInput = {
  source: 'TRUCK' | 'SELF'; paymentId: number; paymentMethodId: number; receivedAmount: number; note?: string | null
}

/**
 * Finance menerima transfer satu toko (truk / antar sendiri) sesudah mencocokkan mutasi: piutang nota lunas sebesar yang
 * masuk (urut nota), sisanya tetap piutang toko. Pelunasan non-tunai tanpa shift → dicek lagi di antrean Non-tunai.
 */
export async function receiveDriverTransfer(input: ReceiveDriverTransferInput, actor: DriverMoneyActor) {
  if (!Number.isInteger(input.receivedAmount) || input.receivedAmount <= 0) throw new DepositError('Uang masuk harus rupiah bulat lebih dari 0')
  const note = input.note?.trim() ? input.note.trim().slice(0, 255) : null
  try {
    return await db.transaction(async (tx) => {
      const [method] = await tx.select().from(paymentMethods).where(eq(paymentMethods.id, input.paymentMethodId)).limit(1)
      if (!method) throw new DepositError('Metode bayar tidak ditemukan', 404)
      if (method.type === 'CASH' || method.type === 'DEBT') throw new DepositError('Pilih metode bayar non-tunai (rekening penerima transfer)')
      const { startDate } = await getDriverMoneySettings(tx)
      const rows = await selectRows(tx, { source: input.source, paymentId: input.paymentId }, startDate)
      if (!rows.length) throw new DepositError(`Transfer toko ini tidak ditemukan — muat ulang${beforeStart(startDate)}`, 404)
      const trips = buildDriverMoneyTrips(rows, { branchNames: new Map(), webBase: null, branchId: null, now: new Date() })
      const trip = trips.ready[0]
      if (!trip) throw new DepositError('Trip belum Selesai — minta driver menyelesaikan trip dulu', 409)
      const pay = trip.payments[0]
      const [done] = await tx.select({ number: driverMoneyReceipts.receiptNumber }).from(driverMoneyReceipts).where(and(
        eq(driverMoneyReceipts.kind, 'TRANSFER'), eq(driverMoneyReceipts.source, input.source),
        eq(driverMoneyReceipts.paymentId, input.paymentId), eq(driverMoneyReceipts.status, 'ACTIVE'))).limit(1)
      if (done) throw new DepositError(`Transfer toko ini sudah diterima (${done.number}) — muat ulang`, 409)
      if (input.receivedAmount > pay.received) {
        throw new DepositError(`Uang masuk melebihi transfer yang dicatat driver (Rp${pay.received.toLocaleString('id-ID')}). Kelebihannya urus di luar Uang Driver.`)
      }
      const transactionIds = [...new Set(pay.notes.map((n) => n.transactionId))]
      const plan = planCashReceipt(
        [{ paymentId: pay.paymentId, store: pay.store, received: input.receivedAmount, notes: pay.notes }],
        await debtsOf(tx, transactionIds, true),
      )
      if (plan.holds.length) throw new DepositError(`Belum bisa diterima: ${plan.holds[0]}`, 409, 'HOLD')
      if (actor.branchScope !== 'ALL' && plan.lines.some((l) => l.branchId !== actor.branchId)) {
        throw new DepositError('Ada nota cabang lain di toko ini — minta Finance pusat yang menerima', 403)
      }
      const branchIds = [...new Set(plan.lines.map((l) => l.branchId))]
      const linked = await tx.select({ branchId: paymentMethodMoneyPlaces.branchId }).from(paymentMethodMoneyPlaces)
        .where(and(eq(paymentMethodMoneyPlaces.paymentMethodId, method.id), inArray(paymentMethodMoneyPlaces.branchId, branchIds)))
      if (linked.length !== branchIds.length) {
        throw new DepositError(`Metode "${method.name}" belum ditautkan ke rekening di cabang nota ini — pilih metode lain atau tautkan dulu di Pengaturan`)
      }

      const today = todayWibDate()
      const receiptNumber = await nextReceiptNumber(tx, today)
      const carrierId = (rows[0] as { carrier_employee_id: number | null }).carrier_employee_id
      const [receipt] = await tx.insert(driverMoneyReceipts).values({
        receiptNumber, kind: 'TRANSFER', source: input.source, tripId: trip.tripId, tripNumber: trip.tripNumber,
        carrierEmployeeId: carrierId == null ? null : Number(carrierId), carrierName: trip.carrierName?.slice(0, 120) ?? null,
        paymentId: pay.paymentId, paymentMethodId: method.id, receivedOn: today,
        expectedAmount: pay.received, receivedAmount: input.receivedAmount, shortfallAmount: 0, note, createdBy: actor.userId,
      }).returning()

      const debtNote = `Uang Driver ${receiptNumber} · transfer ${pay.store} · trip ${trip.tripNumber}`.slice(0, 255)
      for (const line of plan.lines) {
        const [debt] = await tx.select().from(customerDebts).where(eq(customerDebts.id, line.debtId)).limit(1)
        // Tanpa shift: masuk baris cabang per hari di antrean Non-tunai, sama dengan pelunasan transfer di Back Office.
        const [payment] = await tx.insert(debtPayments).values({
          debtId: line.debtId, branchId: line.branchId, shiftId: null, amount: line.paid, paymentMethodId: method.id,
          note: debtNote, createdBy: actor.userId,
        }).returning({ id: debtPayments.id })
        const paid = debt.paidAmount + line.paid
        const remaining = debt.remainingAmount - line.paid
        await tx.update(customerDebts)
          .set({ paidAmount: paid, remainingAmount: remaining, status: debtStatusAfterCover(remaining, paid, debt.depositAppliedAmount) })
          .where(eq(customerDebts.id, line.debtId))
        await tx.insert(driverMoneyReceiptLines).values({
          receiptId: receipt.id, source: input.source, paymentId: pay.paymentId, store: line.store.slice(0, 200),
          transactionId: line.transactionId, trxNumber: line.trxNumber.slice(0, 60), debtId: line.debtId, branchId: line.branchId,
          paidAmount: line.paid, cashAmount: line.paid, debtPaymentId: payment.id,
        })
      }
      await audit(tx, actor, 'DRIVER_MONEY_RECEIVE', receipt.id, null, {
        receiptNumber, kind: 'TRANSFER', source: input.source, paymentId: pay.paymentId, paymentMethodId: method.id,
        recorded: pay.received, received: input.receivedAmount, lines: plan.lines,
      })
      return receipt
    })
  } catch (e) {
    if (isUniqueViolation(e)) throw new DepositError('Transfer toko ini sudah diterima — muat ulang', 409)
    throw e
  }
}

/**
 * Batalkan penerimaan (Owner/GM, beralasan): piutang kembali, uang & pelunasan otomatis dibalik, baris dilepas.
 * `paymentId` = hanya satu cara bayar (toko) dari penerimaan tunai: penerimaan lama batal dan langsung diganti penerimaan
 * baru berisi toko lainnya dengan tanggal, penerima, Tempat Uang, uang sampai, dan pelunasan piutang yang sama. Batas
 * terkecil = cara bayar, karena koreksi di Logistik dikunci per cara bayar (keputusan owner 2026-12-14).
 */
export async function cancelDriverMoneyReceipt(id: number, reason: string, actor: DriverMoneyActor, paymentId?: number | null) {
  if (!DEPOSIT_CORRECTOR_ROLES.includes(actor.role)) throw new DepositError('Hanya Owner/GM yang boleh membatalkan penerimaan uang driver', 403)
  const cleanReason = reason.trim().slice(0, 255)
  if (!cleanReason) throw new DepositError('Alasan batal wajib diisi')
  return db.transaction(async (tx) => {
    const [receipt] = await tx.select().from(driverMoneyReceipts).where(eq(driverMoneyReceipts.id, id)).for('update')
    if (!receipt) throw new DepositError('Penerimaan tidak ditemukan', 404)
    if (receipt.status !== 'ACTIVE') throw new DepositError('Penerimaan ini sudah dibatalkan', 409)
    const now = new Date()
    const allLines = await tx.select().from(driverMoneyReceiptLines)
      .where(and(eq(driverMoneyReceiptLines.receiptId, id), isNull(driverMoneyReceiptLines.releasedAt)))
      .orderBy(asc(driverMoneyReceiptLines.id))
    const lines = paymentId == null ? allLines : allLines.filter((l) => l.paymentId === paymentId)
    if (paymentId != null && !lines.length) throw new DepositError('Nota itu tidak ada di penerimaan ini — muat ulang', 404)
    const kept = allLines.filter((l) => !lines.includes(l))
    // Batal satu toko: alasan menyebut notanya supaya riwayat penerimaan lama jelas.
    const storedReason = (kept.length ? `Nota ${lines.map((l) => l.trxNumber).join(', ')} (${lines[0].store}): ${cleanReason}` : cleanReason).slice(0, 255)
    if (receipt.kind === 'CASH') {
      const block = await shortFollowUpBlock(tx, lines.filter((l) => l.cashAmount < l.paidAmount))
      if (block) throw new DepositError(block, 409)
    }
    if (receipt.handoverShiftId != null) {
      // Uangnya sudah di laci. Selama shift masih buka, pembatalan mengurangi kas yang harus ada; sesudah ditutup, hitungannya
      // sudah jadi arsip dan uangnya ikut setoran shift itu.
      const [shift] = await tx.select({ status: shifts.status, shiftNumber: shifts.shiftNumber }).from(shifts)
        .where(eq(shifts.id, receipt.handoverShiftId)).for('update')
      if (shift?.status !== 'OPEN') {
        throw new DepositError(`Uang ini sudah diterima kasir di Shift #${shift?.shiftNumber ?? '?'} yang sudah ditutup, jadi sudah ikut setoran shift itu dan tidak bisa dibatalkan dari sini`, 409)
      }
    }
    const debtIds = [...new Set(lines.map((l) => l.debtId))]
    if (debtIds.length) await tx.select({ id: customerDebts.id }).from(customerDebts).where(inArray(customerDebts.id, debtIds)).for('update')
    for (const l of lines) {
      await tx.update(debtPayments)
        .set({ voidedAt: now, voidedBy: actor.userId, voidReason: `Batal ${receipt.receiptNumber}: ${cleanReason}`.slice(0, 255) })
        .where(and(inArray(debtPayments.id, l.shortDebtPaymentId == null ? [l.debtPaymentId] : [l.debtPaymentId, l.shortDebtPaymentId]), isNull(debtPayments.voidedAt)))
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
      .set({ status: 'CANCELLED', cancelledBy: actor.userId, cancelledAt: now, cancelReason: storedReason })
      .where(eq(driverMoneyReceipts.id, id)).returning()
    const replacement = kept.length ? await replaceReceipt(tx, receipt, kept, actor, now) : null
    await audit(tx, actor, replacement ? 'DRIVER_MONEY_CANCEL_NOTE' : 'DRIVER_MONEY_CANCEL', id, { status: 'ACTIVE' }, {
      status: 'CANCELLED', reason: cleanReason, settlementsReversed: reversed,
      ...(replacement && {
        cancelledNotes: lines.map((l) => ({ trxNumber: l.trxNumber, store: l.store, paid: l.paidAmount, cash: l.cashAmount })),
        replacedBy: replacement.id, replacementNumber: replacement.receiptNumber, replacementAmount: replacement.receivedAmount,
      }),
    })
    return {
      ...updated, replacementNumber: replacement?.receiptNumber ?? null,
      cancelledCash: lines.reduce((a, l) => a + l.cashAmount, 0),
    }
  })
}

/**
 * Penerimaan pengganti untuk nota yang tetap benar. Penerima, jam, dan tanggal terima disalin karena uangnya memang
 * diterima saat itu (umur kurang serah di HRIS tidak mundur); siapa & kapan membatalkan ada di penerimaan lama.
 */
async function replaceReceipt(
  tx: Tx, old: typeof driverMoneyReceipts.$inferSelect, kept: (typeof driverMoneyReceiptLines.$inferSelect)[], actor: DriverMoneyActor, now: Date,
) {
  if (old.kind !== 'CASH') throw new DepositError('Batal per nota hanya untuk penerimaan tunai', 409)
  const expected = kept.reduce((a, l) => a + l.paidAmount, 0)
  const received = kept.reduce((a, l) => a + l.cashAmount, 0)
  const receiptNumber = await nextReceiptNumber(tx, old.receivedOn)
  const [created] = await tx.insert(driverMoneyReceipts).values({
    receiptNumber, kind: old.kind, source: old.source, tripId: old.tripId, tripNumber: old.tripNumber,
    carrierEmployeeId: old.carrierEmployeeId, carrierName: old.carrierName, moneyPlaceId: old.moneyPlaceId, heldBy: old.heldBy,
    receivedOn: old.receivedOn, expectedAmount: expected, receivedAmount: received, shortfallAmount: expected - received,
    note: old.note, createdBy: old.createdBy, createdAt: old.createdAt, replacesReceiptId: old.id,
    handoverBranchId: old.handoverBranchId, handoverShiftId: old.handoverShiftId, handoverAcceptedBy: old.handoverAcceptedBy,
    handoverAcceptedAt: old.handoverAcceptedAt,
  }).returning()
  await tx.insert(driverMoneyReceiptLines).values(kept.map((l) => ({
    receiptId: created.id, source: l.source, paymentId: l.paymentId, store: l.store, transactionId: l.transactionId, trxNumber: l.trxNumber,
    debtId: l.debtId, branchId: l.branchId, paidAmount: l.paidAmount, cashAmount: l.cashAmount, debtPaymentId: l.debtPaymentId,
    shortDebtPaymentId: l.shortDebtPaymentId,
  })))
  if (created.moneyPlaceId != null) await postBranchCash(tx, created, kept, actor, now)
  return created
}

/** Per cabang nota: uang masuk Tempat Uang + pelunasan otomatis utang antar cabang (seperti setoran cabang itu). */
async function postBranchCash(
  tx: Tx, receipt: typeof driverMoneyReceipts.$inferSelect, lines: { branchId: number; cashAmount: number }[], actor: DriverMoneyActor, now?: Date,
) {
  const byBranch = new Map<number, number>()
  for (const l of lines) byBranch.set(l.branchId, (byBranch.get(l.branchId) ?? 0) + l.cashAmount)
  const settlements = []
  for (const [branchId, amount] of byBranch) {
    if (amount <= 0) continue
    await tx.insert(moneyMovements).values({
      fromMoneyPlaceId: null, toMoneyPlaceId: receipt.moneyPlaceId!, amount, occurredOn: receipt.receivedOn, sourceType: SOURCE, sourceId: receipt.id,
      createdBy: actor.userId,
    })
    settlements.push(await settleFromVerifiedSource(tx, {
      sourceType: SOURCE, sourceId: receipt.id, branchId, amount, heldBy: receipt.heldBy!, reference: receipt.receiptNumber, userId: actor.userId, now,
    }))
  }
  return settlements
}

/** Pelunasan piutang milik penerimaan Uang Driver yang masih berlaku (tidak boleh dibatalkan satu-satu). */
export async function driverMoneyReceiptOfPayment(executor: Executor, debtPaymentId: number): Promise<string | null> {
  const [row] = (await executor.execute(sql`
    SELECT r.receipt_number FROM petshop.driver_money_receipt_lines l
    JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
    WHERE (l.debt_payment_id = ${debtPaymentId} OR l.short_debt_payment_id = ${debtPaymentId}) AND l.released_at IS NULL AND r.status = 'ACTIVE' LIMIT 1`)) as Record<string, unknown>[]
  return row ? String(row.receipt_number) : null
}

/**
 * Tahap 4: kurang serah tunai dibaca HRIS (Logistik › Kurang Serah Uang Driver) per cara bayar toko. Selama di sana sudah
 * ada Potongan Lain menunggu/berjalan atau catatan ganti tunai / tidak dipotong, penerimaan tidak boleh dibatalkan
 * (keputusan owner 2026-12-11). bo_app hanya membaca kolom penanda tabel HRIS itu (roles.sql).
 */
async function shortFollowUpBlock(executor: Executor, lines: { source: string; paymentId: number }[]): Promise<string | null> {
  if (!lines.length) return null
  const [ready] = (await executor.execute(sql`
    SELECT to_regclass('hris.other_deductions') IS NOT NULL AND to_regclass('hris.short_handover_settlements') IS NOT NULL AS ok`)) as Record<string, unknown>[]
  if (!ready?.ok) return null
  const keys = sql.join([...new Set(lines.map((l) => `${l.source}:${l.paymentId}`))].map((k) => sql`${k}`), sql`, `)
  const [row] = (await executor.execute(sql`
    SELECT
      EXISTS (SELECT 1 FROM hris.other_deductions d WHERE d.status::text IN ('PENDING', 'ACTIVE')
        AND d.money_check_source || ':' || d.money_check_payment_id IN (${keys})) AS deduction,
      EXISTS (SELECT 1 FROM hris.short_handover_settlements s WHERE s.voided_at IS NULL
        AND s.source || ':' || s.payment_id IN (${keys})) AS settlement`)) as Record<string, unknown>[]
  if (row?.deduction) {
    return 'Kurang serah penerimaan ini sudah jadi Potongan Lain di HRIS (menunggu / berjalan). Batalkan atau tolak Potongan Lainnya dulu di HRIS.'
  }
  if (row?.settlement) {
    return 'Kurang serah penerimaan ini sudah dicatat diganti tunai / tidak dipotong di HRIS. Batalkan catatan itu dulu di HRIS › Logistik › Kurang Serah Uang Driver.'
  }
  return null
}
