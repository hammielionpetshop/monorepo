'use client'

import { NewBadge } from '@/components/ui/new-badge'
import { PERIOD_RANGES } from '@/lib/date-ranges'
import { EMPTY_DRIVER_MONEY_FILTER, isDriverMoneyFilterActive, type DriverMoneyFilter } from '@/lib/driver-money-filter'

const field = 'w-full px-2 py-1.5 text-sm border border-border rounded-md bg-background text-foreground'
const caption = 'mb-1 block text-xs font-medium text-muted-foreground'

/** Baris saringan tab Uang Driver. Langsung berlaku saat diubah. Bila susunannya diubah, ubah juga contoh di driver-money-guide.tsx. */
export function DriverMoneyFilterBar({ filter, drivers, loading, onChange }: {
  filter: DriverMoneyFilter; drivers: string[]; loading: boolean; onChange: (next: DriverMoneyFilter) => void
}) {
  const set = (patch: Partial<DriverMoneyFilter>) => onChange({ ...filter, ...patch })
  const badDates = filter.from !== '' && filter.to !== '' && filter.from > filter.to
  return (
    <section aria-label="Filter Uang Driver" className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-1 text-sm font-semibold">Filter <NewBadge feature="fitur/uang-driver-filter" /></h2>
        {PERIOD_RANGES.map((r) => {
          const { start, end } = r.getRange()
          const on = filter.from === start && filter.to === end
          return (
            <button key={r.label} type="button" aria-pressed={on} onClick={() => set({ from: start, to: end })}
              className={`rounded-md border px-3 py-1 text-xs font-medium ${on ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted'}`}>
              {r.label}
            </button>
          )
        })}
        {loading && <span role="status" className="text-xs text-muted-foreground">Memuat…</span>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <label className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <span className={caption}>Cari</span>
          <input type="search" value={filter.search} onChange={(e) => set({ search: e.target.value })}
            placeholder="Nama toko, no. nota, no. trip, no. UD" className={field} />
        </label>
        <label>
          <span className={caption}>Driver / pembawa uang</span>
          <select value={filter.driver} onChange={(e) => set({ driver: e.target.value })} className={field}>
            <option value="">Semua driver</option>
            {drivers.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-1 xl:col-span-1 xl:grid-cols-1">
          <label>
            <span className={caption}>Dari tanggal</span>
            <input type="date" value={filter.from} max={filter.to || undefined} onChange={(e) => set({ from: e.target.value })} className={field} />
          </label>
          <label>
            <span className={caption}>Sampai tanggal</span>
            <input type="date" value={filter.to} min={filter.from || undefined} onChange={(e) => set({ to: e.target.value })} className={field} />
          </label>
        </div>
        <label>
          <span className={caption}>Cara bayar</span>
          <select value={filter.kind} onChange={(e) => set({ kind: e.target.value as DriverMoneyFilter['kind'] })} className={field}>
            <option value="">Semua</option>
            <option value="CASH">Tunai</option>
            <option value="TRANSFER">Transfer</option>
          </select>
        </label>
        <label>
          <span className={caption}>Pengantar</span>
          <select value={filter.source} onChange={(e) => set({ source: e.target.value as DriverMoneyFilter['source'] })} className={field}>
            <option value="">Semua</option>
            <option value="TRUCK">Truk</option>
            <option value="SELF">Antar sendiri</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={filter.redOnly} onChange={(e) => set({ redOnly: e.target.checked })} className="h-4 w-4" />
          Hanya yang merah (terlambat diterima)
        </label>
        {isDriverMoneyFilterActive(filter) && (
          <button type="button" onClick={() => onChange(EMPTY_DRIVER_MONEY_FILTER)}
            className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted">Reset Filter</button>
        )}
      </div>
      {badDates && <p role="alert" className="text-sm text-red-600">Tanggal &quot;Dari&quot; lebih akhir daripada &quot;Sampai&quot;.</p>}
      <p className="text-xs text-muted-foreground">
        Tanggal: untuk uang yang belum diterima dihitung dari hari driver mencatat uang; untuk Sudah diterima, dari hari uangnya diterima.
      </p>
    </section>
  )
}
