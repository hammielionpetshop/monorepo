import { redirect } from 'next/navigation'
import { getAuth, hasPermission } from '@/lib/authz'
import { todayWibDate } from '@/lib/payment-date'
import { db, paymentMethods, ne, asc } from '@/lib/db'
import { SupplierPayablesClient } from './_components/supplier-payables-client'
import { SupplierPayablesListGuide } from './_components/supplier-payables-guide'
import { loadSupplierPayables } from './_lib/load-supplier-payables'
import { SupplierReconcileToggle } from './_components/supplier-reconcile-toggle'
import { isSupplierReconcileEnabled, latestReconcileByPair } from '@/lib/services/supplier-reconcile'

export const dynamic = 'force-dynamic'

export default async function SupplierPayablesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const payload = await getAuth()
  if (!payload) redirect('/login')
  const { q } = await searchParams

  const { payables, supplierCredits } = await loadSupplierPayables(payload)

  const methods = await db
    .select({ id: paymentMethods.id, name: paymentMethods.name, type: paymentMethods.type })
    .from(paymentMethods)
    .where(ne(paymentMethods.type, 'DEBT'))
    .orderBy(asc(paymentMethods.id))

  const reconcileEnabled = await isSupplierReconcileEnabled()
  const reconcileByPair = reconcileEnabled ? Object.fromEntries(await latestReconcileByPair()) : undefined
  const canReconcile = hasPermission(payload, 'payable.reconcile')

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Hutang Supplier</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tagihan dari PO supplier yang sudah diterima. Catat setiap pembayaran ke supplier di sini
            {payload.branchScope === 'ALL' ? ' — seluruh cabang.' : ` — cabang ${payload.branchName}.`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <SupplierPayablesListGuide />
          {canReconcile && <SupplierReconcileToggle enabled={reconcileEnabled} />}
        </div>
      </div>
      <SupplierPayablesClient
        payables={payables}
        canPay={hasPermission(payload, 'payable.pay')}
        canWaive={hasPermission(payload, 'payable.supplier_waive')}
        canCancelPayment={hasPermission(payload, 'payable.supplier_payment_cancel')}
        paymentMethods={methods}
        supplierCredits={supplierCredits}
        today={todayWibDate()}
        initialSearch={q ?? null}
        reconcileByPair={reconcileByPair}
      />
    </div>
  )
}
