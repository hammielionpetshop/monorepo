import { db, branches, shifts, and, count, eq, sql } from '@/lib/db';
import { getDrawerId, type DrawerSlot } from './branch-drawer-service';

// Kunci advisory agar dua proses bersamaan di cabang yang sama tidak sama-sama
// membuka shift baru. Angka pertama hanya namespace bebas, yang kedua branchId.
const SHIFT_LOCK_NAMESPACE = 815_001;

type Runner = Pick<typeof db, 'select'>;

/**
 * Multi laci Tahap 3: laci tempat uang dari Backoffice (pelunasan piutang, bulk sale) masuk.
 * Toko 1 laci = laci 1; toko 2 laci = pengaturan "Uang dari Backoffice masuk laci" (bawaan Reseller).
 */
export async function getBackofficeDrawerId(runner: Runner, branchId: number): Promise<number> {
  const [branch] = await runner
    .select({ drawerCount: branches.drawerCount, slot: branches.backofficeDrawerSlot })
    .from(branches)
    .where(eq(branches.id, branchId))
    .limit(1);
  const slot: DrawerSlot = branch?.drawerCount === 2 && branch.slot === 2 ? 2 : 1;
  return getDrawerId(runner, branchId, slot);
}

/**
 * Shift OPEN di laci uang Backoffice cabang itu (null bila laci itu belum dibuka). Laci lain cabang
 * yang sama boleh sedang terbuka — uang Backoffice tidak pernah masuk ke sana.
 */
export async function findOpenShiftId(runner: Runner, branchId: number) {
  const moneyPlaceId = await getBackofficeDrawerId(runner, branchId);
  const rows = await runner
    .select({ id: shifts.id })
    .from(shifts)
    .where(and(eq(shifts.moneyPlaceId, moneyPlaceId), eq(shifts.status, 'OPEN')));
  return rows[0]?.id ?? null;
}

// Dipakai oleh alur yang wajib menempel ke shift (bulk sale, pelunasan piutang tunai) tetapi
// cabangnya belum tentu menjalankan shift kasir — mis. Gudang sebagai cabang pengirim Internal PO,
// atau pelunasan yang dicatat dari backoffice di luar jam kasir. Kalau laci uang Backoffice belum
// dibuka, buka sendiri satu shift bertanda BACKOFFICE di laci itu — modal awal 0, tanpa kasir yang
// perlu join — supaya uangnya tetap punya wadah kas yang bisa disettle.
export async function resolveShiftId(branchId: number, userId: number) {
  const existing = await findOpenShiftId(db, branchId);
  if (existing !== null) return existing;

  try {
    return await openBackofficeShift(branchId, userId);
  } catch (error) {
    // Kasir membuka laci yang sama pada detik yang sama (indeks unik satu shift OPEN per laci):
    // pakai shift kasir itu.
    if (isUniqueViolation(error)) {
      const opened = await findOpenShiftId(db, branchId);
      if (opened !== null) return opened;
    }
    throw error;
  }
}

function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}

async function openBackofficeShift(branchId: number, userId: number) {
  return await db.transaction(async (trx) => {
    await trx.execute(
      sql`SELECT pg_advisory_xact_lock(${SHIFT_LOCK_NAMESPACE}, ${branchId})`,
    );

    const afterLock = await findOpenShiftId(trx, branchId);
    if (afterLock !== null) return afterLock;

    // Nomor shift dihitung per laci per hari (multi laci Tahap 1).
    const moneyPlaceId = await getBackofficeDrawerId(trx, branchId);
    const [todayCount] = await trx
      .select({ total: count() })
      .from(shifts)
      .where(
        and(eq(shifts.moneyPlaceId, moneyPlaceId), sql`DATE(${shifts.openedAt}) = CURRENT_DATE`),
      );

    const [created] = await trx
      .insert(shifts)
      .values({
        branchId,
        moneyPlaceId,
        openedById: userId,
        shiftNumber: Number(todayCount?.total ?? 0) + 1,
        assignedCashiers: [userId],
        openingCash: 0,
        status: 'OPEN',
        origin: 'BACKOFFICE',
      })
      .returning({ id: shifts.id });

    return created.id;
  });
}
