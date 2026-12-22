import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, unitsOfMeasure, products, roles, users, shifts, paymentMethods, customerDebts, hotelStays, returns, transactions,
  transactionItems, eq,
} from '../db'
import { addDays } from '../hotel-stay-rules'
import { todayWibDate } from '../payment-date'
import { TransactionService } from './transaction-service'
import { performVoid } from './void-service'
import { ReturService } from './retur-service'
import { createGroomer, createPet } from './grooming-master-service'
import { cancelHotelStay, createHotelStay, recordHotelGrooming } from './hotel-stay-service'
import { listActiveHotelStays, listBilledHotelStays, listCancelledHotelStays } from './hotel-report-service'
import { summarizeHotel } from './hotel-report-summary'

// Riwayat Hotel Kucing: angka laporan harus sama dengan notanya, termasuk sesudah retur dan batal nota.
const run = randomUUID().slice(0, 8)
const today = todayWibDate()
const period = { from: new Date(`${today}T00:00:00+07:00`), to: new Date(`${addDays(today, 1)}T00:00:00+07:00`) }
let userId: number
let uom: number
let cashId: number
let hotel: number
let mandi: number
let groomer: number
let no = 0

/** Cabang baru per tes supaya jumlahnya bisa dicek tepat. */
async function branch() {
  no += 1
  const id = (await db.insert(branches).values({ code: `HR${no}${run}`, name: `Toko ${no} ${run}` }).returning())[0].id
  const shiftId = (await db.insert(shifts).values({ branchId: id, openedById: userId, shiftNumber: 1, assignedCashiers: [userId], openingCash: 0 }).returning())[0].id
  return { id, shiftId, actor: { userId, branchId: id } }
}
type Branch = Awaited<ReturnType<typeof branch>>

async function checkIn(b: Branch, nights: number) {
  no += 1
  const phone = `08${(parseInt(run, 16) % 10000000).toString().padStart(7, '0')}${String(no).padStart(3, '0')}`
  const pet = await createPet({ name: `Mochi${no} ${run}`, species: 'Persia', color: 'putih', ageYears: 1, newOwner: { name: `Rina${no} ${run}`, phone } }, b.actor)
  return createHotelStay({
    customerId: pet.customerId as number, petId: pet.id, productId: hotel, plannedOutOn: today, condition: 'sehat', foodSource: 'TOKO',
    ...(nights > 0 ? { checkedInOn: addDays(today, -nights), backdateReason: 'tes laporan' } : {}),
  }, b.actor)
}

async function checkOut(b: Branch, stay: Awaited<ReturnType<typeof checkIn>>) {
  const items = [
    { productId: hotel, uomId: uom, qty: stay.days, unitPrice: 30000, discountAmount: 0, subtotal: stay.days * 30000, priceTier: 'RETAIL', hotel: { stayId: stay.id } },
    ...stay.groomings.map((g) => ({
      productId: g.productId, uomId: uom, qty: 1, unitPrice: 50000, discountAmount: 0, subtotal: 50000, priceTier: 'RETAIL',
      grooming: { petId: stay.pet.id, groomerId: g.groomer.id, condition: g.condition, stayGroomingId: g.id },
    })),
  ]
  const total = items.reduce((sum, i) => sum + i.subtotal, 0)
  const trx = await TransactionService.createTransaction({
    branchId: b.id, cashierId: userId, shiftId: b.shiftId, localTrxNumber: `HL-${randomUUID()}`, customerId: stay.owner.id, items,
    payments: [{ paymentMethodId: cashId, amount: total }],
    totals: { subtotal: total, discountTotal: 0, grandTotal: total }, amountPaid: total, change: 0,
  } as never) as { id: number; trxNumber: string }
  const [saved] = await db.select().from(hotelStays).where(eq(hotelStays.id, stay.id))
  return { ...trx, itemId: saved.transactionItemId as number }
}

const billed = (b: Branch, extra = {}) => listBilledHotelStays({ branchId: b.id, ...period, ...extra })

beforeAll(async () => {
  const home = (await db.insert(branches).values({ code: `HR${run}`, name: `Asal ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `HL${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `HL${run}`, roleId, branchId: home }).returning())[0].id
  uom = (await db.insert(unitsOfMeasure).values({ code: `HL${run}`, name: 'Hari tes', isBase: true }).returning())[0].id
  cashId = (await db.insert(paymentMethods).values({ name: `Tunai HL ${run}`, type: 'CASH' }).returning())[0].id
  hotel = (await db.insert(products).values({ name: `Hotel HL ${run}`, baseUomId: uom, productKind: 'JASA_PENITIPAN' }).returning())[0].id
  mandi = (await db.insert(products).values({ name: `Mandi HL ${run}`, baseUomId: uom, productKind: 'JASA_GROOMING' }).returning())[0].id
  groomer = (await createGroomer({ name: `Dedi HL ${run}` }, { userId, branchId: home })).id
})

describe('Riwayat Hotel Kucing (DB lokal)', () => {
  it('pendapatan = baris hotel di nota; grooming dan cabang lain tidak ikut', async () => {
    const [a, b] = [await branch(), await branch()]
    const stay = await recordHotelGrooming((await checkIn(a, 3)).id, { productId: mandi, groomerId: groomer, condition: 'kusut' }, a.actor)
    const trx = await checkOut(a, stay)
    await checkOut(b, await checkIn(b, 1))

    const rows = await billed(a)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      ticketNumber: `HOTEL-${stay.id}`, trxNumber: trx.trxNumber, days: 3, returnedDays: 0, price: 90000, net: 90000,
      groomingNames: `Mandi HL ${run}`, isPaid: true,
    })
    const both = summarizeHotel([...rows, ...await billed(b)])
    expect(both.total).toEqual({ cats: 2, days: 4, price: 120000, refunded: 0, net: 120000, unpaidCats: 0 })
    expect(both.byBranch.map((g) => [g.key, g.net])).toEqual([[String(a.id), 90000], [String(b.id), 30000]])
    for (const q of [trx.trxNumber, `hotel-${stay.id}`, stay.pet.name, stay.owner.phone as string]) {
      expect((await billed(a, { q })).map((r) => r.id), q).toEqual([stay.id])
    }
    expect(await billed(a, { branchScope: eq(hotelStays.branchId, b.id) })).toEqual([])
    expect(await listBilledHotelStays({ branchId: a.id, from: period.to, to: new Date(period.to.getTime() + 86_400_000) })).toEqual([])
  })

  it('retur sebagian dan penuh mengurangi pendapatan; retur yang dibatalkan kembali dihitung', async () => {
    const b = await branch()
    const trx = await checkOut(b, await checkIn(b, 3))
    const retur = (qty: string) => ReturService.processRetur({
      transactionId: trx.id, actorBranchId: b.id, isPrivileged: false, processedById: userId, reason: 'tes laporan',
      items: [{ transactionItemId: trx.itemId, qty }],
    })
    await retur('1')
    expect(summarizeHotel(await billed(b)).total).toEqual({ cats: 1, days: 2, price: 90000, refunded: 30000, net: 60000, unpaidCats: 0 })
    const second = await retur('2')
    expect(summarizeHotel(await billed(b)).total).toEqual({ cats: 0, days: 0, price: 90000, refunded: 90000, net: 0, unpaidCats: 0 })
    const [ret] = await db.select().from(returns).where(eq(returns.returnNumber, second.returnNumber))
    await ReturService.cancelReturn({ returnId: ret.id, branchId: b.id, cancelledById: userId, cancelReason: 'tes salah' })
    expect(summarizeHotel(await billed(b)).total).toMatchObject({ cats: 1, days: 2, net: 60000 })
  })

  it('nota dibatalkan: hilang dari pendapatan, tampil di Sedang Menginap sampai dibatalkan beralasan', async () => {
    const b = await branch()
    const stay = await checkIn(b, 2)
    expect(await listActiveHotelStays({ branchId: b.id })).toMatchObject([{ id: stay.id, status: 'MENGINAP', days: 2, overdueDays: 0 }])
    expect((await listActiveHotelStays({ branchId: b.id }, new Date(Date.now() + 2 * 86_400_000)))[0]).toMatchObject({ days: 4, overdueDays: 2 })
    const trx = await checkOut(b, stay)
    expect(await listActiveHotelStays({ branchId: b.id })).toEqual([])
    await performVoid({ txId: trx.id, branchId: b.id, trxNumber: trx.trxNumber, actorUserId: userId })
    expect(await billed(b)).toEqual([])
    expect(await listActiveHotelStays({ branchId: b.id })).toMatchObject([{ id: stay.id, status: 'PERLU_NOTA', days: 2 }])
    await cancelHotelStay(stay.id, 'salah kucing', b.actor)
    expect(await listActiveHotelStays({ branchId: b.id })).toEqual([])
    expect(await listCancelledHotelStays({ branchId: b.id, ...period })).toMatchObject([{ id: stay.id, cancelReason: 'salah kucing' }])
  })

  it('diskon total nota dibagi ke baris hotel, baris yang dihapus lewat Koreksi diabaikan; piutang = belum lunas', async () => {
    const b = await branch()
    const stay = await checkIn(b, 2)
    const trx = await checkOut(b, stay)
    // Nota 60.000 hotel + 40.000 barang yang masih ada + barang terhapus, diskon nota 10.000 → hotel 54.000.
    const extra = { transactionId: trx.id, productId: mandi, uomId: uom, qty: 1, cogs: 0, priceTier: 'RETAIL' }
    await db.insert(transactionItems).values([
      { ...extra, unitPrice: 40000, totalPrice: 40000 },
      { ...extra, unitPrice: 99000, totalPrice: 99000, isRemoved: true },
    ] as never)
    await db.update(transactions).set({ payableAmount: 90000 }).where(eq(transactions.id, trx.id))
    await db.insert(customerDebts).values({
      customerId: stay.owner.id, transactionId: trx.id, branchId: b.id, totalAmount: 90000, remainingAmount: 90000, status: 'UNPAID',
    } as never)
    expect(await billed(b)).toMatchObject([{ price: 54000, net: 54000, isPaid: false }])
    expect(summarizeHotel(await billed(b)).total.unpaidCats).toBe(1)
    expect(await billed(b, { payment: 'LUNAS' })).toEqual([])
    expect(await billed(b, { payment: 'BELUM' })).toHaveLength(1)
  })
})
