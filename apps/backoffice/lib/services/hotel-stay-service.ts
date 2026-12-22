import { alias } from 'drizzle-orm/pg-core'
import {
  db, hotelStays, hotelStayGroomings, groomers, pets, customers, products, transactions, returns, returnItems, transactionItems,
  auditLogs, eq, and, inArray, isNull, asc, desc, gte, lt, sql,
} from '../db'
import {
  HOTEL_BACKDATE_MAX_DAYS, HOTEL_REASON_MAX, HOTEL_TEXT_MAX, dayDiff, hotelDays, hotelTicketNumber, overdueDays,
  type HotelFoodSource, type HotelStayStatus,
} from '../hotel-stay-rules'
import { todayWibDate } from '../payment-date'
import { phoneSearchDigits } from '../phone'
import { HOTEL_KIND } from '../product-kind'
import { GroomingOrderError } from './grooming-order-service'

// Hotel Kucing — catatan menginap. Tidak ada uang di sini: nota keluar dibuat TransactionService, yang
// memanggil fungsi *InTx di bawah di dalam transaksi DB nota yang sama.
// Lihat docs/work/specs/2026-12-22-hotel-kucing-design.md.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type StayRow = typeof hotelStays.$inferSelect

interface Actor {
  userId: number
  branchId: number
}

export interface CreateHotelStayInput {
  customerId: number
  petId: number
  productId: number
  /** Tanggal masuk mundur (YYYY-MM-DD). Kosong = sekarang. */
  checkedInOn?: string | null
  backdateReason?: string | null
  plannedOutOn: string
  condition: string
  foodSource: HotelFoodSource
  foodNote?: string | null
  /** Jasa grooming yang diminta pemilik; kosong = tidak di-grooming. */
  groomingProductId?: number | null
}

export interface HotelStayView {
  id: number
  ticketNumber: string
  status: HotelStayStatus
  owner: { id: number; name: string; phone: string | null; tierType: string }
  pet: { id: number; name: string; species: string; color: string; birthDate: string | null }
  productId: number
  serviceName: string
  checkedInAt: Date
  backdateReason: string | null
  plannedOutOn: string
  checkedOutAt: Date | null
  /** Hari yang dibayar: berjalan sampai hari ini selama menginap, terkunci sesudah keluar. */
  days: number
  overdueDays: number
  condition: string
  foodSource: HotelFoodSource
  foodNote: string | null
  groomingRequested: boolean
  groomingProductId: number | null
  groomingServiceName: string | null
  groomings: {
    id: number
    ticketNumber: string
    productId: number
    serviceName: string
    groomer: { id: number; name: string }
    condition: string
    recordedAt: Date
    ticketPrintCount: number
  }[]
  trxNumber: string | null
  cancelledAt: Date | null
  cancelReason: string | null
  ticketPrintCount: number
}

const fail = (code: GroomingOrderError['code'], message: string, status = 400) => new GroomingOrderError(code, message, status)

function requireReason(reason: string): string {
  const trimmed = reason.trim()
  if (!trimmed) throw fail('REASON_REQUIRED', 'Alasan wajib diisi')
  return trimmed.slice(0, HOTEL_REASON_MAX)
}

async function audit(tx: Tx, actor: Actor, action: string, stayId: number, oldData: unknown, newData: unknown): Promise<void> {
  await tx.insert(auditLogs).values({
    branchId: actor.branchId, userId: actor.userId, action, tableName: 'hotel_stays', recordId: String(stayId),
    ...(oldData ? { oldData: JSON.stringify(oldData) } : {}), newData: JSON.stringify(newData),
  })
}

async function requireService(tx: Tx, productId: number, kind: string, message: string): Promise<void> {
  const [product] = await tx
    .select({ kind: products.productKind, isActive: products.isActive })
    .from(products).where(eq(products.id, productId)).limit(1)
  if (!product || product.kind !== kind || !product.isActive) {
    throw fail(kind === HOTEL_KIND ? 'NOT_HOTEL_SERVICE' : 'NOT_GROOMING_SERVICE', message)
  }
}

async function lockStay(tx: Tx, id: number, branchId: number): Promise<StayRow> {
  const [stay] = await tx
    .select().from(hotelStays)
    .where(and(eq(hotelStays.id, id), eq(hotelStays.branchId, branchId)))
    .for('update').limit(1)
  if (!stay) throw fail('NOT_FOUND', 'Catatan menginap tidak ditemukan di cabang ini', 404)
  return stay
}

async function lockActiveStay(tx: Tx, id: number, branchId: number): Promise<StayRow> {
  const stay = await lockStay(tx, id, branchId)
  if (stay.status !== 'MENGINAP') throw fail('STAY_CLOSED', 'Kucing ini sudah tidak tercatat menginap. Muat ulang daftar.', 409)
  return stay
}

// ── Tampilan ────────────────────────────────────────────────────────────────────────────────

const groomingProducts = alias(products, 'grooming_products')

async function selectViews(executor: Tx | typeof db, where: ReturnType<typeof and>, newestFirst = false, limit = 300): Promise<HotelStayView[]> {
  const rows = await executor
    .select({
      stay: hotelStays,
      ownerName: customers.name, ownerPhone: customers.phone, ownerTier: customers.defaultTierType,
      petName: pets.name, petSpecies: pets.species, petColor: pets.color, petBirthDate: pets.birthDate,
      serviceName: products.name, groomingServiceName: groomingProducts.name, trxNumber: transactions.trxNumber,
    })
    .from(hotelStays)
    .innerJoin(customers, eq(customers.id, hotelStays.customerId))
    .innerJoin(pets, eq(pets.id, hotelStays.petId))
    .innerJoin(products, eq(products.id, hotelStays.productId))
    .leftJoin(groomingProducts, eq(groomingProducts.id, hotelStays.groomingProductId))
    .leftJoin(transactions, eq(transactions.id, hotelStays.transactionId))
    .where(where)
    .orderBy(newestFirst ? desc(hotelStays.checkedInAt) : asc(hotelStays.plannedOutOn), asc(hotelStays.id))
    .limit(limit)
  if (rows.length === 0) return []

  const groomings = await executor
    .select({ g: hotelStayGroomings, serviceName: products.name, groomerName: groomers.name })
    .from(hotelStayGroomings)
    .innerJoin(products, eq(products.id, hotelStayGroomings.productId))
    .innerJoin(groomers, eq(groomers.id, hotelStayGroomings.groomerId))
    .where(and(inArray(hotelStayGroomings.hotelStayId, rows.map((r) => r.stay.id)), eq(hotelStayGroomings.status, 'TERCATAT')))
    .orderBy(asc(hotelStayGroomings.id))

  const now = new Date()
  return rows.map(({ stay, ...r }) => ({
    id: stay.id,
    ticketNumber: hotelTicketNumber(stay.id),
    status: stay.status as HotelStayStatus,
    owner: { id: stay.customerId, name: r.ownerName, phone: r.ownerPhone, tierType: r.ownerTier ?? 'RETAIL' },
    pet: { id: stay.petId, name: r.petName, species: r.petSpecies, color: r.petColor, birthDate: r.petBirthDate },
    productId: stay.productId,
    serviceName: r.serviceName,
    checkedInAt: stay.checkedInAt,
    backdateReason: stay.backdateReason,
    plannedOutOn: stay.plannedOutOn,
    checkedOutAt: stay.checkedOutAt,
    days: stay.billedDays ?? hotelDays(stay.checkedInAt, stay.cancelledAt ?? now),
    overdueDays: stay.status === 'MENGINAP' ? overdueDays(stay.plannedOutOn, now) : 0,
    condition: stay.condition,
    foodSource: stay.foodSource as HotelFoodSource,
    foodNote: stay.foodNote,
    groomingRequested: stay.groomingRequested,
    groomingProductId: stay.groomingProductId,
    groomingServiceName: r.groomingServiceName,
    groomings: groomings.filter((x) => x.g.hotelStayId === stay.id).map((x) => ({
      id: x.g.id,
      ticketNumber: `${hotelTicketNumber(stay.id)}/G${x.g.id}`,
      productId: x.g.productId,
      serviceName: x.serviceName,
      groomer: { id: x.g.groomerId, name: x.groomerName },
      condition: x.g.condition,
      recordedAt: x.g.recordedAt,
      ticketPrintCount: x.g.ticketPrintCount,
    })),
    trxNumber: r.trxNumber,
    cancelledAt: stay.cancelledAt,
    cancelReason: stay.cancelReason,
    ticketPrintCount: stay.ticketPrintCount,
  }))
}

async function viewOf(executor: Tx | typeof db, id: number): Promise<HotelStayView> {
  return (await selectViews(executor, and(eq(hotelStays.id, id))))[0]
}

export async function listHotelStays(filters: {
  branchId: number
  /** AKTIF = menginap atau perlu nota ulang; SELESAI = riwayat (menurut tanggal masuk). */
  view: 'AKTIF' | 'SELESAI'
  q?: string
  from?: Date
  to?: Date
}): Promise<HotelStayView[]> {
  const q = filters.q?.trim().toLowerCase()
  const digits = phoneSearchDigits(q)
  const history = filters.view === 'SELESAI'
  const like = `%${(q ?? '').replace(/[\\%_]/g, '\\$&')}%`
  return selectViews(db, and(
    eq(hotelStays.branchId, filters.branchId),
    inArray(hotelStays.status, history ? ['SELESAI', 'DIRETUR', 'DIBATALKAN'] : ['MENGINAP', 'PERLU_NOTA']),
    history && filters.from ? gte(hotelStays.checkedInAt, filters.from) : undefined,
    history && filters.to ? lt(hotelStays.checkedInAt, filters.to) : undefined,
    q
      ? sql`(${customers.name} ILIKE ${like} OR ${pets.name} ILIKE ${like} OR ${transactions.trxNumber} ILIKE ${like}
          OR ('HOTEL-' || ${hotelStays.id}) ILIKE ${q}
          ${digits.length >= 3 ? sql`OR regexp_replace(regexp_replace(COALESCE(${customers.phone}, ''), '\\D', '', 'g'), '^62', '0') LIKE ${`%${digits}%`}` : sql``})`
      : undefined,
  ), history)
}

// ── Perintah (tanpa shift: belum ada uang) ──────────────────────────────────────────────────

export async function createHotelStay(input: CreateHotelStayInput, actor: Actor): Promise<HotelStayView> {
  const now = new Date()
  const today = todayWibDate(now)
  const checkedInOn = input.checkedInOn || today
  const back = dayDiff(checkedInOn, today)
  if (back < 0) throw fail('DATE_INVALID', 'Tanggal masuk tidak boleh sesudah hari ini')
  if (back > HOTEL_BACKDATE_MAX_DAYS) throw fail('DATE_INVALID', `Tanggal masuk paling jauh ${HOTEL_BACKDATE_MAX_DAYS} hari yang lalu`)
  const backdateReason = back > 0 ? input.backdateReason?.trim() ?? '' : null
  if (backdateReason === '') throw fail('REASON_REQUIRED', 'Tanggal masuk mundur wajib diberi alasan')
  if (dayDiff(today, input.plannedOutOn) < 0) throw fail('DATE_INVALID', 'Rencana keluar tidak boleh sebelum hari ini')
  const condition = input.condition.trim()
  if (!condition) throw fail('CONDITION_REQUIRED', 'Kondisi kucing wajib diisi')
  const foodNote = input.foodNote?.trim() || null
  if (input.foodSource === 'PEMILIK' && !foodNote) throw fail('FOOD_REQUIRED', 'Tulis makanan yang dibawa pemilik dan takarannya')

  return db.transaction(async (tx) => {
    // Baris kucing dikunci supaya dua kasir yang menerima kucing yang sama menjadi berurutan.
    const [pet] = await tx.select().from(pets).where(eq(pets.id, input.petId)).for('update').limit(1)
    if (!pet) throw fail('PET_NOT_FOUND', 'Data kucing tidak ditemukan')
    if (pet.customerId !== input.customerId) throw fail('PET_OWNER_MISMATCH', `${pet.name} bukan kucing milik pemilik ini`)
    if (!pet.isActive) throw fail('PET_INACTIVE', `Data kucing ${pet.name} sudah dinonaktifkan`)
    const [staying] = await tx
      .select({ id: hotelStays.id }).from(hotelStays)
      .where(and(eq(hotelStays.petId, pet.id), eq(hotelStays.status, 'MENGINAP'))).limit(1)
    if (staying) throw fail('ALREADY_STAYING', `${pet.name} masih tercatat menginap (${hotelTicketNumber(staying.id)})`, 409)
    await requireService(tx, input.productId, HOTEL_KIND, 'Jasa yang dipilih bukan jasa penitipan yang aktif')
    if (input.groomingProductId) await requireService(tx, input.groomingProductId, 'JASA_GROOMING', 'Jasa grooming yang dipilih tidak aktif')

    const values = {
      branchId: actor.branchId, customerId: input.customerId, petId: pet.id, productId: input.productId,
      checkedInAt: back > 0 ? new Date(`${checkedInOn}T12:00:00+07:00`) : now,
      checkedInById: actor.userId, backdateReason: backdateReason?.slice(0, HOTEL_REASON_MAX) ?? null,
      plannedOutOn: input.plannedOutOn, condition: condition.slice(0, HOTEL_TEXT_MAX),
      foodSource: input.foodSource, foodNote: foodNote?.slice(0, HOTEL_TEXT_MAX) ?? null,
      groomingRequested: Boolean(input.groomingProductId), groomingProductId: input.groomingProductId ?? null,
    }
    const [row] = await tx.insert(hotelStays).values(values).returning({ id: hotelStays.id })
    await audit(tx, actor, 'HOTEL_CHECK_IN', row.id, null, values)
    return viewOf(tx, row.id)
  })
}

export async function changePlannedOut(id: number, plannedOutOn: string, actor: Actor): Promise<HotelStayView> {
  if (dayDiff(todayWibDate(), plannedOutOn) < 0) throw fail('DATE_INVALID', 'Rencana keluar tidak boleh sebelum hari ini')
  return db.transaction(async (tx) => {
    const stay = await lockActiveStay(tx, id, actor.branchId)
    await tx.update(hotelStays).set({ plannedOutOn }).where(eq(hotelStays.id, id))
    await audit(tx, actor, 'HOTEL_PLAN_CHANGE', id, { plannedOutOn: stay.plannedOutOn }, { plannedOutOn })
    return viewOf(tx, id)
  })
}

export async function cancelHotelStay(id: number, reason: string, actor: Actor): Promise<HotelStayView> {
  const cancelReason = requireReason(reason)
  return db.transaction(async (tx) => {
    const stay = await lockStay(tx, id, actor.branchId)
    if (stay.status !== 'MENGINAP' && stay.status !== 'PERLU_NOTA') {
      throw fail('STAY_CLOSED', 'Catatan ini sudah selesai atau sudah dibatalkan', 409)
    }
    await tx.update(hotelStays)
      .set({ status: 'DIBATALKAN', cancelledAt: new Date(), cancelledById: actor.userId, cancelReason })
      .where(eq(hotelStays.id, id))
    await audit(tx, actor, 'HOTEL_CANCEL', id, { status: stay.status }, { status: 'DIBATALKAN', reason: cancelReason })
    return viewOf(tx, id)
  })
}

export async function recordHotelGrooming(
  id: number, input: { productId: number; groomerId: number; condition: string }, actor: Actor,
): Promise<HotelStayView> {
  const condition = input.condition.trim()
  if (!condition) throw fail('CONDITION_REQUIRED', 'Kondisi kucing wajib diisi')
  return db.transaction(async (tx) => {
    await lockActiveStay(tx, id, actor.branchId)
    await requireService(tx, input.productId, 'JASA_GROOMING', 'Jasa yang dipilih bukan jasa grooming yang aktif')
    const [groomer] = await tx.select().from(groomers).where(eq(groomers.id, input.groomerId)).limit(1)
    if (!groomer) throw fail('GROOMER_NOT_FOUND', 'Groomer tidak ditemukan')
    if (!groomer.isActive) throw fail('GROOMER_INACTIVE', `Groomer ${groomer.name} sudah dinonaktifkan`)
    if (!groomer.isGroomer) throw fail('GROOMER_ROLE', `${groomer.name} tidak terdaftar sebagai groomer`)
    const values = { productId: input.productId, groomerId: input.groomerId, condition: condition.slice(0, HOTEL_TEXT_MAX) }
    const [row] = await tx.insert(hotelStayGroomings)
      .values({ hotelStayId: id, recordedById: actor.userId, ...values }).returning({ id: hotelStayGroomings.id })
    await audit(tx, actor, 'HOTEL_GROOMING_RECORD', id, null, { groomingId: row.id, ...values })
    return viewOf(tx, id)
  })
}

export async function cancelHotelGrooming(id: number, groomingId: number, reason: string, actor: Actor): Promise<HotelStayView> {
  const cancelReason = requireReason(reason)
  return db.transaction(async (tx) => {
    await lockActiveStay(tx, id, actor.branchId)
    const updated = await tx.update(hotelStayGroomings)
      .set({ status: 'DIBATALKAN', cancelledAt: new Date(), cancelledById: actor.userId, cancelReason })
      .where(and(eq(hotelStayGroomings.id, groomingId), eq(hotelStayGroomings.hotelStayId, id), eq(hotelStayGroomings.status, 'TERCATAT')))
      .returning({ id: hotelStayGroomings.id })
    if (updated.length === 0) throw fail('NOT_FOUND', 'Catatan grooming tidak ditemukan atau sudah dibatalkan', 404)
    await audit(tx, actor, 'HOTEL_GROOMING_CANCEL', id, null, { groomingId, reason: cancelReason })
    return viewOf(tx, id)
  })
}

/** Pemilik tadinya minta grooming, tetapi tidak jadi. */
export async function declineHotelGrooming(id: number, actor: Actor): Promise<HotelStayView> {
  return db.transaction(async (tx) => {
    const stay = await lockActiveStay(tx, id, actor.branchId)
    if (stay.groomingRequested) {
      await tx.update(hotelStays).set({ groomingRequested: false }).where(eq(hotelStays.id, id))
      await audit(tx, actor, 'HOTEL_GROOMING_DECLINE', id, { groomingProductId: stay.groomingProductId }, { groomingRequested: false })
    }
    return viewOf(tx, id)
  })
}

/** Catat karcis dicetak; kembalian > 1 berarti cetak ulang. `groomingId` = karcis groomer. */
export async function recordHotelTicketPrint(id: number, groomingId: number | null, actor: Actor): Promise<number> {
  return db.transaction(async (tx) => {
    await lockStay(tx, id, actor.branchId)
    const [row] = groomingId === null
      ? await tx.update(hotelStays).set({ ticketPrintCount: sql`${hotelStays.ticketPrintCount} + 1` })
        .where(eq(hotelStays.id, id)).returning({ n: hotelStays.ticketPrintCount })
      : await tx.update(hotelStayGroomings).set({ ticketPrintCount: sql`${hotelStayGroomings.ticketPrintCount} + 1` })
        .where(and(eq(hotelStayGroomings.id, groomingId), eq(hotelStayGroomings.hotelStayId, id)))
        .returning({ n: hotelStayGroomings.ticketPrintCount })
    if (!row) throw fail('NOT_FOUND', 'Catatan grooming tidak ditemukan', 404)
    return row.n
  })
}

// ── Dipanggil TransactionService di dalam transaksi DB nota ─────────────────────────────────

interface NotaItem {
  productId: number | string
  qty: number | string
  hotel?: { stayId: number } | null
  grooming?: { petId: number; groomerId: number; condition: string; stayGroomingId?: number | null } | null
}

export interface LockedHotelNota {
  stays: Map<number, StayRow>
  /** Catatan grooming (id) → waktu dikerjakan & pencatatnya. */
  groomings: Map<number, { recordedAt: Date; recordedById: number | null }>
}

/**
 * Kunci semua catatan menginap di nota ini dan pastikan isi nota = catatannya: pemilik, jasa, jumlah
 * hari menurut jam server, dan semua grooming yang tercatat. Dua kasir yang menekan Keluar & Bayar
 * bersamaan menjadi berurutan; yang kedua mendapati statusnya sudah SELESAI lalu ditolak.
 */
export async function lockHotelStaysForNotaInTx(
  tx: Tx, params: { items: NotaItem[]; branchId: number; customerId: number | null | undefined },
): Promise<LockedHotelNota | null> {
  const hotelItems = params.items.filter((i) => i.hotel != null)
  const groomingItems = params.items.filter((i) => i.grooming?.stayGroomingId != null)
  if (hotelItems.length === 0 && groomingItems.length === 0) return null

  const mismatch = () => fail('STAY_MISMATCH', 'Isi nota berbeda dengan catatan menginap. Muat ulang tab Hotel lalu tekan Keluar & Bayar lagi.', 409)
  const stayIds = hotelItems.map((i) => i.hotel!.stayId).sort((a, b) => a - b)
  if (new Set(stayIds).size !== stayIds.length) throw mismatch()

  const now = new Date()
  const stays = new Map<number, StayRow>()
  for (const id of stayIds) {
    const stay = await lockStay(tx, id, params.branchId)
    if (stay.status !== 'MENGINAP' && stay.status !== 'PERLU_NOTA') {
      throw fail('STAY_CLOSED', `${hotelTicketNumber(id)} sudah dibayar atau dibatalkan. Muat ulang tab Hotel.`, 409)
    }
    if (stay.customerId !== params.customerId) throw fail('STAY_MISMATCH', 'Pelanggan nota harus pemilik kucing yang menginap')
    const item = hotelItems.find((i) => i.hotel!.stayId === id)!
    if (Number(item.productId) !== stay.productId) throw mismatch()
    const days = stay.billedDays ?? hotelDays(stay.checkedInAt, now)
    if (Number(item.qty) !== days) {
      throw fail('DAYS_CHANGED', `Jumlah hari ${hotelTicketNumber(id)} seharusnya ${days} hari. Muat ulang tab Hotel lalu tekan Keluar & Bayar lagi.`, 409)
    }
    stays.set(id, stay)
  }

  const recorded = stayIds.length > 0
    ? await tx.select().from(hotelStayGroomings)
      .where(and(inArray(hotelStayGroomings.hotelStayId, stayIds), eq(hotelStayGroomings.status, 'TERCATAT')))
    : []
  for (const stay of stays.values()) {
    if (stay.groomingRequested && !recorded.some((g) => g.hotelStayId === stay.id)) {
      throw fail('GROOMING_PENDING', `${hotelTicketNumber(stay.id)} minta di-grooming tetapi belum dicatat. Catat grooming-nya, atau pilih Tidak jadi di-grooming.`)
    }
  }
  const sameGroomings = recorded.length === groomingItems.length && recorded.every((g) =>
    groomingItems.some((i) =>
      i.grooming!.stayGroomingId === g.id
      && Number(i.productId) === g.productId
      && i.grooming!.groomerId === g.groomerId
      && i.grooming!.petId === stays.get(g.hotelStayId)?.petId
      && i.grooming!.condition.trim() === g.condition))
  if (!sameGroomings) throw mismatch()

  return { stays, groomings: new Map(recorded.map((g) => [g.id, { recordedAt: g.recordedAt, recordedById: g.recordedById }])) }
}

/** Baris hotel tersimpan → kucing tercatat keluar. Nota ulang tetap memakai tanggal keluar semula. */
export async function completeHotelStayInTx(
  tx: Tx,
  params: { stay: StayRow; days: number; transactionId: number; transactionItemId: number; branchId: number; cashierId: number | null | undefined },
): Promise<void> {
  const { stay } = params
  const cashierId = params.cashierId ?? null
  await tx.update(hotelStays).set({
    status: 'SELESAI', billedDays: params.days, transactionId: params.transactionId, transactionItemId: params.transactionItemId,
    checkedOutAt: stay.checkedOutAt ?? new Date(), checkedOutById: stay.checkedOutAt ? stay.checkedOutById : cashierId,
  }).where(eq(hotelStays.id, stay.id))
  await tx.insert(auditLogs).values({
    branchId: params.branchId, userId: cashierId, action: 'HOTEL_CHECK_OUT', tableName: 'hotel_stays', recordId: String(stay.id),
    oldData: JSON.stringify({ status: stay.status }),
    newData: JSON.stringify({ status: 'SELESAI', transactionId: params.transactionId, days: params.days }),
  })
}

/** Nota dibatalkan → catatan menginapnya perlu nota ulang; hari dan tanggal keluar tetap terkunci. */
export async function reopenHotelStaysForVoidInTx(tx: Tx, transactionId: number, actorUserId: number | null): Promise<number> {
  const rows = await tx.update(hotelStays)
    .set({ status: 'PERLU_NOTA', transactionId: null, transactionItemId: null })
    .where(and(eq(hotelStays.transactionId, transactionId), eq(hotelStays.status, 'SELESAI')))
    .returning({ id: hotelStays.id, branchId: hotelStays.branchId })
  for (const row of rows) {
    await tx.insert(auditLogs).values({
      branchId: row.branchId, userId: actorUserId, action: 'HOTEL_NOTA_VOIDED', tableName: 'hotel_stays', recordId: String(row.id),
      oldData: JSON.stringify({ status: 'SELESAI', transactionId }), newData: JSON.stringify({ status: 'PERLU_NOTA' }),
    })
  }
  return rows.length
}

/** Seluruh hari hotel sudah diretur → DIRETUR. Retur sebagian hari tidak mengubah status. */
export async function markHotelStaysReturnedInTx(tx: Tx, transactionItemIds: number[]): Promise<void> {
  if (transactionItemIds.length === 0) return
  const rows = await tx
    .select({ id: hotelStays.id, qty: transactionItems.qty, returned: sql<number>`COALESCE(SUM(${returnItems.qty}), 0)` })
    .from(hotelStays)
    .innerJoin(transactionItems, eq(transactionItems.id, hotelStays.transactionItemId))
    .innerJoin(returnItems, eq(returnItems.transactionItemId, transactionItems.id))
    .innerJoin(returns, and(eq(returns.id, returnItems.returnId), isNull(returns.cancelledAt)))
    .where(and(inArray(hotelStays.transactionItemId, transactionItemIds), eq(hotelStays.status, 'SELESAI')))
    .groupBy(hotelStays.id, transactionItems.qty)
  const full = rows.filter((r) => Number(r.returned) >= Number(r.qty)).map((r) => r.id)
  if (full.length > 0) await tx.update(hotelStays).set({ status: 'DIRETUR' }).where(inArray(hotelStays.id, full))
}

/** Retur dibatalkan → hari yang diretur tidak lagi penuh, jadi catatannya kembali SELESAI. */
export async function restoreHotelStaysAfterReturCancelInTx(tx: Tx, transactionItemIds: number[]): Promise<void> {
  if (transactionItemIds.length === 0) return
  await tx.update(hotelStays).set({ status: 'SELESAI' })
    .where(and(inArray(hotelStays.transactionItemId, transactionItemIds), eq(hotelStays.status, 'DIRETUR')))
}
