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

/**
 * Pembayaran nota yang TIDAK lewat Uang Driver, dibuat sesudah driver mencatat uangnya: pelunasan di kasir/BO atau potongan
 * deposit. `pending` = Finance masih harus memilih "Uang yang sama" atau "Uang lain" sebelum menerima nota ini.
 */
export type DirectPayment = {
  key: string
  kind: 'PAYMENT' | 'DEPOSIT'
  id: number
  amount: number
  at: string
  byName: string | null
  methodName: string
  /** Jawaban penerima uang di kasir/BO. */
  answer: 'CUSTOMER' | 'DRIVER' | null
  /** Pilihan Finance. */
  choice: 'SAME' | 'OTHER' | null
  pending: boolean
}

export type DriverMoneyNote = {
  transactionId: number; number: string; bill: number; branchId: number | null; branchName: string | null; direct?: DirectPayment[]
}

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
  /** Jam pertama driver mencatat uang toko ini (koreksi cara bayar membuat jam baru). */
  firstRecordedAt: string
  recordedOn: string
  /** Bagian catatan driver yang sudah ditutup (dibayar lewat kasir / dikoreksi Finance); `received` sudah dikurangi ini. */
  closed: number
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
  first_recorded_at?: string | Date | null
  closed_amount?: number
}

/** Bagian catatan driver satu nota yang sudah ditutup (petshop.driver_money_active_marks). */
export type DriverMoneyClosure = { source: string; paymentId: number; transactionId: number; amount: number }

/**
 * Kurangi catatan driver dengan bagian yang sudah ditutup. Semua hitungan Uang Driver (sisa, bagian nota, penerimaan) berjalan di
 * atas hasilnya, jadi bagian yang ditutup tidak mungkin diterima lagi. Cara bayar yang habis ditutup dilepas.
 */
export function applyClosures<T extends DriverMoneyRow>(rows: T[], closures: DriverMoneyClosure[]): T[] {
  if (!closures.length) return rows
  return rows.flatMap((r) => {
    const own = closures.filter((c) => c.source === r.source && c.paymentId === Number(r.payment_id) && c.amount > 0)
    if (!own.length) return [r]
    const closed = own.reduce((a, c) => a + c.amount, 0)
    const received = Number(r.received_amount) - closed
    if (received <= 0) return []
    const raw = typeof r.notes === 'string' ? JSON.parse(r.notes) as Exclude<DriverMoneyRow['notes'], string> : r.notes
    const notes = (raw ?? [])
      .map((n) => ({ ...n, bill: Number(n.bill) - own.filter((c) => c.transactionId === Number(n.transactionId)).reduce((a, c) => a + c.amount, 0) }))
      .filter((n) => n.bill > 0)
    return [{ ...r, received_amount: received, bill_amount: Number(r.bill_amount) - closed, notes, closed_amount: closed }]
  })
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
      bill: Number(r.bill_amount), received, closed: r.closed_amount ?? 0, recordedAt: recorded.toISOString(),
      firstRecordedAt: iso(r.first_recorded_at ?? null) ?? recorded.toISOString(), recordedOn, days,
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

/** Nota yang menunggu pilihan Finance (Uang yang sama / Uang lain); null = tidak ada yang perlu dipilih. */
function choiceHold(note: { number: string; direct?: DirectPayment[] }, store: string): string | null {
  const pending = (note.direct ?? []).filter((d) => d.pending)
  if (!pending.length) return null
  return `Nota ${note.number} (${store}): sudah ada pembayaran ${rp(pending.reduce((a, d) => a + d.amount, 0))} di luar Uang Driver sesudah driver `
    + 'mencatat. Pilih dulu "Uang yang sama" atau "Uang lain".'
}

/**
 * Bagi tunai yang dibayar tiap toko ke nota-notanya (urut nota), sebesar tagihan nota, tidak melebihi sisa piutang
 * kasir sekarang. Sisa piutang kurang dari bagiannya = kemungkinan sudah dilunasi di kasir → ditahan, Finance
 * mencocokkan dulu (keputusan owner 2026-12-11), supaya uang tidak tercatat dua kali.
 */
export function planCashReceipt(
  payments: { paymentId: number; store: string; received: number; notes: { transactionId: number; number: string; bill: number; branchId: number | null; direct?: DirectPayment[] }[] }[],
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
      const choice = choiceHold(n, p.store)
      if (choice) {
        holds.push(choice)
        continue
      }
      const debt = debts.get(n.transactionId) ?? null
      if (!debt || debt.status === 'VOIDED') {
        holds.push(`Nota ${n.number} (${p.store}): piutangnya tidak ada / dibatalkan di kasir.`)
        continue
      }
      if (debt.remaining < pay) {
        holds.push(`Nota ${n.number} (${p.store}): sisa piutang di kasir ${rp(debt.remaining)}, kurang dari ${rp(pay)} yang dibayar toko — `
          + 'kemungkinan sudah dilunasi di kasir. Cek pelunasannya; bila uangnya tidak ada di mutasi, tekan "Catatan driver salah".')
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

// ── Terima tunai per nota (spec 2026-12-16-uang-driver-per-nota) ─────────────

/** Nota dari satu cara bayar tunai yang uangnya belum diterima. */
export type OpenCashNote = {
  transactionId: number
  trxNumber: string
  branchId: number | null
  branchName: string | null
  bill: number
  debtId: number | null
  /** Sisa piutang nota di kasir sekarang. */
  remaining: number
  /** Bagian nota ini bila uang toko dibagi urut nota (nota paling atas dulu). Bisa 0 untuk titipan. */
  suggested: number
  /** Paling banyak yang boleh dibayarkan ke nota ini dari sisa uang toko. */
  max: number
  /** Alasan ditahan; null = boleh diterima. */
  hold: string | null
}

export type OpenCashPayment = {
  /** Uang toko yang belum diterima. */
  left: number
  /** Masalah seluruh cara bayar (nota tidak tercatat, uang melebihi tagihan). */
  hold: string | null
  notes: OpenCashNote[]
}

type CashPaymentInput = { paymentId: number; store: string; received: number; notes: DriverMoneyNote[] }
export type ReceivedNote = { transactionId: number; paid: number }

/** Sisa uang satu toko dan nota-nota yang belum diterima, dengan bagian bawaan urut nota. */
export function openCashPayment(p: CashPaymentInput, received: ReceivedNote[], debts: Map<number, DebtNow>): OpenCashPayment {
  const left = p.received - received.reduce((a, r) => a + r.paid, 0)
  const open = p.notes.filter((n) => !received.some((r) => r.transactionId === n.transactionId))
  let rest = left
  const notes = open.map((n): OpenCashNote => {
    const suggested = Math.max(0, Math.min(n.bill, rest))
    rest -= suggested
    const debt = debts.get(n.transactionId) ?? null
    const branchId = debt?.branchId ?? n.branchId
    const base = {
      transactionId: n.transactionId, trxNumber: n.number, branchId, branchName: n.branchName, bill: n.bill, debtId: debt?.debtId ?? null,
      remaining: debt?.remaining ?? 0,
      suggested, max: Math.max(0, Math.min(n.bill, left)),
    }
    const choice = choiceHold(n, p.store)
    if (choice) return { ...base, hold: choice }
    if (!debt || debt.status === 'VOIDED') return { ...base, hold: `Nota ${n.number} (${p.store}): piutangnya tidak ada / dibatalkan di kasir.` }
    if (debt.remaining < suggested || debt.remaining <= 0) {
      return {
        ...base,
        hold: `Nota ${n.number} (${p.store}): sisa piutang di kasir ${rp(debt.remaining)}, kurang dari ${rp(suggested || n.bill)} yang dibayar toko — `
          + 'kemungkinan sudah dilunasi di kasir. Cek pelunasannya. Bila uang driver ini memang uang lain, tekan "Untuk nota lama".',
      }
    }
    if (branchId == null) return { ...base, hold: `Nota ${n.number} (${p.store}): cabang nota tidak diketahui.` }
    return { ...base, max: Math.min(base.max, debt.remaining), hold: null }
  })
  const hold = left <= 0 ? null
    : p.notes.length === 0 ? `${p.store}: nota tidak tercatat di trip — uang ${rp(left)} tidak bisa dipasangkan ke piutang.`
      : rest > 0 ? `${p.store}: uang ${rp(p.received)} melebihi tagihan nota-notanya (lebih ${rp(rest)}).`
        : null
  return { left, hold, notes }
}

/** Pilihan Finance untuk satu nota: `paid` = bagian nota dari uang toko, `cash` = uang yang benar-benar dihitung. */
export type CashNoteChoice = { paymentId: number; transactionId: number; paid: number; cash: number }
/** `transactionId` kosong hanya untuk piutang manual yang dibayar titipan toko. */
export type CashReceiptLine = Omit<CashPlanLine, 'transactionId'> & { transactionId: number | null; cash: number }

/** Periksa pilihan nota terhadap keadaan sekarang. Melempar Error berisi pesan untuk Finance. */
export function planNoteReceipt(payments: { paymentId: number; store: string; open: OpenCashPayment }[], choices: CashNoteChoice[]): CashReceiptLine[] {
  if (!choices.length) throw new Error('Pilih minimal satu nota')
  const seen = new Set<string>()
  const lines = choices.map((c): CashReceiptLine => {
    const key = `${c.paymentId}-${c.transactionId}`
    if (seen.has(key)) throw new Error('Nota yang sama dipilih dua kali')
    seen.add(key)
    const payment = payments.find((p) => p.paymentId === c.paymentId)
    const note = payment?.open.notes.find((n) => n.transactionId === c.transactionId)
    if (!payment || !note) throw new Error('Nota ini sudah diterima atau berubah — muat ulang')
    const hold = payment.open.hold ?? note.hold
    if (hold) throw new Error(`Belum bisa diterima: ${hold}`)
    if (!Number.isInteger(c.paid) || c.paid <= 0) throw new Error(`Bagian nota ${note.trxNumber} harus rupiah bulat lebih dari 0`)
    if (c.paid > note.max) throw new Error(`Bagian nota ${note.trxNumber} paling banyak ${rp(note.max)}`)
    if (!Number.isInteger(c.cash) || c.cash < 0) throw new Error('Uang diterima harus rupiah bulat ≥ 0')
    if (c.cash > c.paid) throw new Error(`Uang diterima untuk nota ${note.trxNumber} melebihi uang yang dibawa driver (${rp(c.paid)})`)
    return {
      paymentId: c.paymentId, store: payment.store, transactionId: c.transactionId, trxNumber: note.trxNumber,
      debtId: note.debtId!, branchId: note.branchId!, paid: c.paid, cash: c.cash,
    }
  })
  for (const p of payments) {
    const own = lines.filter((l) => l.paymentId === p.paymentId)
    if (!own.length) continue
    const rest = p.open.left - own.reduce((a, l) => a + l.paid, 0)
    if (rest < 0) throw new Error(`${p.store}: bagian nota-nota melebihi uang toko yang tersisa (${rp(p.open.left)})`)
    // Sisa uang toko harus masih punya tempat di nota yang belum diterima, supaya tidak menggantung selamanya.
    const room = p.open.notes.filter((n) => !own.some((l) => l.transactionId === n.transactionId)).reduce((a, n) => a + n.bill, 0)
    if (rest > room) throw new Error(`${p.store}: sisa ${rp(rest)} tidak punya nota lagi. Naikkan bagian nota yang dipilih.`)
  }
  // Satu nota boleh muncul di dua kunjungan: jumlahnya tetap tidak boleh melebihi sisa piutang.
  const perDebt = new Map<number, number>()
  for (const l of lines) perDebt.set(l.debtId, (perDebt.get(l.debtId) ?? 0) + l.paid)
  for (const [debtId, total] of perDebt) {
    const note = payments.flatMap((p) => p.open.notes).find((n) => n.debtId === debtId)!
    if (total > note.remaining) throw new Error(`Nota ${note.trxNumber} dibayar ${rp(total)}, melebihi sisa piutangnya ${rp(note.remaining)}`)
  }
  return lines
}

// ── Tanya + tandai (spec 2026-12-16-kunci-piutang-lewat-driver) ──────────────

/** Nota yang akan dibayar di kasir/BO padahal driver mencatat menerima uangnya dan Finance belum menerimanya. */
export type DriverMoneyHit = {
  key: string
  source: DriverMoneySource
  paymentId: number
  transactionId: number
  debtId: number
  trxNumber: string
  branchId: number | null
  store: string
  tripNumber: string
  carrierName: string | null
  methodLabel: string
  recordedAt: string
  /** Bagian catatan driver untuk nota ini yang belum diterima. */
  open: number
  /** Seluruh uang toko itu yang belum diterima; lebih besar dari `open` bila untuk beberapa nota. */
  paymentOpen: number
  /** Uang yang sedang dibayarkan ke nota ini. */
  paying: number
}

export type DriverMoneyAnswer = 'CUSTOMER' | 'DRIVER'
/** `keys` = nota yang dilihat penerima uang saat menjawab; bila keadaannya berubah, pertanyaan diulang. */
export type DriverMoneyAnswerInput = { answer: DriverMoneyAnswer; keys: string[] }
export const DRIVER_MONEY_QUESTION_CODE = 'DRIVER_MONEY_QUESTION'

/**
 * Jawaban "Dari driver": bagi uang yang dibayarkan ke catatan driver nota itu, tidak melebihi bagian nota maupun uang toko yang
 * belum diterima. `payments` = pelunasan yang baru disimpan per piutang.
 */
export function splitDriverAnswer(hits: DriverMoneyHit[], payments: { debtId: number; id: number; amount: number }[]): { hit: DriverMoneyHit; debtPaymentId: number; amount: number }[] {
  const storeLeft = new Map(hits.map((h) => [`${h.source}-${h.paymentId}`, h.paymentOpen]))
  const out: { hit: DriverMoneyHit; debtPaymentId: number; amount: number }[] = []
  for (const p of payments) {
    let left = p.amount
    for (const hit of hits.filter((h) => h.debtId === p.debtId)) {
      const store = `${hit.source}-${hit.paymentId}`
      const amount = Math.min(left, hit.open, storeLeft.get(store) ?? 0)
      if (amount <= 0) continue
      left -= amount
      storeLeft.set(store, (storeLeft.get(store) ?? 0) - amount)
      out.push({ hit, debtPaymentId: p.id, amount })
    }
  }
  return out
}

export type DriverMoneyMarkKind = 'DIRECT_CUSTOMER' | 'DIRECT_DRIVER' | 'SAME' | 'OTHER' | 'NOT_ARRIVED' | 'TO_TRANSFER' | 'TO_CASH' | 'TO_OLD_NOTE' | 'DEPOSIT_WRONG'
export const DRIVER_MONEY_MARK_LABEL: Record<DriverMoneyMarkKind, string> = {
  DIRECT_CUSTOMER: 'Kasir/BO: uang dari konsumen',
  DIRECT_DRIVER: 'Dibayar lewat kasir/BO, uangnya dari driver',
  SAME: 'Finance: uang yang sama dengan pembayaran kasir/BO',
  OTHER: 'Finance: uang lain, tetap diterima',
  NOT_ARRIVED: 'Katanya transfer, uangnya belum ada',
  TO_TRANSFER: 'Ternyata transfer',
  TO_CASH: 'Ternyata tunai',
  TO_OLD_NOTE: 'Uangnya untuk nota lama',
  DEPOSIT_WRONG: 'Titipan salah catat',
}
/** Yang dibatalkan langsung; yang membuat penerimaan (UD) batal lewat Batalkan penerimaannya. */
export const CANCELLABLE_MARKS: readonly DriverMoneyMarkKind[] = ['DIRECT_DRIVER', 'SAME', 'OTHER', 'NOT_ARRIVED', 'DEPOSIT_WRONG']

export const CORRECTION_REASON_MIN = 5

/** Pembagian uang ke nota lama: nota tertua dulu, sisanya Deposit Pelanggan. */
export function oldestFirst(total: number, targets: { debtId: number; remaining: number }[]): { lines: { debtId: number; amount: number }[]; deposit: number } {
  let left = total
  const lines = targets.flatMap((t) => {
    const amount = Math.min(left, t.remaining)
    left -= amount
    return amount > 0 ? [{ debtId: t.debtId, amount }] : []
  })
  return { lines, deposit: left }
}

/** Kurang serah dipotong dari baris terakhir ke atas. */
export function spreadCash<T extends { paid: number }>(lines: T[], cash: number): (T & { cash: number })[] {
  let short = lines.reduce((a, l) => a + l.paid, 0) - cash
  return [...lines].reverse().map((l) => {
    const cut = Math.min(l.paid, short)
    short -= cut
    return { ...l, cash: l.paid - cut }
  }).reverse()
}

// ── Titipan toko untuk nota lama (Tahap 2) ──────────────────────────────────

/** Uang tunai yang dititip toko ke driver di luar tagihan nota yang diantar (logistics.store_deposits). */
export type StoreDeposit = {
  id: number; customerId: number; store: string; amount: number; recordedAt: string; days: number; red: boolean
  tripId: number; tripNumber: string; tripDone: boolean; carrierName: string | null
  /** Cabang nota yang diantar di kunjungan itu; tempat sisa uang menjadi Deposit Pelanggan. */
  branches: { id: number; name: string }[]
}

type OpenNote = { trxNumber: string; branchId: number; remaining: number; carried: boolean }

/** Deposit dan piutang tidak hidup bersamaan di satu cabang (keputusan owner 5 Des): sebab sisa titipan belum boleh jadi deposit. */
export function depositLeftoverProblem(branchId: number, left: OpenNote[]): string | null {
  const open = left.find((n) => n.branchId === branchId && n.remaining > 0)
  if (!open) return null
  return open.carried
    ? `Nota ${open.trxNumber} masih menunggu uang yang dibawa driver. Terima nota itu dulu, baru titipan ini.`
    : `Nota ${open.trxNumber} di cabang yang sama masih terbuka Rp${open.remaining.toLocaleString('id-ID')}. Lunasi nota itu dulu sebelum sisanya masuk deposit.`
}

// ── Serah ke cabang ──────────────────────────────────────────────────────────

export type HandoverReportKind = 'NOT_RECEIVED' | 'AMOUNT_MISMATCH'
export const HANDOVER_REPORT_LABEL: Record<HandoverReportKind, string> = {
  NOT_RECEIVED: 'Belum terima',
  AMOUNT_MISMATCH: 'Jumlah tidak cocok',
}
export const HANDOVER_NOTE_MIN = 5
export const HANDOVER_NOTE_MAX = 200

/** Uang driver yang diserahkan Finance ke cabang dan belum diterima kasir. */
export type PendingHandover = {
  id: number
  receiptNumber: string
  amount: number
  carrierName: string | null
  handedByName: string | null
  handedAt: string
  financeNote: string | null
  notes: { trxNumber: string; store: string; cash: number }[]
  /** Laporan terakhir di shift yang sedang diperiksa; null = belum dijawab di shift ini. */
  report: { kind: HandoverReportKind; note: string; byName: string | null; at: string } | null
}

export const unansweredHandovers = (list: PendingHandover[]) => list.filter((h) => h.report == null)

/** Baris catatan settlement untuk serahan yang dilaporkan belum diterima. */
export function handoverSettlementNote(list: PendingHandover[]): string | null {
  const rows = list.filter((h) => h.report != null)
    .map((h) => `- ${h.receiptNumber} ${rp(h.amount)}: ${HANDOVER_REPORT_LABEL[h.report!.kind]} — ${h.report!.note}`)
  return rows.length ? `Uang driver dari Finance yang belum diterima:\n${rows.join('\n')}` : null
}

export function driverMoneyReceiptPrefix(date: string): string {
  return `UD-${date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}-`
}
