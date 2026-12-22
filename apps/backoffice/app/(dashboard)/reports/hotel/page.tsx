import { redirect } from 'next/navigation'
import { getAuth, hasPermission, scopeFilter } from '@/lib/authz'
import { db, branches, hotelStays, eq } from '@/lib/db'
import { listActiveHotelStays, listBilledHotelStays, listCancelledHotelStays } from '@/lib/services/hotel-report-service'
import { wibDayStart } from '@/lib/grooming-order-http'
import { addDays } from '@/lib/hotel-stay-rules'
import { isCalendarDay } from '@/lib/discount-history'
import { todayWibDate } from '@/lib/payment-date'
import { NewBadge } from '@/components/ui/new-badge'
import { HotelReportClient, type HotelReportFilterValues } from './_components/hotel-report-client'
import { HotelReportGuide } from './_components/hotel-report-guide'

export const dynamic = 'force-dynamic'

// Hak akses sama dengan Riwayat Grooming & Bonus: grooming.report.view (Owner/GM/Manager).

async function loadReport(payload: NonNullable<Awaited<ReturnType<typeof getAuth>>>, values: HotelReportFilterValues) {
  const common = {
    branchScope: scopeFilter(payload, hotelStays.branchId),
    branchId: values.branchId ? Number(values.branchId) : undefined,
    q: values.q || undefined,
  }
  const period = { from: wibDayStart(values.startDate) as Date, to: wibDayStart(addDays(values.endDate, 1)) as Date }
  const payment = values.payment === 'LUNAS' || values.payment === 'BELUM' ? values.payment : undefined
  const [billed, active, cancelled, branchOptions] = await Promise.all([
    listBilledHotelStays({ ...common, ...period, payment }),
    listActiveHotelStays(common),
    listCancelledHotelStays({ ...common, ...period }),
    payload.branchScope === 'ALL'
      ? db.select({ id: branches.id, name: branches.name }).from(branches).where(eq(branches.isActive, true)).orderBy(branches.name)
      : [],
  ])
  return { billed, active, cancelled, branchOptions }
}

export default async function HotelReportPage({ searchParams }: { searchParams: Promise<Partial<HotelReportFilterValues>> }) {
  const payload = await getAuth()
  if (!payload) redirect('/login')
  if (!hasPermission(payload, 'grooming.report.view')) {
    return (
      <div className="p-6">
        <div className="rounded-md border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Anda belum punya izin melihat Riwayat Hotel Kucing. Bila izinnya baru diberikan, keluar lalu masuk lagi.
        </div>
      </div>
    )
  }

  const isGlobal = payload.branchScope === 'ALL'
  const params = await searchParams
  // Bawaan: bulan berjalan.
  const endDate = isCalendarDay(params.endDate) ? params.endDate : todayWibDate()
  const startDate = isCalendarDay(params.startDate) ? params.startDate : `${endDate.slice(0, 8)}01`
  const values: HotelReportFilterValues = {
    startDate: startDate <= endDate ? startDate : endDate,
    endDate,
    branchId: isGlobal && /^\d+$/.test(params.branchId ?? '') ? (params.branchId as string) : '',
    payment: params.payment === 'LUNAS' || params.payment === 'BELUM' ? params.payment : '',
    q: (params.q ?? '').trim().slice(0, 100),
  }

  let report: Awaited<ReturnType<typeof loadReport>> | null = null
  try {
    report = await loadReport(payload, values)
  } catch (e) {
    console.error('HotelReportPage error:', e)
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Riwayat Hotel Kucing <NewBadge feature="/reports/hotel" />
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isGlobal ? 'Semua cabang. ' : 'Cabang Anda. '}
            Pendapatan titip kucing menurut tanggal nota, sesudah diskon dan retur. Halaman ini hanya membaca nota.
          </p>
        </div>
        <HotelReportGuide />
      </div>
      {report ? (
        <HotelReportClient
          filters={values} billed={report.billed} active={report.active} cancelled={report.cancelled} branches={report.branchOptions}
        />
      ) : (
        <div className="rounded-md border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Terjadi kesalahan saat mengambil riwayat hotel. Muat ulang halaman ini.
        </div>
      )}
    </div>
  )
}
