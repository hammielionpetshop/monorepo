import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  db, branches, roles, users, moneyPlaces, shifts, shiftCashierBreakdown, moneyMovements, appSettings, eq, and,
} from '../db'
import { getDrawerId, saveBranchDrawerSettings } from './branch-drawer-service'
import { findOpenShiftId, resolveShiftId } from './shift-resolver'
import { receiveCashDeposit, reportCashDeposit, getDepositSettings, type DepositActor } from './deposit-service'
import { listUndepositedShifts } from './deposit-queries'
import { todayWibDate } from '../payment-date'

// Multi laci Tahap 3: uang Backoffice (pelunasan piutang, bulk sale) masuk laci pengaturan; satu setoran = satu laci.
const run = randomUUID().slice(0, 8)
let branchId: number
let kasir: number
let actor: { userId: number; branchId: number }
let finance: DepositActor
let bank: number
let brankas: number

async function openPosShift(slot: 1 | 2) {
  const [s] = await db
    .insert(shifts)
    .values({
      branchId,
      moneyPlaceId: await getDrawerId(db, branchId, slot),
      openedById: kasir,
      shiftNumber: 1,
      assignedCashiers: [kasir],
      openingCash: 100_000,
      status: 'OPEN',
    })
    .returning()
  return s.id
}

async function closedShift(slot: 1 | 2, cash: number) {
  const [s] = await db
    .insert(shifts)
    .values({
      branchId,
      moneyPlaceId: await getDrawerId(db, branchId, slot),
      openedById: kasir,
      shiftNumber: 50 + slot,
      assignedCashiers: [kasir],
      openingCash: 0,
      status: 'CLOSED',
      closedAt: new Date(),
      totalClosingCashReal: cash,
      totalClosingCashExpected: cash,
    })
    .returning()
  await db.insert(shiftCashierBreakdown).values({ shiftId: s.id, cashierId: kasir, totalSalesCash: cash })
  return s.id
}

async function closeAllOpen() {
  await db.update(shifts).set({ status: 'CLOSED', closedAt: new Date(), closedById: kasir })
    .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN')))
}

async function shiftDrawer(id: number) {
  const [row] = await db.select({ moneyPlaceId: shifts.moneyPlaceId, origin: shifts.origin }).from(shifts).where(eq(shifts.id, id))
  return row
}

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `ML${run}`, name: `Toko ML ${run}` }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `ML${run}` }).returning())[0].id
  kasir = (await db.insert(users).values({ name: `Kasir ML ${run}`, roleId, branchId }).returning())[0].id
  actor = { userId: kasir, branchId }
  finance = { userId: kasir, branchId, role: 'FINANCE' }
  bank = (await db.insert(moneyPlaces).values({ name: `Rek ML ${run}`, kind: 'BANK', branchId, bankName: 'BCA', accountNumber: run }).returning())[0].id
  brankas = (await db.insert(moneyPlaces).values({ name: `Brankas ML ${run}`, kind: 'CASH', branchId }).returning())[0].id
  const settings = await getDepositSettings()
  if (settings.startDate > todayWibDate()) {
    await db.update(appSettings).set({ value: JSON.stringify({ ...settings, startDate: todayWibDate() }) }).where(eq(appSettings.key, 'deposit_settings'))
  }
})

describe('Uang Backoffice per laci (DB lokal)', () => {
  it('toko 1 laci: memakai shift kasir yang terbuka; tanpa shift membuka shift BACKOFFICE di laci 1 (seperti dulu)', async () => {
    const pos = await openPosShift(1)
    expect(await resolveShiftId(branchId, kasir)).toBe(pos)
    await closeAllOpen()

    const bo = await resolveShiftId(branchId, kasir)
    expect(await shiftDrawer(bo)).toEqual({ moneyPlaceId: await getDrawerId(db, branchId, 1), origin: 'BACKOFFICE' })
    expect(await resolveShiftId(branchId, kasir)).toBe(bo)
    await closeAllOpen()
  })

  it('toko 2 laci (uang Backoffice ke Reseller): Laci Retail terbuka tidak dipakai; tidak lagi galat dua shift', async () => {
    await saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 2 }, actor)
    const retail = await openPosShift(1)
    expect(await findOpenShiftId(db, branchId)).toBeNull()

    const bo = await resolveShiftId(branchId, kasir)
    expect(bo).not.toBe(retail)
    expect(await shiftDrawer(bo)).toEqual({ moneyPlaceId: await getDrawerId(db, branchId, 2), origin: 'BACKOFFICE' })
    // Dua laci terbuka sekaligus: dulu MULTIPLE_OPEN_SHIFTS, sekarang tetap laci Reseller.
    expect(await findOpenShiftId(db, branchId)).toBe(bo)
    expect(await resolveShiftId(branchId, kasir)).toBe(bo)
    await closeAllOpen()

    // Kasir sudah membuka Laci Reseller → uang Backoffice ikut ke shift kasir itu.
    await openPosShift(1)
    const reseller = await openPosShift(2)
    expect(await resolveShiftId(branchId, kasir)).toBe(reseller)
    await closeAllOpen()
  })

  it('toko 2 laci (uang Backoffice ke Retail): masuk shift Laci Retail', async () => {
    await saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 1 }, actor)
    const retail = await openPosShift(1)
    await openPosShift(2)
    expect(await resolveShiftId(branchId, kasir)).toBe(retail)
    await closeAllOpen()
    await saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 2 }, actor)
  })
})

describe('Setoran per laci (DB lokal)', () => {
  it('menolak setoran yang mencampur dua laci; daftar belum disetor membawa nama laci', async () => {
    const r = await closedShift(1, 300_000)
    const s = await closedShift(2, 200_000)
    const base = { branchId, destinationMoneyPlaceId: bank, reportedAmount: 500_000, depositDate: todayWibDate() }
    await expect(reportCashDeposit({ ...base, shiftIds: [r, s] }, finance)).rejects.toThrow(/satu laci/)

    const list = (await listUndepositedShifts({ branchId })).filter((x) => [r, s].includes(x.shiftId))
    expect(list.map((x) => [x.moneyPlaceId, x.drawerName])).toEqual([
      [await getDrawerId(db, branchId, 1), `Laci Retail Toko ML ${run}`],
      [await getDrawerId(db, branchId, 2), `Laci Reseller Toko ML ${run}`],
    ])
  })

  it('uang setoran keluar dari laci shift-nya (Laci Reseller), bukan selalu laci 1', async () => {
    const s = await closedShift(2, 150_000)
    const dep = await receiveCashDeposit(
      { branchId, shiftIds: [s], destinationMoneyPlaceId: brankas, receivedAmount: 150_000, depositDate: todayWibDate(), variances: [] },
      finance,
    )
    const [mv] = await db.select().from(moneyMovements)
      .where(and(eq(moneyMovements.sourceType, 'CASH_DEPOSIT'), eq(moneyMovements.sourceId, dep.id)))
    expect(mv).toMatchObject({ fromMoneyPlaceId: await getDrawerId(db, branchId, 2), toMoneyPlaceId: brankas, amount: 150_000 })
  })
})
