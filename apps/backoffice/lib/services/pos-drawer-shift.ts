import { db, branches, moneyPlaces, shifts, shiftCashierSessions, users, eq, and, asc, desc, gte, inArray, ne } from '../db'
import { wibDayStart } from '../shift-auto-close-time'
import type { DrawerSlot } from './branch-drawer-service'

// Multi laci Tahap 2 (spec docs/work/specs/2026-12-04-multi-laci-design.md): layar kasir per laci.
// "Shift saya" ditentukan dari sesi kasir yang ACTIVE, bukan lagi "shift OPEN cabang". Toko 1 laci
// tetap seperti dulu: shift OPEN cabang itu dipakai (kasir yang belum gabung melihat tombol Gabung).

type Runner = Pick<typeof db, 'select'>
type Shift = typeof shifts.$inferSelect

export interface PosDrawerCard {
  slot: DrawerSlot
  moneyPlaceId: number
  name: string
  openShift: { id: number; shiftNumber: number; openedAt: Date; openingCash: number; origin: string } | null
  /** Nama kasir yang sedang ACTIVE di laci ini. */
  cashierNames: string[]
  /** Modal shift laci ini yang ditutup terakhir hari ini — saran modal awal (serah terima). */
  handover: { openingCash: number; shiftNumber: number; closedByName: string | null; closedAt: string } | null
}

export interface PosShiftContext {
  drawerCount: DrawerSlot
  /** Shift yang dipakai layar kasir ini, atau null bila kasir harus memilih/membuka laci. */
  shift: Shift | null
  /** Kasir ini punya sesi ACTIVE di `shift`. */
  isCashierInShift: boolean
  /** Laci `shift` (null bila belum ada shift). */
  drawer: { slot: DrawerSlot; name: string } | null
  /** Laci aktif cabang, urut slot — untuk layar Pilih Laci. */
  drawers: PosDrawerCard[]
}

const asSlot = (v: number | null | undefined): DrawerSlot => (v === 2 ? 2 : 1)

export async function getBranchDrawerCount(runner: Runner, branchId: number): Promise<DrawerSlot> {
  const [row] = await runner.select({ n: branches.drawerCount }).from(branches).where(eq(branches.id, branchId)).limit(1)
  return asSlot(row?.n)
}

/**
 * Shift OPEN tempat kasir ini punya sesi ACTIVE di cabang itu. Toko 1 laci: bila kasir belum gabung,
 * kembalikan shift OPEN cabang (perilaku lama) dengan `isCashierInShift` false.
 */
export async function findCashierOpenShift(
  runner: Runner,
  branchId: number,
  cashierId: number,
): Promise<{ shift: Shift | null; isCashierInShift: boolean; drawerCount: DrawerSlot }> {
  const drawerCount = await getBranchDrawerCount(runner, branchId)
  const mine = await runner
    .select({ shift: shifts })
    .from(shiftCashierSessions)
    .innerJoin(shifts, eq(shifts.id, shiftCashierSessions.shiftId))
    .where(
      and(
        eq(shifts.branchId, branchId),
        eq(shifts.status, 'OPEN'),
        eq(shiftCashierSessions.cashierId, cashierId),
        eq(shiftCashierSessions.status, 'ACTIVE'),
      ),
    )
    .orderBy(desc(shifts.openedAt))
    .limit(1)
  if (mine[0]) return { shift: mine[0].shift, isCashierInShift: true, drawerCount }
  if (drawerCount === 2) return { shift: null, isCashierInShift: false, drawerCount }
  const [open] = await runner
    .select()
    .from(shifts)
    .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN')))
    .limit(1)
  return { shift: open ?? null, isCashierInShift: false, drawerCount }
}

/** Data lengkap untuk halaman kasir: shift saya + kartu laci untuk layar Pilih Laci. */
export async function getPosShiftContext(branchId: number, cashierId: number): Promise<PosShiftContext> {
  const { shift, isCashierInShift, drawerCount } = await findCashierOpenShift(db, branchId, cashierId)

  const drawerRows = await db
    .select({ id: moneyPlaces.id, slot: moneyPlaces.drawerSlot, name: moneyPlaces.name, isActive: moneyPlaces.isActive })
    .from(moneyPlaces)
    .where(and(eq(moneyPlaces.branchId, branchId), eq(moneyPlaces.kind, 'DRAWER')))
    .orderBy(asc(moneyPlaces.drawerSlot))
  const activeDrawers = drawerRows.filter((d) => d.isActive && asSlot(d.slot) <= drawerCount)
  const drawerIds = activeDrawers.map((d) => d.id)

  const openShifts = drawerIds.length
    ? await db
        .select()
        .from(shifts)
        .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN'), inArray(shifts.moneyPlaceId, drawerIds)))
    : []
  const openShiftIds = openShifts.map((s) => s.id)
  const sessionRows = openShiftIds.length
    ? await db
        .select({ shiftId: shiftCashierSessions.shiftId, name: users.name })
        .from(shiftCashierSessions)
        .innerJoin(users, eq(users.id, shiftCashierSessions.cashierId))
        .where(and(inArray(shiftCashierSessions.shiftId, openShiftIds), eq(shiftCashierSessions.status, 'ACTIVE')))
    : []
  const closedToday = drawerIds.length
    ? await db
        .select({
          moneyPlaceId: shifts.moneyPlaceId,
          openingCash: shifts.openingCash,
          shiftNumber: shifts.shiftNumber,
          closedAt: shifts.closedAt,
          closedByName: users.name,
        })
        .from(shifts)
        .leftJoin(users, eq(shifts.closedById, users.id))
        .where(
          and(
            inArray(shifts.moneyPlaceId, drawerIds),
            eq(shifts.status, 'CLOSED'),
            ne(shifts.origin, 'BACKOFFICE'),
            gte(shifts.closedAt, wibDayStart()),
          ),
        )
        .orderBy(desc(shifts.closedAt))
    : []

  const drawers: PosDrawerCard[] = activeDrawers.map((d) => {
    const open = openShifts.find((s) => s.moneyPlaceId === d.id) ?? null
    const last = closedToday.find((c) => c.moneyPlaceId === d.id)
    return {
      slot: asSlot(d.slot),
      moneyPlaceId: d.id,
      name: d.name,
      openShift: open
        ? { id: open.id, shiftNumber: open.shiftNumber, openedAt: open.openedAt, openingCash: Number(open.openingCash), origin: open.origin }
        : null,
      cashierNames: open ? sessionRows.filter((r) => r.shiftId === open.id).map((r) => r.name) : [],
      handover:
        last?.closedAt && !open
          ? {
              openingCash: Number(last.openingCash),
              shiftNumber: last.shiftNumber,
              closedByName: last.closedByName,
              closedAt: last.closedAt.toISOString(),
            }
          : null,
    }
  })

  const own = shift ? drawerRows.find((d) => d.id === shift.moneyPlaceId) : undefined
  return {
    drawerCount,
    shift,
    isCashierInShift,
    drawer: own ? { slot: asSlot(own.slot), name: own.name } : null,
    drawers,
  }
}

/** Nama laci kasir ini — hanya untuk toko 2 laci (toko 1 laci tidak menampilkan nama laci). */
export async function getCashierDrawerName(branchId: number, cashierId: number): Promise<string | null> {
  // Toko 1 laci cukup satu query (dipanggil di setiap halaman kasir).
  if ((await getBranchDrawerCount(db, branchId)) === 1) return null
  const { shift, isCashierInShift } = await findCashierOpenShift(db, branchId, cashierId)
  if (!shift || !isCashierInShift) return null
  const [row] = await db.select({ name: moneyPlaces.name }).from(moneyPlaces).where(eq(moneyPlaces.id, shift.moneyPlaceId)).limit(1)
  return row?.name ?? null
}

/** Nama laci sebuah shift untuk struk — null bila cabangnya 1 laci. */
export async function getShiftDrawerLabel(runner: Runner, shift: { branchId: number; moneyPlaceId: number }): Promise<string | null> {
  const drawerCount = await getBranchDrawerCount(runner, shift.branchId)
  if (drawerCount === 1) return null
  const [row] = await runner.select({ name: moneyPlaces.name }).from(moneyPlaces).where(eq(moneyPlaces.id, shift.moneyPlaceId)).limit(1)
  return row?.name ?? null
}

/**
 * Logout di toko 2 laci = keluar dari laci (owner: pindah laci harus logout dulu). Sesi kasir di shift
 * OPEN cabang itu dihentikan; login lagi → layar Pilih Laci. Toko 1 laci tidak diubah (sesi tetap,
 * login lagi langsung masuk shift seperti dulu).
 */
export async function leaveDrawerOnLogout(branchId: number, cashierId: number): Promise<void> {
  try {
    await stopDrawerSessions(branchId, cashierId)
  } catch (error) {
    // Logout tidak boleh gagal karena urusan laci; paling buruk kasir masih tercatat di laci lamanya
    // dan gabung laci lain tetap menghentikan sesi itu (lihat route join).
    console.error('[pos-drawer] gagal keluar laci saat logout:', error)
  }
}

async function stopDrawerSessions(branchId: number, cashierId: number): Promise<void> {
  const drawerCount = await getBranchDrawerCount(db, branchId)
  if (drawerCount === 1) return
  const open = await db
    .select({ id: shifts.id })
    .from(shifts)
    .where(and(eq(shifts.branchId, branchId), eq(shifts.status, 'OPEN')))
  if (open.length === 0) return
  await db
    .update(shiftCashierSessions)
    .set({ status: 'STOPPED', stoppedAt: new Date() })
    .where(
      and(
        eq(shiftCashierSessions.cashierId, cashierId),
        eq(shiftCashierSessions.status, 'ACTIVE'),
        inArray(shiftCashierSessions.shiftId, open.map((s) => s.id)),
      ),
    )
}
