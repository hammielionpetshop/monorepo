import { db, branches, moneyPlaces, shifts, auditLogs, eq, and, ne, asc, sql } from '../db'

// Multi laci Tahap 1 (spec docs/work/specs/2026-12-04-multi-laci-design.md): pengaturan laci per cabang.
// Laci = money_places DRAWER bernomor slot 1/2. Laci kedua dibuat saat cabang diubah ke 2 laci; tidak pernah
// dihapus, hanya nonaktif saat cabang kembali ke 1 laci. Jumlah laci & laci uang Backoffice hanya bisa diubah
// saat tidak ada shift berjalan di cabang itu; nama laci boleh diganti kapan saja.

export type DrawerSlot = 1 | 2

export class BranchDrawerError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'BranchDrawerError'
  }
}

interface Actor {
  userId: number
  branchId: number
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export interface DrawerRow {
  id: number
  slot: DrawerSlot
  name: string
  isActive: boolean
}

export interface BranchDrawerSettings {
  branchId: number
  branchName: string
  drawerCount: DrawerSlot
  backofficeDrawerSlot: DrawerSlot
  drawers: DrawerRow[]
  openShiftCount: number
}

export interface BranchDrawerInput {
  drawerCount: DrawerSlot
  backofficeDrawerSlot: DrawerSlot
  /** Nama laci per slot; kosong/tidak diisi = nama tetap (atau nama bawaan saat laci baru dibuat). */
  names?: Partial<Record<DrawerSlot, string>>
}

const MAX_NAME = 100

/** Nama bawaan laci: 1 laci = "Laci Kasir <cabang>"; 2 laci = "Laci Retail/Reseller <cabang>". */
export function defaultDrawerName(branchName: string, slot: DrawerSlot, drawerCount: DrawerSlot): string {
  if (drawerCount === 1) return `Laci Kasir ${branchName}`
  return slot === 1 ? `Laci Retail ${branchName}` : `Laci Reseller ${branchName}`
}

function isDefaultName(name: string, branchName: string, slot: DrawerSlot): boolean {
  return name === defaultDrawerName(branchName, slot, 1) || name === defaultDrawerName(branchName, slot, 2)
}

async function readDrawers(tx: Tx | typeof db, branchId: number): Promise<DrawerRow[]> {
  const rows = await tx
    .select({ id: moneyPlaces.id, slot: moneyPlaces.drawerSlot, name: moneyPlaces.name, isActive: moneyPlaces.isActive })
    .from(moneyPlaces)
    .where(and(eq(moneyPlaces.branchId, branchId), eq(moneyPlaces.kind, 'DRAWER')))
    .orderBy(asc(moneyPlaces.drawerSlot))
  return rows.map((r) => ({ ...r, slot: (r.slot === 2 ? 2 : 1) as DrawerSlot }))
}

async function countOpenShifts(tx: Tx | typeof db, branchId: number): Promise<number> {
  const [row] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(shifts)
    .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN')))
  return Number(row?.n ?? 0)
}

/** Pengaturan laci semua cabang (untuk Pengaturan › Cabang). */
export async function listBranchDrawerSettings(): Promise<BranchDrawerSettings[]> {
  const branchRows = await db
    .select({ id: branches.id, name: branches.name, drawerCount: branches.drawerCount, backofficeDrawerSlot: branches.backofficeDrawerSlot })
    .from(branches)
    .orderBy(asc(branches.code))
  const drawerRows = await db
    .select({ id: moneyPlaces.id, branchId: moneyPlaces.branchId, slot: moneyPlaces.drawerSlot, name: moneyPlaces.name, isActive: moneyPlaces.isActive })
    .from(moneyPlaces)
    .where(eq(moneyPlaces.kind, 'DRAWER'))
    .orderBy(asc(moneyPlaces.drawerSlot))
  const openRows = await db
    .select({ branchId: shifts.branchId, n: sql<number>`count(*)::int` })
    .from(shifts)
    .where(eq(shifts.status, 'OPEN'))
    .groupBy(shifts.branchId)
  const openBy = new Map(openRows.map((r) => [r.branchId, Number(r.n)]))
  return branchRows.map((b) => ({
    branchId: b.id,
    branchName: b.name,
    drawerCount: (b.drawerCount === 2 ? 2 : 1) as DrawerSlot,
    backofficeDrawerSlot: (b.backofficeDrawerSlot === 2 ? 2 : 1) as DrawerSlot,
    drawers: drawerRows
      .filter((d) => d.branchId === b.id)
      .map((d) => ({ id: d.id, slot: (d.slot === 2 ? 2 : 1) as DrawerSlot, name: d.name, isActive: d.isActive })),
    openShiftCount: openBy.get(b.id) ?? 0,
  }))
}

async function assertDrawerNameFree(tx: Tx, name: string, exceptId: number | null) {
  const [same] = await tx
    .select({ id: moneyPlaces.id })
    .from(moneyPlaces)
    .where(and(sql`lower(${moneyPlaces.name}) = ${name.toLowerCase()}`, exceptId ? ne(moneyPlaces.id, exceptId) : undefined))
    .limit(1)
  if (same) throw new BranchDrawerError(`Nama "${name}" sudah dipakai Tempat Uang lain`, 409)
}

function cleanName(v: string | undefined): string | null {
  const t = v?.trim()
  if (!t) return null
  if (t.length > MAX_NAME) throw new BranchDrawerError(`Nama laci maksimal ${MAX_NAME} karakter`, 400)
  return t
}

/**
 * Simpan pengaturan laci satu cabang. Baris cabang dikunci FOR UPDATE sehingga kasir yang membuka shift
 * pada saat yang sama (insert shift mengunci baris cabang lewat FK) menunggu sampai pengaturan selesai.
 */
export async function saveBranchDrawerSettings(branchId: number, input: BranchDrawerInput, actor: Actor): Promise<BranchDrawerSettings> {
  if (input.drawerCount !== 1 && input.drawerCount !== 2) throw new BranchDrawerError('Jumlah laci hanya 1 atau 2', 400)
  if (input.backofficeDrawerSlot !== 1 && input.backofficeDrawerSlot !== 2) throw new BranchDrawerError('Laci uang Backoffice tidak valid', 400)
  const backofficeSlot: DrawerSlot = input.drawerCount === 1 ? 1 : input.backofficeDrawerSlot
  const names: Record<DrawerSlot, string | null> = { 1: cleanName(input.names?.[1]), 2: cleanName(input.names?.[2]) }
  if (input.drawerCount === 1) names[2] = null
  if (names[1] && names[2] && names[1].toLowerCase() === names[2].toLowerCase()) {
    throw new BranchDrawerError('Nama kedua laci tidak boleh sama', 400)
  }

  await db.transaction(async (tx) => {
    const [branch] = await tx
      .select({ id: branches.id, name: branches.name, drawerCount: branches.drawerCount, backofficeDrawerSlot: branches.backofficeDrawerSlot })
      .from(branches)
      .where(eq(branches.id, branchId))
      .for('update')
      .limit(1)
    if (!branch) throw new BranchDrawerError('Cabang tidak ditemukan', 404)

    const before = { drawerCount: branch.drawerCount, backofficeDrawerSlot: branch.backofficeDrawerSlot, drawers: await readDrawers(tx, branchId) }
    const countChanged = branch.drawerCount !== input.drawerCount
    if (countChanged || branch.backofficeDrawerSlot !== backofficeSlot) {
      const open = await countOpenShifts(tx, branchId)
      if (open > 0) {
        throw new BranchDrawerError(
          `Masih ada ${open} shift berjalan di ${branch.name}. Jumlah laci & laci uang Backoffice hanya bisa diubah saat semua laci tertutup (settle dulu).`,
          409,
        )
      }
    }

    const slot1 = before.drawers.find((d) => d.slot === 1)
    if (!slot1) throw new BranchDrawerError(`Laci kasir ${branch.name} belum ada di Tempat Uang`, 409)
    const slot2 = before.drawers.find((d) => d.slot === 2)
    const count = input.drawerCount
    const now = new Date()

    // Nama laci 1: nama baru dari isian; bila tidak diisi & masih nama bawaan, ikuti jumlah laci.
    const name1 = names[1] ?? (isDefaultName(slot1.name, branch.name, 1) ? defaultDrawerName(branch.name, 1, count) : slot1.name)
    if (name1 !== slot1.name) {
      await assertDrawerNameFree(tx, name1, slot1.id)
      await tx.update(moneyPlaces).set({ name: name1, updatedBy: actor.userId, updatedAt: now }).where(eq(moneyPlaces.id, slot1.id))
    }

    if (count === 2) {
      if (slot2) {
        const name2 = names[2] ?? slot2.name
        if (name2 !== slot2.name) await assertDrawerNameFree(tx, name2, slot2.id)
        if (name2 !== slot2.name || !slot2.isActive) {
          await tx.update(moneyPlaces).set({ name: name2, isActive: true, updatedBy: actor.userId, updatedAt: now }).where(eq(moneyPlaces.id, slot2.id))
        }
      } else {
        const name2 = names[2] ?? defaultDrawerName(branch.name, 2, 2)
        await assertDrawerNameFree(tx, name2, null)
        await tx.insert(moneyPlaces).values({
          name: name2, kind: 'DRAWER', branchId, heldBy: 'STORE', drawerSlot: 2, sortOrder: 1,
          createdBy: actor.userId, updatedBy: actor.userId,
        })
      }
    } else if (slot2?.isActive) {
      await tx.update(moneyPlaces).set({ isActive: false, updatedBy: actor.userId, updatedAt: now }).where(eq(moneyPlaces.id, slot2.id))
    }

    await tx.update(branches).set({ drawerCount: count, backofficeDrawerSlot: backofficeSlot, updatedAt: now }).where(eq(branches.id, branchId))

    const after = { drawerCount: count, backofficeDrawerSlot: backofficeSlot, drawers: await readDrawers(tx, branchId) }
    await tx.insert(auditLogs).values({
      branchId: actor.branchId, userId: actor.userId, action: 'BRANCH_DRAWER_SETTINGS', tableName: 'branches',
      recordId: String(branchId), oldData: JSON.stringify(before), newData: JSON.stringify(after),
    })
  })

  const all = await listBranchDrawerSettings()
  const result = all.find((b) => b.branchId === branchId)
  if (!result) throw new BranchDrawerError('Cabang tidak ditemukan', 404)
  return result
}

/** Laci (money_places DRAWER) satu slot di cabang; dipakai saat membuka shift. */
export async function getDrawerId(runner: Pick<typeof db, 'select'>, branchId: number, slot: DrawerSlot = 1): Promise<number> {
  const [row] = await runner
    .select({ id: moneyPlaces.id })
    .from(moneyPlaces)
    .where(and(eq(moneyPlaces.branchId, branchId), eq(moneyPlaces.kind, 'DRAWER'), eq(moneyPlaces.drawerSlot, slot)))
    .limit(1)
  if (!row) throw new BranchDrawerError('Laci kasir cabang ini belum ada di Tempat Uang', 409)
  return row.id
}
