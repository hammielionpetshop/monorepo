'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import type { ColumnDef } from '@tanstack/react-table'
import { formatWIB } from '@petshop/shared'
import { DataTable } from '@/components/ui/data-table'
import { usePersistedFilterState } from '@/components/ui/use-persisted-filter-state'
import TransactionDetailModal from '../../../transactions/_components/transaction-detail-modal'
import { ProofPhotoField } from '@/components/ui/proof-photo-field'
import { isNonCashMethod } from '@/lib/proof-photo'
import { useDriverMoneyQuestion } from '@/components/driver-money-question'
import { DriverDepositNotice } from '@/components/driver-deposit-notice'
import { BoDebtGuide } from '@/components/debt-payment-guide'
import { NewBadge } from '@/components/ui/new-badge'
import type { ReceivableRow, BranchOption, PaymentMethod } from './types'
import { digitsOnly, formatRupiahInput } from '@/lib/number-input'
import { DatePeriodFilter } from '@/components/ui/date-period-filter'
import { EMPTY_DATE_PERIOD, getDatePeriodRange, matchesDatePeriod } from '@/lib/date-period'
import { groupReceivablesByCustomer, isOverdue, type CustomerReceivableGroup } from '../_lib/group-by-customer'
import type { WrittenOffGroup } from '../_lib/receivable-rows'

interface Props {
  rows: ReceivableRow[]
  /** Akumulasi diputihkan per pelanggan per cabang (Tahap 3). */
  writtenOff: WrittenOffGroup[]
  /** Saldo Deposit Pelanggan per pelanggan per cabang (Tahap 4a), hanya yang > 0. */
  deposits: WrittenOffGroup[]
  /** Kosong untuk user non-global — datanya sudah dikunci ke cabangnya di server. */
  branches: BranchOption[]
  paymentMethods: PaymentMethod[]
  today: string
}

/** Nilai khusus untuk hutang lama yang belum punya cabang, agar tetap bisa dijangkau. */
const NO_BRANCH = 'NONE'

const FILTERS_STORAGE_KEY = 'reports-receivables'

const IDR = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

function formatDateOnly(value: Date | string | null): string {
  return formatWIB(value, { day: '2-digit', month: 'short', year: 'numeric' })
}

function statusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case 'UNPAID':
      return { label: 'Belum Bayar', className: 'bg-destructive/10 text-destructive' }
    case 'PARTIAL':
      return { label: 'Sebagian', className: 'bg-yellow-100 text-yellow-700' }
    case 'PAID':
      return { label: 'Lunas', className: 'bg-green-100 text-green-700' }
    default:
      return { label: status, className: 'bg-muted text-muted-foreground' }
  }
}

export default function ReceivablesClient({ rows: initialRows, writtenOff, deposits, branches, paymentMethods, today }: Props) {
  const [rows, setRows] = useState<ReceivableRow[]>(initialRows)
  const [search, setSearch] = usePersistedFilterState(FILTERS_STORAGE_KEY, 'search', '')
  const [statusFilter, setStatusFilter] = usePersistedFilterState<'ALL' | 'UNPAID' | 'PARTIAL' | 'OVERDUE'>(
    FILTERS_STORAGE_KEY,
    'statusFilter',
    'ALL'
  )
  const [branchFilter, setBranchFilter] = usePersistedFilterState(FILTERS_STORAGE_KEY, 'branchFilter', 'ALL')
  const [period, setPeriod] = usePersistedFilterState(FILTERS_STORAGE_KEY, 'period', EMPTY_DATE_PERIOD)
  // Bawaan per pelanggan (keputusan owner 4 Des); tampilan lama per nota tetap bisa dibuka.
  const [viewMode, setViewMode] = usePersistedFilterState<'CUSTOMER' | 'NOTE'>(FILTERS_STORAGE_KEY, 'viewMode', 'CUSTOMER')
  const byCustomer = viewMode === 'CUSTOMER'

  const [selectedTrxNumber, setSelectedTrxNumber] = useState<string | null>(null)

  const driverQuestion = useDriverMoneyQuestion()
  const [payingRow, setPayingRow] = useState<ReceivableRow | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payMethodId, setPayMethodId] = useState<number | ''>('')
  const [payNote, setPayNote] = useState('')
  const [payPhoto, setPayPhoto] = useState<string | null>(null)
  const [photoUploading, setPhotoUploading] = useState(false)
  const showsPhoto = isNonCashMethod(paymentMethods.find((m) => m.id === payMethodId))
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!successMsg) return
    const t = setTimeout(() => setSuccessMsg(null), 3000)
    return () => clearTimeout(t)
  }, [successMsg])

  const openModal = useCallback((row: ReceivableRow) => {
    setPayingRow(row)
    setPayAmount('')
    setPayMethodId(paymentMethods[0]?.id ?? '')
    setPayNote('')
    setPayPhoto(null)
    setFormError(null)
    document.body.style.overflow = 'hidden'
  }, [paymentMethods])

  const closeModal = useCallback(() => {
    setPayingRow(null)
    setFormError(null)
    document.body.style.overflow = ''
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal()
    }
    if (payingRow) document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [payingRow, closeModal])

  const matchesBranch = useCallback(
    (r: ReceivableRow) => {
      if (branchFilter === 'ALL') return true
      if (branchFilter === NO_BRANCH) return r.branchId == null
      return r.branchId === Number(branchFilter)
    },
    [branchFilter]
  )

  // Per pelanggan: kelompok dihitung dari SEMUA nota cabang terpilih supaya totalnya utuh;
  // pencarian no. nota hanya memilih kelompok mana yang tampil.
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const branchRows = rows.filter(matchesBranch)
    const matchedKeys = new Set<string>()
    if (q) {
      for (const r of branchRows) {
        const hay = `${r.customerName} ${r.customerCode ?? ''} ${r.trxNumber ?? ''}`.toLowerCase()
        if (hay.includes(q)) matchedKeys.add(`${r.customerId}:${r.branchId ?? 'NONE'}`)
      }
    }
    const result = groupReceivablesByCustomer(branchRows).filter((g) => {
      if (q && !matchedKeys.has(g.key)) return false
      if (statusFilter === 'OVERDUE') return g.overdueCount > 0
      return true
    })
    // Keputusan owner 4 Des: daftar memuat pelanggan yang punya piutang ATAU deposit. Pemegang deposit
    // tanpa nota terbuka selalu tampil (kecuali saringan "Jatuh tempo"), supaya saldonya terlihat.
    if (statusFilter !== 'OVERDUE') {
      const shown = new Set(result.map((g) => g.key))
      for (const d of deposits) {
        if (shown.has(d.key)) continue
        if (!matchesBranch({ branchId: d.branchId } as ReceivableRow)) continue
        if (q && !`${d.customerName} ${d.customerCode ?? ''}`.toLowerCase().includes(q)) continue
        result.push({
          key: d.key, customerId: d.customerId, customerName: d.customerName, customerCode: d.customerCode,
          branchId: d.branchId, branchName: d.branchName, noteCount: 0, oldestAt: '',
          overdueCount: 0, overdueAmount: 0, totalRemaining: 0,
        })
      }
    }
    // Pelanggan yang semua notanya sudah tertutup tapi pernah diputihkan hanya muncul saat dicari,
    // supaya Riwayat Pemutihan (dan tombol Batalkan) tetap bisa dibuka tanpa memenuhi daftar.
    if (q && statusFilter !== 'OVERDUE') {
      const shown = new Set(result.map((g) => g.key))
      for (const w of writtenOff) {
        if (shown.has(w.key)) continue
        if (!matchesBranch({ branchId: w.branchId } as ReceivableRow)) continue
        if (!`${w.customerName} ${w.customerCode ?? ''}`.toLowerCase().includes(q)) continue
        result.push({
          key: w.key, customerId: w.customerId, customerName: w.customerName, customerCode: w.customerCode,
          branchId: w.branchId, branchName: w.branchName, noteCount: 0, oldestAt: '',
          overdueCount: 0, overdueAmount: 0, totalRemaining: 0,
        })
      }
    }
    return result
  }, [rows, search, statusFilter, matchesBranch, writtenOff, deposits])

  const writtenOffByKey = useMemo(() => new Map(writtenOff.map((w) => [w.key, w.total])), [writtenOff])
  const depositByKey = useMemo(() => new Map(deposits.map((d) => [d.key, d.total])), [deposits])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const range = getDatePeriodRange(period)
    return rows.filter((r) => {
      if (!matchesDatePeriod(r.trxCreatedAt ?? r.createdAt, range)) return false
      if (!matchesBranch(r)) return false
      if (q) {
        const hay = `${r.customerName} ${r.customerCode ?? ''} ${r.trxNumber ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (statusFilter === 'OVERDUE') return isOverdue(r.dueAt, r.status)
      if (statusFilter === 'UNPAID') return r.status === 'UNPAID'
      if (statusFilter === 'PARTIAL') return r.status === 'PARTIAL'
      return true
    })
  }, [rows, search, statusFilter, matchesBranch, period])

  // Kartu ringkasan mengikuti hasil filter, bukan seluruh data — kalau tidak, angka di kartu
  // akan membantah isi tabel begitu cabang dipilih.
  // Opsi "Tanpa Cabang" hanya muncul kalau memang ada hutang lama yang belum bercabang.
  const hasUnassigned = useMemo(() => rows.some((r) => r.branchId == null), [rows])

  const totalOutstanding = useMemo(
    () =>
      byCustomer
        ? groups.reduce((sum, g) => sum + g.totalRemaining, 0)
        : filtered.reduce((sum, r) => sum + r.remainingAmount, 0),
    [byCustomer, groups, filtered]
  )
  const overdueCount = useMemo(
    () =>
      byCustomer
        ? groups.reduce((sum, g) => sum + g.overdueCount, 0)
        : filtered.filter((r) => isOverdue(r.dueAt, r.status)).length,
    [byCustomer, groups, filtered]
  )
  const overdueAmount = useMemo(
    () =>
      byCustomer
        ? groups.reduce((sum, g) => sum + g.overdueAmount, 0)
        : filtered.filter((r) => isOverdue(r.dueAt, r.status)).reduce((sum, r) => sum + r.remainingAmount, 0),
    [byCustomer, groups, filtered]
  )

  async function handleSubmitPayment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!payingRow || submitting) return
    const amountNum = parseInt(payAmount, 10)
    if (!payAmount || isNaN(amountNum) || amountNum <= 0) {
      setFormError('Nominal harus lebih dari 0')
      return
    }
    if (amountNum > payingRow.remainingAmount) {
      setFormError(`Nominal tidak boleh melebihi sisa hutang (${IDR.format(payingRow.remainingAmount)})`)
      return
    }
    if (!payMethodId) {
      setFormError('Pilih metode pembayaran')
      return
    }

    if (photoUploading) {
      setFormError('Tunggu foto selesai diunggah')
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const res = await driverQuestion.send(`/api/bo/customers/${payingRow.customerId}/debts/${payingRow.id}/pay`, {
        amount: amountNum, paymentMethodId: Number(payMethodId), note: payNote || undefined, proofPhotoUrl: showsPhoto ? payPhoto ?? undefined : undefined,
      })
      if (!res) {
        setSubmitting(false)
        return
      }
      const data = res.data
      if (!res.ok) {
        // Hutang sudah lunas dari sesi/tab lain, kasir lain, atau submit ganda: daftar ini
        // basi, bukan kegagalan pembayaran. Buang barisnya dan beri tahu tanpa alarm merah.
        if (res.status === 409 && typeof data.error === 'string' && data.error.includes('sudah lunas')) {
          setRows((prev) => prev.filter((r) => r.id !== payingRow.id))
          closeModal()
          setSuccessMsg('Hutang ini sudah lunas. Daftar piutang diperbarui.')
          setSubmitting(false)
          return
        }
        setFormError(data.error ?? 'Terjadi kesalahan')
        setSubmitting(false)
        return
      }

      if (data.status === 'PAID') {
        setRows((prev) => prev.filter((r) => r.id !== payingRow.id))
      } else {
        setRows((prev) =>
          prev.map((r) =>
            r.id === payingRow.id
              ? { ...r, paidAmount: data.paidAmount, remainingAmount: data.remainingAmount, status: data.status }
              : r
          )
        )
      }
      closeModal()
      setSuccessMsg('Pembayaran berhasil dicatat')
    } catch {
      setFormError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSubmitting(false)
    }
  }

  const receivableColumns: ColumnDef<ReceivableRow>[] = [
    {
      accessorKey: 'customerName',
      header: 'Customer',
      cell: ({ row }) => (
        <div>
          <Link href={`/master-data/customers/${row.original.customerId}`} className="font-medium text-foreground hover:text-primary hover:underline">
            {row.original.customerName}
          </Link>
          {row.original.customerCode && (
            <div className="text-xs text-muted-foreground font-mono">{row.original.customerCode}</div>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'trxNumber',
      header: 'No. Transaksi',
      cell: ({ row }) =>
        row.original.trxNumber ? (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTrxNumber(row.original.trxNumber)}
              className="font-mono text-xs hover:underline text-left"
            >
              {row.original.trxNumber}
            </button>
            {row.original.isGrooming && (
              <span className="inline-flex items-center gap-1 rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                Grooming <NewBadge feature="fitur/piutang-grooming" />
              </span>
            )}
          </span>
        ) : (
          <span className="font-mono text-xs">
            {row.original.note ? <span className="font-sans italic text-muted-foreground">{row.original.note}</span> : 'Manual'}
          </span>
        ),
    },
    {
      accessorKey: 'trxCreatedAt',
      header: 'Tgl. Transaksi',
      cell: ({ row }) => (
        <div>
          {formatDateOnly(row.original.trxCreatedAt ?? row.original.createdAt)}
          {!row.original.trxCreatedAt && <span className="block text-xs text-muted-foreground">Tanggal piutang manual</span>}
        </div>
      ),
    },
    {
      accessorKey: 'branchName',
      header: 'Cabang',
      cell: ({ row }) => row.original.branchName ?? '-',
    },
    {
      accessorKey: 'dueAt',
      header: 'Jatuh Tempo',
      cell: ({ row }) => {
        const overdueRow = isOverdue(row.original.dueAt, row.original.status)
        return (
          <span className={overdueRow ? 'text-destructive font-semibold' : ''}>
            {formatDateOnly(row.original.dueAt)}{overdueRow ? ' ⚠' : ''}
          </span>
        )
      },
    },
    {
      accessorKey: 'totalAmount',
      header: () => <div className="text-right">Total</div>,
      cell: ({ row }) => <div className="text-right">{IDR.format(row.original.totalAmount)}</div>,
    },
    {
      accessorKey: 'remainingAmount',
      header: () => <div className="text-right">Sisa</div>,
      cell: ({ row }) => <div className="text-right font-semibold">{IDR.format(row.original.remainingAmount)}</div>,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const { label, className } = statusBadge(row.original.status)
        return <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${className}`}>{label}</span>
      },
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="text-right">
          <button
            onClick={() => openModal(row.original)}
            className="text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
          >
            Catat Pembayaran
          </button>
        </div>
      ),
    },
  ]

  const groupColumns: ColumnDef<CustomerReceivableGroup>[] = [
    {
      accessorKey: 'customerName',
      header: 'Pelanggan',
      cell: ({ row }) => (
        <div>
          <span className="font-medium text-foreground">{row.original.customerName}</span>
          {row.original.customerCode && (
            <div className="text-xs text-muted-foreground font-mono">{row.original.customerCode}</div>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'branchName',
      header: 'Cabang',
      cell: ({ row }) => row.original.branchName ?? 'Tanpa Cabang',
    },
    {
      accessorKey: 'noteCount',
      header: () => <div className="text-right">Nota Belum Lunas</div>,
      cell: ({ row }) => <div className="text-right">{row.original.noteCount}</div>,
    },
    {
      accessorKey: 'oldestAt',
      header: 'Nota Tertua',
      cell: ({ row }) => (row.original.noteCount > 0 ? formatDateOnly(row.original.oldestAt) : '-'),
    },
    {
      accessorKey: 'overdueAmount',
      header: () => <div className="text-right">Lewat Jatuh Tempo</div>,
      cell: ({ row }) =>
        row.original.overdueAmount > 0 ? (
          <div className="text-right text-destructive font-semibold">
            {IDR.format(row.original.overdueAmount)}
            <span className="block text-xs font-normal">{row.original.overdueCount} nota</span>
          </div>
        ) : (
          <div className="text-right text-muted-foreground">-</div>
        ),
    },
    {
      accessorKey: 'totalRemaining',
      header: () => <div className="text-right">Total Sisa Piutang</div>,
      cell: ({ row }) => <div className="text-right font-semibold">{IDR.format(row.original.totalRemaining)}</div>,
    },
    {
      id: 'deposit',
      header: () => (
        <div className="text-right">
          Deposit <NewBadge feature="fitur/deposit-pelanggan" className="ml-1" />
        </div>
      ),
      cell: ({ row }) => {
        const v = depositByKey.get(row.original.key) ?? 0
        return <div className={`text-right ${v > 0 ? 'text-green-700 font-semibold' : 'text-muted-foreground'}`}>{v > 0 ? IDR.format(v) : '-'}</div>
      },
    },
    {
      id: 'writtenOff',
      header: () => (
        <div className="text-right">
          Akumulasi Diputihkan <NewBadge feature="fitur/putihkan-piutang" className="ml-1" />
        </div>
      ),
      cell: ({ row }) => {
        const v = writtenOffByKey.get(row.original.key) ?? 0
        return <div className="text-right text-muted-foreground">{v > 0 ? IDR.format(v) : '-'}</div>
      },
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="text-right">
          <Link
            href={`/reports/receivables/customer/${row.original.customerId}?branch=${row.original.branchId ?? 'NONE'}`}
            className="inline-block text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
          >
            Buka
          </Link>
        </div>
      ),
    },
  ]

  return (
    <div>
      {driverQuestion.dialog}
      <div className="mb-4"><BoDebtGuide /></div>
      <div className="mb-4 inline-flex rounded-md border border-border p-0.5 bg-muted/40" role="group" aria-label="Tampilan daftar piutang">
        <button
          type="button"
          onClick={() => setViewMode('CUSTOMER')}
          aria-pressed={byCustomer}
          className={`px-3 py-1.5 text-sm rounded ${byCustomer ? 'bg-background shadow-sm font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
        >
          Per pelanggan <NewBadge feature="fitur/piutang-per-pelanggan" className="ml-1" />
        </button>
        <button
          type="button"
          onClick={() => setViewMode('NOTE')}
          aria-pressed={!byCustomer}
          className={`px-3 py-1.5 text-sm rounded ${!byCustomer ? 'bg-background shadow-sm font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
        >
          Per nota
        </button>
      </div>

      {successMsg && (
        <div role="status" aria-live="polite" className="mb-4 px-4 py-3 rounded-md text-sm bg-green-50 border border-green-200 text-green-800">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total Piutang Outstanding</p>
          <p className="text-lg font-semibold text-foreground mt-1">{IDR.format(totalOutstanding)}</p>
        </div>
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
          <p className="text-xs text-yellow-800">Jatuh Tempo Terlewat</p>
          <p className="text-lg font-semibold text-yellow-900 mt-1">{IDR.format(overdueAmount)}</p>
          <p className="text-xs text-yellow-700 mt-0.5">{overdueCount} nota</p>
        </div>
        {byCustomer ? (
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Jumlah Pelanggan</p>
            <p className="text-lg font-semibold text-foreground mt-1">{groups.length}</p>
            <p className="text-xs text-muted-foreground mt-0.5">dihitung per cabang</p>
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Jumlah Hutang Aktif</p>
            <p className="text-lg font-semibold text-foreground mt-1">{filtered.length}</p>
            {filtered.length !== rows.length && (
              <p className="text-xs text-muted-foreground mt-0.5">dari {rows.length} total</p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={byCustomer ? 'Cari nama/kode pelanggan atau no. nota...' : 'Cari customer, kode, atau no. transaksi...'}
          className="flex-1 min-w-[220px] px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <select
          value={byCustomer && (statusFilter === 'UNPAID' || statusFilter === 'PARTIAL') ? 'ALL' : statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
        >
          <option value="ALL">{byCustomer ? 'Semua Pelanggan' : 'Semua Status'}</option>
          {!byCustomer && <option value="UNPAID">Belum Bayar</option>}
          {!byCustomer && <option value="PARTIAL">Sebagian</option>}
          <option value="OVERDUE">{byCustomer ? 'Ada yang Lewat Jatuh Tempo' : 'Jatuh Tempo Terlewat'}</option>
        </select>
        {branches.length > 0 && (
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter cabang"
            className="px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="ALL">Semua Cabang</option>
            {branches.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name}
              </option>
            ))}
            {hasUnassigned && <option value={NO_BRANCH}>Tanpa Cabang</option>}
          </select>
        )}
      </div>

      {byCustomer && (
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <p className="text-xs text-muted-foreground">
            Klik <span className="font-medium">Buka</span> untuk memilih nota yang dibayar pelanggan. Filter tanggal ada di tampilan Per nota.
          </p>
          <button
            type="button"
            onClick={() => { setSearch(''); setStatusFilter('ALL'); setBranchFilter('ALL') }}
            className="px-3 py-2 text-sm border border-border rounded-md hover:bg-accent"
          >
            Reset Filter
          </button>
        </div>
      )}

      {!byCustomer && (
      <div className="bg-card border border-border rounded-lg p-4 space-y-3 mb-4">
        <p className="text-sm font-medium">Filter Tanggal <NewBadge feature="fitur/piutang-filter-periode" className="ml-1" /></p>
        <p className="text-xs text-muted-foreground">Berdasarkan tanggal transaksi (WIB). Piutang manual memakai tanggal piutang dibuat.</p>
        <DatePeriodFilter value={period} onChange={setPeriod} today={today} />
        <button
          type="button"
          onClick={() => { setSearch(''); setStatusFilter('ALL'); setBranchFilter('ALL'); setPeriod(EMPTY_DATE_PERIOD) }}
          className="px-3 py-2 text-sm border border-border rounded-md hover:bg-accent"
        >
          Reset Filter
        </button>
      </div>

      )}

      {byCustomer ? (
        <DataTable
          data={groups}
          columns={groupColumns}
          emptyMessage="Tidak ada pelanggan dengan piutang"
          persistKey="reports-receivables-customers"
          resetPageKey={JSON.stringify([search, statusFilter, branchFilter])}
        />
      ) : (
        <DataTable
          data={filtered}
          columns={receivableColumns}
          emptyMessage="Tidak ada data piutang"
          persistKey="reports-receivables"
          resetPageKey={JSON.stringify([search, statusFilter, branchFilter, period])}
        />
      )}

      {payingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-background rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <h3 className="text-base font-semibold text-foreground mb-1">Catat Pembayaran Hutang</h3>
            <p className="text-sm text-muted-foreground mb-4">
              {payingRow.customerName} — sisa hutang:{' '}
              <span className="font-semibold text-foreground">{IDR.format(payingRow.remainingAmount)}</span>
            </p>

            {formError && (
              <div role="alert" aria-live="assertive" className="mb-4 px-3 py-2 rounded-md text-sm bg-destructive/10 border border-destructive/20 text-destructive">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmitPayment} className="space-y-4">
              <DriverDepositNotice customerId={payingRow.customerId} />
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Nominal Pembayaran <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatRupiahInput(payAmount)}
                  onChange={(e) => setPayAmount(digitsOnly(e.target.value))}
                  placeholder="Masukkan nominal"
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  required
                  data-required-message="Isi nominal pembayaran."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Metode Pembayaran <span className="text-destructive">*</span>
                </label>
                <select
                  value={payMethodId}
                  onChange={(e) => setPayMethodId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  required
                >
                  {paymentMethods.map((pm) => (
                    <option key={pm.id} value={pm.id}>{pm.name}</option>
                  ))}
                </select>
              </div>

              {showsPhoto && (
                <ProofPhotoField value={payPhoto} onChange={setPayPhoto} onUploadingChange={setPhotoUploading} disabled={submitting} />
              )}

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Keterangan</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Opsional"
                  maxLength={255}
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="px-4 py-2 text-sm rounded-md border border-border text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedTrxNumber && (
        <TransactionDetailModal
          trxNumber={selectedTrxNumber}
          onClose={() => setSelectedTrxNumber(null)}
        />
      )}
    </div>
  )
}
