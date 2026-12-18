'use client'

import { useState } from 'react'
import { formatRupiah } from '@petshop/shared'
import { NewBadge } from '@/components/ui/new-badge'
import { PERIOD_RANGES } from '@/lib/date-ranges'
import { buildDriverMoneyReport, paidGroups, settlementTotals } from '@/lib/driver-money-summary'
import type { ReceivedReceipt } from '@/lib/services/driver-money'

// Laporan uang driver (paling atas tab Uang Driver) + kalimat "utang toko yang dibayar" per nomor UD.
// Usulan tampilan disetujui owner 2026-12-18. Bila susunannya diubah, ubah juga contoh di driver-money-guide.tsx.

const GREEN = 'text-green-700 dark:text-green-400'
const card = 'rounded-lg border border-border bg-background p-4'
const label = 'text-xs font-semibold tracking-wide text-muted-foreground'
const SUMMARY_PERIODS = PERIOD_RANGES.filter((r) => ['Minggu Ini', 'Bulan Ini', 'Bulan Lalu'].includes(r.label))

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })
const pct = (part: number, whole: number) => `${whole > 0 ? (part / whole) * 100 : 0}%`
const joinAnd = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} dan ${xs[xs.length - 1]}`

function Swatch({ color }: { color: string }) {
  return <span aria-hidden="true" className={`mt-1 inline-block h-3.5 w-3.5 shrink-0 rounded-sm ${color}`} />
}

/** Uang driver yang sudah diterima pada periode Filter: dibagi ke mana, dan utang toko mana yang otomatis dibayar. */
export function DriverMoneyReport({ receipts, period, from, to, onPeriod }: {
  receipts: ReceivedReceipt[]; period: string; from: string; to: string; onPeriod: (from: string, to: string) => void
}) {
  const { total, drivers, debts } = buildDriverMoneyReport(receipts)
  const th = 'px-3 py-2 font-medium text-left'
  const thr = 'px-3 py-2 font-medium text-right'
  return (
    <section aria-label="Laporan uang driver" className="space-y-5 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Laporan uang driver <NewBadge feature="fitur/uang-driver-pelunasan" /></p>
          <h2 className="text-2xl font-bold">{period.charAt(0).toUpperCase() + period.slice(1)}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {SUMMARY_PERIODS.map((r) => {
            const { start, end } = r.getRange()
            const on = from === start && to === end
            return (
              <button key={r.label} type="button" aria-pressed={on} onClick={() => onPeriod(start, end)}
                className={`rounded-md border px-4 py-2 text-sm ${on ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-border hover:bg-muted'}`}>
                {r.label}
              </button>
            )
          })}
        </div>
      </div>

      {total.receipts === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada uang driver yang diterima pada periode ini. Pilih periode lain di atas atau di Filter.</p>
      ) : <>
        <div className={card}>
          <p className="text-base">Uang yang sudah diserahkan driver dan diterima kantor</p>
          <p className="mt-1 text-4xl font-bold tabular-nums">{formatRupiah(total.received)}</p>
          <div aria-hidden="true" className="mt-4 flex h-5 overflow-hidden rounded-md bg-muted">
            <div className="bg-green-600" style={{ width: pct(total.settled, total.received) }} />
            <div className="bg-green-300" style={{ width: pct(total.cashToFinance - total.settled, total.received) }} />
            <div className="bg-amber-500" style={{ width: pct(total.cashToBranch, total.received) }} />
            <div className="bg-blue-400" style={{ width: pct(total.transfer, total.received) }} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Uang ini dibagi ke 3 tempat:</p>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className={`${card} space-y-3`}>
            <p className={label}>1 · MASUK KAS KANTOR</p>
            <p className="text-2xl font-bold tabular-nums">{formatRupiah(total.cashToFinance)}</p>
            <p className="text-sm">Disimpan Finance di Tempat Uang kantor. Sistem langsung memakainya untuk membayar utang toko.</p>
            <div className="space-y-3 border-t border-border pt-3">
              <div className="flex gap-2">
                <Swatch color="bg-green-600" />
                <div>
                  <p className="text-sm">Dipakai bayar utang toko <strong>(otomatis)</strong></p>
                  <p className={`text-xl font-bold tabular-nums ${GREEN}`}>{formatRupiah(total.settled)}</p>
                  <p className="text-xs text-muted-foreground">{total.bills} utang dibayar · rinciannya di bawah</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Swatch color="bg-green-300" />
                <div>
                  <p className="text-sm">Tetap di kas</p>
                  <p className="text-xl font-bold tabular-nums">{formatRupiah(total.cashToFinance - total.settled)}</p>
                  <p className="text-xs text-muted-foreground">tokonya sedang tidak punya utang</p>
                </div>
              </div>
            </div>
          </div>
          <div className={`${card} space-y-3`}>
            <p className={label}>2 · DISERAHKAN KE KASIR TOKO</p>
            <p className="flex items-center gap-2 text-2xl font-bold tabular-nums"><Swatch color="bg-amber-500" />{formatRupiah(total.cashToBranch)}</p>
            <p className="text-sm">Uangnya dibawa ke laci kasir toko pemilik nota.</p>
            <p className="border-t border-border pt-3 text-sm text-muted-foreground">Utang toko dibayar <strong className="text-foreground">nanti</strong>, saat setoran kasir itu diperiksa di tab Menunggu Verifikasi.</p>
          </div>
          <div className={`${card} space-y-3`}>
            <p className={label}>3 · TRANSFER KE REKENING</p>
            <p className="flex items-center gap-2 text-2xl font-bold tabular-nums"><Swatch color="bg-blue-400" />{formatRupiah(total.transfer)}</p>
            <p className="text-sm">Toko membayar lewat transfer, bukan uang tunai.</p>
            <p className="border-t border-border pt-3 text-sm text-muted-foreground">Utang toko dibayar <strong className="text-foreground">nanti</strong>, saat transfernya dicek di tab Non-tunai.</p>
          </div>
        </div>

        {total.shortfall > 0 && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
            Uang kurang dari driver: <strong>{formatRupiah(total.shortfall)}</strong>
            {` (${drivers.filter((d) => d.shortfall > 0).map((d) => d.name).join(', ')})`}. Sudah tercatat di HRIS untuk ditagih. Tidak termasuk angka di atas.
          </p>
        )}

        <div className="space-y-2">
          <h3 className="text-lg font-bold">Utang toko yang dibayar dari uang driver</h3>
          <p className="text-sm text-muted-foreground">
            Utang muncul saat satu toko menerima kiriman barang dari toko lain atau dari Gudang. Begitu uang driver masuk kas kantor,
            sistem membayar utang yang <strong className="text-foreground">paling lama dulu</strong>.
          </p>
          {debts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada utang yang dibayar pada periode ini.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className={th}>Tanggal</th><th className={th}>Siapa bayar ke siapa</th><th className={th}>Untuk kiriman barang</th>
                    <th className={th}>Uangnya dari</th><th className={thr}>Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {debts.map((d) => (
                    <tr key={d.key} className="border-b border-border align-top">
                      <td className="px-3 py-2 whitespace-nowrap">{shortDate(d.date)}</td>
                      <td className="px-3 py-2">
                        {d.forwarded
                          ? <><strong>{d.payer}</strong> meneruskan ke <strong>{d.creditor}</strong><span className="block text-xs text-muted-foreground">uang yang sama, tidak dijumlah lagi</span></>
                          : <><strong>{d.payer}</strong> membayar ke <strong>{d.creditor}</strong></>}
                      </td>
                      <td className="px-3 py-2">
                        {d.ibtDate ? `Kiriman ${shortDate(d.ibtDate)}` : 'Kiriman barang'}
                        {d.ibtNumber && <span className="block text-xs text-muted-foreground">{d.ibtNumber}</span>}
                      </td>
                      <td className="px-3 py-2">{d.driver}<span className="block text-xs text-muted-foreground">{d.receiptNumber}</span></td>
                      <td className={`px-3 py-2 text-right font-semibold tabular-nums ${d.forwarded ? 'text-muted-foreground' : GREEN}`}>{formatRupiah(d.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-muted/50 font-bold">
                  <tr>
                    <td className="px-3 py-2" />
                    <th scope="row" className="px-3 py-2 text-left">Jumlah dibayar otomatis</th>
                    <td className="px-3 py-2" /><td className="px-3 py-2" />
                    <td className={`px-3 py-2 text-right tabular-nums ${GREEN}`}>{formatRupiah(total.settled)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Jumlah ini sama dengan angka hijau di atas. Utang yang sama terlihat di Pembelian › Hutang Piutang Internal dengan tulisan <strong>Dari uang driver</strong>.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-bold">Per driver</h3>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className={th}>Driver</th><th className={thr}>Uang diserahkan</th><th className={thr}>Masuk kas kantor</th>
                  <th className={thr}>Dipakai bayar utang</th><th className={thr}>Ke kasir toko</th><th className={thr}>Transfer</th>
                </tr>
              </thead>
              <tbody>
                {drivers.map((d) => (
                  <tr key={d.name} className="border-b border-border align-top">
                    <th scope="row" className="px-3 py-2 text-left font-semibold">
                      {d.name}
                      {d.shortfall > 0 && <span className="block text-xs font-normal text-amber-700 dark:text-amber-300">kurang {formatRupiah(d.shortfall)}</span>}
                    </th>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatRupiah(d.received)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(d.cashToFinance)}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${GREEN}`}>{formatRupiah(d.settled)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(d.cashToBranch)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(d.transfer)}</td>
                  </tr>
                ))}
              </tbody>
              {drivers.length > 1 && (
                <tfoot className="bg-muted/50 font-bold">
                  <tr>
                    <th scope="row" className="px-3 py-2 text-left">Jumlah</th>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(total.received)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(total.cashToFinance)}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${GREEN}`}>{formatRupiah(total.settled)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(total.cashToBranch)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(total.transfer)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </>}

      <details className="rounded-lg border border-border bg-background">
        <summary className="cursor-pointer px-4 py-2 text-sm font-semibold">Arti kata</summary>
        <div className="grid grid-cols-1 gap-2 border-t border-border px-4 py-3 text-sm md:grid-cols-2">
          <p><strong>Utang toko</strong>: toko yang menerima kiriman barang dari toko lain atau Gudang wajib membayar barang itu.</p>
          <p><strong>Otomatis</strong>: tidak ada orang yang menekan tombol bayar. Sistem membayar sendiri begitu uang masuk kas kantor.</p>
          <p><strong>Tetap di kas</strong>: uang toko yang sedang tidak punya utang. Uangnya tetap di Tempat Uang kantor.</p>
          <p><strong>UD-…</strong>: nomor bukti setiap kali Finance menerima uang dari driver.</p>
        </div>
      </details>
    </section>
  )
}

/** Isi kolom "Utang toko yang dibayar" untuk satu nomor UD, dalam kalimat. */
export function ReceiptStory({ receipt }: { receipt: ReceivedReceipt }) {
  const [open, setOpen] = useState(false)
  if (receipt.status === 'CANCELLED') {
    return receipt.settlements.length > 0
      ? <p className="text-muted-foreground">Dibatalkan: pembayaran utangnya ikut dibatalkan.</p>
      : <p className="text-muted-foreground">-</p>
  }
  if (receipt.kind === 'TRANSFER') return <p className="text-amber-700 dark:text-amber-300">Belum membayar utang. Utang dibayar saat transfer ini dicek di tab Non-tunai.</p>
  if (receipt.handover) return <p className="text-amber-700 dark:text-amber-300">Belum membayar utang. Utang dibayar saat setoran kasir {receipt.handover.branchName} diperiksa.</p>
  const t = settlementTotals(receipt.settlements)
  const groups = paidGroups(receipt.settlements)
  const paid = receipt.settlements.filter((l) => l.paid && !l.reversed)
  return (
    <div className="space-y-1">
      {groups.length > 0 ? (
        <p className={GREEN}>
          {formatRupiah(t.settled)} dipakai membayar {joinAnd(groups.map((g) => `${g.count} utang ${g.payer} ke ${g.creditor}`))}.
        </p>
      ) : <p>Tidak ada utang yang dibayar: tokonya sedang tidak punya utang.</p>}
      {t.free > 0 && <p className="text-muted-foreground">{formatRupiah(t.free)} tetap di kas.</p>}
      {paid.length > 0 && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="text-primary hover:underline">
          {open ? 'Tutup' : 'Lihat utang yang dibayar'}
        </button>
      )}
      {open && (
        <ul className="space-y-0.5 text-muted-foreground">
          {paid.map((l) => (
            <li key={l.id}>
              {l.level > 1 ? `${l.payerBranchName} meneruskan ke ${l.creditorBranchName ?? '-'}` : `${l.payerBranchName} membayar ke ${l.creditorBranchName ?? '-'}`}
              {l.ibtDate ? `, kiriman ${shortDate(l.ibtDate)}` : ''}: <span className="tabular-nums">{formatRupiah(l.amount)}</span>
              {l.ibtNumber && <span className="text-xs"> ({l.ibtNumber})</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
