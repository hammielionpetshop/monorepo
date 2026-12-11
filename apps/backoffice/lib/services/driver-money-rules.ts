// Aturan & bentuk data Uang Driver tanpa akses DB (aman dipakai komponen klien dan tes).
// Spec docs/work/specs/2026-12-11-uang-driver-setoran-design.md; baris berasal dari view logistics.bo_driver_money.

export type DriverMoneySource = 'TRUCK' | 'SELF'
export type DriverMoneyMethod = 'CASH' | 'TRANSFER' | 'PARTIAL'

export const DRIVER_MONEY_METHOD_LABEL: Record<DriverMoneyMethod, string> = {
  CASH: 'Lunas cash',
  TRANSFER: 'Lunas transfer',
  PARTIAL: 'Bayar sebagian (titip cash)',
}

/** Hari tunggu sebelum uang yang belum diterima ditandai merah (sama dengan Terima Uang HRIS). */
export const DRIVER_MONEY_RED_DAYS = 3

export type DriverMoneyNote = { transactionId: number; number: string; bill: number; branchId: number | null; branchName: string | null }

export type DriverMoneyPayment = {
  key: string
  source: DriverMoneySource
  paymentId: number
  store: string
  method: DriverMoneyMethod
  methodLabel: string
  /** Tunai (Lunas cash / Bayar sebagian) atau transfer. */
  kind: 'CASH' | 'TRANSFER'
  bill: number
  received: number
  recordedAt: string
  recordedOn: string
  days: number
  red: boolean
  proofUrl: string | null
  notes: DriverMoneyNote[]
  /** Antar sendiri: tunai sudah diserahkan di cabang (siapa, kapan). */
  branchCash: { at: string; by: string | null } | null
}

export type DriverMoneyTrip = {
  key: string
  source: DriverMoneySource
  tripId: number
  tripNumber: string
  tripDone: boolean
  finishedAt: string | null
  /** Cabang kasir antar sendiri; truk kosong. */
  branchName: string | null
  carrierName: string | null
  crewNames: string | null
  tripUrl: string | null
  cashTotal: number
  transferTotal: number
  payments: DriverMoneyPayment[]
}

export type DriverMoneyRow = {
  source: DriverMoneySource
  payment_id: number
  trip_id: number
  trip_number: string
  trip_done: boolean
  trip_finished_at: string | Date | null
  store: string
  kasir_branch_id: number | null
  method: DriverMoneyMethod
  bill_amount: number
  received_amount: number
  proof_file_id: string | null
  stop_id: number | null
  recorded_at: string | Date
  carrier_name: string | null
  crew_names: string | null
  notes: { transactionId: number; number: string; bill: number; branchId: number | null }[] | string
  branch_cash_received_at: string | Date | null
  branch_cash_receiver_name: string | null
}

const iso = (v: string | Date | null) => (v == null ? null : new Date(v).toISOString())
const wibDate = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10)
const daysBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000))

export function buildDriverMoneyTrips(
  rows: DriverMoneyRow[],
  opts: { branchNames: Map<number, string>; webBase: string | null; branchId: number | null; now: Date },
): { ready: DriverMoneyTrip[]; running: DriverMoneyTrip[] } {
  const today = wibDate(opts.now)
  const trips = new Map<string, DriverMoneyTrip>()
  for (const r of rows) {
    const rawNotes = typeof r.notes === 'string' ? JSON.parse(r.notes) : r.notes
    const notes: DriverMoneyNote[] = (rawNotes ?? []).map((n: { transactionId: number; number: string; bill: number; branchId: number | null }) => ({
      transactionId: Number(n.transactionId), number: n.number, bill: Number(n.bill),
      branchId: n.branchId == null ? null : Number(n.branchId),
      branchName: n.branchId == null ? null : opts.branchNames.get(Number(n.branchId)) ?? null,
    }))
    // Akses satu cabang: hanya uang yang notanya milik cabang itu.
    if (opts.branchId != null && !notes.some((n) => n.branchId === opts.branchId)) continue
    const tripId = Number(r.trip_id)
    const key = `${r.source}-${tripId}`
    if (!trips.has(key)) {
      const tripPath = r.source === 'TRUCK' ? `/logistics/trips/${tripId}` : null
      trips.set(key, {
        key, source: r.source, tripId, tripNumber: r.trip_number, tripDone: !!r.trip_done, finishedAt: iso(r.trip_finished_at),
        branchName: r.kasir_branch_id == null ? null : opts.branchNames.get(Number(r.kasir_branch_id)) ?? null, carrierName: r.carrier_name, crewNames: r.crew_names,
        tripUrl: opts.webBase && tripPath ? `${opts.webBase}${tripPath}` : null,
        cashTotal: 0, transferTotal: 0, payments: [],
      })
    }
    const trip = trips.get(key)!
    const recorded = new Date(r.recorded_at)
    const recordedOn = wibDate(recorded)
    const days = daysBetween(recordedOn, today)
    const kind = r.method === 'TRANSFER' ? 'TRANSFER' : 'CASH'
    const received = Number(r.received_amount)
    if (kind === 'CASH') trip.cashTotal += received
    else trip.transferTotal += received
    const proofPath = !r.proof_file_id ? null : r.source === 'TRUCK'
      ? `/api/logistics/photo?trip=${tripId}&file=${r.proof_file_id}`
      : `/api/logistics/self-photo?trip=${tripId}&kind=proof&stop=${r.stop_id}`
    trip.payments.push({
      key: `${r.source}-${r.payment_id}`, source: r.source, paymentId: Number(r.payment_id), store: r.store,
      method: r.method, methodLabel: DRIVER_MONEY_METHOD_LABEL[r.method] ?? r.method, kind,
      bill: Number(r.bill_amount), received, recordedAt: recorded.toISOString(), recordedOn, days,
      red: !!r.trip_done && days > DRIVER_MONEY_RED_DAYS,
      proofUrl: opts.webBase && proofPath ? `${opts.webBase}${proofPath}` : null,
      notes,
      branchCash: r.branch_cash_received_at ? { at: iso(r.branch_cash_received_at)!, by: r.branch_cash_receiver_name } : null,
    })
  }
  const all = [...trips.values()]
  // Yang paling lama menunggu di atas.
  const oldest = (t: DriverMoneyTrip) => Math.min(...t.payments.map((p) => Date.parse(p.recordedAt)))
  all.sort((a, b) => oldest(a) - oldest(b))
  return { ready: all.filter((t) => t.tripDone), running: all.filter((t) => !t.tripDone) }
}

