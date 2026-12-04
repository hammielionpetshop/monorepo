import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyAccessTokenCached } from '@/lib/auth-cache'
import { getPosBranchId } from '@/lib/pos-branch'
import { getReceiptStoreInfo } from '@/lib/receipt-info'
import { db } from '@/lib/db'
import { findCashierOpenShift, getShiftDrawerLabel, leaveDrawerOnLogout } from '@/lib/services/pos-drawer-shift'
import SettlementClient from '@/components/pos/settlement-client'
import { terminateSession } from '@/lib/services/logout'

export default async function SettlementPage() {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessTokenCached(token) : null

  if (!payload) {
    redirect('/pos/login')
  }

  const branchId = getPosBranchId(payload, cookieStore)

  // Multi laci Tahap 2: settle laci tempat kasir ini bergabung (toko 1 laci: shift cabang seperti dulu).
  const { shift: activeShift, drawerCount } = await findCashierOpenShift(db, branchId, payload.userId)

  if (!activeShift) {
    redirect('/pos')
  }

  const storeInfo = await getReceiptStoreInfo(branchId)
  const drawerName = drawerCount === 2 ? await getShiftDrawerLabel(db, activeShift) : null
  const sessionId = payload.sessionId
  const userId = payload.userId

  // Serah terima = keluar seperti tombol Keluar di header, tapi cabang kasir tetap diingat
  // supaya kasir berikutnya langsung login ke cabang yang sama.
  async function handoverAction() {
    'use server'
    await leaveDrawerOnLogout(branchId, userId)
    await terminateSession(sessionId, 'LOGOUT')
    const cs = await cookies()
    cs.delete('accessToken')
    redirect('/pos/login')
  }

  return (
    <SettlementClient
      shiftId={activeShift.id}
      shiftNumber={activeShift.shiftNumber}
      cashierId={payload.userId}
      branchName={payload.branchName}
      storeInfo={storeInfo}
      cashierName={payload.userName}
      openingCash={Number(activeShift.openingCash)}
      handoverAction={handoverAction}
      drawerName={drawerName}
    />
  )
}
