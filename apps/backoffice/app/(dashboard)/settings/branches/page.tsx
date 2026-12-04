import { db, branches } from '@/lib/db'
import BranchClient from './_components/branch-client'
import DeliveryMethodSetting from './_components/delivery-method-setting'
import DrawerSettings from './_components/drawer-settings'
import { getAuth, hasPermission } from '@/lib/authz'
import { listBranchDrawerSettings } from '@/lib/services/branch-drawer-service'
import { getDeliverySettings } from '@/lib/delivery-method-server'
import type { BranchListItem } from './_components/types'

export const dynamic = 'force-dynamic'

export default async function BranchesPage() {
  let branchList: BranchListItem[] = []
  let error: string | null = null

  try {
    branchList = await db
      .select({
        id: branches.id,
        code: branches.code,
        name: branches.name,
        receiptName: branches.receiptName,
        address: branches.address,
        phone: branches.phone,
        isActive: branches.isActive,
        lastSeenAt: branches.lastSeenAt,
        createdAt: branches.createdAt,
      })
      .from(branches)
      .orderBy(branches.code)
  } catch (e) {
    console.error('BranchesPage error:', e)
    error = 'Terjadi kesalahan saat mengambil data cabang'
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-md text-sm">
          {error}
        </div>
      </div>
    )
  }

  // Saklar cara kirim hanya untuk Pemilik/GM (API-nya juga memeriksa).
  const payload = await getAuth()
  const canSetDelivery = payload != null && ['OWNER', 'GM'].includes(payload.role)
  const deliverySettings = canSetDelivery ? await getDeliverySettings() : null
  // Pengaturan laci kasir (multi laci Tahap 1) untuk pemegang hak Kelola Cabang; cabang aktif saja.
  const activeIds = new Set(branchList.filter((b) => b.isActive).map((b) => b.id))
  const drawerSettings = payload != null && hasPermission(payload, 'branch.manage')
    ? (await listBranchDrawerSettings()).filter((b) => activeIds.has(b.branchId))
    : null

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">Pengaturan Cabang</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Kelola informasi cabang</p>
      </div>
      {deliverySettings && (
        <DeliveryMethodSetting
          initialRequired={deliverySettings.required}
          initialTruckFirstBranchIds={deliverySettings.truckFirstBranchIds}
          branches={branchList.filter((b) => b.isActive).map((b) => ({ id: b.id, name: b.name }))}
        />
      )}
      {drawerSettings && <DrawerSettings initial={drawerSettings} />}
      <BranchClient branches={branchList} />
    </div>
  )
}