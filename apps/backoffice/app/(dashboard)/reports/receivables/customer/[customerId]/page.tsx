import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getAuth } from '@/lib/authz'
import { db, branches, customers, paymentMethods, customerDebts, customerDebtWriteOffs, customerDepositEntries, transactions, users, eq, and, isNull, desc } from '@/lib/db'
import { alias } from 'drizzle-orm/pg-core'
import { WRITE_OFF_ROLES } from '@/lib/services/debt-write-off-service'
import { loadReceivableRows, NO_BRANCH_PARAM } from '../../_lib/receivable-rows'
import type { ReceivableRow, PaymentMethod } from '../../_components/types'
import CustomerReceivableWorkClient, { type WriteOffEntry } from './_components/customer-receivable-work-client'
import type { DepositEntry } from './_components/customer-deposit-panel'
import { customerDepositBalance } from '@/lib/services/customer-deposit-service'

export const dynamic = 'force-dynamic'

const GLOBAL_ROLES = ['OWNER', 'GM']

export default async function CustomerReceivablePage({
  params,
  searchParams,
}: {
  params: Promise<{ customerId: string }>
  searchParams: Promise<{ branch?: string }>
}) {
  const payload = await getAuth()
  if (!payload) redirect('/login')

  const { customerId: rawId } = await params
  if (!/^\d+$/.test(rawId)) notFound()
  const customerId = Number(rawId)

  // User cabang selalu dikunci ke cabangnya sendiri, apa pun isi alamatnya.
  const isGlobal = GLOBAL_ROLES.includes(payload.role)
  const { branch: rawBranch } = await searchParams
  let branchId: number | null
  if (!isGlobal) {
    branchId = payload.branchId
  } else if (rawBranch === NO_BRANCH_PARAM) {
    branchId = null
  } else if (rawBranch && /^\d+$/.test(rawBranch)) {
    branchId = Number(rawBranch)
  } else {
    redirect('/reports/receivables')
  }

  const [customer] = await db
    .select({ id: customers.id, name: customers.name, code: customers.code, phone: customers.phone })
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1)
  if (!customer) notFound()

  let branchName = 'Tanpa Cabang'
  if (branchId !== null) {
    const [b] = await db.select({ name: branches.name }).from(branches).where(eq(branches.id, branchId)).limit(1)
    branchName = b?.name ?? `Cabang #${branchId}`
  }

  let rows: ReceivableRow[] = []
  let pmData: PaymentMethod[] = []
  let writeOffs: WriteOffEntry[] = []
  let depositEntries: DepositEntry[] = []
  let depositBalance = 0
  let error: string | null = null
  try {
    rows = await loadReceivableRows({ customerId, branch: branchId })
    pmData = await db
      .select({ id: paymentMethods.id, name: paymentMethods.name, type: paymentMethods.type })
      .from(paymentMethods)

    const creator = alias(users, 'creator')
    const voider = alias(users, 'voider')
    writeOffs = await db
      .select({
        id: customerDebtWriteOffs.id,
        kind: customerDebtWriteOffs.kind,
        amount: customerDebtWriteOffs.amount,
        reason: customerDebtWriteOffs.reason,
        createdAt: customerDebtWriteOffs.createdAt,
        createdByName: creator.name,
        voidedAt: customerDebtWriteOffs.voidedAt,
        voidedByName: voider.name,
        voidReason: customerDebtWriteOffs.voidReason,
        trxNumber: transactions.trxNumber,
        debtNote: customerDebts.note,
      })
      .from(customerDebtWriteOffs)
      .innerJoin(customerDebts, eq(customerDebts.id, customerDebtWriteOffs.debtId))
      .leftJoin(transactions, eq(transactions.id, customerDebts.transactionId))
      .leftJoin(creator, eq(creator.id, customerDebtWriteOffs.createdBy))
      .leftJoin(voider, eq(voider.id, customerDebtWriteOffs.voidedBy))
      .where(
        and(
          eq(customerDebtWriteOffs.customerId, customerId),
          branchId === null ? isNull(customerDebtWriteOffs.branchId) : eq(customerDebtWriteOffs.branchId, branchId)
        )
      )
      .orderBy(desc(customerDebtWriteOffs.createdAt), desc(customerDebtWriteOffs.id))

    // Deposit Pelanggan (Tahap 4a) hanya per cabang; piutang lama tanpa cabang tidak punya deposit.
    if (branchId !== null) {
      const depCreator = alias(users, 'dep_creator')
      const depVoider = alias(users, 'dep_voider')
      depositBalance = await customerDepositBalance(db, customerId, branchId)
      depositEntries = await db
        .select({
          id: customerDepositEntries.id,
          kind: customerDepositEntries.kind,
          amount: customerDepositEntries.amount,
          note: customerDepositEntries.note,
          paymentMethodName: paymentMethods.name,
          createdAt: customerDepositEntries.createdAt,
          createdByName: depCreator.name,
          voidedAt: customerDepositEntries.voidedAt,
          voidedByName: depVoider.name,
          voidReason: customerDepositEntries.voidReason,
        })
        .from(customerDepositEntries)
        .leftJoin(paymentMethods, eq(paymentMethods.id, customerDepositEntries.paymentMethodId))
        .leftJoin(depCreator, eq(depCreator.id, customerDepositEntries.createdBy))
        .leftJoin(depVoider, eq(depVoider.id, customerDepositEntries.voidedBy))
        .where(and(eq(customerDepositEntries.customerId, customerId), eq(customerDepositEntries.branchId, branchId)))
        .orderBy(desc(customerDepositEntries.createdAt), desc(customerDepositEntries.id))
    }
  } catch (e) {
    console.error('CustomerReceivablePage error:', e)
    error = 'Terjadi kesalahan saat mengambil data piutang'
  }

  return (
    <div className="p-6">
      <Link href="/reports/receivables" className="text-sm text-primary hover:underline">
        ← Kembali ke Laporan Piutang
      </Link>
      <div className="mt-2 mb-6">
        <h1 className="text-xl font-semibold text-foreground">Pelunasan Piutang — {customer.name}</h1>
        <p className="text-sm text-muted-foreground">
          {customer.code ? <span className="font-mono">{customer.code}</span> : null}
          {customer.code ? ' · ' : null}
          Cabang <span className="font-medium text-foreground">{branchName}</span>
          {' · '}
          <Link href={`/master-data/customers/${customer.id}`} className="text-primary hover:underline">
            Data pelanggan
          </Link>
        </p>
      </div>
      {error ? (
        <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-md text-sm">{error}</div>
      ) : (
        <CustomerReceivableWorkClient
          customerId={customer.id}
          customerName={customer.name}
          rows={rows}
          paymentMethods={pmData}
          writeOffs={writeOffs}
          canWriteOff={WRITE_OFF_ROLES.includes(payload.role)}
          branchId={branchId}
          depositBalance={depositBalance}
          depositEntries={depositEntries}
        />
      )}
    </div>
  )
}
