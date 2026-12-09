import Link from 'next/link'
import type { PositionStockLine, PositionSummary } from '@/lib/services/month-end-position'
import { SOURCE_COLOR, type StockSourceLine, type SupplierTotal } from '@/lib/services/month-end-position-sources'
import { ProductRows } from './product-rows'
import { formatNumber, formatRp } from './format'

/**
 * Isi Rincian Posisi (harta, kewajiban, catatan, stok per cabang). Dipakai halaman Rincian catatan tersimpan dan
 * Lihat Posisi Saat Ini, supaya keduanya selalu sama bentuknya.
 */
function Card({ label, amount, note, muted }: { label: string; amount: number; note: string; muted?: boolean }) {
  return (
    <div className={`rounded-lg border border-border bg-card px-4 py-3 ${muted ? 'opacity-70' : ''}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{formatRp(amount)}</div>
      <div className="text-xs text-muted-foreground">{note}</div>
    </div>
  )
}

export type PositionViewLine = Pick<
  PositionStockLine,
  'productId' | 'productName' | 'sku' | 'baseUomCode' | 'productActive' | 'qtyBase' | 'value' | 'qtyZeroCost' | 'qtyDisplay'
>

export type PositionViewSource = Pick<
  StockSourceLine, 'sourceKind' | 'supplierName' | 'sourceBranchName' | 'qtyBase' | 'value' | 'qtyDisplay'
>

function SupplierTotals({ totals, stockValue }: { totals: SupplierTotal[]; stockValue: number }) {
  const sum = (kind: SupplierTotal['kind']) => totals.filter((t) => t.kind === kind).reduce((a, t) => a + t.value, 0)
  const suppliers = totals.filter((t) => t.kind === 'SUPPLIER')
  const th = 'px-3 py-2 font-medium'
  const td = 'px-3 py-1.5'
  return (
    <details className="rounded-lg border border-border bg-card">
      <summary className="cursor-pointer px-4 py-3 text-sm">
        <span className="font-semibold">Nilai stok per supplier</span>{' '}
        <span className="text-muted-foreground">
          · {formatNumber(suppliers.length)} supplier {formatRp(sum('SUPPLIER'))} · kiriman cabang {formatRp(sum('BRANCH'))} ·
          tanpa asal {formatRp(sum('UNKNOWN'))} — klik untuk melihat
        </span>
      </summary>
      <div className="overflow-x-auto border-t border-border">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Asal stok</th>
              <th className={`${th} text-right`}>Baris produk × cabang</th>
              <th className={`${th} text-right`}>Nilai modal</th>
              <th className={`${th} text-right`}>Bagian</th>
            </tr>
          </thead>
          <tbody>
            {totals.map((t) => (
              <tr key={t.key} className={`border-b border-border last:border-0 ${t.kind === 'SUPPLIER' ? '' : 'text-muted-foreground'}`}>
                <td className={td}>{t.label}</td>
                <td className={`${td} text-right tabular-nums`}>{formatNumber(t.lines)}</td>
                <td className={`${td} text-right tabular-nums`}>{formatRp(t.value)}</td>
                <td className={`${td} text-right tabular-nums`}>
                  {stockValue > 0 ? `${((t.value / stockValue) * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : '-'}
                </td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className={td}>Total</td>
              <td className={td} />
              <td className={`${td} text-right tabular-nums`}>{formatRp(totals.reduce((a, t) => a + t.value, 0))}</td>
              <td className={td} />
            </tr>
          </tbody>
        </table>
        <p className="px-4 py-2 text-xs text-muted-foreground">
          Kiriman cabang = barang yang diterima dari cabang lain; supplier aslinya belum tercatat di kiriman. Tanpa asal =
          stok dari SO, penyesuaian, atau penerimaan lama yang tidak tercatat PO-nya.
        </p>
      </div>
    </details>
  )
}

export function PositionView({
  summary: s,
  basePath,
  branchId,
  search,
  products,
  sources,
  supplierTotals,
}: {
  summary: PositionSummary
  /** Alamat halaman ini tanpa ?branch=…, mis. /reports/month-end-position/12 */
  basePath: string
  branchId: number
  search: string
  /** Produk cabang terpilih yang cocok dengan pencarian, sudah urut nilai terbesar. */
  products: PositionViewLine[]
  /** Asal per produk cabang terpilih; null = catatan sebelum asal stok dicatat (migrasi 0088). */
  sources: Map<number, PositionViewSource[]> | null
  supplierTotals: SupplierTotal[] | null
}) {
  const branch = s.stock.branches.find((b) => b.branchId === branchId)
  const th = 'px-3 py-2 font-medium'

  return (
    <>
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
        {supplierTotals ? (
          <SupplierTotals totals={supplierTotals} stockValue={s.stock.value} />
        ) : (
          <p className="text-xs text-muted-foreground">
            Asal stok tidak tercatat (catatan sebelum fitur ini).
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {s.stock.branches.map((b) => (
            <Link
              key={b.branchId}
              href={`${basePath}?branch=${b.branchId}`}
              className={`rounded-md border px-3 py-1.5 text-sm ${b.branchId === branchId ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted'}`}
            >
              {b.name} <span className="tabular-nums text-muted-foreground">{formatRp(b.value)}</span>
            </Link>
          ))}
        </div>

        {branch && (
          <>
            <form className="flex gap-2" action={basePath}>
              <input type="hidden" name="branch" value={branchId} />
              <input
                name="q"
                defaultValue={search}
                placeholder="Cari nama produk atau SKU"
                className="w-72 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
              />
              <button type="submit" className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">Cari</button>
            </form>
            {sources && (
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                {([['SUPPLIER', 'Supplier'], ['BRANCH', 'Kiriman cabang'], ['UNKNOWN', 'Tanpa asal']] as const).map(([k, label]) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SOURCE_COLOR[k] }} aria-hidden="true" />
                    {label}
                  </span>
                ))}
                <span>· klik produk berpanah untuk melihat rincian asal</span>
              </div>
            )}
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className="w-full min-w-[880px] text-sm">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className={`${th} text-left`}>Produk</th>
                    <th className={`${th} text-left`}>SKU</th>
                    {sources && <th className={`${th} text-left`}>Asal</th>}
                    <th className={`${th} text-right`}>Jumlah</th>
                    <th className={`${th} text-right`}>Nilai modal</th>
                  </tr>
                </thead>
                <tbody>
                  <ProductRows products={products} sources={sources ? [...sources.entries()] : null} />
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  )
}
