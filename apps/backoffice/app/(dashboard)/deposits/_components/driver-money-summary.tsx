'use client'

import { formatRupiah } from '@petshop/shared'
import { NewBadge } from '@/components/ui/new-badge'
import { settlementTotals, summarizeDriverMoney, type DriverMoneyGroupRow } from '@/lib/driver-money-summary'
import type { ReceivedReceipt } from '@/lib/services/driver-money'
import { SettlementList } from './deposit-forms'

// Ringkasan Sudah diterima + kolom Pelunasan otomatis per nomor UD. Bila susunannya diubah, ubah juga contoh di driver-money-guide.tsx.

function Tile({ label, value, note, tone }: { label: string; value: number; note?: string; tone?: 'green' | 'amber' }) {
  const color = tone === 'green' ? 'text-green-700 dark:text-green-400' : tone === 'amber' ? 'text-amber-700 dark:text-amber-300' : 'text-foreground'
  return (
    <div className="rounded-md border border-border bg-background px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-base font-semibold tabular-nums ${color}`}>{formatRupiah(value)}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

function GroupTable({ title, first, rows }: { title: string; first: string; rows: DriverMoneyGroupRow[] }) {
  if (rows.length === 0) return null
  const th = 'px-2 py-1.5 text-right font-medium'
  const td = 'px-2 py-1.5 text-right tabular-nums'
  return (
    <details className="rounded-md border border-border bg-background">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">{title} ({rows.length})</summary>
      <div className="overflow-x-auto border-t border-border">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-2 py-1.5 text-left font-medium">{first}</th>
              <th className={th}>Penerimaan</th><th className={th}>Diterima</th><th className={th}>Tunai ke Finance</th>
              <th className={th}>Melunasi utang antar cabang</th><th className={th}>Setoran bebas</th>
              <th className={th}>Ke kasir cabang</th><th className={th}>Transfer</th><th className={th}>Kurang serah</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-border last:border-0">
                <td className="px-2 py-1.5 font-medium">{r.name}</td>
                <td className={td}>{r.receipts}</td>
                <td className={`${td} font-semibold`}>{formatRupiah(r.received)}</td>
                <td className={td}>{formatRupiah(r.cashToFinance)}</td>
                <td className={`${td} text-green-700 dark:text-green-400`}>
                  {formatRupiah(r.settled)}
                  {r.forwarded > 0 && <span className="block text-muted-foreground">+ diteruskan {formatRupiah(r.forwarded)}</span>}
                </td>
                <td className={td}>{formatRupiah(r.free)}</td>
                <td className={td}>{formatRupiah(r.cashToBranch)}</td>
                <td className={td}>{formatRupiah(r.transfer)}</td>
                <td className={`${td} ${r.shortfall > 0 ? 'text-amber-700 dark:text-amber-300' : ''}`}>{formatRupiah(r.shortfall)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

/** Jumlah uang driver yang sudah diterima pada periode/filter, ke mana uangnya, dan berapa yang otomatis melunasi utang antar cabang. */
export function DriverMoneySummary({ receipts, period }: { receipts: ReceivedReceipt[]; period: string }) {
  const { total, byDriver, byBranch } = summarizeDriverMoney(receipts)
  if (total.receipts === 0) return null
  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">
        Ringkasan uang driver — {period} ({total.receipts} penerimaan) <NewBadge feature="fitur/uang-driver-pelunasan" />
      </h2>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
        <Tile label="Total diterima" value={total.received} />
        <Tile label="Tunai ke Finance" value={total.cashToFinance} />
        <Tile label="Melunasi utang antar cabang (otomatis)" value={total.settled} tone="green"
          note={`${total.bills} tagihan${total.forwarded > 0 ? ` · + diteruskan ${formatRupiah(total.forwarded)}` : ''}`} />
        <Tile label="Setoran bebas" value={total.free} note="tidak ada utang terbuka" />
        <Tile label="Diserahkan ke kasir cabang" value={total.cashToBranch} note="lunas lewat setoran shift" />
        <Tile label="Transfer" value={total.transfer} note="lunas saat dicek di Non-tunai" />
      </div>
      {total.shortfall > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-300">Kurang serah driver {formatRupiah(total.shortfall)} (sudah tercatat di HRIS, tidak termasuk Total diterima).</p>
      )}
      <p className="text-xs text-muted-foreground">
        Tunai ke Finance = Melunasi utang antar cabang + Setoran bebas. Penerimaan yang dibatalkan tidak dihitung. Angka mengikuti Filter;
        rincian tiap nomor UD ada di kolom Pelunasan otomatis di bawah, dan di Hutang Piutang Transfer Internal tercatat sebagai SETORAN DRIVER.
      </p>
      <GroupTable title="Rincian per driver" first="Driver / pembawa uang" rows={byDriver} />
      <GroupTable title="Rincian per cabang" first="Cabang" rows={byBranch} />
    </section>
  )
}

/** Isi kolom Pelunasan otomatis untuk satu nomor UD. */
export function ReceiptSettlement({ receipt }: { receipt: ReceivedReceipt }) {
  const lines = receipt.settlements
  if (receipt.kind === 'TRANSFER') return <p className="text-muted-foreground">Lewat tab Non-tunai: utang antar cabang dibayar saat transfer ini dicek di sana.</p>
  if (receipt.handover) return <p className="text-muted-foreground">Tidak langsung: uang ke laci kasir {receipt.handover.branchName}, utang dibayar saat setoran shift kasir itu diverifikasi.</p>
  if (lines.length === 0) return <p className="text-muted-foreground">Tidak ada</p>
  const t = settlementTotals(lines)
  return (
    <div>
      {receipt.status === 'ACTIVE' && (
        <p>
          {t.bills > 0
            ? <>Melunasi <strong>{t.bills} tagihan</strong> · <strong className="tabular-nums text-green-700 dark:text-green-400">{formatRupiah(t.settled)}</strong></>
            : 'Tidak ada utang antar cabang terbuka'}
          {t.free > 0 && <> · setoran bebas <span className="tabular-nums">{formatRupiah(t.free)}</span></>}
        </p>
      )}
      {receipt.status === 'CANCELLED' && <p className="text-muted-foreground">Dibalik karena penerimaan dibatalkan</p>}
      <SettlementList lines={lines} />
    </div>
  )
}
