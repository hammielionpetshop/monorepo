import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getAuth } from '@/lib/authz'
import { MONTH_END_POSITION_ROLES } from '@/lib/month-end-position-time'
import { previewMonthEndPosition } from '@/lib/services/month-end-position'
import { groupSourcesByProduct, summarizeSources } from '@/lib/services/month-end-position-sources'
import { formatTakenAt } from '../_components/format'
import { PositionView } from '../_components/position-view'

export const dynamic = 'force-dynamic'

/** Lihat Posisi Saat Ini: hitungan yang sama dengan catatan, tetapi tidak disimpan (permintaan owner 2026-12-09). */
export default async function MonthEndPositionLivePage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; q?: string }>
}) {
  const payload = await getAuth()
  if (!payload) redirect('/login')
  if (!MONTH_END_POSITION_ROLES.includes(payload.role)) redirect('/reports/month-end-position')

  const query = await searchParams
  const now = new Date()
  const { summary, lines, sources } = await previewMonthEndPosition()
  const branchId = Number(query.branch) || summary.stock.branches[0]?.branchId || 0
  const search = query.q?.trim().toLowerCase() || ''
  const products = lines
    .filter((l) => l.branchId === branchId)
    .filter((l) => !search || l.productName.toLowerCase().includes(search) || (l.sku ?? '').toLowerCase().includes(search))
    .sort((a, b) => b.value - a.value)

  return (
    <div className="space-y-5 p-6">
      <div>
        <Link href="/reports/month-end-position" className="text-xs text-muted-foreground hover:text-foreground">
          ← Posisi Akhir Bulan
        </Link>
        <h1 className="text-2xl font-bold">Posisi Saat Ini</h1>
        <p className="text-sm text-muted-foreground">Dihitung {formatTakenAt(now)}.</p>
      </div>
      <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
        Hanya untuk dilihat — <strong>tidak disimpan</strong> dan tidak masuk daftar Posisi Akhir Bulan. Angka berubah
        setiap ada transaksi; muat ulang halaman untuk menghitung lagi.
      </div>
      <PositionView
        summary={summary}
        basePath="/reports/month-end-position/live"
        branchId={branchId}
        search={query.q?.trim() || ''}
        products={products}
        sources={groupSourcesByProduct(sources.filter((src) => src.branchId === branchId))}
        supplierTotals={summarizeSources(sources)}
      />
    </div>
  )
}
