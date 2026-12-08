import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getAuth } from '@/lib/authz'
import { db, monthEndPositions, monthEndPositionStocks, users, and, desc, eq, ilike, or } from '@/lib/db'
import { MONTH_END_POSITION_ROLES } from '@/lib/month-end-position-time'
import type { PositionSummary } from '@/lib/services/month-end-position'
import { formatNumber, formatPositionDate, formatRp, formatTakenAt } from '../_components/format'

export const dynamic = 'force-dynamic'

function Card({ label, amount, note, muted }: { label: string; amount: number; note: string; muted?: boolean }) {
  return (
    <div className={`rounded-lg border border-border bg-card px-4 py-3 ${muted ? 'opacity-70' : ''}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{formatRp(amount)}</div>
      <div className="text-xs text-muted-foreground">{note}</div>
    </div>
  )
}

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
    })
    .from(monthEndPositions)
    .leftJoin(users, eq(monthEndPositions.takenBy, users.id))
    .where(eq(monthEndPositions.id, id))
  if (!position) notFound()

  const s = position.summary as PositionSummary
  const branchId = Number(query.branch) || s.stock.branches[0]?.branchId || 0
  const branch = s.stock.branches.find((b) => b.branchId === branchId)
  const search = query.q?.trim() || ''
  const pattern = search ? `%${search.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%` : null

  const products = branch
    ? await db
        .select()
        .from(monthEndPositionStocks)
        .where(and(
          eq(monthEndPositionStocks.positionId, id),
          eq(monthEndPositionStocks.branchId, branchId),
          pattern ? or(ilike(monthEndPositionStocks.productName, pattern), ilike(monthEndPositionStocks.sku, pattern)) : undefined,
        ))
        .orderBy(desc(monthEndPositionStocks.value))
    : []

  const th = 'px-3 py-2 font-medium'
  const td = 'px-3 py-1.5'

  return (
    <div className="space-y-5 p-6">
      <div>
        <Link href="/reports/month-end-position" className="text-xs text-muted-foreground hover:text-foreground">
          ← Posisi Akhir Bulan
        </Link>
        <h1 className="text-2xl font-bold">Posisi per {formatPositionDate(position.positionDate)}</h1>
        <p className="text-sm text-muted-foreground">
          {position.kind === 'AUTOMATIC' ? 'Otomatis' : 'Manual'} · dicatat {formatTakenAt(position.takenAt)} oleh{' '}
          {position.takenByName ?? 'Sistem'}
          {position.isLate && <span className="text-amber-700"> · terlambat (server baru menyala sesudah 01.00 WIB; angka bisa sudah memuat transaksi pagi)</span>}
        </p>
        {position.reason && <p className="text-sm">Alasan: {position.reason}</p>}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Harta</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="Nilai stok semua cabang" amount={s.stock.value}
            note={`${formatNumber(s.stock.lines)} baris produk × cabang${s.stock.zeroCostLines ? ` · ${formatNumber(s.stock.zeroCostLines)} baris ada modal 0` : ''}`} />
          <Card label="Barang di jalan (antar cabang)" amount={s.inTransit.amount} note={`${formatNumber(s.inTransit.count)} kiriman belum diterima`} />
          <Card label="Piutang konsumen luar" amount={s.receivables.external.amount} note={`${formatNumber(s.receivables.external.count)} nota belum lunas`} />
          <Card label="Saldo lebih di supplier" amount={s.supplierCredit.amount} note={`${formatNumber(s.supplierCredit.count)} supplier`} />
          <Card label="Aset dipakai (harga beli)" amount={s.fixedAssets.amount} note={`${formatNumber(s.fixedAssets.count)} aset · nilai buku dihitung di Finance`} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Kewajiban</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="Hutang supplier" amount={s.supplierPayables.amount}
            note={`${formatNumber(s.supplierPayables.count)} tagihan · ${formatNumber(s.supplierPayables.suppliers)} supplier`} />
          <Card label="Titipan/deposit pelanggan" amount={s.customerDeposits.amount} note={`${formatNumber(s.customerDeposits.count)} saldo pelanggan`} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Catatan (tidak dihitung)</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card muted label="Piutang antar cabang sendiri" amount={s.receivables.internal.amount}
            note={`${formatNumber(s.receivables.internal.count)} nota · bukan harta, hanya pindah kantong`} />
          <Card muted label="Utang stok terbuka" amount={s.stockShortfalls.amount}
            note={`${formatNumber(s.stockShortfalls.count)} catatan · barang terjual saat stok sistem kosong`} />
          <Card muted label="Stok produk nonaktif" amount={s.stock.inactiveValue} note="sudah termasuk di Nilai stok" />
        </div>
        <p className="text-xs text-muted-foreground">
          Uang di kas &amp; bank, setoran yang belum masuk, dan gaji yang belum dibayar tidak disalin di sini; web Finance
          menghitungnya untuk tanggal mana pun.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Stok per cabang</h2>
        <div className="flex flex-wrap gap-2">
          {s.stock.branches.map((b) => (
            <Link
              key={b.branchId}
              href={`/reports/month-end-position/${id}?branch=${b.branchId}`}
              className={`rounded-md border px-3 py-1.5 text-sm ${b.branchId === branchId ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted'}`}
            >
              {b.name} <span className="tabular-nums text-muted-foreground">{formatRp(b.value)}</span>
            </Link>
          ))}
        </div>

        {branch && (
          <>
            <form className="flex gap-2" action={`/reports/month-end-position/${id}`}>
              <input type="hidden" name="branch" value={branchId} />
              <input
                name="q"
                defaultValue={search}
                placeholder="Cari nama produk atau SKU"
                className="w-72 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
              />
              <button type="submit" className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">Cari</button>
            </form>
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className={`${th} text-left`}>Produk</th>
                    <th className={`${th} text-left`}>SKU</th>
                    <th className={`${th} text-right`}>Jumlah (satuan terkecil)</th>
                    <th className={`${th} text-right`}>Nilai modal</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id} className="border-b border-border last:border-0">
                      <td className={td}>
                        {p.productName}
                        {!p.productActive && <span className="ml-1 text-xs text-muted-foreground">(nonaktif)</span>}
                        {p.qtyZeroCost > 0 && (
                          <span className="block text-xs text-amber-700">{formatNumber(p.qtyZeroCost)} {p.baseUomCode} bermodal 0</span>
                        )}
                      </td>
                      <td className={`${td} text-muted-foreground`}>{p.sku ?? '-'}</td>
                      <td className={`${td} text-right tabular-nums`}>{formatNumber(p.qtyBase)} {p.baseUomCode}</td>
                      <td className={`${td} text-right tabular-nums`}>{formatRp(p.value)}</td>
                    </tr>
                  ))}
                  {products.length === 0 && (
                    <tr><td colSpan={4} className={`${td} text-center text-muted-foreground`}>Tidak ada produk yang cocok.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
