import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getAuth, hasPermission } from '@/lib/authz'
import { todayWibDate } from '@/lib/payment-date'
import { db, paymentMethods, suppliers, branches, eq, ne, asc } from '@/lib/db'
import { SupplierPayablesClient } from '../../_components/supplier-payables-client'
import { SupplierPayablesWorkGuide } from '../../_components/supplier-payables-guide'
import { loadSupplierPayables } from '../../_lib/load-supplier-payables'
import { SupplierReconcileSection } from '../../_components/supplier-reconcile-section'
import { isSupplierReconcileEnabled, listSupplierReconciliations } from '@/lib/services/supplier-reconcile'

export const dynamic = 'force-dynamic'

/** Layar kerja Hutang Supplier: satu supplier di satu cabang (meniru layar kerja Piutang). */
export default async function SupplierPayableWorkPage({
  params,
  searchParams,
}: {
  params: Promise<{ supplierId: string }>
  searchParams: Promise<{ branch?: string }>
}) {
  const payload = await getAuth()
  if (!payload) redirect('/login')

  const { supplierId: rawId } = await params
  if (!/^\d+$/.test(rawId)) notFound()
  const supplierId = Number(rawId)

  // User satu cabang selalu dikunci ke cabangnya sendiri, apa pun isi alamatnya.
  const { branch: rawBranch } = await searchParams
  let branchId: number
  if (payload.branchScope !== 'ALL') {
    branchId = payload.branchId
  } else if (rawBranch && /^\d+$/.test(rawBranch)) {
    branchId = Number(rawBranch)
  } else {
    redirect('/purchase-orders/supplier-payables')
  }

  const [supplier] = await db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(eq(suppliers.id, supplierId)).limit(1)
  if (!supplier) notFound()
  const [branch] = await db.select({ name: branches.name }).from(branches).where(eq(branches.id, branchId)).limit(1)
  const branchName = branch?.name ?? `Cabang #${branchId}`

  const { payables, supplierCredits } = await loadSupplierPayables(payload, { supplierId, branchId })

  const methods = await db
    .select({ id: paymentMethods.id, name: paymentMethods.name, type: paymentMethods.type })
    .from(paymentMethods)
    .where(ne(paymentMethods.type, 'DEBT'))
    .orderBy(asc(paymentMethods.id))

  const reconcileEnabled = await isSupplierReconcileEnabled()
  const reconcileRecords = reconcileEnabled ? await listSupplierReconciliations(supplier.id, branchId) : []

  return (
    <div className="p-6 space-y-6">
      <div>
        <Link href="/purchase-orders/supplier-payables" className="text-sm text-primary hover:underline">
          ← Kembali ke Hutang Supplier
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-foreground">Hutang Supplier — {supplier.name}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Cabang <span className="font-medium text-foreground">{branchName}</span>
              {' · '}tagihan supplier ini di cabang ini saja
            </p>
          </div>
          <SupplierPayablesWorkGuide />
        </div>
      </div>
      {reconcileEnabled && (
        <SupplierReconcileSection
          supplierId={supplier.id}
          supplierName={supplier.name}
          branchId={branchId}
          branchName={branchName}
          canReconcile={hasPermission(payload, 'payable.reconcile')}
          today={todayWibDate()}
          records={reconcileRecords}
        />
      )}
      <SupplierPayablesClient
        payables={payables}
        canPay={hasPermission(payload, 'payable.pay')}
        canWaive={hasPermission(payload, 'payable.supplier_waive')}
        canCancelPayment={hasPermission(payload, 'payable.supplier_payment_cancel')}
        paymentMethods={methods}
        supplierCredits={supplierCredits}
        today={todayWibDate()}
        initialSearch={null}
        workScope={{ supplierId: supplier.id, supplierName: supplier.name, branchId, branchName }}
      />
    </div>
  )
}
