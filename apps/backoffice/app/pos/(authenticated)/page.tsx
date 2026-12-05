import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyAccessTokenCached } from '@/lib/auth-cache'
import { getPosBranchId, getPosBranchName } from '@/lib/pos-branch'
import { getReceiptStoreInfo } from '@/lib/receipt-info'
import {
  db,
  shiftCashierSessions,
  shiftExpenses,
  eq,
  and,
  sql,
} from '@/lib/db'
import { autoCloseOverdueShifts, isShiftAutoCloseEnabled } from '@/lib/services/shift-auto-close'
import { getCachedUnitsOfMeasure, getPosPaymentMethods } from '@/lib/pos-master-data'
import PosClient from '@/components/pos/pos-client'
import { getPosShiftContext } from '@/lib/services/pos-drawer-shift'

/**
 * Tanpa ini berlaku plafon Vercel 300 detik, dan request yang menggantung menahan slot
 * fungsi selama lima menit penuh — muncul sebagai `504 Task timed out after 300 seconds`.
 * Hang-nya bukan karena query lambat: yang menggantung adalah antrean pool postgres.js,
 * yang tidak punya batas waktu sama sekali (lihat `max_lifetime` di `packages/db/src/index.ts`).
 * Batas ini tidak menyembuhkan penyebabnya, hanya menghentikan satu request macet dari
 * menyandera kapasitas selama lima menit.
 */
export const maxDuration = 20

export default async function PosHomePage() {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessTokenCached(token) : null

  if (!payload) {
    redirect('/pos/login')
  }

  const branchId = getPosBranchId(payload, cookieStore)
  const branchName = getPosBranchName(payload, cookieStore)
  const storeInfo = await getReceiptStoreInfo(branchId)

  // Jaring pengaman tutup otomatis 23.59: kalau server sempat mati tepat jam itu, shift yang
  // kelewatan tetap tertutup begitu ada yang membuka kasir.
  if (isShiftAutoCloseEnabled()) await autoCloseOverdueShifts({ branchId })

  // Multi laci Tahap 2: "shift saya" dari sesi kasir (toko 1 laci tetap shift OPEN cabang).
  const [ctx, uoms, payments] = await Promise.all([
    getPosShiftContext(branchId, payload.userId),
    getCachedUnitsOfMeasure(),
    getPosPaymentMethods(branchId),
  ])

  const activeShift = ctx.shift
  const [expenseRow] = activeShift
    ? await db
        .select({ total: sql<number>`COALESCE(SUM(${shiftExpenses.amount}), 0)` })
        .from(shiftExpenses)
        .where(eq(shiftExpenses.shiftId, activeShift.id))
    : []
  const expenseTotal = Number(expenseRow?.total ?? 0)

  let shiftWithSessions = null
  const isCashierInShift = ctx.isCashierInShift
  // Serah terima: modal shift laci yang baru ditutup hari ini jadi saran modal awal shift berikutnya.
  const handover = !activeShift && ctx.drawerCount === 1 ? (ctx.drawers[0]?.handover ?? null) : null
  if (activeShift) {
    const sessions = await db
      .select({ cashierId: shiftCashierSessions.cashierId })
      .from(shiftCashierSessions)
      .where(
        and(
          eq(shiftCashierSessions.shiftId, activeShift.id),
          eq(shiftCashierSessions.status, 'ACTIVE')
        )
      )
    const joinedCashierIds = sessions.map((s) => s.cashierId)
    shiftWithSessions = {
      ...activeShift,
      openingCash: Number(activeShift.openingCash),
      assignedCashiers: (activeShift.assignedCashiers as number[]) ?? [],
      joinedCashierIds,
    }
  }

  return (
    <PosClient
      uoms={uoms}
      paymentMethods={payments}
      shift={shiftWithSessions}
      isCashierInShift={isCashierInShift}
      cashierId={payload.userId}
      cashierName={payload.userName}
      branchId={branchId}
      branchName={branchName}
      storeInfo={storeInfo}
      userRole={payload.role}
      totalExpenses={expenseTotal}
      handover={handover}
      drawerCount={ctx.drawerCount}
      drawerName={ctx.drawerCount === 2 ? (ctx.drawer?.name ?? null) : null}
      drawerSlot={ctx.drawer?.slot ?? 1}
      drawers={ctx.drawers}
      canProcessInternalPo={payload.permissions?.includes('internal_transfer.process_pos') ?? false}
      canReceiveDebtPayment={payload.permissions?.includes('debt.pay') ?? false}
      canReportDeposit={payload.permissions?.includes('deposit.report') ?? false}
    />
  )
}

