import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, roles, users, customers, shifts, transactions, customerDebts, debtPayments, moneyPlaces, moneyMovements,
  shiftCashierSessions, depositSettlements, driverMoneyReceipts, driverMoneyReceiptLines, paymentMethods, paymentMethodMoneyPlaces, eq, and, sql,
} from '../db'
import {
  cancelDriverMoneyReceipt, listDriverMoney, receiveDriverCash, receiveDriverTransfer, setDriverMoneyStartDate, type DriverMoneyActor,
} from './driver-money'
import { DRIVER_MONEY_SETTINGS_KEY } from './driver-money-rules'
import { listNoncashRows } from './deposit-queries'
import { acceptDriverMoneyHandover, listPendingHandovers, reportDriverMoneyHandover } from './driver-money-handover'
import { getShiftDebtCash } from './shift-debt-cash'
import { todayWibDate } from '../payment-date'

// Uang Driver tahap 2 (spec 2026-12-11-uang-driver-setoran §Tahap 2): Terima tunai trip truk → piutang lunas per nota,
// uang ke Tempat Uang Finance per cabang nota + pelunasan otomatis, kurang serah, tahan bila nota sudah dilunasi di kasir,
// Batalkan membalik semuanya. Tahap 3: Terima transfer per toko → pelunasan non-tunai tanpa shift di antrean Non-tunai.
const run = randomUUID().slice(0, 8)
let finance: DriverMoneyActor
let owner: DriverMoneyActor
let branchA: number
let branchB: number
let brankas: number
let storeHeld: number
let customerId: number
let userId: number
let employeeId: number
let vehicleId: number
let tripSeq = 0
let bankMethod: number
let unlinkedMethod: number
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
const settlementsOf = (receiptId: number) => db.select().from(depositSettlements)
  .where(and(eq(depositSettlements.sourceType, 'DRIVER_MONEY'), eq(depositSettlements.sourceId, receiptId)))

beforeAll(async () => {
  branchA = (await db.insert(branches).values({ code: `UA${run}`, name: `Uang A ${run}` }).returning())[0].id
  branchB = (await db.insert(branches).values({ code: `UB${run}`, name: `Uang B ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `UD${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `Fin ${run}`, roleId, branchId: branchA }).returning())[0].id
  finance = { userId, branchId: branchA, role: 'FINANCE', branchScope: 'ALL' }
  owner = { userId, branchId: branchA, role: 'OWNER', branchScope: 'ALL' }
  brankas = (await db.insert(moneyPlaces).values({ name: `Brankas ${run}`, kind: 'CASH', branchId: branchA }).returning())[0].id
  storeHeld = (await db.insert(moneyPlaces).values({ name: `Kas Toko ${run}`, kind: 'CASH', branchId: branchA, heldBy: 'STORE' }).returning())[0].id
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
  unlinkedMethod = (await db.insert(paymentMethods).values({ name: `TX${run}`, type: 'BANK_TRANSFER' }).returning())[0].id
  await db.insert(paymentMethodMoneyPlaces).values({ paymentMethodId: bankMethod, branchId: branchA, moneyPlaceId: rekening })
})

describe('Uang Driver — Terima tunai', () => {
  it('melunasi piutang per nota, uang per cabang ke Tempat Uang Finance, kurang serah atas nama driver, lalu Batalkan membalik', async () => {
    const a = await makeNota(branchA, 300_000)
    const b = await makeNota(branchB, 200_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 300_000 }, { ...b, branchId: branchB, bill: 200_000 }])

    const list = await listDriverMoney({ branchId: null })
    const card = list.ready.find((t) => t.tripId === tripId)
    expect(card?.cashTotal).toBe(500_000)

    await expect(receiveAll(tripId, storeHeld, 500_000)).rejects.toThrow(/dipegang Finance/)
    await expect(receiveAll(tripId, brankas, 500_001)).rejects.toThrow(/melebihi/)

    const receipt = await receiveAll(tripId, brankas, 450_000)
    expect(receipt.shortfallAmount).toBe(50_000)
    expect(receipt.carrierName).toBe(`Driver ${run}`)
    expect((await debtOf(a.debtId)).status).toBe('PAID')
    expect((await debtOf(b.debtId))).toMatchObject({ status: 'PAID', remainingAmount: 0, paidAmount: 200_000 })
    const pays = await db.select().from(debtPayments).where(eq(debtPayments.debtId, b.debtId))
    expect(pays).toHaveLength(1)
    expect(pays[0].shiftId).toBeNull()

    // Kurang serah dari nota terakhir (cabang B): A 300rb, B 150rb.
    const mm = await movementsOf(receipt.id)
    expect(mm.map((m) => m.amount).sort((x, y) => x - y)).toEqual([150_000, 300_000])
    expect(mm.every((m) => m.toMoneyPlaceId === brankas && m.fromMoneyPlaceId === null)).toBe(true)
    const st = await settlementsOf(receipt.id)
    const byPayer = new Map<number, number>()
    for (const s of st.filter((x) => x.level === 1)) byPayer.set(s.payerBranchId, (byPayer.get(s.payerBranchId) ?? 0) + s.amount)
    expect(byPayer.get(branchA)).toBe(300_000)
    expect(byPayer.get(branchB)).toBe(150_000)

    // Sekali saja per trip.
    await expect(receiveAll(tripId, brankas, 500_000)).rejects.toThrow()
    const after = await listDriverMoney({ branchId: null })
    expect(after.ready.find((t) => t.tripId === tripId)).toBeUndefined()
    expect(after.received.find((r) => r.id === receipt.id)?.status).toBe('ACTIVE')

    await expect(cancelDriverMoneyReceipt(receipt.id, 'salah hitung', finance)).rejects.toThrow(/Owner\/GM/)
    await cancelDriverMoneyReceipt(receipt.id, 'salah hitung', owner)
    expect((await debtOf(a.debtId))).toMatchObject({ status: 'UNPAID', remainingAmount: 300_000, paidAmount: 0 })
    expect((await debtOf(b.debtId))).toMatchObject({ status: 'UNPAID', remainingAmount: 200_000 })
    expect((await movementsOf(receipt.id)).reduce((s, m) => s + m.amount, 0)).toBe(0)
    expect((await settlementsOf(receipt.id)).reduce((s, x) => s + x.amount, 0)).toBe(0)
    const lines = await db.select().from(driverMoneyReceiptLines).where(eq(driverMoneyReceiptLines.receiptId, receipt.id))
    expect(lines.every((l) => l.releasedAt != null)).toBe(true)
    const [r] = await db.select().from(driverMoneyReceipts).where(eq(driverMoneyReceipts.id, receipt.id))
    expect(r.status).toBe('CANCELLED')

    // Sesudah batal, trip bisa diterima lagi dengan angka benar.
    const again = await receiveAll(tripId, brankas, 500_000)
    expect(again.shortfallAmount).toBe(0)
  })

  it('tahap 4: Batalkan ditolak selama kurang serahnya sudah ditindaklanjuti di HRIS', async () => {
    const a = await makeNota(branchA, 120_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 120_000 }])
    const receipt = await receiveAll(tripId, brankas, 100_000)
    const [line] = await db.select().from(driverMoneyReceiptLines).where(eq(driverMoneyReceiptLines.receiptId, receipt.id))
    const [note] = (await db.execute(sql`
      INSERT INTO hris.short_handover_settlements (source, payment_id, kind, amount, note, recorded_by_account_id)
      VALUES (${line.source}, ${line.paymentId}, 'CASH_REPLACED', 20000, 'uji tahap 4', 1) RETURNING id`)) as { id: number }[]
    await expect(cancelDriverMoneyReceipt(receipt.id, 'salah hitung', owner)).rejects.toThrow(/diganti tunai/)
    await db.execute(sql`UPDATE hris.short_handover_settlements SET voided_at = now(), voided_by_account_id = 1, void_reason = 'uji'
      WHERE id = ${note.id}`)
    await cancelDriverMoneyReceipt(receipt.id, 'salah hitung', owner)
    const [r] = await db.select().from(driverMoneyReceipts).where(eq(driverMoneyReceipts.id, receipt.id))
    expect(r.status).toBe('CANCELLED')
  })

  it('batal satu toko: nota toko lain tetap lunas di penerimaan pengganti, toko itu bisa diterima lagi sendiri', async () => {
    const a = await makeNota(branchA, 300_000)
    const b = await makeNota(branchB, 200_000)
    const c = await makeNota(branchA, 100_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 300_000 }])
    const payB = await addStore(tripId, [{ ...b, branchId: branchB, bill: 200_000 }, { ...c, branchId: branchA, bill: 100_000 }])
    // Kurang serah 50rb jatuh di baris terakhir (nota c).
    const old = await receiveAll(tripId, brankas, 550_000)
    const paymentBefore = await db.select().from(debtPayments).where(eq(debtPayments.debtId, a.debtId))

    await expect(cancelDriverMoneyReceipt(old.id, 'salah nota', finance, payB)).rejects.toThrow(/Owner\/GM/)
    await expect(cancelDriverMoneyReceipt(old.id, 'salah nota', owner, 999_999_999)).rejects.toThrow(/tidak ada di penerimaan/)
    const result = await cancelDriverMoneyReceipt(old.id, 'salah nota', owner, payB)
    expect(result).toMatchObject({ status: 'CANCELLED', cancelledCash: 250_000 })
    expect(result.cancelReason).toContain(b.trxNumber)

    // Nota toko lain: pelunasan yang sama, tidak dibatalkan-dan-dibuat ulang.
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'PAID', remainingAmount: 0 })
    expect(await db.select().from(debtPayments).where(eq(debtPayments.debtId, a.debtId))).toEqual(paymentBefore)
    expect(await debtOf(b.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 200_000 })
    expect(await debtOf(c.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 100_000 })

    const [next] = await db.select().from(driverMoneyReceipts).where(eq(driverMoneyReceipts.replacesReceiptId, old.id))
    expect(next).toMatchObject({
      receiptNumber: result.replacementNumber, status: 'ACTIVE', expectedAmount: 300_000, receivedAmount: 300_000, shortfallAmount: 0,
      moneyPlaceId: brankas, receivedOn: old.receivedOn, createdAt: old.createdAt, createdBy: old.createdBy,
    })
    const total = async (id: number) => (await movementsOf(id)).reduce((s, m) => s + m.amount, 0)
    expect(await total(old.id)).toBe(0)
    expect(await total(next.id)).toBe(300_000)
    expect((await settlementsOf(old.id)).reduce((s, x) => s + x.amount, 0)).toBe(0)
    expect((await settlementsOf(next.id)).filter((x) => x.level === 1).reduce((s, x) => s + x.amount, 0)).toBe(300_000)

    const list = await listDriverMoney({ branchId: null })
    const card = list.ready.find((t) => t.tripId === tripId)
    expect(card?.payments.map((p) => p.paymentId)).toEqual([payB])
    expect(card?.cashTotal).toBe(300_000)
    expect(card?.cash[`TRUCK-${payB}`]).toMatchObject({ left: 300_000, hold: null, received: [] })
    expect(list.received.find((r) => r.id === old.id)?.replacedBy).toBe(next.receiptNumber)
    expect(list.received.find((r) => r.id === next.id)?.replaces).toBe(old.receiptNumber)

    await expect(receiveAll(tripId, brankas, 300_001)).rejects.toThrow(/melebihi/)
    const again = await receiveAll(tripId, brankas, 300_000)
    expect(again.expectedAmount).toBe(300_000)
    await expect(receiveAll(tripId, brankas, 300_000)).rejects.toThrow(/sudah diterima/)
    expect((await listDriverMoney({ branchId: null })).ready.some((t) => t.tripId === tripId)).toBe(false)

    // Penerimaan pengganti bisa dibatalkan seperti biasa; satu toko terakhir = batal seluruhnya tanpa pengganti.
    const [lineA] = await db.select().from(driverMoneyReceiptLines).where(eq(driverMoneyReceiptLines.receiptId, next.id))
    const last = await cancelDriverMoneyReceipt(next.id, 'salah tempat uang', owner, lineA.paymentId)
    expect(last.replacementNumber).toBeNull()
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 300_000, paidAmount: 0 })
    expect(await total(next.id)).toBe(0)
  })

  it('batal satu toko: kurang serah toko lain yang sudah ditindaklanjuti HRIS tidak menghalangi dan tetap tercatat', async () => {
    const a = await makeNota(branchA, 100_000)
    const b = await makeNota(branchA, 80_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 100_000 }])
    const payB = await addStore(tripId, [{ ...b, branchId: branchA, bill: 80_000 }])
    const old = await receiveAll(tripId, brankas, 170_000)
    const lines = await db.select().from(driverMoneyReceiptLines).where(eq(driverMoneyReceiptLines.receiptId, old.id))
    const payA = lines.find((l) => l.trxNumber === a.trxNumber)!.paymentId
    await db.execute(sql`
      INSERT INTO hris.short_handover_settlements (source, payment_id, kind, amount, note, recorded_by_account_id)
      VALUES ('TRUCK', ${payB}, 'CASH_REPLACED', 10000, 'uji batal satu toko', 1)`)
    await expect(cancelDriverMoneyReceipt(old.id, 'salah nota', owner, payB)).rejects.toThrow(/diganti tunai/)
    await cancelDriverMoneyReceipt(old.id, 'salah nota', owner, payA)
    const [next] = await db.select().from(driverMoneyReceipts).where(eq(driverMoneyReceipts.replacesReceiptId, old.id))
    expect(next).toMatchObject({ expectedAmount: 80_000, receivedAmount: 70_000, shortfallAmount: 10_000 })
  })

  it('menahan trip bila nota sudah dilunasi di kasir (tidak dobel)', async () => {
    const a = await makeNota(branchA, 100_000)
    await db.update(customerDebts).set({ paidAmount: 100_000, remainingAmount: 0, status: 'PAID' }).where(eq(customerDebts.id, a.debtId))
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 100_000 }])
    const list = await listDriverMoney({ branchId: null })
    const cash = Object.values(list.ready.find((t) => t.tripId === tripId)!.cash)
    expect(cash[0].notes[0].hold).toMatch(/sudah dilunasi di kasir/)
    await expect(receiveAll(tripId, brankas, 100_000)).rejects.toThrow(/sudah dilunasi di kasir/)
  })

  it('menolak trip yang belum Selesai', async () => {
    const a = await makeNota(branchA, 50_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 50_000 }], false)
    await expect(receiveAll(tripId, brankas, 50_000)).rejects.toThrow(/belum Selesai/)
  })
})

describe('Uang Driver — Terima transfer', () => {
  it('melunasi sebesar yang masuk, sisa tetap piutang toko, masuk antrean Non-tunai, Batalkan membalik', async () => {
    const a = await makeNota(branchA, 300_000)
    const b = await makeNota(branchA, 200_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 300_000 }, { ...b, branchId: branchA, bill: 200_000 }], true, 'TRANSFER')

    const list = await listDriverMoney({ branchId: null })
    const card = list.ready.find((t) => t.tripId === tripId)!
    expect(card.cash).toEqual({})
    const pay = card.payments[0]
    expect(card.transfers[pay.key]).toEqual({ state: 'READY', expected: 500_000, branchIds: [branchA] })
    expect(list.transferMethods.find((m) => m.id === bankMethod)?.branchIds).toEqual([branchA])

    const input = { source: 'TRUCK' as const, paymentId: pay.paymentId, paymentMethodId: bankMethod }
    await expect(receiveDriverTransfer({ ...input, paymentMethodId: unlinkedMethod, receivedAmount: 400_000 }, finance)).rejects.toThrow(/belum ditautkan/)
    await expect(receiveDriverTransfer({ ...input, receivedAmount: 500_001 }, finance)).rejects.toThrow(/melebihi/)

    const receipt = await receiveDriverTransfer({ ...input, receivedAmount: 400_000 }, finance)
    expect(receipt).toMatchObject({ kind: 'TRANSFER', shortfallAmount: 0, expectedAmount: 500_000, receivedAmount: 400_000, moneyPlaceId: null })
    expect((await debtOf(a.debtId))).toMatchObject({ status: 'PAID', remainingAmount: 0 })
    // Sisa 100rb tetap piutang toko, bukan kurang serah driver.
    expect((await debtOf(b.debtId))).toMatchObject({ status: 'PARTIAL', remainingAmount: 100_000, paidAmount: 100_000 })
    const pays = await db.select().from(debtPayments).where(eq(debtPayments.debtId, b.debtId))
    expect(pays[0]).toMatchObject({ shiftId: null, paymentMethodId: bankMethod, branchId: branchA })
    expect(await movementsOf(receipt.id)).toHaveLength(0)
    expect(await settlementsOf(receipt.id)).toHaveLength(0)

    const today = todayWibDate()
    const row = (await listNoncashRows({ branchId: branchA, from: today, to: today }))
      .find((r) => r.key === `B${branchA}:${today}:${bankMethod}`)
    expect(row?.expected).toBe(400_000)
    expect(row?.status).toBe('PENDING')

    await expect(receiveDriverTransfer({ ...input, receivedAmount: 100_000 }, finance)).rejects.toThrow(/sudah diterima/)
    const after = await listDriverMoney({ branchId: null })
    expect(after.ready.find((t) => t.tripId === tripId)).toBeUndefined()

    await cancelDriverMoneyReceipt(receipt.id, 'salah rekening', owner)
    expect((await debtOf(b.debtId))).toMatchObject({ status: 'UNPAID', remainingAmount: 200_000 })
    const rowAfter = (await listNoncashRows({ branchId: branchA, from: today, to: today }))
      .find((r) => r.key === `B${branchA}:${today}:${bankMethod}`)
    expect(rowAfter?.expected ?? 0).toBe(0)
    const again = await receiveDriverTransfer({ ...input, receivedAmount: 500_000 }, finance)
    expect(again.receivedAmount).toBe(500_000)
  })

  it('menahan transfer bila nota sudah dilunasi di kasir', async () => {
    const a = await makeNota(branchA, 80_000)
    await db.update(customerDebts).set({ paidAmount: 80_000, remainingAmount: 0, status: 'PAID' }).where(eq(customerDebts.id, a.debtId))
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 80_000 }], true, 'TRANSFER')
    const card = (await listDriverMoney({ branchId: null })).ready.find((t) => t.tripId === tripId)!
    const pay = card.payments[0]
    expect(card.transfers[pay.key].state).toBe('HOLD')
    await expect(receiveDriverTransfer({ source: 'TRUCK', paymentId: pay.paymentId, paymentMethodId: bankMethod, receivedAmount: 80_000 }, finance))
      .rejects.toThrow(/sudah dilunasi di kasir/)
  })
})

describe('Uang Driver — tanggal mulai (tahap 5)', () => {
  it('uang yang dicatat sebelum tanggal mulai tidak tampil dan tidak bisa diterima; hanya Owner/GM yang mengisi', async () => {
    const a = await makeNota(branchA, 80_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 80_000 }])
    await db.execute(sql`UPDATE logistics.visit_payments SET recorded_at = now() - interval '3 days' WHERE trip_id = ${tripId}`)
    const today = todayWibDate()
    try {
      expect((await listDriverMoney({ branchId: null })).ready.some((t) => t.tripId === tripId)).toBe(true)
      await expect(setDriverMoneyStartDate({ startDate: today, reason: 'mulai pakai' }, finance)).rejects.toThrow(/Owner\/GM/)
      await expect(setDriverMoneyStartDate({ startDate: '2099-01-01', reason: 'salah ketik' }, owner)).rejects.toThrow(/paling jauh/)
      await expect(setDriverMoneyStartDate({ startDate: today, reason: '  ' }, owner)).rejects.toThrow(/Alasan/)
      expect(await setDriverMoneyStartDate({ startDate: today, reason: 'mulai pakai' }, owner)).toEqual({ startDate: today })
      const list = await listDriverMoney({ branchId: null })
      expect(list.settings).toEqual({ startDate: today })
      expect(list.ready.some((t) => t.tripId === tripId)).toBe(false)
      await expect(receiveAll(tripId, brankas, 80_000)).rejects.toThrow(/tanggal mulai Uang Driver/)
      const [log] = (await db.execute(sql`
        SELECT old_data, new_data FROM petshop.audit_logs WHERE action = 'DRIVER_MONEY_START_DATE' ORDER BY id DESC LIMIT 1`)) as Record<string, string>[]
      expect(JSON.parse(log.new_data)).toEqual({ startDate: today, reason: 'mulai pakai' })
      // Tanggal dimundurkan → trip itu tampil lagi.
      const earlier = todayWibDate(new Date(Date.now() - 5 * 86_400_000))
      await setDriverMoneyStartDate({ startDate: earlier, reason: 'mundur' }, owner)
      expect((await listDriverMoney({ branchId: null })).ready.some((t) => t.tripId === tripId)).toBe(true)
    } finally {
      await db.execute(sql`DELETE FROM petshop.app_settings WHERE key = ${DRIVER_MONEY_SETTINGS_KEY}`)
    }
  })
})

describe('Uang Driver — per nota dan serah ke cabang', () => {
  const openShift = async (branchId: number, status: 'OPEN' | 'CLOSED' = 'OPEN') => {
    const [drawer] = await db.select().from(moneyPlaces).where(and(eq(moneyPlaces.branchId, branchId), eq(moneyPlaces.kind, 'DRAWER')))
    const place = drawer ?? (await db.insert(moneyPlaces).values({ name: `Laci ${branchId}-${run}`, kind: 'DRAWER', branchId }).returning())[0]
    const [shift] = await db.insert(shifts).values({
      branchId, openedById: cashierId, shiftNumber: 800, assignedCashiers: [cashierId], openingCash: 0, status, origin: 'POS', moneyPlaceId: place.id,
    }).returning()
    await db.insert(shiftCashierSessions).values({ shiftId: shift.id, cashierId, status: 'ACTIVE' })
    return shift.id
  }
  const closeShift = (id: number) => db.update(shifts).set({ status: 'CLOSED', closedAt: new Date() }).where(eq(shifts.id, id))
  let cashierId: number
  beforeAll(async () => {
    const [u] = await db.select().from(users).where(eq(users.id, userId))
    cashierId = (await db.insert(users).values({ name: `Kasir ${run}`, roleId: u.roleId, branchId: branchA }).returning())[0].id
  })
  const drawerCash = async (shiftId: number) => (await getShiftDebtCash(db, shiftId)).totalCash

  it('dua nota satu toko ke dua tujuan: Finance langsung, cabang baru masuk laci saat kasir menerima', async () => {
    const a = await makeNota(branchA, 300_000)
    const b = await makeNota(branchB, 200_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 300_000 }, { ...b, branchId: branchB, bill: 200_000 }])
    const paymentId = (await listDriverMoney({ branchId: null })).ready.find((t) => t.tripId === tripId)!.payments[0].paymentId
    const lineB = { paymentId, transactionId: b.trxId, paid: 200_000, cash: 200_000 }
    const lineA = { paymentId, transactionId: a.trxId, paid: 300_000, cash: 290_000 }

    await receiveDriverCash({ tripId, moneyPlaceId: brankas, lines: [lineB] }, finance)
    expect(await debtOf(b.debtId)).toMatchObject({ status: 'PAID' })
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 300_000 })
    await expect(receiveDriverCash({ tripId, moneyPlaceId: brankas, lines: [lineB] }, finance)).rejects.toThrow(/sudah diterima/)
    expect((await listDriverMoney({ branchId: null })).ready.find((t) => t.tripId === tripId)?.cashTotal).toBe(300_000)

    const shiftId = await openShift(branchA)
    const receipt = await receiveDriverCash({ tripId, moneyPlaceId: null, lines: [lineA] }, finance)
    expect(receipt).toMatchObject({ handoverBranchId: branchA, moneyPlaceId: null, shortfallAmount: 10_000 })
    // Piutang langsung lunas, tetapi belum ada uang di laci, Tempat Uang, maupun pelunasan utang antar cabang.
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'PAID', remainingAmount: 0, paidAmount: 300_000 })
    expect(await drawerCash(shiftId)).toBe(0)
    expect(await movementsOf(receipt.id)).toHaveLength(0)
    expect(await settlementsOf(receipt.id)).toHaveLength(0)

    const kasir = { userId: cashierId, branchId: branchA }
    expect((await listPendingHandovers(db, branchA, shiftId)).map((h) => [h.id, h.amount, h.report])).toEqual([[receipt.id, 290_000, null]])
    await expect(acceptDriverMoneyHandover({ receiptId: receipt.id, countedAmount: 290_000 }, { userId: cashierId, branchId: branchB })).rejects.toThrow()
    await expect(acceptDriverMoneyHandover({ receiptId: receipt.id, countedAmount: 280_000 }, kasir)).rejects.toThrow(/tidak sama/)

    await reportDriverMoneyHandover({ receiptId: receipt.id, kind: 'NOT_RECEIVED', note: 'masih dibawa driver' }, kasir)
    expect((await listPendingHandovers(db, branchA, shiftId))[0].report?.note).toBe('masih dibawa driver')
    expect((await listDriverMoney({ branchId: null })).received.find((r) => r.id === receipt.id)?.handover?.report?.kind).toBe('NOT_RECEIVED')
    expect(await drawerCash(shiftId)).toBe(0)

    // Shift berikutnya harus menjawab lagi, lalu menerima: hanya uang yang sampai (tanpa kurang serah) masuk laci.
    await closeShift(shiftId)
    const nextShift = await openShift(branchA)
    expect((await listPendingHandovers(db, branchA, nextShift))[0].report).toBeNull()
    await acceptDriverMoneyHandover({ receiptId: receipt.id, countedAmount: 290_000 }, kasir)
    expect(await drawerCash(nextShift)).toBe(290_000)
    expect(await drawerCash(shiftId)).toBe(0)
    expect((await getShiftDebtCash(db, nextShift)).payments[0].receivedByName).toBe(`Kasir ${run}`)
    expect(await listPendingHandovers(db, branchA, nextShift)).toHaveLength(0)
    await expect(acceptDriverMoneyHandover({ receiptId: receipt.id, countedAmount: 290_000 }, kasir)).rejects.toThrow(/sudah diterima/)

    // Sesudah shift ditutup tidak bisa dibatalkan; selama masih buka, kas yang harus ada ikut turun.
    await closeShift(nextShift)
    await expect(cancelDriverMoneyReceipt(receipt.id, 'salah', owner)).rejects.toThrow(/sudah ditutup/)
    await db.update(shifts).set({ status: 'OPEN' }).where(eq(shifts.id, nextShift))
    await cancelDriverMoneyReceipt(receipt.id, 'salah', owner)
    expect(await drawerCash(nextShift)).toBe(0)
    expect(await debtOf(a.debtId)).toMatchObject({ status: 'UNPAID', remainingAmount: 300_000, paidAmount: 0 })
    await closeShift(nextShift)
  })

  it('menolak serahan lintas cabang dan cabang tanpa laci', async () => {
    const a = await makeNota(branchA, 50_000)
    const b = await makeNota(branchB, 60_000)
    const tripId = await makeTrip([{ ...a, branchId: branchA, bill: 50_000 }, { ...b, branchId: branchB, bill: 60_000 }])
    await expect(receiveAll(tripId, null, 110_000)).rejects.toThrow(/satu cabang/)
    const paymentId = (await listDriverMoney({ branchId: null })).ready.find((t) => t.tripId === tripId)!.payments[0].paymentId
    // Laci dibuat otomatis untuk tiap cabang; cabang yang lacinya dinonaktifkan tidak bisa menerima serahan.
    await db.update(moneyPlaces).set({ isActive: false }).where(and(eq(moneyPlaces.branchId, branchB), eq(moneyPlaces.kind, 'DRAWER')))
    await expect(receiveDriverCash({ tripId, moneyPlaceId: null, lines: [{ paymentId, transactionId: b.trxId, paid: 60_000, cash: 60_000 }] }, finance))
      .rejects.toThrow(/tidak punya laci/)
    expect(await debtOf(b.debtId)).toMatchObject({ status: 'UNPAID' })
  })
})
