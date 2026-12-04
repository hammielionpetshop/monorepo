import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { db, branches, roles, users, shifts, moneyPlaces, eq, and } from '../db'
import { getDrawerId, saveBranchDrawerSettings } from './branch-drawer-service'
import { resolveShiftId } from './shift-resolver'

// Multi laci Tahap 1: pengaturan 1/2 laci, laci kedua tidak pernah dihapus, dikunci saat ada shift berjalan,
// shift menempel ke laci (trigger mengisi slot 1), satu shift berjalan per laci.
const run = randomUUID().slice(0, 8)
let branchId: number
let userId: number
const actor = { userId: 0, branchId: 0 }
const branchName = `Toko ML ${run}`

async function drawers() {
  return db
    .select({ id: moneyPlaces.id, slot: moneyPlaces.drawerSlot, name: moneyPlaces.name, isActive: moneyPlaces.isActive })
    .from(moneyPlaces)
    .where(and(eq(moneyPlaces.branchId, branchId), eq(moneyPlaces.kind, 'DRAWER')))
    .orderBy(moneyPlaces.drawerSlot)
}

async function openShift(moneyPlaceId?: number) {
  const [s] = await db.insert(shifts).values({
    branchId, ...(moneyPlaceId ? { moneyPlaceId } : {}), openedById: userId, shiftNumber: 1, assignedCashiers: [userId], openingCash: 0, status: 'OPEN',
  }).returning()
  return s
}

beforeAll(async () => {
  branchId = (await db.insert(branches).values({ code: `ML${run}`, name: branchName }).returning())[0].id
  const roleId = (await db.insert(roles).values({ name: `ML${run}` }).returning())[0].id
  userId = (await db.insert(users).values({ name: `Kasir ML ${run}`, roleId, branchId }).returning())[0].id
  actor.userId = userId
  actor.branchId = branchId
})

describe('Pengaturan laci (DB lokal)', () => {
  it('cabang baru otomatis punya 1 laci slot 1 bernama bawaan', async () => {
    expect(await drawers()).toMatchObject([{ slot: 1, name: `Laci Kasir ${branchName}`, isActive: true }])
  })

  it('shift tanpa laci diisi laci slot 1; laci cabang lain ditolak; dua shift berjalan di satu laci ditolak', async () => {
    const s = await openShift()
    expect(s.moneyPlaceId).toBe(await getDrawerId(db, branchId, 1))
    const [other] = await db.select({ id: moneyPlaces.id }).from(moneyPlaces).where(and(eq(moneyPlaces.kind, 'DRAWER'))).limit(1)
    if (other.id !== s.moneyPlaceId) await expect(openShift(other.id)).rejects.toThrow()
    await expect(openShift()).rejects.toThrow()

    // Ada shift berjalan → jumlah laci terkunci, nama tetap boleh diganti.
    await expect(saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 2 }, actor)).rejects.toMatchObject({ status: 409 })
    const renamed = await saveBranchDrawerSettings(branchId, { drawerCount: 1, backofficeDrawerSlot: 1, names: { 1: `Laci Depan ${run}` } }, actor)
    expect(renamed.drawers[0].name).toBe(`Laci Depan ${run}`)
    await saveBranchDrawerSettings(branchId, { drawerCount: 1, backofficeDrawerSlot: 1, names: { 1: `Laci Kasir ${branchName}` } }, actor)
    await db.update(shifts).set({ status: 'CLOSED', closedAt: new Date() }).where(eq(shifts.id, s.id))
  })

  it('ubah ke 2 laci: laci 1 jadi Retail, laci 2 Reseller dibuat, uang Backoffice ke laci 2; dua laci bisa jalan bersamaan', async () => {
    const r = await saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 2 }, actor)
    expect(r).toMatchObject({ drawerCount: 2, backofficeDrawerSlot: 2 })
    expect(await drawers()).toMatchObject([
      { slot: 1, name: `Laci Retail ${branchName}`, isActive: true },
      { slot: 2, name: `Laci Reseller ${branchName}`, isActive: true },
    ])
    const a = await openShift(await getDrawerId(db, branchId, 1))
    const b = await openShift(await getDrawerId(db, branchId, 2))
    expect(a.moneyPlaceId).not.toBe(b.moneyPlaceId)
    await db.update(shifts).set({ status: 'CLOSED', closedAt: new Date() }).where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN')))
  })

  it('ganti nama cabang: nama bawaan laci ikut, nama buatan sendiri tidak', async () => {
    await saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 2, names: { 2: `Laci Grosir ${run}` } }, actor)
    await db.update(branches).set({ name: `${branchName} Baru` }).where(eq(branches.id, branchId))
    expect((await drawers()).map((d) => d.name)).toEqual([`Laci Retail ${branchName} Baru`, `Laci Grosir ${run}`])
    await db.update(branches).set({ name: branchName }).where(eq(branches.id, branchId))
  })

  it('kembali ke 1 laci: laci 2 nonaktif (tidak dihapus), laci 1 kembali Laci Kasir, uang Backoffice ke laci 1', async () => {
    const r = await saveBranchDrawerSettings(branchId, { drawerCount: 1, backofficeDrawerSlot: 2 }, actor)
    expect(r).toMatchObject({ drawerCount: 1, backofficeDrawerSlot: 1 })
    expect(await drawers()).toMatchObject([
      { slot: 1, name: `Laci Kasir ${branchName}`, isActive: true },
      { slot: 2, name: `Laci Grosir ${run}`, isActive: false },
    ])
    // Aktif lagi: laci 2 yang sama dipakai ulang (nama tetap).
    await saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 1 }, actor)
    const d = await drawers()
    expect(d).toHaveLength(2)
    expect(d[1]).toMatchObject({ name: `Laci Grosir ${run}`, isActive: true })
  })

  it('nama laci tidak boleh sama dengan Tempat Uang lain', async () => {
    await expect(
      saveBranchDrawerSettings(branchId, { drawerCount: 2, backofficeDrawerSlot: 1, names: { 1: `Laci Grosir ${run}` } }, actor),
    ).rejects.toMatchObject({ status: 409 })
  })

  it('shift Backoffice dibuka di laci 1 dan bernomor per laci', async () => {
    const id = await resolveShiftId(branchId, userId)
    const [s] = await db.select().from(shifts).where(eq(shifts.id, id))
    expect(s.moneyPlaceId).toBe(await getDrawerId(db, branchId, 1))
    expect(s.origin).toBe('BACKOFFICE')
    await db.update(shifts).set({ status: 'CLOSED', closedAt: new Date() }).where(eq(shifts.id, id))
  })
})
