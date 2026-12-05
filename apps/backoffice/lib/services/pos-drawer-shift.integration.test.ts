import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { db, branches, roles, users, shifts, shiftCashierSessions, eq, and } from '../db'
import { getDrawerId, saveBranchDrawerSettings } from './branch-drawer-service'
import { findCashierOpenShift, getCashierDrawerName, getPosShiftContext, getShiftDrawerLabel, leaveDrawerOnLogout } from './pos-drawer-shift'
import { getShiftDayRecap } from './shift-day-recap'

// Multi laci Tahap 2: "shift saya" dari sesi kasir; toko 1 laci tetap seperti dulu; logout = keluar laci
// hanya di toko 2 laci; serah terima & rekap hari per laci.
const run = randomUUID().slice(0, 8)
let branchId: number
let syifaa: number
let dicky: number
const actor = { userId: 0, branchId: 0 }
const branchName = `Toko PL ${run}`

async function openShift(slot: 1 | 2, openedById: number, shiftNumber = 1) {
  const [s] = await db
    .insert(shifts)
    .values({
      branchId,
      moneyPlaceId: await getDrawerId(db, branchId, slot),
      openedById,
      shiftNumber,
      assignedCashiers: [openedById],
      openingCash: 100_000,
      status: 'OPEN',
    })
    .returning()
  return s
}

async function join(shiftId: number, cashierId: number) {
  await db.insert(shiftCashierSessions).values({ shiftId, cashierId, status: 'ACTIVE' })
}

async function activeSessions(cashierId: number) {
  return db
    .select({ shiftId: shiftCashierSessions.shiftId })
    .from(shiftCashierSessions)
    .where(and(eq(shiftCashierSessions.cashierId, cashierId), eq(shiftCashierSessions.status, 'ACTIVE')))
}

async function closeAll() {
  await db.update(shiftCashierSessions).set({ status: 'STOPPED', stoppedAt: new Date() }).where(eq(shiftCashierSessions.status, 'ACTIVE'))
  await db
    .update(shifts)
    .set({ status: 'CLOSED', closedAt: new Date(), closedById: syifaa })
    .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN')))
}

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `PL${run}`, name: branchName }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `PL${run}` }).returning())[0].id
  syifaa = (await db.insert(users).values({ name: `Syifaa ${run}`, roleId, branchId }).returning())[0].id
  dicky = (await db.insert(users).values({ name: `Dicky ${run}`, roleId, branchId }).returning())[0].id
  actor.userId = syifaa
  actor.branchId = branchId
})

describe('Shift kasir per laci (DB lokal)', () => {
  it('toko 1 laci: kasir yang belum gabung tetap melihat shift cabang; logout tidak menghentikan sesi; tanpa nama laci', async () => {
    const s = await openShift(1, syifaa)
    let r = await findCashierOpenShift(db, branchId, dicky)
    expect(r).toMatchObject({ drawerCount: 1, isCashierInShift: false })
    expect(r.shift?.id).toBe(s.id)
    await join(s.id, dicky)
    r = await findCashierOpenShift(db, branchId, dicky)
    expect(r).toMatchObject({ isCashierInShift: true })

    await leaveDrawerOnLogout(branchId, dicky)
    expect(await activeSessions(dicky)).toHaveLength(1)
    expect(await getCashierDrawerName(branchId, dicky)).toBeNull()
    expect(await getShiftDrawerLabel(db, s)).toBeNull()
    await closeAll()
  })

  it('toko 2 laci: belum gabung = Pilih Laci; tiap kasir melihat shift lacinya sendiri', async () => {
    await saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 2 }, actor)
    const retail = await openShift(1, syifaa)
    await join(retail.id, syifaa)

    const before = await getPosShiftContext(branchId, dicky)
    expect(before).toMatchObject({ drawerCount: 2, shift: null, isCashierInShift: false })
    expect(before.drawers.map((d) => [d.slot, d.openShift?.id ?? null, d.cashierNames])).toEqual([
      [1, retail.id, [`Syifaa ${run}`]],
      [2, null, []],
    ])

    const reseller = await openShift(2, dicky)
    await join(reseller.id, dicky)
    expect((await findCashierOpenShift(db, branchId, dicky)).shift?.id).toBe(reseller.id)
    expect((await findCashierOpenShift(db, branchId, syifaa)).shift?.id).toBe(retail.id)
    expect(await getCashierDrawerName(branchId, dicky)).toBe(`Laci Reseller ${branchName}`)
    expect(await getShiftDrawerLabel(db, retail)).toBe(`Laci Retail ${branchName}`)
  })

  it('toko 2 laci: logout = keluar laci (sesi berhenti), login lagi kembali ke Pilih Laci', async () => {
    await leaveDrawerOnLogout(branchId, dicky)
    expect(await activeSessions(dicky)).toHaveLength(0)
    const ctx = await getPosShiftContext(branchId, dicky)
    expect(ctx.shift).toBeNull()
    // Laci Reseller tetap terbuka (shift tidak tertutup karena logout).
    expect(ctx.drawers[1].openShift).not.toBeNull()
    // Sesi Syifaa di laci lain tidak tersentuh.
    expect(await activeSessions(syifaa)).toHaveLength(1)
  })

  it('serah terima & rekap hari per laci: shift 2 Laci Retail hanya merekap shift Laci Retail', async () => {
    const [retail1] = await db
      .select()
      .from(shifts)
      .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN'), eq(shifts.moneyPlaceId, await getDrawerId(db, branchId, 1))))
    await db
      .update(shifts)
      .set({ status: 'CLOSED', closedAt: new Date(), closedById: syifaa })
      .where(eq(shifts.id, retail1.id))
    await db.update(shiftCashierSessions).set({ status: 'STOPPED' }).where(eq(shiftCashierSessions.shiftId, retail1.id))

    const ctx = await getPosShiftContext(branchId, syifaa)
    expect(ctx.drawers[0].handover).toMatchObject({ openingCash: 100_000, shiftNumber: 1 })
    expect(ctx.drawers[1].handover).toBeNull()

    const [reseller] = await db
      .select({ id: shifts.id })
      .from(shifts)
      .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN')))
    await db.update(shifts).set({ status: 'CLOSED', closedAt: new Date(), closedById: dicky }).where(eq(shifts.id, reseller.id))
    const retail2 = await openShift(1, syifaa, 2)
    const recapIds = (await getShiftDayRecap(db, retail2))?.shifts.map((s) => s.shiftId) ?? []
    expect(recapIds).toContain(retail1.id)
    expect(recapIds).toContain(retail2.id)
    expect(recapIds).not.toContain(reseller.id)
    await closeAll()
    await saveBranchDrawerSettings(branchId, { drawerCount: 1, backofficeDrawerSlot: 1 }, actor)
  })
})
