import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyAccessTokenCached } from '@/lib/auth-cache'
import { hasPermission } from '@/lib/authz'
import { getPosBranchId, getPosBranchName } from '@/lib/pos-branch'
import { getReceiptStoreInfo } from '@/lib/receipt-info'
import { getPosPaymentMethods } from '@/lib/pos-master-data'
import { db } from '@/lib/db'
import { findCashierOpenShift } from '@/lib/services/pos-drawer-shift'
import GroomingClient from './_components/grooming-client'

export const dynamic = 'force-dynamic'

export default async function GroomingPage() {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessTokenCached(token) : null
  if (!payload) redirect('/pos/login')

  if (!hasPermission(payload, 'grooming.order.manage')) {
    return (
      <div className="p-6 text-center text-sm text-muted-foreground">
        Anda belum punya akses ke tab Grooming. Bila izinnya baru diberikan, keluar lalu masuk lagi.
      </div>
    )
  }

  const branchId = getPosBranchId(payload, cookieStore)
  const [methods, storeInfo, shiftCtx] = await Promise.all([
    getPosPaymentMethods(branchId),
    getReceiptStoreInfo(branchId),
    // Multi laci Tahap 2: shift laci tempat kasir ini bergabung.
    findCashierOpenShift(db, branchId, payload.userId),
  ])
  const shiftId = shiftCtx.shift?.id ?? null
  const isCashierInShift = shiftCtx.isCashierInShift

  return (
    <GroomingClient
      paymentMethods={methods.map((m) => ({ id: m.id, name: m.name, type: m.type }))}
      shiftId={shiftId}
      isCashierInShift={isCashierInShift}
      cashierId={payload.userId}
      cashierName={payload.userName}
      branchId={branchId}
      branchName={getPosBranchName(payload, cookieStore)}
      storeInfo={storeInfo}
      canReceiveDebtPayment={hasPermission(payload, 'debt.pay')}
    />
  )
}
