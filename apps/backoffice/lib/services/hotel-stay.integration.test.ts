import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, productStocks, stockShortfalls, roles, users, shifts, paymentMethods,
  groomers, groomingOrders, hotelStays, returns, transactions, transactionItems, eq,
} from '../db'
import { addDays } from '../hotel-stay-rules'
import { todayWibDate } from '../payment-date'
import { TransactionService } from './transaction-service'
import { performVoid } from './void-service'
import { ReturService } from './retur-service'
import { createGroomer, createPet } from './grooming-master-service'
import { listUnfinishedGrooming } from './settle-grooming-check'
import {
  cancelHotelGrooming, cancelHotelStay, changePlannedOut, createHotelStay, declineHotelGrooming, listHotelStays,
  recordHotelGrooming, recordHotelTicketPrint, type HotelStayView,
} from './hotel-stay-service'

// Hotel Kucing (docs/work/specs/2026-12-22-hotel-kucing-design.md): kucing diterima tanpa nota, nota
// keluar menutup catatannya di transaksi DB yang sama, hari dihitung server.
const run = randomUUID().slice(0, 8)
const today = todayWibDate()
let toko: number
let userId: number
let uom: number
let cashId: number
let shiftId: number
let hotel: number
let mandi: number
let groomer: number
let actor: { userId: number; branchId: number }
let petNo = 0

/** Pemilik baru dengan sejumlah kucing, supaya tiap tes berdiri sendiri. */
async function owner(cats = 1) {
  petNo += 1
  const phone = `08${(parseInt(run, 16) % 10000000).toString().padStart(7, '0')}${String(petNo).padStart(3, '0')}`
  const first = await createPet({ name: `Kucing${petNo}a ${run}`, species: 'Persia', color: 'putih', ageYears: 1, newOwner: { name: `Pemilik${petNo} ${run}`, phone } }, actor)
  const ids = [first.id]
  for (let i = 1; i < cats; i++) {
    ids.push((await createPet({ name: `Kucing${petNo}${i} ${run}`, species: 'Domestik', color: 'hitam', ageYears: 1, customerId: first.customerId }, actor)).id)
  }
  return { customerId: first.customerId as number, pets: ids, phone }
}

const checkIn = (customerId: number, petId: number, extra: Record<string, unknown> = {}) =>
  createHotelStay({
    customerId, petId, productId: hotel, plannedOutOn: addDays(today, 2), condition: ' sehat ',
    foodSource: 'PEMILIK', foodNote: 'whiskas 2x sehari', ...extra,
  }, actor)

const nightsAgo = (n: number) => ({ checkedInOn: addDays(today, -n), backdateReason: 'menginap sebelum fitur ada' })

const checkOut = (stays: HotelStayView[], over: { days?: number; customerId?: number; skipGrooming?: boolean } = {}) => {
  const items = stays.flatMap((s) => [
    { productId: s.productId, uomId: uom, qty: over.days ?? s.days, unitPrice: 30000, discountAmount: 0, subtotal: (over.days ?? s.days) * 30000, priceTier: 'RETAIL', hotel: { stayId: s.id } },
    ...(over.skipGrooming ? [] : s.groomings.map((g) => ({
      productId: g.productId, uomId: uom, qty: 1, unitPrice: 50000, discountAmount: 0, subtotal: 50000, priceTier: 'RETAIL',
      grooming: { petId: s.pet.id, groomerId: g.groomer.id, condition: g.condition, stayGroomingId: g.id },
    }))),
  ])
  const total = items.reduce((sum, i) => sum + i.subtotal, 0)
  return TransactionService.createTransaction({
    branchId: toko, cashierId: userId, shiftId, localTrxNumber: `HT-${randomUUID()}`, customerId: over.customerId ?? stays[0].owner.id, items,
    payments: [{ paymentMethodId: cashId, amount: total }],
    totals: { subtotal: total, discountTotal: 0, grandTotal: total }, amountPaid: total, change: 0,
  } as never) as Promise<{ id: number; trxNumber: string }>
}
const row = async (id: number) => (await db.select().from(hotelStays).where(eq(hotelStays.id, id)))[0]
const activeIds = async () => (await listHotelStays({ branchId: toko, view: 'AKTIF' })).map((s) => s.id)

beforeAll(async () => {
  toko = (await db.insert(branches).values({ code: `HT${run}`, name: `Toko Hotel ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `HT${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `HT${run}`, roleId, branchId: toko }).returning())[0].id
  actor = { userId, branchId: toko }
  uom = (await db.insert(unitsOfMeasure).values({ code: `HR${run}`, name: 'Hari tes', isBase: true }).returning())[0].id
  cashId = (await db.insert(paymentMethods).values({ name: `Tunai HT ${run}`, type: 'CASH' }).returning())[0].id
  shiftId = (await db.insert(shifts).values({ branchId: toko, openedById: userId, shiftNumber: 1, assignedCashiers: [userId], openingCash: 0 }).returning())[0].id
  hotel = (await db.insert(products).values({ name: `Hotel ${run}`, baseUomId: uom, productKind: 'JASA_PENITIPAN' }).returning())[0].id
  mandi = (await db.insert(products).values({ name: `Mandi ${run}`, baseUomId: uom, productKind: 'JASA_GROOMING' }).returning())[0].id
  groomer = (await createGroomer({ name: `Dedi HT ${run}` }, actor)).id
})

describe('Hotel Kucing (DB lokal)', () => {
  it('terima: tersimpan MENGINAP, bisa dicari, tidak menahan tutup shift, kucing yang sama ditolak', async () => {
    const o = await owner()
    const stay = await checkIn(o.customerId, o.pets[0])
    expect(stay).toMatchObject({ status: 'MENGINAP', ticketNumber: `HOTEL-${stay.id}`, days: 1, overdueDays: 0, condition: 'sehat', trxNumber: null })
    for (const q of [`hotel-${stay.id}`, stay.pet.name, stay.owner.name.toUpperCase(), o.phone]) {
      expect((await listHotelStays({ branchId: toko, view: 'AKTIF', q })).map((s) => s.id), q).toEqual([stay.id])
    }
    expect(await listUnfinishedGrooming(toko)).toEqual([])
    await expect(checkIn(o.customerId, o.pets[0])).rejects.toMatchObject({ code: 'ALREADY_STAYING' })
  })

  it('dua kasir menerima kucing yang sama bersamaan: hanya satu yang tersimpan', async () => {
    const o = await owner()
    const results = await Promise.allSettled([checkIn(o.customerId, o.pets[0]), checkIn(o.customerId, o.pets[0])])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'ALREADY_STAYING' } })
  })

  it('isian diperiksa: pemilik, makanan, tanggal, dan jenis jasa', async () => {
    const o = await owner()
    const lain = await owner()
    const pet = o.pets[0]
    await expect(checkIn(lain.customerId, pet)).rejects.toMatchObject({ code: 'PET_OWNER_MISMATCH' })
    await expect(checkIn(o.customerId, pet, { foodNote: ' ' })).rejects.toMatchObject({ code: 'FOOD_REQUIRED' })
    await expect(checkIn(o.customerId, pet, { plannedOutOn: addDays(today, -1) })).rejects.toMatchObject({ code: 'DATE_INVALID' })
    await expect(checkIn(o.customerId, pet, { checkedInOn: addDays(today, 1) })).rejects.toMatchObject({ code: 'DATE_INVALID' })
    await expect(checkIn(o.customerId, pet, { ...nightsAgo(31) })).rejects.toMatchObject({ code: 'DATE_INVALID' })
    await expect(checkIn(o.customerId, pet, { checkedInOn: addDays(today, -1) })).rejects.toMatchObject({ code: 'REASON_REQUIRED' })
    await expect(checkIn(o.customerId, pet, { productId: mandi })).rejects.toMatchObject({ code: 'NOT_HOTEL_SERVICE' })
    expect(await checkIn(o.customerId, pet, { ...nightsAgo(30), foodSource: 'TOKO', foodNote: null })).toMatchObject({ days: 30, foodNote: null })
  })

  it('keluar & bayar: dua kucing satu nota, status SELESAI, stok tidak bergerak, bayar kedua ditolak', async () => {
    const o = await owner(2)
    const a = await checkIn(o.customerId, o.pets[0], nightsAgo(3))
    const b = await checkIn(o.customerId, o.pets[1])
    const trx = await checkOut([a, b])
    const [ra, rb] = [await row(a.id), await row(b.id)]
    expect(ra).toMatchObject({ status: 'SELESAI', billedDays: 3, transactionId: trx.id, checkedOutById: userId })
    expect(rb).toMatchObject({ status: 'SELESAI', billedDays: 1, transactionId: trx.id })
    expect(ra.checkedOutAt).not.toBeNull()
    const lines = await db.select().from(transactionItems).where(eq(transactionItems.transactionId, trx.id))
    expect(lines.map((l) => [l.qty, l.totalPrice, l.isService])).toEqual([[3, 90000, true], [1, 30000, true]])
    expect(await db.select().from(productStocks).where(eq(productStocks.productId, hotel))).toEqual([])
    expect(await db.select().from(stockShortfalls).where(eq(stockShortfalls.productId, hotel))).toEqual([])
    await expect(checkOut([a])).rejects.toMatchObject({ code: 'STAY_CLOSED' })
    expect((await listHotelStays({ branchId: toko, view: 'SELESAI', q: trx.trxNumber })).map((s) => s.id).sort()).toEqual([a.id, b.id].sort())
  })

  it('dua kasir membayar bersamaan: satu nota saja', async () => {
    const o = await owner()
    const stay = await checkIn(o.customerId, o.pets[0])
    const results = await Promise.allSettled([checkOut([stay]), checkOut([stay])])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'STAY_CLOSED' } })
    expect(await db.select().from(transactions).where(eq(transactions.customerId, o.customerId))).toHaveLength(1)
  })

  it('jumlah hari atau pelanggan yang salah ditolak, kucing tetap menginap', async () => {
    const o = await owner()
    const lain = await owner()
    const stay = await checkIn(o.customerId, o.pets[0], nightsAgo(2))
    await expect(checkOut([stay], { days: 1 })).rejects.toMatchObject({ code: 'DAYS_CHANGED' })
    await expect(checkOut([stay], { customerId: lain.customerId })).rejects.toMatchObject({ code: 'STAY_MISMATCH' })
    expect((await row(stay.id)).status).toBe('MENGINAP')
  })

  it('grooming saat menginap: satu nota, langsung DIAMBIL, tidak menahan tutup shift, groomer nonaktif tidak menghalangi', async () => {
    const o = await owner()
    const lepas = (await createGroomer({ name: `Lepas HT ${run}` }, actor)).id
    let stay = await checkIn(o.customerId, o.pets[0], { groomingProductId: mandi })
    await expect(checkOut([stay])).rejects.toMatchObject({ code: 'GROOMING_PENDING' })
    stay = await recordHotelGrooming(stay.id, { productId: mandi, groomerId: groomer, condition: 'salah pilih' }, actor)
    await cancelHotelGrooming(stay.id, stay.groomings[0].id, 'salah groomer', actor)
    stay = await recordHotelGrooming(stay.id, { productId: mandi, groomerId: lepas, condition: ' kusut ' }, actor)
    expect(stay.groomings).toHaveLength(1)
    await expect(checkOut([stay], { skipGrooming: true })).rejects.toMatchObject({ code: 'STAY_MISMATCH' })
    await db.update(groomers).set({ isActive: false }).where(eq(groomers.id, lepas))

    const trx = await checkOut([stay])
    const orders = await db.select().from(groomingOrders).where(eq(groomingOrders.transactionId, trx.id))
    expect(orders).toHaveLength(1)
    expect(orders[0]).toMatchObject({ status: 'DIAMBIL', groomerId: lepas, condition: 'kusut', pickedUpById: userId })
    expect(orders[0].pickedUpAt).not.toBeNull()
    expect(await listUnfinishedGrooming(toko)).toEqual([])
  })

  it('tidak jadi di-grooming: nota keluar bisa dibuat tanpa grooming', async () => {
    const o = await owner()
    const stay = await checkIn(o.customerId, o.pets[0], { groomingProductId: mandi })
    await checkOut([await declineHotelGrooming(stay.id, actor)])
    expect((await row(stay.id)).status).toBe('SELESAI')
  })

  it('nota dibatalkan: PERLU_NOTA dengan hari terkunci, lalu nota ulang dengan grooming yang sama', async () => {
    const o = await owner()
    let stay = await checkIn(o.customerId, o.pets[0], nightsAgo(4))
    stay = await recordHotelGrooming(stay.id, { productId: mandi, groomerId: groomer, condition: 'sehat' }, actor)
    const trx = await checkOut([stay])
    const outAt = (await row(stay.id)).checkedOutAt
    // Seolah kucing keluar 2 hari lalu dengan 2 hari terbayar: harinya tidak boleh ikut bertambah.
    await db.update(hotelStays).set({ billedDays: 2 }).where(eq(hotelStays.id, stay.id))
    await performVoid({ txId: trx.id, branchId: toko, trxNumber: trx.trxNumber, actorUserId: userId })

    expect(await row(stay.id)).toMatchObject({ status: 'PERLU_NOTA', transactionId: null, billedDays: 2 })
    const again = (await listHotelStays({ branchId: toko, view: 'AKTIF' })).find((s) => s.id === stay.id)!
    expect(again).toMatchObject({ days: 2, overdueDays: 0 })
    const trx2 = await checkOut([again])
    const after = await row(stay.id)
    expect(after).toMatchObject({ status: 'SELESAI', transactionId: trx2.id })
    expect(after.checkedOutAt).toEqual(outAt)
    const orders = await db.select().from(groomingOrders).where(eq(groomingOrders.petId, o.pets[0])).orderBy(groomingOrders.id)
    expect(orders.map((g) => g.status)).toEqual(['DIBATALKAN', 'DIAMBIL'])
  })

  it('retur sebagian hari tetap SELESAI, retur penuh DIRETUR, batal retur kembali SELESAI', async () => {
    const o = await owner()
    const stay = await checkIn(o.customerId, o.pets[0], nightsAgo(3))
    const trx = await checkOut([stay])
    const itemId = (await row(stay.id)).transactionItemId as number
    const retur = (qty: string) => ReturService.processRetur({
      transactionId: trx.id, actorBranchId: toko, isPrivileged: false, processedById: userId, reason: 'tes hotel',
      items: [{ transactionItemId: itemId, qty }],
    })
    await retur('1')
    expect((await row(stay.id)).status).toBe('SELESAI')
    const second = await retur('2')
    expect((await row(stay.id)).status).toBe('DIRETUR')
    const [ret] = await db.select().from(returns).where(eq(returns.returnNumber, second.returnNumber))
    await ReturService.cancelReturn({ returnId: ret.id, branchId: toko, cancelledById: userId, cancelReason: 'tes salah' })
    expect((await row(stay.id)).status).toBe('SELESAI')
  })

  it('ubah rencana keluar, cetak karcis, dan batal beralasan; sesudah batal kucing bisa diterima lagi', async () => {
    const o = await owner()
    const stay = await checkIn(o.customerId, o.pets[0])
    expect((await changePlannedOut(stay.id, addDays(today, 5), actor)).plannedOutOn).toBe(addDays(today, 5))
    expect([await recordHotelTicketPrint(stay.id, null, actor), await recordHotelTicketPrint(stay.id, null, actor)]).toEqual([1, 2])
    await expect(cancelHotelStay(stay.id, '  ', actor)).rejects.toMatchObject({ code: 'REASON_REQUIRED' })
    await expect(cancelHotelStay(stay.id, 'cabang lain', { ...actor, branchId: toko + 100000 })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect((await cancelHotelStay(stay.id, 'salah kucing', actor)).status).toBe('DIBATALKAN')
    expect(await activeIds()).not.toContain(stay.id)
    await expect(checkOut([stay])).rejects.toMatchObject({ code: 'STAY_CLOSED' })
    expect((await checkIn(o.customerId, o.pets[0])).status).toBe('MENGINAP')
  })
})
