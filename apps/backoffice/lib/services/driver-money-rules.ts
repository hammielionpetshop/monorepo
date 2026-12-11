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

// Tanggal mulai Uang Driver (keputusan owner 2026-12-11, tahap 5): cara bayar yang dicatat driver SEBELUM tanggal ini tidak
// tampil dan tidak bisa diterima di sini — uangnya diurus cara lama (pelunasan di kasir). Kosong = semua sejak mulai Logistik.
export const DRIVER_MONEY_SETTINGS_KEY = 'driver_money_settings'
export type DriverMoneySettings = { startDate: string | null }
/** Paling jauh ke depan yang boleh diisi (hari), supaya salah ketik tahun tidak menyembunyikan semua uang. */
export const DRIVER_MONEY_START_MAX_AHEAD_DAYS = 31

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const isRealDate = (v: string) => {
  if (!ISO_DATE.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

export function parseDriverMoneySettings(raw: string | null | undefined): DriverMoneySettings {
  if (!raw) return { startDate: null }
  try {
    const v = JSON.parse(raw) as Partial<DriverMoneySettings>
    return { startDate: typeof v.startDate === 'string' && isRealDate(v.startDate) ? v.startDate : null }
  } catch {
    return { startDate: null }
  }
}

/** Masalah isian tanggal mulai (null = boleh). `today` = 'YYYY-MM-DD' WIB. */
export function driverMoneyStartProblem(startDate: string, today: string): string | null {
  if (!isRealDate(startDate)) return 'Tanggal mulai tidak valid'
  const ahead = (Date.parse(`${startDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000
  if (ahead > DRIVER_MONEY_START_MAX_AHEAD_DAYS) return `Tanggal mulai paling jauh ${DRIVER_MONEY_START_MAX_AHEAD_DAYS} hari dari hari ini`
  return null
}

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


// ── Tahap 2: Terima tunai trip truk ─────────────────────────────────────────

/** Piutang kasir per nota saat ini (customer_debts). null = nota tidak punya piutang di kasir. */
export type DebtNow = { debtId: number; branchId: number | null; remaining: number; status: string } | null

export type CashPlanLine = {
  paymentId: number
  store: string
  transactionId: number
  trxNumber: string
  debtId: number
  branchId: number
  /** Pelunasan piutang nota ini (yang dibayar toko ke driver). */
  paid: number
}

export type CashPlan = { lines: CashPlanLine[]; expected: number; holds: string[] }

const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`

/**
 * Bagi tunai yang dibayar tiap toko ke nota-notanya (urut nota), sebesar tagihan nota, tidak melebihi sisa piutang
 * kasir sekarang. Sisa piutang kurang dari bagiannya = kemungkinan sudah dilunasi di kasir → ditahan, Finance
 * mencocokkan dulu (keputusan owner 2026-12-11), supaya uang tidak tercatat dua kali.
 */
export function planCashReceipt(
  payments: { paymentId: number; store: string; received: number; notes: { transactionId: number; number: string; bill: number; branchId: number | null }[] }[],
  debts: Map<number, DebtNow>,
): CashPlan {
  const lines: CashPlanLine[] = []
  const holds: string[] = []
  for (const p of payments) {
    if (p.received <= 0) continue
    if (p.notes.length === 0) {
      holds.push(`${p.store}: nota tidak tercatat di trip — uang ${rp(p.received)} tidak bisa dipasangkan ke piutang.`)
      continue
    }
    let left = p.received
    for (const n of p.notes) {
      if (left <= 0) break
      const pay = Math.min(n.bill, left)
      if (pay <= 0) continue
      left -= pay
      const debt = debts.get(n.transactionId) ?? null
      if (!debt || debt.status === 'VOIDED') {
        holds.push(`Nota ${n.number} (${p.store}): piutangnya tidak ada / dibatalkan di kasir.`)
        continue
      }
      if (debt.remaining < pay) {
        holds.push(`Nota ${n.number} (${p.store}): sisa piutang di kasir ${rp(debt.remaining)}, kurang dari ${rp(pay)} yang dibayar toko — `
          + 'kemungkinan sudah dilunasi di kasir. Cek pelunasannya; batalkan yang dobel, lalu muat ulang.')
        continue
      }
      const branchId = debt.branchId ?? n.branchId
      if (branchId == null) {
        holds.push(`Nota ${n.number} (${p.store}): cabang nota tidak diketahui.`)
        continue
      }
      lines.push({ paymentId: p.paymentId, store: p.store, transactionId: n.transactionId, trxNumber: n.number, debtId: debt.debtId, branchId, paid: pay })
    }
    if (left > 0) holds.push(`${p.store}: uang ${rp(p.received)} melebihi tagihan nota-notanya (lebih ${rp(left)}).`)
  }
  // Satu nota boleh muncul di dua toko/kunjungan: jumlah bagiannya tetap tidak boleh melebihi sisa piutang.
  const perDebt = new Map<number, number>()
  for (const l of lines) perDebt.set(l.debtId, (perDebt.get(l.debtId) ?? 0) + l.paid)
  for (const [debtId, total] of perDebt) {
    const debt = [...debts.values()].find((d) => d?.debtId === debtId)
    if (debt && debt.remaining < total) holds.push(`Nota dengan piutang #${debtId} dibayar ${rp(total)}, melebihi sisa piutang ${rp(debt.remaining)}.`)
  }
  return { lines, expected: lines.reduce((a, l) => a + l.paid, 0), holds }
}

/**
 * Uang yang benar-benar diterima dibagi ke baris: kurang serah dibebankan dari baris terakhir ke depan, sehingga
 * nota-nota awal tetap utuh. Hasil `cash` per baris (≤ paid); jumlahnya = received.
 */
export function allocateReceived(paid: number[], received: number): number[] {
  const total = paid.reduce((a, b) => a + b, 0)
  if (!Number.isInteger(received) || received < 0) throw new Error('Uang diterima harus rupiah bulat ≥ 0')
  if (received > total) throw new Error('Uang diterima tidak boleh melebihi uang yang dibawa driver')
  let short = total - received
  const cash = [...paid]
  for (let i = cash.length - 1; i >= 0 && short > 0; i--) {
    const cut = Math.min(cash[i], short)
    cash[i] -= cut
    short -= cut
  }
  return cash
}

export function driverMoneyReceiptPrefix(date: string): string {
  return `UD-${date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}-`
}
