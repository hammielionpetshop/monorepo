'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatRupiah } from '@petshop/shared'
import { ProofPhotoLink } from '@/components/ui/proof-photo-field'
import { LOAN_STATUS_LABELS, summarizeLoans, type LoanStatus, type SpecialExpenseSettings } from '@/lib/services/special-expense-rules'
import type { BarterRow, LoanRow } from '@/lib/services/special-expense-service'

type Tab = 'loans' | 'barter' | 'settings'

interface Props {
  initialTab: Tab
  from: string
  to: string
  settings: SpecialExpenseSettings
  loans: LoanRow[]
  barters: BarterRow[]
  categories: { id: number; name: string; isActive: boolean; linked: boolean }[]
  branches: { id: number; name: string }[]
  paymentMethods: { id: number; name: string }[]
  canEdit: boolean
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'loans', label: 'Pinjaman' },
  { key: 'barter', label: 'Barter Cash' },
  { key: 'settings', label: 'Pengaturan' },
]

const btnPrimary = 'px-3 py-2 text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50'
const btnSecondary = 'px-3 py-2 text-sm font-medium rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-50'
const input = 'px-2 py-1.5 text-sm rounded-md border border-border bg-background text-foreground'

const STATUS_CLS: Record<LoanStatus, string> = {
  OPEN_SHIFT: 'bg-muted text-muted-foreground border-border',
  UNDEPOSITED: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  PENDING: 'bg-blue-500/10 text-blue-700 border-blue-500/20',
  SETTLED: 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20',
}

function StatusPill({ status }: { status: LoanStatus }) {
  return <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-md border ${STATUS_CLS[status]}`}>{LOAN_STATUS_LABELS[status]}</span>
}

export default function WarehouseLoansClient(props: Props) {
  const [tab, setTab] = useState<Tab>(props.initialTab)
  const notConfigured = props.settings.loans.length === 0 && props.settings.barters.length === 0

  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t.key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {notConfigured && tab !== 'settings' && (
        <div className="bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 px-4 py-3 rounded-md text-sm">
          Kategori kasir untuk pinjaman dan barter belum dipilih. Buka tab <strong>Pengaturan</strong>
          {props.canEdit ? '' : ' (diisi oleh Owner/GM)'}.
        </div>
      )}
      {tab === 'loans' && <LoansTab loans={props.loans} startDate={props.settings.loanStartDate} />}
      {tab === 'barter' && <BarterTab barters={props.barters} from={props.from} to={props.to} />}
      {tab === 'settings' && <SettingsTab {...props} />}
    </div>
  )
}

function LoansTab({ loans, startDate }: { loans: LoanRow[]; startDate: string }) {
  const [branchId, setBranchId] = useState<number | null>(null)
  const [showSettled, setShowSettled] = useState(false)
  const balances = useMemo(() => summarizeLoans(loans), [loans])
  const rows = loans.filter((l) => (branchId == null || l.branchId === branchId) && (showSettled || l.status !== 'SETTLED'))
  const totalOutstanding = balances.reduce((s, b) => s + b.outstanding, 0)

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Dihitung sejak {startDate}. Pinjaman sebelum tanggal itu tidak ikut.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-md border border-border p-3">
          <div className="text-xs text-muted-foreground">Total belum lunas</div>
          <div className="text-lg font-semibold">{formatRupiah(totalOutstanding)}</div>
        </div>
        {balances.map((b) => (
          <button
            key={`${b.branchId}:${b.borrowerBranchName}`}
            onClick={() => setBranchId(branchId === b.branchId ? null : b.branchId)}
            className={`text-left rounded-md border p-3 hover:bg-muted ${branchId === b.branchId ? 'border-primary' : 'border-border'}`}
          >
            <div className="text-xs text-muted-foreground">{b.branchName} → dipinjam {b.borrowerBranchName}</div>
            <div className="text-lg font-semibold">{formatRupiah(b.outstanding)}</div>
            <div className="text-xs text-muted-foreground">
              {b.outstandingCount} catatan belum lunas · lunas {formatRupiah(b.settled)}
              {b.withoutProof > 0 && <span className="text-amber-700 dark:text-amber-400"> · {b.withoutProof} tanpa foto</span>}
            </div>
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showSettled} onChange={(e) => setShowSettled(e.target.checked)} />
        Tampilkan juga yang sudah lunas
      </label>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Tanggal</th>
              <th className="px-3 py-2">Toko</th>
              <th className="px-3 py-2">Peminjam</th>
              <th className="px-3 py-2">Kasir / Shift</th>
              <th className="px-3 py-2">Keterangan</th>
              <th className="px-3 py-2 text-right">Nominal</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">Tidak ada catatan pinjaman</td></tr>
            ) : rows.map((l) => (
              <tr key={l.expenseId} className="border-t border-border align-top">
                <td className="px-3 py-2 whitespace-nowrap">{l.date}</td>
                <td className="px-3 py-2">{l.branchName}</td>
                <td className="px-3 py-2">{l.borrowerBranchName}</td>
                <td className="px-3 py-2">{l.cashierName ?? '-'}<div className="text-xs text-muted-foreground">Shift #{l.shiftNumber}</div></td>
                <td className="px-3 py-2">
                  {l.note}
                  <div className="text-xs">
                    {l.proofImage ? <ProofPhotoLink url={l.proofImage} /> : <span className="text-amber-700 dark:text-amber-400">Tanpa foto nota</span>}
                  </div>
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{formatRupiah(l.amount)}</td>
                <td className="px-3 py-2">
                  <StatusPill status={l.status} />
                  {l.depositNumber && <div className="text-xs text-muted-foreground mt-0.5">{l.depositNumber}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function BarterTab({ barters, from, to }: { barters: BarterRow[]; from: string; to: string }) {
  const router = useRouter()
  const [f, setF] = useState(from)
  const [t, setT] = useState(to)
  const total = barters.reduce((s, b) => s + b.amount, 0)
  const unmapped = barters.filter((b) => !b.moneyPlaceName)

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => { e.preventDefault(); router.push(`/warehouse-loans?tab=barter&from=${f}&to=${t}`) }}
      >
        <label className="text-xs text-muted-foreground">Dari<br /><input type="date" className={input} value={f} onChange={(e) => setF(e.target.value)} /></label>
        <label className="text-xs text-muted-foreground">Sampai<br /><input type="date" className={input} value={t} onChange={(e) => setT(e.target.value)} /></label>
        <button type="submit" className={btnSecondary}>Tampilkan</button>
        <div className="ml-auto text-sm">Total barter: <strong>{formatRupiah(total)}</strong></div>
      </form>
      <p className="text-xs text-muted-foreground">
        Barter otomatis ikut <strong>angka sistem</strong> metode bayarnya di Setoran › Non-tunai (shift yang sama), jadi saat Finance
        memverifikasi mutasi rekening, uang barter yang masuk tidak dianggap selisih.
      </p>
      {unmapped.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 px-4 py-3 rounded-md text-sm">
          ⚠️ {unmapped.length} baris memakai metode yang belum dipetakan ke rekening untuk cabangnya — atur di Pengaturan › Tempat Uang.
        </div>
      )}
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Tanggal</th>
              <th className="px-3 py-2">Toko</th>
              <th className="px-3 py-2">Kategori kasir</th>
              <th className="px-3 py-2">Uang masuk lewat</th>
              <th className="px-3 py-2">Ke rekening</th>
              <th className="px-3 py-2 text-right">Catatan</th>
              <th className="px-3 py-2 text-right">Nominal</th>
            </tr>
          </thead>
          <tbody>
            {barters.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">Tidak ada barter di rentang ini</td></tr>
            ) : barters.map((b, i) => (
              <tr key={i} className="border-t border-border">
                <td className="px-3 py-2 whitespace-nowrap">{b.date}</td>
                <td className="px-3 py-2">{b.branchName}</td>
                <td className="px-3 py-2">{b.categoryName}</td>
                <td className="px-3 py-2">{b.paymentMethodName}</td>
                <td className="px-3 py-2">{b.moneyPlaceName ?? <span className="text-amber-700 dark:text-amber-400">⚠️ belum dipetakan</span>}</td>
                <td className="px-3 py-2 text-right">{b.count}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{formatRupiah(b.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function SettingsTab(props: Props) {
  const router = useRouter()
  const [loans, setLoans] = useState(props.settings.loans)
  const [barters, setBarters] = useState(props.settings.barters)
  const [startDate, setStartDate] = useState(props.settings.loanStartDate)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const disabled = !props.canEdit || saving
  const categoryOptions = props.categories.filter((c) => c.isActive && !c.linked)

  function categoryName(id: number) {
    return props.categories.find((c) => c.id === id)?.name ?? `#${id}`
  }

  async function save() {
    setSaving(true)
    setMessage(null)
    try {
      const res = await fetch('/api/bo/special-expense-categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loans, barters, loanStartDate: startDate }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setMessage({ ok: false, text: data.error ?? 'Gagal menyimpan' })
      else {
        setMessage({ ok: true, text: 'Pengaturan disimpan' })
        router.refresh()
      }
    } catch {
      setMessage({ ok: false, text: 'Terjadi kesalahan jaringan, silakan coba lagi' })
    } finally {
      setSaving(false)
    }
  }

  const categorySelect = (value: number, onChange: (id: number) => void) => (
    <select className={input} value={value || ''} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
      <option value="">— pilih kategori kasir —</option>
      {value > 0 && !categoryOptions.some((c) => c.id === value) && <option value={value}>{categoryName(value)}</option>}
      {categoryOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  )

  return (
    <div className="space-y-6 max-w-3xl">
      {message && (
        <div className={`px-4 py-3 rounded-md text-sm border ${message.ok ? 'bg-green-500/10 border-green-500/20 text-green-700 dark:text-green-400' : 'bg-destructive/10 border-destructive/20 text-destructive'}`}>
          {message.text}
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Pilih kategori Pengeluaran Kasir yang <strong>bukan biaya</strong>. Kategori di sini hanya boleh disambungkan ke
        kategori Arus Kas berjenis <strong>Bukan biaya</strong> (atur di Kategori Kas) supaya Laba Rugi tidak menghitung dan
        tidak menandainya &quot;belum jelas&quot;. {!props.canEdit && 'Hanya Owner/GM yang bisa mengubah.'}
      </p>
      <section className="space-y-2">
        <h2 className="font-medium">Pinjaman</h2>
        <label className="text-sm flex items-center gap-2">
          Dihitung mulai tanggal
          <input type="date" className={input} value={startDate} disabled={disabled} onChange={(e) => setStartDate(e.target.value)} />
        </label>
        {loans.map((l, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            {categorySelect(l.categoryId, (id) => setLoans(loans.map((x, j) => (j === i ? { ...x, categoryId: id } : x))))}
            <span className="text-sm">dipinjam oleh</span>
            <select className={input} value={l.borrowerBranchId || ''} disabled={disabled}
              onChange={(e) => setLoans(loans.map((x, j) => (j === i ? { ...x, borrowerBranchId: Number(e.target.value) } : x)))}>
              <option value="">— pilih cabang —</option>
              {props.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            {props.canEdit && <button className={btnSecondary} disabled={disabled} onClick={() => setLoans(loans.filter((_, j) => j !== i))}>Hapus baris</button>}
          </div>
        ))}
        {props.canEdit && <button className={btnSecondary} disabled={disabled} onClick={() => setLoans([...loans, { categoryId: 0, borrowerBranchId: 0 }])}>+ Kategori pinjaman</button>}
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">Barter Cash</h2>
        {barters.map((b, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            {categorySelect(b.categoryId, (id) => setBarters(barters.map((x, j) => (j === i ? { ...x, categoryId: id } : x))))}
            <span className="text-sm">uang masuk lewat</span>
            <select className={input} value={b.paymentMethodId || ''} disabled={disabled}
              onChange={(e) => setBarters(barters.map((x, j) => (j === i ? { ...x, paymentMethodId: Number(e.target.value) } : x)))}>
              <option value="">— pilih metode bayar —</option>
              {props.paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {props.canEdit && <button className={btnSecondary} disabled={disabled} onClick={() => setBarters(barters.filter((_, j) => j !== i))}>Hapus baris</button>}
          </div>
        ))}
        {props.canEdit && <button className={btnSecondary} disabled={disabled} onClick={() => setBarters([...barters, { categoryId: 0, paymentMethodId: 0 }])}>+ Kategori barter</button>}
      </section>
      {props.canEdit && <button className={btnPrimary} disabled={disabled} onClick={save}>{saving ? 'Menyimpan…' : 'Simpan pengaturan'}</button>}
    </div>
  )
}
