import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getAuth } from '@/lib/authz'
import { db, monthEndPositions, users, desc, eq } from '@/lib/db'
import { MONTH_END_POSITION_ROLES } from '@/lib/month-end-position-time'
import type { PositionSummary } from '@/lib/services/month-end-position'
import { NewBadge } from '@/components/ui/new-badge'
import { CaptureButton } from './_components/capture-button'
import { MonthEndPositionGuide } from './_components/month-end-position-guide'
import { formatPositionDate, formatRp, formatTakenAt } from './_components/format'

export const dynamic = 'force-dynamic'

export default async function MonthEndPositionPage() {
  const payload = await getAuth()
  if (!payload) redirect('/login')
  if (!MONTH_END_POSITION_ROLES.includes(payload.role)) {
    return (
      <div className="p-6">
        <div className="rounded-md border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Posisi Akhir Bulan hanya bisa dilihat Owner dan GM.
        </div>
      </div>
    )
  }

  const rows = await db
    .select({
      id: monthEndPositions.id,
      positionDate: monthEndPositions.positionDate,
      kind: monthEndPositions.kind,
      takenAt: monthEndPositions.takenAt,
      takenByName: users.name,
      isLate: monthEndPositions.isLate,
      reason: monthEndPositions.reason,
      summary: monthEndPositions.summary,
    })
    .from(monthEndPositions)
    .leftJoin(users, eq(monthEndPositions.takenBy, users.id))
    .orderBy(desc(monthEndPositions.positionDate), desc(monthEndPositions.takenAt))

  const th = 'px-3 py-2 font-medium'
  const td = 'px-3 py-2 align-top'

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            Posisi Akhir Bulan <NewBadge feature="/reports/month-end-position" />
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Salinan stok semua cabang (jumlah &amp; nilai modal) serta piutang, hutang supplier, titipan, dan aset.
            Dicatat otomatis tiap <strong>tanggal 1 pukul 00.05 WIB</strong> sebagai posisi tutup tanggal terakhir bulan
            lalu. Catatan tidak bisa diubah atau dihapus.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <MonthEndPositionGuide />
          <CaptureButton />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
          Belum ada catatan. Catatan otomatis pertama dibuat <strong>1 Januari 2027 pukul 00.05 WIB</strong> untuk posisi
          31 Desember 2026.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="text-muted-foreground">
              <tr className="border-b border-border">
                <th className={`${th} text-left`}>Posisi per</th>
                <th className={`${th} text-left`}>Jenis</th>
                <th className={`${th} text-left`}>Dicatat</th>
                <th className={`${th} text-right`}>Nilai stok</th>
                <th className={`${th} text-right`}>Piutang konsumen luar</th>
                <th className={`${th} text-right`}>Hutang supplier</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const s = r.summary as PositionSummary
                return (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className={`${td} font-medium`}>{formatPositionDate(r.positionDate)}</td>
                    <td className={td}>
                      {r.kind === 'AUTOMATIC' ? (
                        <span className="rounded-md border border-green-500/20 bg-green-500/10 px-1.5 py-0.5 text-xs text-green-700">Otomatis</span>
                      ) : (
                        <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 text-xs text-blue-700">Manual</span>
                      )}
                      {r.isLate && <span className="ml-1 text-xs text-amber-700">terlambat</span>}
                      {r.reason && <span className="mt-1 block max-w-xs text-xs text-muted-foreground">{r.reason}</span>}
                    </td>
                    <td className={`${td} text-muted-foreground`}>
                      {formatTakenAt(r.takenAt)}
                      <span className="block text-xs">{r.takenByName ?? 'Sistem'}</span>
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{formatRp(s.stock.value)}</td>
                    <td className={`${td} text-right tabular-nums`}>{formatRp(s.receivables.external.amount)}</td>
                    <td className={`${td} text-right tabular-nums`}>{formatRp(s.supplierPayables.amount)}</td>
                    <td className={`${td} text-right`}>
                      <Link href={`/reports/month-end-position/${r.id}`} className="text-primary underline">Rincian</Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
