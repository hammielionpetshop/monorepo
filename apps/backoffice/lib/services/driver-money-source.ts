import { db, sql } from '@/lib/db'
import {
  DRIVER_MONEY_RED_DAYS, DRIVER_MONEY_SETTINGS_KEY, applyClosures, parseDriverMoneySettings,
  type DebtNow, type DriverMoneyClosure, type DriverMoneyRow, type DriverMoneySettings, type ReceivedNote, type StoreDeposit,
} from './driver-money-rules'

// Pintu baca Uang Driver: catatan driver dari view logistics.bo_driver_money, piutang kasir, penerimaan yang berlaku, dan bagian
// catatan yang sudah ditutup. Dipakai penerimaan (driver-money.ts), tanya + tandai (driver-money-marks.ts), dan koreksi Finance
// (driver-money-corrections.ts).

export type Executor = Pick<typeof db, 'execute'>

/** Kolom `timestamp` (UTC tanpa zona) dari kueri mentah → ISO. */
export const utcIso = (v: unknown): string | null => {
  if (v == null) return null
  if (v instanceof Date) return v.toISOString()
  const text = String(v).replace(' ', 'T')
  return new Date(/Z$|[+-]\d\d(:?\d\d)?$/.test(text) ? text : `${text}Z`).toISOString()
}

export type RowFilter =
  | { tripId: number }
  | { source: 'TRUCK' | 'SELF'; paymentId: number; method?: 'TRANSFER' }
  | { customerId: number }
  | null

export type SourceRow = DriverMoneyRow & { carrier_employee_id: number | null }

/** Pengaturan Uang Driver (tanggal mulai). */
export async function getDriverMoneySettings(executor: Executor = db): Promise<DriverMoneySettings> {
  const rows = (await executor.execute(sql`
    SELECT value FROM petshop.app_settings WHERE key = ${DRIVER_MONEY_SETTINGS_KEY} LIMIT 1`)) as Record<string, unknown>[]
  return parseDriverMoneySettings((rows[0]?.value as string | undefined) ?? null)
}

export const beforeStart = (startDate: string | null) =>
  startDate ? ` (uang yang dicatat sebelum tanggal mulai Uang Driver ${startDate} diurus di kasir)` : ''

/** Catatan driver apa adanya. Selalu lewatkan `openRows` sebelum dihitung, supaya bagian yang sudah ditutup tidak ikut. */
export function selectRows(executor: Executor, filter: RowFilter, startDate: string | null) {
  const conditions = [
    filter == null ? null
      : 'tripId' in filter ? sql`m.source = 'TRUCK' AND m.trip_id = ${filter.tripId}`
      // Pelanggan kosong ikut dibaca supaya tidak terlewat; notanya tetap dicocokkan pemanggil.
      : 'customerId' in filter ? sql`(m.customer_id = ${filter.customerId} OR m.customer_id IS NULL)`
      : sql`m.source = ${filter.source} AND m.payment_id = ${filter.paymentId}${filter.method ? sql` AND m.method = ${filter.method}` : sql``}`,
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
      m.branch_cash_received_at, re.name AS branch_cash_receiver_name, m.first_recorded_at
    FROM logistics.bo_driver_money m
    LEFT JOIN hris.employees ce ON ce.id = m.carrier_employee_id
    LEFT JOIN hris.employees re ON re.id = m.branch_cash_receiver_employee_id
    ${conditions.length ? sql`WHERE ${sql.join(conditions, sql` AND `)}` : sql``}
    ORDER BY m.recorded_at`) as unknown as Promise<SourceRow[]>
}

/** Piutang kasir sekarang per nota (transaction_id). `lock` = FOR UPDATE di dalam transaksi Terima. */
export async function debtsOf(executor: Executor, transactionIds: number[], lock: boolean): Promise<Map<number, DebtNow>> {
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

export const transferKey = (source: string, paymentId: number) => `${source}-${paymentId}`

type ActivePayment = { receiptId: number; receiptNumber: string; received: number }

/** Transfer (toko) yang sedang berlaku diterima, kunci `${source}-${paymentId}`. Tanpa batas tanggal; penerimaan koreksi tidak ikut. */
export async function activePayments(executor: Executor): Promise<Map<string, ActivePayment>> {
  const rows = (await executor.execute(sql`
    SELECT DISTINCT l.source, l.payment_id, r.id, r.receipt_number, r.received_amount
    FROM petshop.driver_money_receipt_lines l JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
    WHERE l.released_at IS NULL AND r.status = 'ACTIVE' AND r.kind = 'TRANSFER' AND NOT r.is_correction`)) as Record<string, unknown>[]
  return new Map(rows.map((r) => [transferKey(String(r.source), Number(r.payment_id)), {
    receiptId: Number(r.id), receiptNumber: String(r.receipt_number), received: Number(r.received_amount),
  }]))
}

/** Nota yang uangnya sedang berlaku diterima per cara bayar, kunci `${source}-${paymentId}`. Tanpa batas tanggal. */
export async function receivedNotes(executor: Executor): Promise<Map<string, (ReceivedNote & { receiptNumber: string })[]>> {
  const rows = (await executor.execute(sql`
    SELECT l.source, l.payment_id, l.transaction_id, l.paid_amount, r.receipt_number
    FROM petshop.driver_money_receipt_lines l JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
    WHERE l.released_at IS NULL AND r.status = 'ACTIVE' AND r.kind = 'CASH' AND NOT l.is_correction`)) as Record<string, unknown>[]
  const map = new Map<string, (ReceivedNote & { receiptNumber: string })[]>()
  for (const r of rows) {
    const key = transferKey(String(r.source), Number(r.payment_id))
    map.set(key, [...(map.get(key) ?? []), {
      transactionId: Number(r.transaction_id), paid: Number(r.paid_amount), receiptNumber: String(r.receipt_number),
    }])
  }
  return map
}

/** Bagian catatan driver yang sudah ditutup; `paymentIds` kosong (null) = semua. */
async function closuresOf(executor: Executor, paymentIds: number[] | null): Promise<DriverMoneyClosure[]> {
  if (paymentIds && !paymentIds.length) return []
  const rows = (await executor.execute(sql`
    SELECT source, payment_id, transaction_id, SUM(amount)::int AS amount FROM petshop.driver_money_active_marks
    WHERE amount > 0 ${paymentIds ? sql`AND payment_id IN (${sql.join(paymentIds.map((p) => sql`${p}`), sql`, `)})` : sql``}
    GROUP BY source, payment_id, transaction_id`)) as Record<string, unknown>[]
  return rows.map((r) => ({
    source: String(r.source), paymentId: Number(r.payment_id), transactionId: Number(r.transaction_id), amount: Number(r.amount),
  }))
}

/** Catatan driver dikurangi bagian yang sudah ditutup. Di dalam transaksi, panggil SESUDAH piutang notanya dikunci. */
export async function openRows(executor: Executor, rows: SourceRow[], scope: 'ALL' | 'THESE' = 'THESE'): Promise<SourceRow[]> {
  return applyClosures(rows, await closuresOf(executor, scope === 'ALL' ? null : [...new Set(rows.map((r) => Number(r.payment_id)))]))
}

/** Semua nota di catatan driver (untuk mengunci piutangnya sebelum dihitung). */
export function transactionIdsOf(rows: DriverMoneyRow[]): number[] {
  return [...new Set(rows.flatMap((r) => {
    const notes = typeof r.notes === 'string' ? JSON.parse(r.notes) as { transactionId: number }[] : r.notes ?? []
    return notes.map((n) => Number(n.transactionId))
  }))]
}

/** Nomor UD bila sisa uang nota ini sudah diterima (transfer: seluruh toko); penutupannya tidak boleh dibuka lagi sebelum UD itu batal. */
export async function receiptOfNote(executor: Executor, source: string, paymentId: number, transactionId: number): Promise<string | null> {
  const [row] = (await executor.execute(sql`
    SELECT r.receipt_number FROM petshop.driver_money_receipt_lines l JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
    WHERE l.source = ${source} AND l.payment_id = ${paymentId} AND l.released_at IS NULL AND r.status = 'ACTIVE' AND NOT l.is_correction
      AND (l.transaction_id = ${transactionId} OR r.kind = 'TRANSFER') LIMIT 1`)) as Record<string, unknown>[]
  return row ? String(row.receipt_number) : null
}

/**
 * Titipan toko yang belum diterima dan belum ditutup. Tidak dibatasi tanggal mulai Uang Driver: sejak Tahap 2 ini satu-satunya pintu
 * penerimaannya. Di dalam transaksi, panggil sesudah titipannya dikunci (`store_deposit:<id>`).
 */
export async function openStoreDeposits(
  executor: Executor, filter: { branchId?: number | null; customerId?: number; depositId?: number },
): Promise<(StoreDeposit & { carrierEmployeeId: number | null })[]> {
  const rows = (await executor.execute(sql`
    SELECT d.deposit_id, d.customer_id, d.store, d.amount, d.recorded_at, d.trip_id, d.trip_number, d.trip_done, d.carrier_employee_id, e.name AS carrier_name,
      COALESCE((SELECT json_agg(json_build_object('id', b.id, 'name', b.name) ORDER BY b.name) FROM petshop.branches b WHERE b.id = ANY(d.branch_ids)), '[]'::json) AS branches
    FROM logistics.bo_store_deposits d
    LEFT JOIN hris.employees e ON e.id = d.carrier_employee_id
    WHERE NOT EXISTS (SELECT 1 FROM petshop.driver_money_receipts r WHERE r.source = 'DEPOSIT' AND r.payment_id = d.deposit_id AND r.status = 'ACTIVE')
      AND NOT EXISTS (SELECT 1 FROM petshop.driver_money_active_marks m WHERE m.source = 'DEPOSIT' AND m.payment_id = d.deposit_id)
      ${filter.branchId == null ? sql`` : sql`AND ${filter.branchId} = ANY(d.branch_ids)`}
      ${filter.customerId == null ? sql`` : sql`AND d.customer_id = ${filter.customerId}`}
      ${filter.depositId == null ? sql`` : sql`AND d.deposit_id = ${filter.depositId}`}
    ORDER BY d.recorded_at`)) as Record<string, unknown>[]
  return rows.map((r) => {
    const recordedAt = new Date(r.recorded_at as string).toISOString()
    const days = Math.max(0, Math.floor((Date.now() - Date.parse(recordedAt)) / 86_400_000))
    return {
      id: Number(r.deposit_id), customerId: Number(r.customer_id), store: String(r.store), amount: Number(r.amount), recordedAt, days,
      red: days > DRIVER_MONEY_RED_DAYS, tripId: Number(r.trip_id), tripNumber: String(r.trip_number), tripDone: Boolean(r.trip_done),
      carrierName: (r.carrier_name as string | null) ?? null, carrierEmployeeId: r.carrier_employee_id == null ? null : Number(r.carrier_employee_id),
      branches: (typeof r.branches === 'string' ? JSON.parse(r.branches) : r.branches) as StoreDeposit['branches'],
    }
  })
}
