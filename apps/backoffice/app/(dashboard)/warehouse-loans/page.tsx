import { getAuth, hasPermission } from '@/lib/authz'
import { db, branches, cashFlowCategories, expenseCategories, paymentMethods, eq, asc, notInArray } from '@/lib/db'
import { NewBadge } from '@/components/ui/new-badge'
import { todayWibDate } from '@/lib/payment-date'
import { NON_COST_REPORT_KIND, getSpecialExpenseSettings, listBarters, listLoans } from '@/lib/services/special-expense-service'
import { SPECIAL_EXPENSE_EDITOR_ROLES } from '@/lib/services/special-expense-rules'
import WarehouseLoansClient from './_components/warehouse-loans-client'

export const dynamic = 'force-dynamic'

const TABS = ['loans', 'barter', 'settings'] as const

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

const isDate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)

export default async function WarehouseLoansPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; from?: string; to?: string }>
}) {
  const payload = await getAuth()
  if (!payload || !hasPermission(payload, 'shift.deposit.verify')) {
    return (
      <div className="p-6">
        <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-md text-sm">
          Halaman ini hanya untuk Owner, GM, dan Finance.
        </div>
      </div>
    )
  }

  const sp = await searchParams
  const tab = (TABS as readonly string[]).includes(sp.tab ?? '') ? (sp.tab as (typeof TABS)[number]) : 'loans'
  const today = todayWibDate()
  const to = isDate(sp.to) ? sp.to : today
  const from = isDate(sp.from) ? sp.from : shiftDate(to, -30)
  const branchId = payload.branchScope === 'ALL' ? null : payload.branchId

  let data: {
    settings: Awaited<ReturnType<typeof getSpecialExpenseSettings>>
    loans: Awaited<ReturnType<typeof listLoans>>
    barters: Awaited<ReturnType<typeof listBarters>>
    categories: { id: number; name: string; isActive: boolean; linked: boolean }[]
    branches: { id: number; name: string }[]
    methods: { id: number; name: string }[]
  } | null = null
  try {
    const settings = await getSpecialExpenseSettings()
    const [loans, barters, categoryRows, branchRows, methods] = await Promise.all([
      listLoans({ branchId, settings }),
      listBarters({ branchId, from, to, settings }),
      db.select({ id: expenseCategories.id, name: expenseCategories.name, isActive: expenseCategories.isActive, linkedId: cashFlowCategories.id, reportKind: cashFlowCategories.reportKind })
        .from(expenseCategories)
        .leftJoin(cashFlowCategories, eq(cashFlowCategories.id, expenseCategories.cashFlowCategoryId))
        .orderBy(asc(expenseCategories.name)),
      db.select({ id: branches.id, name: branches.name }).from(branches).where(eq(branches.isActive, true)).orderBy(asc(branches.name)),
      db.select({ id: paymentMethods.id, name: paymentMethods.name }).from(paymentMethods)
        .where(notInArray(paymentMethods.type, ['CASH', 'DEBT'])).orderBy(asc(paymentMethods.name)),
    ])
    data = {
      settings,
      loans,
      barters,
      categories: categoryRows.map((c) => ({ id: c.id, name: c.name, isActive: c.isActive, linked: c.linkedId != null && c.reportKind !== NON_COST_REPORT_KIND })),
      branches: branchRows,
      methods,
    }
  } catch (e) {
    console.error('WarehouseLoansPage error:', e)
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">Pinjaman Gudang & Barter <NewBadge feature="/warehouse-loans" /></h1>
        <p className="text-sm text-muted-foreground mt-0.5 max-w-3xl">
          Uang laci kasir yang keluar tetapi <strong>bukan biaya toko</strong>. <strong>Pinjaman</strong>: uang laci dipakai
          membayar supplier untuk cabang lain (mis. PO Gudang); dianggap <strong>lunas otomatis</strong> saat setoran yang
          memuat shift itu diverifikasi. <strong>Barter Cash</strong>: orang mentransfer ke rekening toko lalu mengambil tunai
          dari laci — uang hanya pindah dari laci ke rekening.
        </p>
      </div>
      {!data ? (
        <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-md text-sm">
          Terjadi kesalahan saat memuat halaman
        </div>
      ) : (
        <WarehouseLoansClient
          initialTab={tab}
          from={from}
          to={to}
          settings={data.settings}
          loans={data.loans}
          barters={data.barters}
          categories={data.categories}
          branches={data.branches}
          paymentMethods={data.methods}
          canEdit={SPECIAL_EXPENSE_EDITOR_ROLES.includes(payload.role)}
        />
      )}
    </div>
  )
}
