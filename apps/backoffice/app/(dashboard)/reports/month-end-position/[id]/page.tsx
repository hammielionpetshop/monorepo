import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getAuth } from '@/lib/authz'
import {
  db, monthEndPositions, monthEndPositionStocks, monthEndPositionCancellations, products as productsTable, users,
  and, desc, eq, ilike, or,
} from '@/lib/db'
import { alias } from 'drizzle-orm/pg-core'
import { MONTH_END_POSITION_ROLES } from '@/lib/month-end-position-time'
import { loadProductUnits, type PositionSummary } from '@/lib/services/month-end-position'
import { formatPositionQty } from '@/lib/services/month-end-position-qty'
import { formatPositionDate, formatTakenAt } from '../_components/format'
import { PositionView } from '../_components/position-view'
import { CancelPositionButton } from '../_components/cancel-button'

export const dynamic = 'force-dynamic'

const cancelUsers = alias(users, 'cancel_users')

export default async function MonthEndPositionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ branch?: string; q?: string }>
}) {
  const payload = await getAuth()
  if (!payload) redirect('/login')
  if (!MONTH_END_POSITION_ROLES.includes(payload.role)) redirect('/reports/month-end-position')

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const query = await searchParams

  const [position] = await db
    .select({
      positionDate: monthEndPositions.positionDate,
      kind: monthEndPositions.kind,
      takenAt: monthEndPositions.takenAt,
      takenByName: users.name,
      isLate: monthEndPositions.isLate,
      reason: monthEndPositions.reason,
      summary: monthEndPositions.summary,
      cancelledAt: monthEndPositionCancellations.cancelledAt,
      cancelReason: monthEndPositionCancellations.reason,
      cancelledByName: cancelUsers.name,
    })
    .from(monthEndPositions)
    .leftJoin(users, eq(monthEndPositions.takenBy, users.id))
    .leftJoin(monthEndPositionCancellations, eq(monthEndPositionCancellations.positionId, monthEndPositions.id))
    .leftJoin(cancelUsers, eq(monthEndPositionCancellations.cancelledBy, cancelUsers.id))
    .where(eq(monthEndPositions.id, id))
  if (!position) notFound()

  const s = position.summary as PositionSummary
  const branchId = Number(query.branch) || s.stock.branches[0]?.branchId || 0
  const search = query.q?.trim() || ''
  const pattern = search ? `%${search.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%` : null

  const rows = s.stock.branches.some((b) => b.branchId === branchId)
    ? await db
        .select({ line: monthEndPositionStocks, baseUomId: productsTable.baseUomId })
        .from(monthEndPositionStocks)
        .leftJoin(productsTable, eq(productsTable.id, monthEndPositionStocks.productId))
        .where(and(
          eq(monthEndPositionStocks.positionId, id),
          eq(monthEndPositionStocks.branchId, branchId),
          pattern ? or(ilike(monthEndPositionStocks.productName, pattern), ilike(monthEndPositionStocks.sku, pattern)) : undefined,
        ))
        .orderBy(desc(monthEndPositionStocks.value))
    : []

  // Catatan sebelum migrasi 0087 belum menyimpan satuan besar → dihitung dengan isi per satuan saat ini.
  const missing = rows.filter((r) => !r.line.qtyDisplay)
  const units = missing.length
    ? await loadProductUnits(db, missing.map((r) => ({ productId: r.line.productId, baseUomId: r.baseUomId, baseUomCode: r.line.baseUomCode })))
    : new Map()
  const products = rows.map(({ line }) => ({
    ...line,
    qtyDisplay: line.qtyDisplay ?? formatPositionQty(line.qtyBase, units.get(line.productId) ?? []),
  }))
  const cancelled = position.cancelledAt != null

  return (
    <div className="space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/reports/month-end-position" className="text-xs text-muted-foreground hover:text-foreground">
            ← Posisi Akhir Bulan
          </Link>
          <h1 className={`text-2xl font-bold ${cancelled ? 'text-muted-foreground line-through' : ''}`}>
            Posisi per {formatPositionDate(position.positionDate)}
          </h1>
          <p className="text-sm text-muted-foreground">
            {position.kind === 'AUTOMATIC' ? 'Otomatis' : 'Manual'} · dicatat {formatTakenAt(position.takenAt)} oleh{' '}
            {position.takenByName ?? 'Sistem'}
            {position.isLate && <span className="text-amber-700"> · terlambat (server baru menyala sesudah 01.00 WIB; angka bisa sudah memuat transaksi pagi)</span>}
          </p>
          {position.reason && <p className="text-sm">Alasan: {position.reason}</p>}
        </div>
        {position.kind === 'MANUAL' && !cancelled && <CancelPositionButton positionId={id} />}
      </div>

      {cancelled && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm">
          <strong className="text-destructive">Dibatalkan</strong> {formatTakenAt(position.cancelledAt!)} oleh{' '}
          {position.cancelledByName ?? '-'} · Alasan: {position.cancelReason}
          <span className="block text-xs text-muted-foreground">
            Catatan ini tetap disimpan untuk jejak, tetapi tidak dipakai sebagai patokan.
          </span>
        </div>
      )}

      <PositionView
        summary={s}
        basePath={`/reports/month-end-position/${id}`}
        branchId={branchId}
        search={search}
        products={products}
      />
    </div>
  )
}
