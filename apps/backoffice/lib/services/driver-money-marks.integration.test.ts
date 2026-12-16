import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, roles, users, customers, customerDepositEntries, shifts, transactions, customerDebts, debtPayments, moneyPlaces, moneyMovements,
  shiftCashierSessions, paymentMethods, paymentMethodMoneyPlaces, eq, and, sql,
} from '../db'
import { cancelDriverMoneyReceipt, listDriverMoney, receiveDriverCash, receiveDriverTransfer, type DriverMoneyActor } from './driver-money'
import { cancelDriverMoneyMark, decideDirectPayment, DriverMoneyQuestion, receiptBlockingPaymentVoid } from './driver-money-marks'
import { correctDriverNote, oldNoteOptions, redirectToOldNotes } from './driver-money-corrections'
import { closeWrongStoreDeposit, customerStoreDeposits, receiveStoreDeposit, storeDepositOptions } from './driver-money-deposits'
import type { DriverMoneyAnswer } from './driver-money-rules'
import { acceptDriverMoneyHandover } from './driver-money-handover'
import { applyDepositToOpenDebtsInTx, customerDepositBalance, topUpCustomerDepositInTx, voidCustomerDepositTopUpInTx } from './customer-deposit-service'
import { payCustomerDebtsAtPos } from './pos-debt-service'
import { getShiftDebtCash } from './shift-debt-cash'

// Cegah pelunasan dobel uang driver (spec 2026-12-16-kunci-piutang-lewat-driver): A tanya + tandai, B catatan driver salah,
// C uang untuk nota lama. Penyiapan datanya sama dengan driver-money.integration.test.ts.
const run = randomUUID().slice(0, 8)
let finance: DriverMoneyActor
let owner: DriverMoneyActor
let branchA: number
let branchB: number
let brankas: number
let customerId: number
let userId: number
let employeeId: number
let vehicleId: number
let tripSeq = 0
let bankMethod: number
const shiftOf = new Map<number, number>()

async function makeNota(branchId: number, amount: number) {
  const [t] = await db.insert(transactions).values({
    trxNumber: `UD${run}-${randomUUID().slice(0, 6)}`, branchId, shiftId: shiftOf.get(branchId)!, cashierId: userId, customerId,
    totalAmount: amount, payableAmount: amount, paidAmount: 0, changeAmount: 0, status: 'COMPLETED',
  }).returning()
  const [d] = await db.insert(customerDebts).values({
    customerId, transactionId: t.id, branchId, totalAmount: amount, remainingAmount: amount,
  }).returning()
  return { trxId: t.id, trxNumber: t.trxNumber, debtId: d.id }
}

/** Trip truk Selesai dengan satu toko Lunas cash untuk nota-nota yang diberikan. */
async function makeTrip(notes: { trxId: number; trxNumber: string; branchId: number; bill: number }[], done = true, method: 'CASH' | 'TRANSFER' = 'CASH') {
  tripSeq += 1
  const [trip] = (await db.execute(sql`
    INSERT INTO logistics.trips (number, vehicle_id, status, created_by_account_id, departed_at, trip_date, crew_photo_file_id, finished_at)
    VALUES (${`TR-${run}-${tripSeq}`}, ${vehicleId}, ${done ? 'DONE' : 'RUNNING'}, 1, now(), current_date, gen_random_uuid(), ${done ? sql`now()` : sql`NULL`})
    RETURNING id`)) as { id: number }[]
  await db.execute(sql`INSERT INTO logistics.trip_crew (trip_id, employee_id, role, added_by_account_id) VALUES (${trip.id}, ${employeeId}, 'DRIVER', 1)`)
  await addStore(Number(trip.id), notes, method)
  return Number(trip.id)
}

/** Satu kunjungan toko dengan satu cara bayar untuk semua notanya; mengembalikan id cara bayar. */
async function addStore(tripId: number, notes: { trxId: number; trxNumber: string; branchId: number; bill: number }[], method: 'CASH' | 'TRANSFER' = 'CASH') {
  const total = notes.reduce((a, n) => a + n.bill, 0)
  const [visit] = (await db.execute(sql`
    INSERT INTO logistics.trip_visits (trip_id, destination_name, customer_id, status) VALUES (${tripId}, ${`Toko ${run}`}, ${customerId}, 'DELIVERED')
    RETURNING id`)) as { id: number }[]
  for (const n of notes) {
    const [note] = (await db.execute(sql`
      INSERT INTO logistics.delivery_notes (kind, doc_id, number, origin_branch_id, customer_id, status)
      VALUES ('SALE', ${n.trxId}, ${n.trxNumber}, ${n.branchId}, ${customerId}, 'DELIVERED') RETURNING id`)) as { id: number }[]
    await db.execute(sql`INSERT INTO logistics.visit_note_bills (visit_id, note_id, transaction_id, bill_amount) VALUES (${visit.id}, ${note.id}, ${n.trxId}, ${n.bill})`)
  }
  if (!notes.length) return 0
  const [payment] = (await db.execute(sql`
    INSERT INTO logistics.visit_payments (visit_id, trip_id, customer_id, method, bill_amount, received_amount, recorded_by_employee_id, proof_photo_file_id)
    VALUES (${visit.id}, ${tripId}, ${customerId}, ${method}, ${total}, ${total}, ${employeeId}, ${method === 'TRANSFER' ? sql`gen_random_uuid()` : sql`NULL`})
    RETURNING id`)) as { id: number }[]
  return Number(payment.id)
}

/** Terima semua nota tunai trip yang belum diterima; kurang serah dipotong dari nota terakhir. */
async function receiveAll(tripId: number, moneyPlaceId: number | null, received: number) {
  const trip = (await listDriverMoney({ branchId: null })).ready.find((t) => t.tripId === tripId)
  const lines = (trip?.payments ?? []).flatMap((p) => (trip!.cash[p.key]?.notes ?? [])
    .map((n) => ({ paymentId: p.paymentId, transactionId: n.transactionId, paid: n.suggested, cash: n.suggested })))
  let diff = lines.reduce((a, l) => a + l.paid, 0) - received
  for (const l of [...lines].reverse()) {
    const cut = Math.min(l.cash, diff)
    l.cash -= cut
    diff -= cut
  }
  return receiveDriverCash({ tripId, moneyPlaceId, lines: lines.length ? lines : [{ paymentId: 1, transactionId: 1, paid: 1, cash: 1 }] }, finance)
}

const debtOf = async (id: number) => (await db.select().from(customerDebts).where(eq(customerDebts.id, id)))[0]
const movementsOf = (receiptId: number) => db.select().from(moneyMovements)
  .where(and(eq(moneyMovements.sourceType, 'DRIVER_MONEY'), eq(moneyMovements.sourceId, receiptId)))

beforeAll(async () => {
  branchA = (await db.insert(branches).values({ code: `UA${run}`, name: `Uang A ${run}` }).returning())[0].id
  branchB = (await db.insert(branches).values({ code: `UB${run}`, name: `Uang B ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `UD${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `Fin ${run}`, roleId, branchId: branchA }).returning())[0].id
  finance = { userId, branchId: branchA, role: 'FINANCE', branchScope: 'ALL' }
  owner = { userId, branchId: branchA, role: 'OWNER', branchScope: 'ALL' }
  brankas = (await db.insert(moneyPlaces).values({ name: `Brankas ${run}`, kind: 'CASH', branchId: branchA }).returning())[0].id
  for (const [i, b] of [branchA, branchB].entries()) {
    const [sh] = await db.insert(shifts).values({
      branchId: b, openedById: userId, shiftNumber: 700 + i, assignedCashiers: [userId], openingCash: 0, status: 'CLOSED', origin: 'POS',
      closedAt: new Date(), totalClosingCashReal: 0, totalClosingCashExpected: 0,
    }).returning()
    shiftOf.set(b, sh.id)
  }
  customerId = (await db.insert(customers).values({ name: `Toko ${run}` }).returning())[0].id
  const [emp] = (await db.execute(sql`
    INSERT INTO hris.employees (code, name, joined_on) VALUES (${`UD${run}`}, ${`Driver ${run}`}, current_date) RETURNING id`)) as { id: number }[]
  employeeId = Number(emp.id)
  const [veh] = (await db.execute(sql`INSERT INTO logistics.vehicles (name, plate) VALUES (${`Truk ${run}`}, ${`B ${run}`}) RETURNING id`)) as { id: number }[]
  vehicleId = Number(veh.id)
  const rekening = (await db.insert(moneyPlaces).values({ name: `Rek ${run}`, kind: 'BANK', branchId: branchA, bankName: 'BCA', accountNumber: '123', accountHolder: 'Uji' }).returning())[0].id
  bankMethod = (await db.insert(paymentMethods).values({ name: `TF${run}`, type: 'BANK_TRANSFER' }).returning())[0].id
  await db.insert(paymentMethodMoneyPlaces).values({ paymentMethodId: bankMethod, branchId: branchA, moneyPlaceId: rekening })
})

type Nota = Awaited<ReturnType<typeof makeNota>>
const inA = (n: Nota, bill: number) => ({ ...n, branchId: branchA, bill })
const inB = (n: Nota, bill: number) => ({ ...n, branchId: branchB, bill })
const REASON = 'cek tes otomatis'
let cashMethod: number
let cashierId: number

/** Bayar satu nota di POS Kasir; jawaban dikirim ulang dengan nota yang ditampilkan, seperti layarnya. */
async function payAtPos(nota: Nota, amount: number, answer?: DriverMoneyAnswer, branchId = branchA) {
  const base = {
    customerId, amount, paymentMethodId: cashMethod, note: null, branchId, shiftId: shiftOf.get(branchId)!, userId: cashierId, transactionId: nota.trxId,
  }
  try {
    return await payCustomerDebtsAtPos(base)
  } catch (e) {
    if (!(e instanceof DriverMoneyQuestion) || !answer) throw e
    return payCustomerDebtsAtPos({ ...base, driverMoney: { answer, keys: e.hits.map((h) => h.key) } })
  }
}
const voidPayment = (id: number, nota: Nota, amount: number) => db.transaction(async (tx) => {
  // Pintu batal mana pun hanya mengisi voided_at; penutupan harus gugur tanpa langkah lain.
  await tx.update(debtPayments).set({ voidedAt: new Date(), voidedBy: userId, voidReason: 'tes' }).where(eq(debtPayments.id, id))
  const debt = await debtOf(nota.debtId)
  await tx.update(customerDebts).set({ paidAmount: debt.paidAmount - amount, remainingAmount: debt.remainingAmount + amount, status: 'UNPAID' })
    .where(eq(customerDebts.id, nota.debtId))
})
const cardOf = async (tripId: number) => (await listDriverMoney({ branchId: null })).ready.find((t) => t.tripId === tripId)
const noteOf = async (tripId: number, nota: Nota) => {
  const card = await cardOf(tripId)
  for (const p of card?.payments ?? []) {
    const note = p.notes.find((n) => n.transactionId === nota.trxId)
    if (note) return { card: card!, p, note, cash: card!.cash[p.key]?.notes.find((n) => n.transactionId === nota.trxId) }
  }
  return null
}
const keyOf = async (tripId: number, nota: Nota) => {
  const found = (await noteOf(tripId, nota))!
  return { source: found.p.source, paymentId: found.p.paymentId, transactionId: nota.trxId }
}
const decide = async (tripId: number, nota: Nota, choice: 'SAME' | 'OTHER') => {
  const found = (await noteOf(tripId, nota))!
  return decideDirectPayment({
    ...(await keyOf(tripId, nota)), choice, keys: found.note.direct!.filter((d) => d.pending).map((d) => d.key),
  }, finance)
}
const closures = async (nota: Nota) => (await db.execute(sql`
  SELECT kind, amount FROM logistics.pos_driver_money_closures WHERE transaction_id = ${nota.trxId} ORDER BY id`)) as Record<string, unknown>[]

beforeAll(async () => {
  cashMethod = (await db.select().from(paymentMethods).where(eq(paymentMethods.type, 'CASH')).limit(1))[0]?.id
    ?? (await db.insert(paymentMethods).values({ name: `Tunai ${run}`, type: 'CASH' }).returning())[0].id
  const [u] = await db.select().from(users).where(eq(users.id, userId))
  cashierId = (await db.insert(users).values({ name: `Kasir ${run}`, roleId: u.roleId, branchId: branchA }).returning())[0].id
})

describe('A. Tanya saat pelunasan', () => {
  it('nota tanpa catatan uang driver tidak ditanya; nota dengan catatan ditanya dan tidak tersimpan sebelum dijawab', async () => {
    const free = await makeNota(branchA, 50_000)
    expect((await payAtPos(free, 50_000)).settledCount).toBe(1)

    const a = await makeNota(branchA, 100_000)
    await makeTrip([inA(a, 100_000)])
    const error = await payAtPos(a, 100_000).catch((e) => e)
    expect(error).toBeInstanceOf(DriverMoneyQuestion)
    expect(error.hits).toMatchObject([{ trxNumber: a.trxNumber, open: 100_000, paying: 100_000 }])
    expect(await debtOf(a.debtId)).toMatchObject({ remainingAmount: 100_000, status: 'UNPAID' })
  })

  it('trip yang belum Selesai dan transfer juga ditanya', async () => {
    const a = await makeNota(branchA, 40_000)
    await makeTrip([inA(a, 40_000)], false)
    await expect(payAtPos(a, 40_000)).rejects.toBeInstanceOf(DriverMoneyQuestion)
    const b = await makeNota(branchA, 40_000)
    await makeTrip([inA(b, 40_000)], true, 'TRANSFER')
    await expect(payAtPos(b, 40_000)).rejects.toBeInstanceOf(DriverMoneyQuestion)
  })

  it('dari driver: catatan driver tertutup, HRIS ikut tahu, dan tidak bisa diterima lagi', async () => {
    const a = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(a, 100_000)])
    const paymentId = (await keyOf(tripId, a)).paymentId
    await payAtPos(a, 100_000, 'DRIVER')
    expect(await debtOf(a.debtId)).toMatchObject({ remainingAmount: 0, status: 'PAID' })
    expect(await cardOf(tripId)).toBeUndefined()
    expect(await closures(a)).toEqual([{ kind: 'DIRECT_DRIVER', amount: 100_000 }])
    await expect(receiveDriverCash({ tripId, moneyPlaceId: brankas, lines: [{ paymentId, transactionId: a.trxId, paid: 100_000, cash: 100_000 }] }, finance))
      .rejects.toThrow(/sudah diterima atau ditutup/)
  })

  it('dari driver sebagian: sisanya tetap menunggu dan bisa diterima; pelunasan kasir tidak bisa batal sesudahnya', async () => {
    const a = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(a, 100_000)])
    const paid = await payAtPos(a, 30_000, 'DRIVER')
    const found = (await noteOf(tripId, a))!
    expect(found.p).toMatchObject({ received: 70_000, closed: 30_000 })
    expect(found.cash).toMatchObject({ suggested: 70_000, hold: null })
    await receiveAll(tripId, brankas, 70_000)
    expect(await debtOf(a.debtId)).toMatchObject({ remainingAmount: 0, status: 'PAID' })
    expect(await db.transaction((tx) => receiptBlockingPaymentVoid(tx, paid.paymentIds[0]))).toMatch(/^UD/)
  })

  it('dari konsumen: nota ditahan sampai Finance memilih; uang lain = tetap diterima', async () => {
    const a = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(a, 60_000)])
    await payAtPos(a, 40_000, 'CUSTOMER')
    const before = (await noteOf(tripId, a))!
    expect(before.note.direct).toMatchObject([{ amount: 40_000, answer: 'CUSTOMER', pending: true }])
    expect(before.cash!.hold).toMatch(/Uang yang sama/)
    await expect(receiveAll(tripId, brankas, 60_000)).rejects.toThrow(/Uang yang sama/)
    expect(await decide(tripId, a, 'OTHER')).toMatchObject({ closed: 0 })
    await receiveAll(tripId, brankas, 60_000)
    expect(await debtOf(a.debtId)).toMatchObject({ remainingAmount: 0, status: 'PAID' })
  })

  it('cicilan dengan nominal sama: uang yang sama menutup catatan, cicilan kedua ditanya lagi hanya bila catatan masih terbuka', async () => {
    const a = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(a, 50_000)])
    await payAtPos(a, 50_000, 'CUSTOMER')
    expect(await decide(tripId, a, 'SAME')).toMatchObject({ closed: 50_000 })
    expect(await cardOf(tripId)).toBeUndefined()
    // Nominal sama, tetapi catatan driver sudah tertutup: tidak ditanya.
    expect((await payAtPos(a, 50_000)).settledCount).toBe(1)
    expect(await closures(a)).toEqual([{ kind: 'SAME', amount: 50_000 }])
  })

  it('pelunasan kasir dibatalkan → catatan driver terbuka lagi', async () => {
    const a = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(a, 100_000)])
    const paid = await payAtPos(a, 100_000, 'DRIVER')
    expect(await cardOf(tripId)).toBeUndefined()
    await voidPayment(paid.paymentIds[0], a, 100_000)
    expect((await noteOf(tripId, a))!.cash).toMatchObject({ suggested: 100_000, hold: null })
    expect(await closures(a)).toEqual([])
    expect((await listDriverMoney({ branchId: null })).marks.find((m) => m.trxNumber === a.trxNumber)).toMatchObject({ status: 'RELEASED' })
  })

  it('pilihan Finance dan jawaban kasir bisa dibatalkan beralasan, kecuali sisanya sudah diterima', async () => {
    const a = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(a, 100_000)])
    await payAtPos(a, 40_000, 'DRIVER')
    const mark = (await listDriverMoney({ branchId: null })).marks.find((m) => m.trxNumber === a.trxNumber)!
    await expect(cancelDriverMoneyMark(mark.id, '  ', finance)).rejects.toThrow(/Alasan/)
    await receiveAll(tripId, brankas, 60_000)
    await expect(cancelDriverMoneyMark(mark.id, REASON, finance)).rejects.toThrow(/sudah diterima/)

    const b = await makeNota(branchA, 80_000)
    const tripB = await makeTrip([inA(b, 80_000)])
    await payAtPos(b, 80_000, 'DRIVER')
    const markB = (await listDriverMoney({ branchId: null })).marks.find((m) => m.trxNumber === b.trxNumber)!
    await cancelDriverMoneyMark(markB.id, REASON, finance)
    // Jawabannya gugur: pembayaran itu kini menunggu pilihan Finance.
    expect((await noteOf(tripB, b))!.note.direct).toMatchObject([{ pending: true, answer: null }])
  })

  it('potongan deposit dan Isi Deposit tidak bertanya, tetapi menunggu pilihan Finance', async () => {
    const a = await makeNota(branchB, 30_000)
    const tripId = await makeTrip([inB(a, 30_000)])
    await db.transaction((tx) => topUpCustomerDepositInTx(tx, {
      customerId, branchId: branchB, amount: 30_000, paymentMethodId: bankMethod, methodType: 'BANK_TRANSFER', shiftId: null, userId,
    }))
    expect((await noteOf(tripId, a))!.note.direct).toMatchObject([{ kind: 'PAYMENT', pending: true, answer: null }])
    await decide(tripId, a, 'SAME')
    expect(await cardOf(tripId)).toBeUndefined()
  })

  it('jawaban basi ditanya ulang; kasir dan Finance bersamaan tidak menghitung uang yang sama dua kali', async () => {
    const a = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(a, 100_000)])
    const stale = await payCustomerDebtsAtPos({
      customerId, amount: 10_000, paymentMethodId: cashMethod, note: null, branchId: branchA, shiftId: shiftOf.get(branchA)!, userId, transactionId: a.trxId,
      driverMoney: { answer: 'DRIVER', keys: ['TRUCK-0-0-0'] },
    }).catch((e) => e)
    expect(stale).toBeInstanceOf(DriverMoneyQuestion)

    const results = await Promise.allSettled([payAtPos(a, 100_000, 'DRIVER'), receiveAll(tripId, brankas, 100_000)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rows = await db.select().from(debtPayments).where(eq(debtPayments.debtId, a.debtId))
    expect(rows.filter((r) => !r.voidedAt).reduce((s, r) => s + r.amount, 0)).toBe(100_000)
    expect(await debtOf(a.debtId)).toMatchObject({ remainingAmount: 0, paidAmount: 100_000 })
  })
})

describe('B. Catatan driver salah', () => {
  it('ternyata transfer: pelunasan non-tunai, catatan tunai tertutup; Batalkan membuka lagi', async () => {
    const a = await makeNota(branchA, 90_000)
    const tripId = await makeTrip([inA(a, 90_000)])
    const key = await keyOf(tripId, a)
    await expect(correctDriverNote({ ...key, kind: 'TO_TRANSFER', paymentMethodId: bankMethod, amount: 90_000, reason: 'x' }, finance)).rejects.toThrow(/Alasan/)
    await expect(correctDriverNote({ ...key, kind: 'TO_TRANSFER', paymentMethodId: bankMethod, amount: 90_001, reason: REASON }, finance)).rejects.toThrow(/melebihi/)
    await expect(correctDriverNote({ ...key, kind: 'NOT_ARRIVED', reason: REASON }, finance)).rejects.toThrow(/berubah/)
    const done = await correctDriverNote({ ...key, kind: 'TO_TRANSFER', paymentMethodId: bankMethod, amount: 90_000, reason: REASON }, finance)
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'PAID' })
    expect(await cardOf(tripId)).toBeUndefined()
    expect(await closures(a)).toEqual([{ kind: 'TO_TRANSFER', amount: 90_000 }])
    const receipt = (await listDriverMoney({ branchId: null })).received.find((r) => r.receiptNumber === done.receiptNumber)!
    expect(receipt).toMatchObject({ kind: 'TRANSFER', received: 90_000, shortfall: 0, correction: { kind: 'TO_TRANSFER', reason: REASON } })
    await cancelDriverMoneyReceipt(receipt.id, 'salah rekening', owner)
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 90_000 })
    expect((await noteOf(tripId, a))!.cash).toMatchObject({ suggested: 90_000, hold: null })
  })

  it('katanya transfer tapi uangnya tidak ada: nota kembali jadi piutang biasa dan kasir tidak ditanya lagi', async () => {
    const a = await makeNota(branchA, 70_000)
    const tripId = await makeTrip([inA(a, 70_000)], true, 'TRANSFER')
    await correctDriverNote({ ...(await keyOf(tripId, a)), kind: 'NOT_ARRIVED', reason: REASON }, finance)
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 70_000 })
    expect(await cardOf(tripId)).toBeUndefined()
    expect((await payAtPos(a, 20_000)).totalPaid).toBe(20_000)
    const mark = (await listDriverMoney({ branchId: null })).marks.find((m) => m.trxNumber === a.trxNumber)!
    expect(mark).toMatchObject({ kind: 'NOT_ARRIVED', canCancel: true })
    await cancelDriverMoneyMark(mark.id, 'uangnya ternyata masuk', finance)
    expect((await cardOf(tripId))!.transferTotal).toBe(70_000)
  })

  it('ternyata tunai: uang ke Finance, kurangnya jadi kurang serah driver', async () => {
    const a = await makeNota(branchA, 60_000)
    const tripId = await makeTrip([inA(a, 60_000)], true, 'TRANSFER')
    const key = await keyOf(tripId, a)
    const done = await correctDriverNote({ ...key, kind: 'TO_CASH', amount: 60_000, cash: 55_000, moneyPlaceId: brankas, reason: REASON }, finance)
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'PAID' })
    const receipt = (await listDriverMoney({ branchId: null })).received.find((r) => r.receiptNumber === done.receiptNumber)!
    expect(receipt).toMatchObject({ kind: 'CASH', expected: 60_000, received: 55_000, shortfall: 5_000 })
    expect((await movementsOf(receipt.id)).map((m) => m.amount)).toEqual([55_000])
    const [line] = (await db.execute(sql`
      SELECT kind, paid_amount, cash_amount, carrier_employee_id FROM logistics.pos_driver_money_lines WHERE payment_id = ${key.paymentId}`)) as Record<string, unknown>[]
    expect(line).toMatchObject({ kind: 'CASH', paid_amount: 60_000, cash_amount: 55_000, carrier_employee_id: employeeId })
  })

  it('nota satu toko lainnya tidak ikut tertutup', async () => {
    const a = await makeNota(branchA, 30_000)
    const b = await makeNota(branchA, 20_000)
    const tripId = await makeTrip([inA(a, 30_000), inA(b, 20_000)], true, 'TRANSFER')
    await correctDriverNote({ ...(await keyOf(tripId, a)), kind: 'NOT_ARRIVED', reason: REASON }, finance)
    const card = (await cardOf(tripId))!
    expect(card.payments[0]).toMatchObject({ received: 20_000, closed: 30_000 })
    await receiveDriverTransfer({ source: 'TRUCK', paymentId: card.payments[0].paymentId, paymentMethodId: bankMethod, receivedAmount: 20_000 }, finance)
    expect(await debtOf(b.debtId)).toMatchObject({ status: 'PAID' })
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'UNPAID' })
  })
})

describe('C. Uang ini untuk nota lama', () => {
  // Pelanggan tersendiri supaya daftar nota lamanya pasti.
  const withCustomer = async (fn: () => Promise<void>) => {
    const saved = customerId
    customerId = (await db.insert(customers).values({ name: `Toko Lama ${randomUUID().slice(0, 6)}` }).returning())[0].id
    try { await fn() } finally { customerId = saved }
  }

  it('uang dipecah ke nota lama dua cabang, nota baru tetap piutang; Batalkan membalik semuanya', () => withCustomer(async () => {
    const old1 = await makeNota(branchA, 50_000)
    const old2 = await makeNota(branchB, 80_000)
    const fresh = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(fresh, 100_000)])
    const options = await oldNoteOptions(fresh.trxId, finance)
    expect(options.notes.map((n) => n.debtId)).toEqual([old1.debtId, old2.debtId])
    const key = await keyOf(tripId, fresh)
    const base = { ...key, reason: REASON, amount: 100_000, cash: 100_000, moneyPlaceId: brankas }
    await expect(redirectToOldNotes({ ...base, allocations: [{ debtId: fresh.debtId, amount: 100_000 }] }, finance)).rejects.toThrow(/nota lama/)
    await expect(redirectToOldNotes({ ...base, allocations: [{ debtId: old1.debtId, amount: 60_000 }] }, finance)).rejects.toThrow(/paling banyak/)
    await expect(redirectToOldNotes({ ...base, allocations: [{ debtId: old1.debtId, amount: 50_000 }] }, finance)).rejects.toThrow(/masih piutang/)
    const done = await redirectToOldNotes({ ...base, allocations: [{ debtId: old1.debtId, amount: 50_000 }, { debtId: old2.debtId, amount: 50_000 }] }, finance)
    expect(await debtOf(old1.debtId)).toMatchObject({ status: 'PAID' })
    expect(await debtOf(old2.debtId)).toMatchObject({ remainingAmount: 30_000, status: 'PARTIAL' })
    expect(await debtOf(fresh.debtId)).toMatchObject({ remainingAmount: 100_000, status: 'UNPAID' })
    expect(await cardOf(tripId)).toBeUndefined()
    // Uangnya tetap tunai: HRIS membacanya dari penerimaan, bukan dari penutupan.
    expect(await closures(fresh)).toEqual([])
    const receipt = (await listDriverMoney({ branchId: null })).received.find((r) => r.receiptNumber === done.receiptNumber)!
    expect((await movementsOf(receipt.id)).map((m) => m.amount).sort()).toEqual([50_000, 50_000])
    // Nota baru dibayar di kasir: catatan driver sudah dipakai nota lama, jadi tidak ditanya.
    expect((await payAtPos(fresh, 10_000)).totalPaid).toBe(10_000)
    await cancelDriverMoneyReceipt(receipt.id, 'salah nota', owner)
    expect(await debtOf(old1.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 50_000 })
    expect(await debtOf(old2.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 80_000 })
    expect((await noteOf(tripId, fresh))!.p.received).toBe(100_000)
  }))

  it('nota baru sudah dibayar sendiri: sisa uang masuk deposit; batal ditolak bila deposit sudah terpakai', () => withCustomer(async () => {
    const old = await makeNota(branchA, 30_000)
    const fresh = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([inA(fresh, 100_000)])
    await payAtPos(fresh, 100_000, 'CUSTOMER')
    const input = { ...(await keyOf(tripId, fresh)), reason: REASON, amount: 100_000, cash: 100_000, moneyPlaceId: brankas, allocations: [{ debtId: old.debtId, amount: 30_000 }] }
    await expect(redirectToOldNotes(input, finance)).rejects.toThrow(/Uang yang sama/)
    await decide(tripId, fresh, 'OTHER')
    await expect(redirectToOldNotes({ ...input, cash: 90_000 }, finance)).rejects.toThrow(/deposit/)
    await expect(redirectToOldNotes({ ...input, allocations: [{ debtId: old.debtId, amount: 10_000 }] }, finance)).rejects.toThrow(/masih terbuka/)
    const done = await redirectToOldNotes(input, finance)
    expect(done.depositEntered).toBe(70_000)
    expect(await customerDepositBalance(db, customerId, branchA)).toBe(70_000)
    const receipt = (await listDriverMoney({ branchId: null })).received.find((r) => r.receiptNumber === done.receiptNumber)!
    const [entry] = await db.select().from(customerDepositEntries).where(eq(customerDepositEntries.customerId, customerId))
    await expect(db.transaction((tx) => voidCustomerDepositTopUpInTx(tx, { customerId, entryId: entry.id, reason: 'tes', userId }))).rejects.toThrow(/Uang Driver/)

    const next = await makeNota(branchA, 20_000)
    await db.transaction((tx) => applyDepositToOpenDebtsInTx(tx, { customerId, branchId: branchA, userId, note: 'tes' }))
    expect(await debtOf(next.debtId)).toMatchObject({ status: 'PAID' })
    await expect(cancelDriverMoneyReceipt(receipt.id, 'salah', owner)).rejects.toThrow(/sudah terpakai/)
    expect(await debtOf(old.debtId)).toMatchObject({ status: 'PAID' })
  }))

  it('diserahkan ke cabang: pelunasan dan deposit baru masuk laci saat kasir menekan Terima', () => withCustomer(async () => {
    const old = await makeNota(branchA, 30_000)
    const fresh = await makeNota(branchA, 50_000)
    const tripId = await makeTrip([inA(fresh, 50_000)])
    await payAtPos(fresh, 50_000, 'CUSTOMER')
    await decide(tripId, fresh, 'OTHER')
    const [drawer] = await db.select().from(moneyPlaces).where(and(eq(moneyPlaces.branchId, branchA), eq(moneyPlaces.kind, 'DRAWER')))
    const placeId = drawer?.id ?? (await db.insert(moneyPlaces).values({ name: `Laci ${run}`, kind: 'DRAWER', branchId: branchA }).returning())[0].id
    const [shift] = await db.insert(shifts).values({
      branchId: branchA, openedById: cashierId, shiftNumber: 810, assignedCashiers: [cashierId], openingCash: 0, status: 'OPEN', origin: 'POS', moneyPlaceId: placeId,
    }).returning()
    await db.insert(shiftCashierSessions).values({ shiftId: shift.id, cashierId, status: 'ACTIVE' })
    const done = await redirectToOldNotes({
      ...(await keyOf(tripId, fresh)), reason: REASON, amount: 50_000, cash: 50_000, moneyPlaceId: null, allocations: [{ debtId: old.debtId, amount: 30_000 }],
    }, finance)
    expect((await getShiftDebtCash(db, shift.id)).totalCash).toBe(0)
    const receipt = (await listDriverMoney({ branchId: null })).received.find((r) => r.receiptNumber === done.receiptNumber)!
    await acceptDriverMoneyHandover({ receiptId: receipt.id, countedAmount: 50_000 }, { userId: cashierId, branchId: branchA })
    const drawerCash = await getShiftDebtCash(db, shift.id)
    expect(drawerCash.totalCash).toBe(50_000)
    expect(drawerCash.payments.every((p) => p.receivedByName === `Kasir ${run}`)).toBe(true)
    await db.update(shifts).set({ status: 'CLOSED', closedAt: new Date() }).where(eq(shifts.id, shift.id))
  }))

  it('nota lama yang uangnya sendiri masih dibawa driver tidak bisa dipilih', () => withCustomer(async () => {
    const old = await makeNota(branchA, 30_000)
    await makeTrip([inA(old, 30_000)])
    const fresh = await makeNota(branchA, 50_000)
    await makeTrip([inA(fresh, 50_000)])
    const options = await oldNoteOptions(fresh.trxId, finance)
    expect(options.notes).toEqual([])
    expect(options.carried.map((n) => n.debtId)).toEqual([old.debtId])
  }))
})

describe('D. Titipan toko untuk nota lama', () => {
  const withCustomer = async (fn: () => Promise<void>) => {
    const saved = customerId
    customerId = (await db.insert(customers).values({ name: `Toko Titip ${randomUUID().slice(0, 6)}` }).returning())[0].id
    try { await fn() } finally { customerId = saved }
  }
  /** Trip yang mengantar nota baru (tempo) cabang A dan B, dengan titipan tunai dari tokonya. */
  async function makeDeposit(amount: number, done = true) {
    const tripId = await makeTrip([], done)
    const [visit] = (await db.execute(sql`SELECT id FROM logistics.trip_visits WHERE trip_id = ${tripId}`)) as { id: number }[]
    for (const branchId of [branchA, branchB]) {
      const [note] = (await db.execute(sql`
        INSERT INTO logistics.delivery_notes (kind, doc_id, number, origin_branch_id, customer_id, status)
        VALUES ('SALE', ${900_000_000 + Math.floor(Math.random() * 9e7)}, ${`SJ${randomUUID().slice(0, 8)}`}, ${branchId}, ${customerId}, 'DELIVERED') RETURNING id`)) as { id: number }[]
      await db.execute(sql`INSERT INTO logistics.trip_visit_notes (visit_id, note_id, added_by_account_id) VALUES (${visit.id}, ${note.id}, 1)`)
    }
    const [row] = (await db.execute(sql`
      INSERT INTO logistics.store_deposits (customer_id, kind, amount, visit_id, trip_id, created_by_employee_id, created_by_account_id)
      VALUES (${customerId}, 'IN', ${amount}, ${visit.id}, ${tripId}, ${employeeId}, 1) RETURNING id`)) as { id: number }[]
    return Number(row.id)
  }
  const inList = async (id: number) => (await listDriverMoney({ branchId: null })).deposits.find((d) => d.id === id)
  const receiptOf = async (number: string) => (await listDriverMoney({ branchId: null })).received.find((r) => r.receiptNumber === number)!

  it('membayar nota lama dua cabang; tidak bisa diterima dua kali; Batalkan membuka lagi', () => withCustomer(async () => {
    const old1 = await makeNota(branchA, 50_000)
    const old2 = await makeNota(branchB, 80_000)
    const depositId = await makeDeposit(100_000)
    expect(await inList(depositId)).toMatchObject({ amount: 100_000, tripDone: true })
    expect(await customerStoreDeposits(customerId)).toMatchObject([{ id: depositId, amount: 100_000 }])
    expect((await storeDepositOptions(depositId, finance)).notes.map((n) => n.debtId)).toEqual([old1.debtId, old2.debtId])
    const input = {
      depositId, amount: 100_000, cash: 100_000, moneyPlaceId: brankas, depositBranchId: null,
      allocations: [{ debtId: old1.debtId, amount: 50_000 }, { debtId: old2.debtId, amount: 50_000 }],
    }
    const results = await Promise.allSettled([receiveStoreDeposit(input, finance), receiveStoreDeposit(input, finance)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const done = (results.find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<{ receiptNumber: string }>).value
    expect(await debtOf(old1.debtId)).toMatchObject({ status: 'PAID' })
    expect(await debtOf(old2.debtId)).toMatchObject({ remainingAmount: 30_000, status: 'PARTIAL' })
    expect(await inList(depositId)).toBeUndefined()
    expect(await customerStoreDeposits(customerId)).toEqual([])
    const receipt = await receiptOf(done.receiptNumber)
    expect((await movementsOf(receipt.id)).map((m) => m.amount).sort()).toEqual([50_000, 50_000])
    await cancelDriverMoneyReceipt(receipt.id, 'salah nota', owner)
    expect(await debtOf(old1.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 50_000 })
    expect(await debtOf(old2.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 80_000 })
    expect(await inList(depositId)).toMatchObject({ amount: 100_000 })
  }))

  it('sisa masuk deposit hanya bila nota cabang itu habis; kurangnya jadi kurang serah driver', () => withCustomer(async () => {
    const old = await makeNota(branchA, 30_000)
    const depositId = await makeDeposit(100_000)
    const base = { depositId, amount: 100_000, cash: 95_000, moneyPlaceId: brankas, depositBranchId: branchA, allocations: [{ debtId: old.debtId, amount: 30_000 }] }
    await expect(receiveStoreDeposit({ ...base, depositBranchId: null }, finance)).rejects.toThrow(/Pilih cabang/)
    await expect(receiveStoreDeposit({ ...base, allocations: [{ debtId: old.debtId, amount: 10_000 }] }, finance)).rejects.toThrow(/masih terbuka/)
    await expect(receiveStoreDeposit({ ...base, allocations: [{ debtId: old.debtId, amount: 40_000 }] }, finance)).rejects.toThrow(/paling banyak/)
    const done = await receiveStoreDeposit(base, finance)
    expect(done).toMatchObject({ depositEntered: 70_000, shortfall: 5_000 })
    expect(await debtOf(old.debtId)).toMatchObject({ status: 'PAID' })
    expect(await customerDepositBalance(db, customerId, branchA)).toBe(70_000)
    const receipt = await receiptOf(done.receiptNumber)
    expect((await movementsOf(receipt.id)).reduce((a, m) => a + m.amount, 0)).toBe(95_000)
    const [short] = (await db.execute(sql`SELECT sum(expected_amount - received_amount)::int AS short FROM logistics.pos_store_deposit_receipts WHERE deposit_id = ${depositId}`)) as { short: number }[]
    expect(short.short).toBe(5_000)
  }))

  it('angka beda dengan catatan driver wajib beralasan; trip belum Selesai terkunci', () => withCustomer(async () => {
    const old = await makeNota(branchA, 80_000)
    const depositId = await makeDeposit(50_000)
    const input = { depositId, amount: 80_000, cash: 80_000, moneyPlaceId: brankas, depositBranchId: null, allocations: [{ debtId: old.debtId, amount: 80_000 }] }
    await expect(receiveStoreDeposit(input, finance)).rejects.toThrow(/alasan wajib/)
    expect((await receiveStoreDeposit({ ...input, reason: REASON }, finance)).shortfall).toBe(0)
    await db.execute(sql`UPDATE logistics.trips SET status = 'DONE', finished_at = now() WHERE vehicle_id = ${vehicleId} AND status = 'RUNNING'`)
    const running = await makeDeposit(20_000, false)
    expect(await inList(running)).toMatchObject({ tripDone: false })
    await expect(closeWrongStoreDeposit(running, REASON, finance)).rejects.toThrow(/belum Selesai/)
  }))

  it('salah catat: tertutup dan terbaca HRIS; dibatalkan = terbuka lagi', () => withCustomer(async () => {
    const depositId = await makeDeposit(25_000)
    await expect(closeWrongStoreDeposit(depositId, 'x', finance)).rejects.toThrow(/Alasan/)
    await closeWrongStoreDeposit(depositId, REASON, finance)
    expect(await inList(depositId)).toBeUndefined()
    expect(await db.execute(sql`SELECT amount FROM logistics.pos_driver_money_closures WHERE source = 'DEPOSIT' AND payment_id = ${depositId}`)).toMatchObject([{ amount: 25_000 }])
    const mark = (await listDriverMoney({ branchId: null })).marks.find((m) => m.kind === 'DEPOSIT_WRONG' && m.amount === 25_000 && m.store === `Toko ${run}`)!
    await cancelDriverMoneyMark(mark.id, REASON, finance)
    expect(await inList(depositId)).toMatchObject({ amount: 25_000 })
  }))

  it('nota yang uangnya sendiri masih dibawa driver tidak bisa dipilih dan menahan sisa ke deposit', () => withCustomer(async () => {
    const carried = await makeNota(branchA, 40_000)
    await makeTrip([inA(carried, 40_000)])
    const depositId = await makeDeposit(60_000)
    const options = await storeDepositOptions(depositId, finance)
    expect([options.notes, options.carried.map((n) => n.debtId)]).toEqual([[], [carried.debtId]])
    const base = { depositId, amount: 60_000, cash: 60_000, moneyPlaceId: brankas, depositBranchId: branchA }
    await expect(receiveStoreDeposit({ ...base, allocations: [{ debtId: carried.debtId, amount: 40_000 }] }, finance)).rejects.toThrow(/masih dibawa driver/)
    await expect(receiveStoreDeposit({ ...base, allocations: [] }, finance)).rejects.toThrow(/Terima nota itu dulu/)
  }))
})
