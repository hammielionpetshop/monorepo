import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyAccessTokenCached } from '@/lib/auth-cache'
import { getPosBranchId } from '@/lib/pos-branch'
import { db, voidRequests, transactions, eq, and, ne } from '@/lib/db'
import { findCashierOpenShift } from '@/lib/services/pos-drawer-shift'
import ShiftDashboardClient from '@/components/pos/shift-dashboard-client'
import { listUnfinishedGrooming } from '@/lib/services/settle-grooming-check'

export default async function ShiftPage() {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessTokenCached(token) : null

  if (!payload) {
    redirect('/pos/login')
  }

  const branchId = getPosBranchId(payload, cookieStore)

  // Multi laci Tahap 2: shift laci tempat kasir ini bergabung.
  const { shift: activeShift, isCashierInShift } = await findCashierOpenShift(db, branchId, payload.userId)

  // Permintaan yang menahan penutupan shift ini. Ditampilkan sepanjang hari, bukan baru muncul
  // saat kasir menekan tutup shift — pada saat itu ia sudah tidak punya waktu mengejar
  // persetujuan, dan yang tersisa hanya penolakan tanpa jalan keluar.
  const pendingApprovals = activeShift
    ? await db
        .select({ trxNumber: transactions.trxNumber, kind: voidRequests.kind })
        .from(voidRequests)
        .innerJoin(transactions, eq(voidRequests.transactionId, transactions.id))
        .where(and(eq(voidRequests.status, 'PENDING'), ne(voidRequests.kind, 'RETUR'), eq(transactions.shiftId, activeShift.id)))
    : []

  // Grooming belum selesai di toko ini ikut menahan tutup shift (harus diselesaikan atau dijelaskan) —
  // diberitahukan sepanjang hari supaya kasir sempat membereskannya.
  const unfinishedGroomingCount = activeShift ? (await listUnfinishedGrooming(branchId)).length : 0

  const shiftForClient =
    activeShift && isCashierInShift
      ? {
          id: activeShift.id,
          shiftNumber: activeShift.shiftNumber,
          openedAt: activeShift.openedAt,
          openingCash: activeShift.openingCash as unknown as number,
          targetEndTime: activeShift.targetEndTime,
        }
      : null

  return (
    <ShiftDashboardClient
      shift={shiftForClient}
      cashierId={payload.userId}
      pendingApprovals={pendingApprovals}
      unfinishedGroomingCount={unfinishedGroomingCount}
    />
  )
}
