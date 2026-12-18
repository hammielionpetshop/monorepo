'use client'

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatRupiah } from '@petshop/shared'
import { NewBadge } from '@/components/ui/new-badge'
import { PERIOD_RANGES } from '@/lib/date-ranges'
import { buildDriverMoneyReport, paidGroups, settlementTotals, type DriverMoneyDriverRow, type DriverMoneyTotals } from '@/lib/driver-money-summary'
import type { ReceivedReceipt } from '@/lib/services/driver-money'

// Tab Ringkasan Uang Driver: laporan + kalimat "utang barang toko yang dilunasi" per nomor UD.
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
export function DriverMoneyReport({ receipts, period, from, to, onPeriod, controls }: {
  receipts: ReceivedReceipt[]; period: string; from: string; to: string; onPeriod: (from: string, to: string) => void; controls?: React.ReactNode
}) {
  const { total, drivers, debts, financePlaces } = buildDriverMoneyReport(receipts)
  // Nama Tempat Uang yang dipilih Finance saat Terima (mis. Brankas Tunai Kantor); lebih dari satu: sebut umum.
  const place = financePlaces.length === 1 ? financePlaces[0] : 'Tempat Uang Finance'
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
      {controls}

      {total.receipts === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada uang driver yang diterima pada periode ini. Pilih periode lain di atas.</p>
      ) : <>
        <div className={card}>
          <p className="text-base">Uang pelanggan yang dibawa driver dan sudah diterima kantor</p>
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
            <p className={label}>1 · MASUK {place.toUpperCase()}</p>
            <p className="text-2xl font-bold tabular-nums">{formatRupiah(total.cashToFinance)}</p>
            <p className="text-sm">Uang dari pelanggan untuk nota penjualan toko kita, dibawa driver, disimpan Finance di {financePlaces.length > 1 ? joinAnd(financePlaces) : place}. Uang ini milik toko pembuat nota, jadi sistem langsung memakainya untuk melunasi utang barang toko itu.</p>
            <div className="space-y-3 border-t border-border pt-3">
              <div className="flex gap-2">
                <Swatch color="bg-green-600" />
                <div>
                  <p className="text-sm">Dipakai melunasi utang barang toko <strong>(otomatis)</strong></p>
                  <p className={`text-xl font-bold tabular-nums ${GREEN}`}>{formatRupiah(total.settled)}</p>
                  <p className="text-xs text-muted-foreground">{total.bills} utang dilunasi · rinciannya di bawah</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Swatch color="bg-green-300" />
                <div>
                  <p className="text-sm">Tetap di {place}</p>
                  <p className="text-xl font-bold tabular-nums">{formatRupiah(total.cashToFinance - total.settled)}</p>
                  <p className="text-xs text-muted-foreground">toko pembuat notanya sedang tidak punya utang barang</p>
                </div>
              </div>
            </div>
          </div>
          <div className={`${card} space-y-3`}>
            <p className={label}>2 · DISERAHKAN KE KASIR TOKO</p>
            <p className="flex items-center gap-2 text-2xl font-bold tabular-nums"><Swatch color="bg-amber-500" />{formatRupiah(total.cashToBranch)}</p>
            <p className="text-sm">Uangnya dibawa ke laci kasir toko pemilik nota.</p>
            <p className="border-t border-border pt-3 text-sm text-muted-foreground">Utang barang toko dilunasi <strong className="text-foreground">nanti</strong>, saat setoran kasir itu diperiksa di tab Menunggu Verifikasi.</p>
          </div>
          <div className={`${card} space-y-3`}>
            <p className={label}>3 · TRANSFER KE REKENING</p>
            <p className="flex items-center gap-2 text-2xl font-bold tabular-nums"><Swatch color="bg-blue-400" />{formatRupiah(total.transfer)}</p>
            <p className="text-sm">Pelanggan membayar nota lewat transfer, bukan uang tunai.</p>
            <p className="border-t border-border pt-3 text-sm text-muted-foreground">Utang barang toko dilunasi <strong className="text-foreground">nanti</strong>, saat transfernya dicek di tab Non-tunai.</p>
          </div>
        </div>

        {total.shortfall > 0 && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
            Uang kurang dari driver: <strong>{formatRupiah(total.shortfall)}</strong>
            {` (${drivers.filter((d) => d.shortfall > 0).map((d) => d.name).join(', ')})`}. Sudah tercatat di HRIS untuk ditagih. Tidak termasuk angka di atas.
          </p>
        )}

        <div className="space-y-2">
          <h3 className="text-lg font-bold">Utang barang toko yang dilunasi dari uang driver</h3>
          <p className="text-sm text-muted-foreground">
            Toko kita <strong className="text-foreground">tidak</strong> menyerahkan uang ke driver. Driver membawa uang <strong className="text-foreground">pelanggan</strong> yang membayar
            nota penjualan toko kita. Uang itu milik toko pembuat nota, jadi sistem memakainya untuk melunasi utang barang toko itu (barang kiriman dari
            Gudang atau toko lain), yang <strong className="text-foreground">paling lama dulu</strong>.
          </p>
          {debts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada utang barang yang dilunasi pada periode ini.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className={th}>Tanggal</th><th className={th}>Utang yang dilunasi</th><th className={th}>Untuk kiriman barang</th>
                    <th className={th}>Uang dibawa driver</th><th className={thr}>Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {debts.map((d) => (
                    <tr key={d.key} className="border-b border-border align-top">
                      <td className="px-3 py-2 whitespace-nowrap">{shortDate(d.date)}</td>
                      <td className="px-3 py-2">
                        {d.forwarded
                          ? <>Utang barang <strong>{d.payer}</strong> ke <strong>{d.creditor}</strong><span className="block text-xs text-muted-foreground">diteruskan {d.payer} dari uang yang sama, tidak dijumlah lagi</span></>
                          : <>Utang barang <strong>{d.payer}</strong> ke <strong>{d.creditor}</strong><span className="block text-xs text-muted-foreground">dari uang penjualan {d.payer} (dibayar pelanggan lewat driver)</span></>}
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
                    <th scope="row" className="px-3 py-2 text-left">Jumlah dilunasi otomatis</th>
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

        <DriverTable drivers={drivers} total={total} place={place} />
      </>}

      <details className="rounded-lg border border-border bg-background">
        <summary className="cursor-pointer px-4 py-2 text-sm font-semibold">Arti kata</summary>
        <div className="grid grid-cols-1 gap-2 border-t border-border px-4 py-3 text-sm md:grid-cols-2">
          <p><strong>Utang barang toko</strong>: toko yang menerima kiriman barang dari Gudang atau toko lain wajib membayar barang itu.</p>
          <p><strong>Uang penjualan toko</strong>: uang dari pelanggan untuk nota yang dibuat kasir toko itu. Driver hanya membawa uangnya ke kantor; toko tidak menyerahkan uang ke driver.</p>
          <p><strong>Otomatis</strong>: tidak ada orang yang menekan tombol bayar. Sistem melunasi sendiri begitu Finance menerima uangnya.</p>
          <p><strong>Tetap di {place}</strong>: uang penjualan toko yang sedang tidak punya utang barang. Uangnya tetap di sana, terlihat di Finance › Saldo Tempat Uang.</p>
          <p><strong>UD-…</strong>: nomor bukti setiap kali Finance menerima uang dari driver.</p>
        </div>
      </details>
    </section>
  )
}

/** Isi kolom "Utang barang toko yang dilunasi" untuk satu nomor UD, dalam kalimat. */
export function ReceiptStory({ receipt }: { receipt: ReceivedReceipt }) {
  const [open, setOpen] = useState(false)
  if (receipt.status === 'CANCELLED') {
    return receipt.settlements.length > 0
      ? <p className="text-muted-foreground">Dibatalkan: pembayaran utangnya ikut dibatalkan.</p>
      : <p className="text-muted-foreground">-</p>
  }
  if (receipt.kind === 'TRANSFER') return <p className="text-amber-700 dark:text-amber-300">Belum melunasi utang barang. Dilunasi saat transfer ini dicek di tab Non-tunai.</p>
  if (receipt.handover) return <p className="text-amber-700 dark:text-amber-300">Belum melunasi utang barang. Dilunasi saat setoran kasir {receipt.handover.branchName} diperiksa.</p>
  const t = settlementTotals(receipt.settlements)
  const groups = paidGroups(receipt.settlements)
  const paid = receipt.settlements.filter((l) => l.paid && !l.reversed)
  return (
    <div className="space-y-1">
      {groups.length > 0 ? (
        <p className={GREEN}>
          {formatRupiah(t.settled)} uang penjualan {joinAnd([...new Set(groups.map((g) => g.payer))])} dipakai melunasi {joinAnd(groups.map((g) => `${g.count} utang barang ${g.payer} ke ${g.creditor}`))}.
        </p>
      ) : <p>Tidak ada utang barang yang dilunasi: toko pembuat notanya sedang tidak punya utang.</p>}
      {t.free > 0 && <p className="text-muted-foreground">{formatRupiah(t.free)} tetap di {receipt.placeName}.</p>}
      {paid.length > 0 && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="text-primary hover:underline">
          {open ? 'Tutup' : 'Lihat utang yang dilunasi'}
        </button>
      )}
      {open && (
        <ul className="space-y-0.5 text-muted-foreground">
          {paid.map((l) => (
            <li key={l.id}>
              {`Utang barang ${l.payerBranchName} ke ${l.creditorBranchName ?? '-'}${l.level > 1 ? ' (diteruskan, uang yang sama)' : ''}`}
              {l.ibtDate ? `, kiriman ${shortDate(l.ibtDate)}` : ''}: <span className="tabular-nums">{formatRupiah(l.amount)}</span>
              {l.ibtNumber && <span className="text-xs"> ({l.ibtNumber})</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Per driver; tiap driver bisa dibuka untuk melihat uangnya dari toko mana, dikirim kapan, nota apa saja. */
function DriverTable({ drivers, total, place }: { drivers: DriverMoneyDriverRow[]; total: DriverMoneyTotals; place: string }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const toggle = (name: string) => setOpen((v) => { const n = new Set(v); if (n.has(name)) n.delete(name); else n.add(name); return n })
  const th = 'px-3 py-2 font-medium text-left'
  const thr = 'px-3 py-2 font-medium text-right'
  return (
    <div className="space-y-2">
      <h3 className="text-lg font-bold">Per driver</h3>
      <p className="text-sm text-muted-foreground">Tekan nama driver untuk melihat uangnya dari toko mana saja, dikirim kapan, dan nota apa saja.</p>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th className={th}>Driver</th><th className={thr}>Uang diserahkan</th><th className={thr}>Masuk {place}</th>
              <th className={thr}>Dipakai lunasi utang barang</th><th className={thr}>Ke kasir toko</th><th className={thr}>Transfer</th>
            </tr>
          </thead>
          <tbody>
            {drivers.map((d) => {
              const isOpen = open.has(d.name)
              return (
                <Fragment key={d.name}>
                  <tr className="border-b border-border align-top">
                    <th scope="row" className="px-3 py-2 text-left font-semibold">
                      <button type="button" aria-expanded={isOpen} onClick={() => toggle(d.name)} className="flex items-start gap-2 text-left hover:text-primary">
                        <span aria-hidden="true" className="w-3">{isOpen ? '▾' : '▸'}</span>
                        <span>
                          {d.name}
                          <span className="block text-xs font-normal text-muted-foreground">{d.items.length} toko · {isOpen ? 'tutup' : 'lihat rincian'}</span>
                          {d.shortfall > 0 && <span className="block text-xs font-normal text-amber-700 dark:text-amber-300">kurang {formatRupiah(d.shortfall)}</span>}
                        </span>
                      </button>
                    </th>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatRupiah(d.received)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(d.cashToFinance)}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${GREEN}`}>{formatRupiah(d.settled)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(d.cashToBranch)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(d.transfer)}</td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-border bg-muted/30">
                      <td colSpan={6} className="px-3 py-3">
                        {d.items.length === 0 ? <p className="text-xs text-muted-foreground">Tidak ada rincian toko.</p> : (
                          <table className="w-full text-xs">
                            <thead className="text-muted-foreground">
                              <tr className="border-b border-border">
                                <th className="px-2 py-1.5 text-left font-medium">Dikirim</th><th className="px-2 py-1.5 text-left font-medium">Toko</th>
                                <th className="px-2 py-1.5 text-left font-medium">Nota</th><th className="px-2 py-1.5 text-right font-medium">Uang</th>
                                <th className="px-2 py-1.5 text-left font-medium">Ke mana</th><th className="px-2 py-1.5 text-left font-medium">Diterima kantor</th>
                              </tr>
                            </thead>
                            <tbody>
                              {d.items.map((it) => (
                                <tr key={it.key} className="border-b border-border last:border-0 align-top">
                                  <td className="px-2 py-1.5 whitespace-nowrap">{it.deliveredOn ? shortDate(it.deliveredOn) : 'titipan toko'}<span className="block text-muted-foreground">{it.tripNumber}</span></td>
                                  <td className="px-2 py-1.5"><span className="font-medium">{it.store}</span><span className="block text-muted-foreground">nota {it.branchName}</span></td>
                                  <td className="px-2 py-1.5">{it.notes.join(', ')}</td>
                                  <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{formatRupiah(it.amount)}</td>
                                  <td className="px-2 py-1.5">{it.destination}</td>
                                  <td className="px-2 py-1.5 whitespace-nowrap">{shortDate(it.receivedOn)}<span className="block text-muted-foreground">{it.receiptNumber}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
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
  )
}

const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })

/** Tab Ringkasan Uang Driver: hanya membaca. Data sama dengan tab Uang Driver (api/bo/deposits/driver-money). */
export function DriverMoneySummaryTab({ branchFilter, onError }: { branchFilter: number | ''; onError: (msg: string) => void }) {
  const month = SUMMARY_PERIODS.find((r) => r.label === 'Bulan Ini')!.getRange()
  const [from, setFrom] = useState(month.start)
  const [to, setTo] = useState(month.end)
  const [driver, setDriver] = useState('')
  const [receipts, setReceipts] = useState<ReceivedReceipt[] | null>(null)
  const [loading, setLoading] = useState(false)
  const loadNo = useRef(0)

  const load = useCallback(async () => {
    const no = ++loadNo.current
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (branchFilter !== '') q.set('branchId', String(branchFilter))
      if (from) q.set('from', from)
      if (to) q.set('to', to)
      const res = await fetch(`/api/bo/deposits/driver-money?${q}`)
      const body = await res.json().catch(() => ({}))
      if (no !== loadNo.current) return
      if (!res.ok) throw new Error(body.error ?? `Gagal memuat (${res.status})`)
      setReceipts((body.received ?? []) as ReceivedReceipt[])
    } catch (e) {
      if (no === loadNo.current) onError(e instanceof Error ? e.message : 'Gagal memuat Ringkasan Uang Driver')
    } finally {
      if (no === loadNo.current) setLoading(false)
    }
  }, [branchFilter, from, to, onError])

  useEffect(() => { load() }, [load])

  // Serahan yang belum diterima kasir ikut dikirim server walau di luar tanggal; ringkasan hanya memakai tanggal terima.
  const inPeriod = useMemo(() => (receipts ?? []).filter((r) => (!from || r.receivedOn >= from) && (!to || r.receivedOn <= to)), [receipts, from, to])
  const names = useMemo(() => [...new Set(inPeriod.map((r) => r.carrierName ?? '-'))].sort((a, b) => a.localeCompare(b, 'id')), [inPeriod])
  const shown = driver ? inPeriod.filter((r) => (r.carrierName ?? '-') === driver) : inPeriod
  const active = shown.filter((r) => r.status === 'ACTIVE')
  const period = !from && !to ? 'semua tanggal'
    : from === to ? dayLabel(from)
    : [from && `${dayLabel(from)}`, to && `${dayLabel(to)}`].filter(Boolean).join(' – ')
  const field = 'rounded-md border border-border bg-background px-2 py-1.5 text-sm'

  if (receipts == null) return <p className="text-sm text-muted-foreground">{loading ? 'Memuat…' : ''}</p>
  return (
    <div className="space-y-6">
      <DriverMoneyReport receipts={shown} period={period} from={from} to={to} onPeriod={(a, b) => { setFrom(a); setTo(b) }}
        controls={
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <label><span className="mb-1 block text-xs text-muted-foreground">Dari tanggal</span>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
            <label><span className="mb-1 block text-xs text-muted-foreground">Sampai tanggal</span>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
            <label><span className="mb-1 block text-xs text-muted-foreground">Driver</span>
              <select value={driver} onChange={(e) => setDriver(e.target.value)} className={field}>
                <option value="">Semua driver</option>
                {names.map((n) => <option key={n} value={n}>{n}</option>)}
              </select></label>
            {loading && <span role="status" className="text-xs text-muted-foreground">Memuat…</span>}
          </div>
        } />

      {active.length > 0 && (
        <section aria-label="Tiap penerimaan" className="space-y-2 rounded-xl border border-border bg-card p-5">
          <h3 className="text-lg font-bold">Tiap penerimaan uang (nomor UD)</h3>
          <p className="text-sm text-muted-foreground">Satu baris = satu kali Finance menerima uang dari driver. Untuk menerima atau membatalkan, pakai tab Uang Driver.</p>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium">Diterima</th><th className="px-3 py-2 text-left font-medium">Driver</th>
                  <th className="px-3 py-2 text-left font-medium">Toko</th><th className="px-3 py-2 text-right font-medium">Uang</th>
                  <th className="px-3 py-2 text-left font-medium">Utang barang toko yang dilunasi</th>
                </tr>
              </thead>
              <tbody>
                {active.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0 align-top">
                    <td className="px-3 py-2 whitespace-nowrap">{shortDate(r.receivedOn)}<span className="block text-xs text-muted-foreground">{r.receiptNumber}</span></td>
                    <td className="px-3 py-2">{r.carrierName ?? '-'}<span className="block text-xs text-muted-foreground">{r.tripNumber}</span></td>
                    <td className="px-3 py-2 text-xs">{[...new Set(r.lines.map((l) => l.store))].join(', ')}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatRupiah(r.received)}</td>
                    <td className="max-w-[340px] px-3 py-2 text-xs"><ReceiptStory receipt={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
