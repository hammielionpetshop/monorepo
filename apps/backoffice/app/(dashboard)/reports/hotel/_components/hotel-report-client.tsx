'use client'

import { useState, type ReactNode } from 'react'
import { formatWIB } from '@petshop/shared'
import {
  summarizeHotel, type HotelActiveRow, type HotelBilledRow, type HotelCancelledRow, type HotelGroup,
} from '@/lib/services/hotel-report-summary'

export interface HotelReportFilterValues {
  startDate: string
  endDate: string
  branchId: string
  payment: string
  q: string
}

type Tab = 'income' | 'active' | 'cancelled'

const inputClass =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring'
const th = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap'
const td = 'px-3 py-2 align-top'
const num = 'text-right tabular-nums'
const muted = 'block text-xs text-muted-foreground'

const formatRp = (v: number) => `Rp ${v.toLocaleString('id-ID')}`
const formatDay = (v: Date | string) => formatWIB(v, { day: '2-digit', month: 'short', year: 'numeric' })
const formatDateTime = (v: Date) => formatWIB(v, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
/** Tanggal tanpa jam (YYYY-MM-DD). */
const formatDate = (v: string) => formatDay(`${v}T12:00:00+07:00`)

function Badge({ tone, children }: { tone: 'green' | 'red' | 'amber'; children: ReactNode }) {
  const tones = { green: 'bg-green-500/10 text-green-700', red: 'bg-red-500/10 text-red-700', amber: 'bg-amber-500/10 text-amber-800' }
  return <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>
}

function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold tabular-nums">{value}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

function Table({ head, empty, children }: { head: ReactNode; empty: string | null; children: ReactNode }) {
  if (empty) return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50"><tr>{head}</tr></thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  )
}

function GroupTable({ title, first, groups }: { title: string; first: string; groups: HotelGroup[] }) {
  return (
    <section className="rounded-lg border border-border bg-card">
      <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">{title}</h2>
      <Table
        empty={null}
        head={<>
          <th className={th}>{first}</th><th className={`${th} text-right`}>Kucing</th><th className={`${th} text-right`}>Hari</th>
          <th className={`${th} text-right`}>Nilai nota</th><th className={`${th} text-right`}>Diretur</th><th className={`${th} text-right`}>Pendapatan</th>
        </>}
      >
        {groups.map((g) => (
          <tr key={g.key}>
            <td className={`${td} font-medium`}>{g.label}</td>
            <td className={`${td} ${num}`}>{g.cats}</td>
            <td className={`${td} ${num}`}>{g.days}</td>
            <td className={`${td} ${num}`}>{formatRp(g.price)}</td>
            <td className={`${td} ${num}`}>{g.refunded > 0 ? formatRp(g.refunded) : '-'}</td>
            <td className={`${td} ${num} font-semibold`}>{formatRp(g.net)}</td>
          </tr>
        ))}
      </Table>
    </section>
  )
}

function PetCell({ row }: { row: HotelBilledRow | HotelActiveRow | HotelCancelledRow }) {
  return (
    <td className={td}>
      <span className="block font-medium">{row.petName} <span className="font-normal text-muted-foreground">({row.petSpecies})</span></span>
      <span className={muted}>{row.ownerName}{row.ownerPhone ? ` · ${row.ownerPhone}` : ''}</span>
    </td>
  )
}

function TicketCell({ row }: { row: HotelActiveRow | HotelCancelledRow }) {
  return <td className={td}><span className="block font-medium">{row.ticketNumber}</span><span className={muted}>{row.branchName}</span></td>
}

export function HotelReportClient({ filters, billed, active, cancelled, branches }: {
  filters: HotelReportFilterValues
  billed: HotelBilledRow[]
  active: HotelActiveRow[]
  cancelled: HotelCancelledRow[]
  branches: { id: number; name: string }[]
}) {
  const [tab, setTab] = useState<Tab>('income')
  const { total, byBranch, byService } = summarizeHotel(billed)
  const late = active.filter((r) => r.overdueDays > 0).length
  const tabs: { id: Tab; label: string }[] = [
    { id: 'income', label: `Pendapatan Hotel (${billed.length})` },
    { id: 'active', label: `Sedang Menginap (${active.length})` },
    { id: 'cancelled', label: `Dibatalkan (${cancelled.length})` },
  ]

  return (
    <div className="space-y-4">
      <form method="get" className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs font-medium text-muted-foreground">
          Dari tanggal
          <input type="date" name="startDate" defaultValue={filters.startDate} className={`${inputClass} mt-1`} />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          Sampai tanggal
          <input type="date" name="endDate" defaultValue={filters.endDate} className={`${inputClass} mt-1`} />
        </label>
        {branches.length > 0 && (
          <label className="text-xs font-medium text-muted-foreground">
            Cabang
            <select name="branchId" defaultValue={filters.branchId} className={`${inputClass} mt-1`}>
              <option value="">Semua cabang</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        )}
        <label className="text-xs font-medium text-muted-foreground">
          Status bayar
          <select name="payment" defaultValue={filters.payment} className={`${inputClass} mt-1`}>
            <option value="">Semua</option>
            <option value="LUNAS">Lunas</option>
            <option value="BELUM">Belum lunas</option>
          </select>
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          Cari
          <input name="q" defaultValue={filters.q} placeholder="kucing / pemilik / HP / nota / karcis" className={`${inputClass} mt-1`} />
        </label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
          <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Tampilkan</button>
          <a href="/reports/hotel" className="rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted">Bulan ini (atur ulang)</a>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-1 rounded-lg border border-border bg-card p-1 sm:grid-cols-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-2 text-sm font-semibold ${tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'income' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card label="Pendapatan hotel" value={formatRp(total.net)} note={total.refunded > 0 ? `Nilai nota ${formatRp(total.price)} − retur ${formatRp(total.refunded)}` : undefined} />
            <Card label="Kucing yang dibayar" value={`${total.cats} ekor`} note={total.unpaidCats > 0 ? `${total.unpaidCats} ekor notanya belum lunas` : undefined} />
            <Card label="Jumlah hari" value={`${total.days} hari`} />
          </div>
          {byBranch.length > 1 && <GroupTable title="Per cabang" first="Cabang" groups={byBranch} />}
          {byService.length > 1 && <GroupTable title="Per jasa" first="Jasa" groups={byService} />}
          <section className="rounded-lg border border-border bg-card">
            <Table
              empty={billed.length === 0 ? 'Tidak ada nota hotel pada saringan ini.' : null}
              head={<>
                <th className={th}>Nota / cabang</th><th className={th}>Kucing &amp; pemilik</th><th className={th}>Menginap</th><th className={th}>Jasa</th>
                <th className={`${th} text-right`}>Hari</th><th className={`${th} text-right`}>Pendapatan</th><th className={th}>Status</th>
              </>}
            >
              {billed.map((r) => (
                <tr key={r.id}>
                  <td className={td}>
                    <a
                      href={`/transactions?trx=${encodeURIComponent(r.trxNumber)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Buka detail nota di tab baru"
                      className="block font-medium text-primary hover:underline"
                    >
                      {r.trxNumber}
                    </a>
                    <span className={muted}>{formatDateTime(r.billedAt)}</span>
                    <span className={muted}>{r.ticketNumber} · {r.branchName}</span>
                  </td>
                  <PetCell row={r} />
                  <td className={`${td} whitespace-nowrap`}>
                    {formatDay(r.checkedInAt)}
                    <span className={muted}>s/d {r.checkedOutAt ? formatDay(r.checkedOutAt) : '-'}</span>
                  </td>
                  <td className={td}>
                    {r.serviceName}
                    {r.groomingNames && <span className={muted}>Grooming: {r.groomingNames}</span>}
                  </td>
                  <td className={`${td} ${num}`}>
                    {r.days}
                    {r.returnedDays > 0 && <span className={muted}>diretur {r.returnedDays}</span>}
                  </td>
                  <td className={`${td} ${num} font-semibold`}>
                    {formatRp(r.net)}
                    {r.refunded > 0 && <span className={`${muted} font-normal`}>nota {formatRp(r.price)}</span>}
                  </td>
                  <td className={td}>
                    {r.status === 'DIRETUR'
                      ? <Badge tone="red">Diretur penuh</Badge>
                      : <Badge tone={r.isPaid ? 'green' : 'red'}>{r.isPaid ? 'LUNAS' : 'BELUM LUNAS'}</Badge>}
                  </td>
                </tr>
              ))}
            </Table>
          </section>
        </div>
      )}

      {tab === 'active' && (
        <section className="rounded-lg border border-border bg-card">
          <p className="border-b border-border px-4 py-3 text-sm text-muted-foreground">
            Keadaan sekarang; saringan tanggal dan status bayar tidak berlaku di sini.
            {late > 0 && <b className="text-red-700"> {late} kucing lewat jadwal.</b>}
          </p>
          <Table
            empty={active.length === 0 ? 'Tidak ada kucing yang sedang menginap.' : null}
            head={<>
              <th className={th}>Karcis / cabang</th><th className={th}>Kucing &amp; pemilik</th><th className={th}>Jasa</th><th className={th}>Masuk</th>
              <th className={th}>Rencana keluar</th><th className={`${th} text-right`}>Hari</th><th className={th}>Status</th>
            </>}
          >
            {active.map((r) => (
              <tr key={r.id}>
                <TicketCell row={r} />
                <PetCell row={r} />
                <td className={td}>{r.serviceName}</td>
                <td className={`${td} whitespace-nowrap`}>{formatDay(r.checkedInAt)}</td>
                <td className={`${td} whitespace-nowrap`}>{formatDate(r.plannedOutOn)}</td>
                <td className={`${td} ${num}`}>{r.days}</td>
                <td className={td}>
                  {r.status === 'PERLU_NOTA'
                    ? <Badge tone="amber">Perlu nota ulang</Badge>
                    : r.overdueDays > 0
                      ? <Badge tone="red">Lewat jadwal {r.overdueDays} hari</Badge>
                      : <Badge tone="green">Menginap</Badge>}
                </td>
              </tr>
            ))}
          </Table>
        </section>
      )}

      {tab === 'cancelled' && (
        <section className="rounded-lg border border-border bg-card">
          <Table
            empty={cancelled.length === 0 ? 'Tidak ada catatan yang dibatalkan pada periode ini.' : null}
            head={<>
              <th className={th}>Dibatalkan</th><th className={th}>Karcis / cabang</th><th className={th}>Kucing &amp; pemilik</th>
              <th className={th}>Masuk</th><th className={th}>Alasan</th>
            </>}
          >
            {cancelled.map((r) => (
              <tr key={r.id}>
                <td className={`${td} whitespace-nowrap`}>{r.cancelledAt ? formatDateTime(r.cancelledAt) : '-'}</td>
                <TicketCell row={r} />
                <PetCell row={r} />
                <td className={`${td} whitespace-nowrap`}>{formatDay(r.checkedInAt)}</td>
                <td className={td}>{r.cancelReason ?? '-'}</td>
              </tr>
            ))}
          </Table>
        </section>
      )}
    </div>
  )
}
