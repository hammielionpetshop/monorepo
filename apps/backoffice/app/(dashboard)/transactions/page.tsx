import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyAccessToken } from '@/lib/auth'
import { db, branches, paymentMethods, customers, users, eq } from '@/lib/db'
import TransactionListClient from './_components/transaction-list-client'
import { getDeliverySettings } from '@/lib/delivery-method-server'
import { parseTransactionTiers } from '@/lib/transaction-tier-filter'
import { TransactionHistoryGuide } from './_components/transaction-history-guide'
import type { BranchOption } from './_components/types'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function TransactionsPage({ searchParams }: Props) {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessToken(token) : null
  if (!payload) redirect('/login')

  const sp = await searchParams
  const isPrivileged = ['OWNER', 'GM'].includes(payload.role)

  const page = Math.max(1, parseInt(String(sp.page ?? '1'), 10) || 1)
  const q = String(sp.q ?? '')
  const productQ = String(sp.productQ ?? '')
  const status = String(sp.status ?? '')
  const saleType = String(sp.saleType ?? '')
  const deliveryMethod = String(sp.deliveryMethod ?? '')
  const branchId = isPrivileged ? String(sp.branchId ?? '') : ''
  const cashierId = String(sp.cashierId ?? '')
  const dateFrom = String(sp.dateFrom ?? '')
  const dateTo = String(sp.dateTo ?? '')
  const customerId = String(sp.customerId ?? '')
  const customerQ = String(sp.customerQ ?? '')
  const paymentMethodId = String(sp.paymentMethodId ?? '')
  const suspectDouble = sp.suspectDouble === '1'
  const tiers = (parseTransactionTiers(String(sp.tiers ?? '')) ?? []).join(',')
  const tierOnly = tiers !== '' && sp.tierOnly === '1'
  // Nomor nota yang langsung dibuka detailnya saat halaman dibuka dari tautan "Nota Asal"
  // di Riwayat Pelunasan (tab baru). Modalnya memuat detailnya sendiri lewat API.
  const trx = String(sp.trx ?? '')

  let customerName = ''
  const customerIdNum = parseInt(customerId, 10)
  if (customerId && !isNaN(customerIdNum)) {
    const found = await db
      .select({ name: customers.name })
      .from(customers)
      .where(eq(customers.id, customerIdNum))
      .limit(1)
    customerName = found[0]?.name ?? ''
  }

  const deliverySettings = await getDeliverySettings()

  const [branchOptions, paymentMethodOptions, cashierOptions] = await Promise.all([
    isPrivileged
      ? db
          .select({ id: branches.id, name: branches.name })
          .from(branches)
          .where(eq(branches.isActive, true))
          .orderBy(branches.name)
      : Promise.resolve([] as BranchOption[]),
    db
      .select({ id: paymentMethods.id, name: paymentMethods.name })
      .from(paymentMethods)
      .orderBy(paymentMethods.name),
    db
      .select({ id: users.id, name: users.name, isActive: users.isActive })
      .from(users)
      .orderBy(users.name, users.id),
  ])

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Riwayat Transaksi</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Daftar semua transaksi penjualan beserta status dan aksi void.
          </p>
        </div>
        <TransactionHistoryGuide />
      </div>
      <TransactionListClient
        branches={branchOptions}
        cashiers={cashierOptions}
        paymentMethodsList={paymentMethodOptions}
        isPrivileged={isPrivileged}
        canBulkSale={['OWNER', 'GM', 'MANAGER'].includes(payload.role)}
        initialPage={page}
        initialQ={q}
        initialProductQ={productQ}
        initialStatus={status}
        initialSaleType={saleType}
        initialDeliveryMethod={deliveryMethod}
        showDelivery={deliverySettings.required}
        initialBranchId={branchId}
        initialCashierId={cashierId}
        initialDateFrom={dateFrom}
        initialDateTo={dateTo}
        initialCustomerId={customerId}
        initialCustomerName={customerName}
        initialCustomerQ={customerQ}
        initialPaymentMethodId={paymentMethodId}
        initialSuspectDouble={suspectDouble}
        initialTiers={tiers}
        initialTierOnly={tierOnly}
        initialTrx={trx}
      />
    </div>
  )
}
