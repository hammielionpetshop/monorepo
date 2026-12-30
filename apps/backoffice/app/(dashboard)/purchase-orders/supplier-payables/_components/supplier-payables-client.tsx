'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { ColumnDef } from '@tanstack/react-table'
import { formatDateTime, formatWIB } from '@petshop/shared'
import { DataTable } from '@/components/ui/data-table'
import { usePersistedFilterState } from '@/components/ui/use-persisted-filter-state'
import { daysUntilDue, dueState, type DueState } from '@/lib/supplier-due-date'
import type { SupplierPayable, SupplierPayment, Option, SupplierCredit } from './types'
import { SupplierPaymentDialog } from './supplier-payment-dialog'
import { SupplierWaiveDialog } from './supplier-waive-dialog'
import { SupplierPaymentCancelDialog } from './supplier-payment-cancel-dialog'
import { ProofPhotoLink } from '@/components/ui/proof-photo-field'
import { NewBadge } from '@/components/ui/new-badge'
import { groupPayablesBySupplier, isPayable, isWaiting, isWaivable, remainingOf } from '../_lib/payable-state'
import { SupplierGroupsTable } from './supplier-groups-table'
import type { LatestReconcile } from '@/lib/services/supplier-reconcile'
import { SupplierBulkPayPanel } from './supplier-bulk-pay-panel'

const ALL = 'ALL'
const FILTERS_STORAGE_KEY = 'po-supplier-payables'
const WORK_STORAGE_KEY = 'po-supplier-payables-work'

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  UNPAID:  { label: 'Belum Bayar', color: 'bg-red-100 text-red-700' },
  PARTIAL: { label: 'Sebagian',    color: 'bg-yellow-100 text-yellow-800' },
  PAID:    { label: 'Lunas',       color: 'bg-green-100 text-green-800' },
  WAIVED:  { label: 'Dihapus',     color: 'bg-gray-100 text-gray-500' },
}

const TABS = [
  { key: 'OPEN',    label: 'Belum Lunas' },
  { key: 'OVERDUE', label: 'Terlambat' },
  { key: 'WAITING', label: 'Menunggu Faktur' },
  { key: 'PAID',    label: 'Lunas' },
  { key: 'WAIVED',  label: 'Dihapus' },
  { key: 'all',     label: 'Semua' },
]

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

interface Props {
  payables: SupplierPayable[]
  canPay: boolean
  canWaive: boolean
  canCancelPayment: boolean
  paymentMethods: Option[]
  supplierCredits: SupplierCredit[]
  /** Tanggal hari ini (WIB, YYYY-MM-DD) dari server — batas atas tanggal bayar. */
  today: string
  /** Dari link "Lihat di Hutang Supplier" di detail PO (?q=No. PO). */
  initialSearch: string | null
  /** Layar kerja satu supplier di satu cabang: data sudah disaring server, filter supplier/cabang disembunyikan. */
  workScope?: { supplierId: number; supplierName: string; branchId: number; branchName: string }
  /** Cocokkan Hutang: catatan terakhir per "supplierId:branchId"; tidak diisi = fitur mati / tanpa hak lihat. */
  reconcileByPair?: Record<string, LatestReconcile>
}

type ViewMode = 'SUPPLIER' | 'BILL'

export function SupplierPayablesClient({ payables, canPay, canWaive, canCancelPayment, paymentMethods, supplierCredits, today, initialSearch, workScope, reconcileByPair }: Props) {
  const router = useRouter()
  const storageKey = workScope ? WORK_STORAGE_KEY : FILTERS_STORAGE_KEY
  const [activeTab, setActiveTab] = usePersistedFilterState(storageKey, 'activeTab', 'OPEN')
  const [branchFilter, setBranchFilter] = usePersistedFilterState(storageKey, 'branchFilter', ALL)
  const [supplierFilter, setSupplierFilter] = usePersistedFilterState(storageKey, 'supplierFilter', ALL)
  const [search, setSearch] = usePersistedFilterState(storageKey, 'search', '')
  const [savedViewMode, setViewMode] = usePersistedFilterState<ViewMode>(FILTERS_STORAGE_KEY, 'viewMode', 'SUPPLIER')
  const viewMode: ViewMode = workScope ? 'BILL' : savedViewMode
  const bySupplier = viewMode === 'SUPPLIER'

  const [payingRow, setPayingRow] = useState<SupplierPayable | null>(null)
  const [historyRow, setHistoryRow] = useState<SupplierPayable | null>(null)
  const [cancellingPayment, setCancellingPayment] = useState<SupplierPayment | null>(null)
  const [waivingRow, setWaivingRow] = useState<SupplierPayable | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  // Tahap 2: centang tagihan untuk Bayar Sekaligus (layar kerja saja).
  const [checked, setChecked] = useState<Set<number>>(() => new Set())

  useEffect(() => {
    if (!initialSearch) return
    setSearch(initialSearch)
    setViewMode('BILL')
    setActiveTab('all')
    setBranchFilter(ALL)
    setSupplierFilter(ALL)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSearch])

  useEffect(() => {
    if (!successMsg) return
    const t = setTimeout(() => setSuccessMsg(null), 3000)
    return () => clearTimeout(t)
  }, [successMsg])

  const openPayModal = useCallback((row: SupplierPayable) => {
    setPayingRow(row)
    document.body.style.overflow = 'hidden'
  }, [])

  const openHistoryModal = useCallback((row: SupplierPayable) => {
    setHistoryRow(row)
    document.body.style.overflow = 'hidden'
  }, [])

  const openWaiveModal = useCallback((row: SupplierPayable) => {
    setWaivingRow(row)
    document.body.style.overflow = 'hidden'
  }, [])

  const closeModal = useCallback(() => {
    setWaivingRow(null)
    setPayingRow(null)
    setHistoryRow(null)
    setCancellingPayment(null)
    document.body.style.overflow = ''
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal()
    }
    if (historyRow && !cancellingPayment) document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [historyRow, cancellingPayment, closeModal])

  const branchOptions = useMemo(() => uniqueOptions(payables.map(p => [p.branchId, p.branchName])), [payables])
  const supplierOptions = useMemo(() => uniqueOptions(payables.map(p => [p.supplierId, p.supplierName])), [payables])

  // Kartu ringkasan & hitungan tab mengikuti filter cabang + supplier, supaya angkanya
  // selalu cocok dengan isi tabel.
  const scoped = useMemo(() => payables.filter(p =>
    (branchFilter === ALL || p.branchId === Number(branchFilter)) &&
    (supplierFilter === ALL || p.supplierId === Number(supplierFilter))
  ), [payables, branchFilter, supplierFilter])

  const stateOf = useCallback(
    (p: SupplierPayable): DueState => (isPayable(p) ? dueState(p.dueDate, today) : 'NONE'),
    [today]
  )

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = groupPayablesBySupplier(scoped, today)
    return q ? all.filter(g => g.supplierName.toLowerCase().includes(q)) : all
  }, [scoped, today, search])

  const filtered = useMemo(() => {
    const byTab = scoped.filter(p =>
      activeTab === 'all' ? true
        : activeTab === 'OPEN' ? isPayable(p)
        : activeTab === 'OVERDUE' ? stateOf(p) === 'OVERDUE'
        : activeTab === 'WAITING' ? isWaiting(p)
        : p.status === activeTab
    )
    const q = search.trim().toLowerCase()
    if (!q) return byTab
    return byTab.filter(p =>
      `${p.poNumber} ${p.invoiceNumber ?? ''} ${p.supplierName ?? ''}`.toLowerCase().includes(q)
    )
  }, [scoped, activeTab, search, stateOf])

  const openOnes = scoped.filter(isPayable)
  const waitingOnes = scoped.filter(isWaiting)
  const waitingEstimate = waitingOnes.reduce((s, p) => s + Math.max(p.estimatedTotal - p.paidAmount, 0), 0)
  const totalOutstanding = openOnes.reduce((s, p) => s + remainingOf(p), 0)
  const overdueOnes = openOnes.filter(p => stateOf(p) === 'OVERDUE')
  const overdueAmount = overdueOnes.reduce((s, p) => s + remainingOf(p), 0)
  const soonOnes = openOnes.filter(p => stateOf(p) === 'SOON')
  const soonAmount = soonOnes.reduce((s, p) => s + remainingOf(p), 0)
  const totalPaid = scoped.reduce((s, p) => s + p.paidAmount, 0)
  const totalReturDeduction = scoped.reduce(
    (s, p) => s + p.payments.filter(pay => pay.method === 'RETUR' || pay.method === 'BATAL RETUR').reduce((a, pay) => a + pay.amount, 0),
    0,
  )
  const bulkEnabled = !!workScope && canPay
  const payableOnes = useMemo(() => payables.filter(isPayable), [payables])
  const selectedBills = useMemo(() => payableOnes.filter(p => checked.has(p.id)), [payableOnes, checked])

  // Sesudah data dimuat ulang, buang centang tagihan yang sudah lunas/tertutup.
  useEffect(() => {
    setChecked(prev => {
      const ids = new Set(payableOnes.map(p => p.id))
      const next = new Set([...prev].filter(id => ids.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [payableOnes])

  const toggleChecked = useCallback((id: number) => {
    setChecked(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const creditBySupplier = new Map(supplierCredits.map(c => [c.supplierId, c.balance]))
  const visibleCredits = supplierCredits.filter(c =>
    workScope ? c.supplierId === workScope.supplierId : supplierFilter === ALL || c.supplierId === Number(supplierFilter)
  )

  function tabCount(key: string) {
    if (key === 'all') return scoped.length
    if (key === 'OPEN') return openOnes.length
    if (key === 'OVERDUE') return overdueOnes.length
    if (key === 'WAITING') return waitingOnes.length
    return scoped.filter(p => p.status === key).length
  }

  const selectColumn: ColumnDef<SupplierPayable> = {
    id: 'select',
    header: '',
    cell: ({ row }) => {
      const p = row.original
      if (!isPayable(p)) return null
      return (
        <input
          type="checkbox"
          checked={checked.has(p.id)}
          onChange={() => toggleChecked(p.id)}
          aria-label={`Centang ${p.poNumber} untuk Bayar Sekaligus`}
          className="h-4 w-4 cursor-pointer"
        />
      )
    },
  }

  const allColumns: ColumnDef<SupplierPayable>[] = [
    {
      accessorKey: 'poNumber',
      header: 'No. PO',
      cell: ({ row }) => (
        <a
          href={`/purchase-orders/${row.original.poId}`}
          className="font-mono text-xs font-medium text-primary hover:underline whitespace-nowrap"
        >
          {row.original.poNumber}
        </a>
      ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Diterima',
      cell: ({ row }) => (
        <span className="text-muted-foreground whitespace-nowrap">{formatWIB(row.original.createdAt)}</span>
      ),
    },
    {
      accessorKey: 'supplierName',
      header: 'Supplier',
      cell: ({ row }) => <span className="font-medium">{row.original.supplierName ?? '-'}</span>,
    },
    {
      accessorKey: 'branchName',
      header: 'Cabang',
      cell: ({ row }) => <span className="text-muted-foreground">{row.original.branchName ?? '-'}</span>,
    },
    {
      accessorKey: 'dueDate',
      header: 'Jatuh Tempo',
      cell: ({ row }) => {
        const p = row.original
        if (!p.dueDate) {
          return <span className="text-xs text-muted-foreground" title="Termin supplier belum diatur">-</span>
        }
        const state = stateOf(p)
        const days = daysUntilDue(p.dueDate, today)
        return (
          <div className="whitespace-nowrap" title={p.paymentTermDays != null ? `Termin ${p.paymentTermDays} hari` : undefined}>
            <div className={state === 'OVERDUE' ? 'text-destructive font-semibold' : 'text-foreground'}>
              {formatWIB(`${p.dueDate}T12:00:00+07:00`)}
            </div>
            {state === 'OVERDUE' && <div className="text-xs text-destructive">⚠ terlambat {-days} hari</div>}
            {state === 'SOON' && (
              <div className="text-xs text-amber-700">{days === 0 ? 'hari ini' : `${days} hari lagi`}</div>
            )}
          </div>
        )
      },
    },
    {
      accessorKey: 'invoiceNumber',
      header: 'No. Faktur',
      cell: ({ row }) => <span className="text-muted-foreground">{row.original.invoiceNumber || '-'}</span>,
    },
    {
      accessorKey: 'totalAmount',
      header: () => <div className="text-right">Tagihan</div>,
      cell: ({ row }) => {
        const p = row.original
        if (isWaiting(p)) {
          return (
            <div className="text-right whitespace-nowrap" title="Harga faktur belum lengkap — perkiraan dari harga rencana / modal terakhir">
              <div className="text-amber-800">≈ {rupiah(p.estimatedTotal)}</div>
              <div className="text-xs text-amber-700">perkiraan</div>
            </div>
          )
        }
        return <div className="text-right whitespace-nowrap">{rupiah(p.totalAmount)}</div>
      },
    },
    {
      accessorKey: 'paidAmount',
      header: () => <div className="text-right">Sudah Bayar</div>,
      cell: ({ row }) => (
        <div className="text-right text-green-600 whitespace-nowrap">
          {row.original.paidAmount > 0 ? rupiah(row.original.paidAmount) : '-'}
        </div>
      ),
    },
    {
      id: 'sisa',
      header: () => <div className="text-right">Sisa</div>,
      cell: ({ row }) => {
        if (isWaiting(row.original)) return <div className="text-right text-xs text-amber-700">menunggu faktur</div>
        const sisa = row.original.totalAmount - row.original.paidAmount
        if (sisa > 0) return <div className="text-right font-semibold text-red-600 whitespace-nowrap">{rupiah(sisa)}</div>
        if (sisa < 0) {
          return (
            <div className="text-right text-xs text-amber-700 whitespace-nowrap" title="Faktur dikoreksi turun setelah dibayar">
              Lebih bayar {rupiah(-sisa)}
            </div>
          )
        }
        return <div className="text-right">-</div>
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        if (isWaiting(row.original)) {
          return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap bg-amber-100 text-amber-800">
              Menunggu Faktur
            </span>
          )
        }
        const p = row.original
        const st = STATUS_CONFIG[p.status] ?? { label: p.status, color: 'bg-gray-100 text-gray-600' }
        return (
          <div className="max-w-[16rem]">
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${st.color}`}>
              {st.label}
            </span>
            {p.status === 'WAIVED' && p.waiveReason && (
              <p className="mt-1 text-xs text-muted-foreground line-clamp-2" title={p.waiveReason}>
                {p.waiveReason}
                {p.waivedByName && <span> — {p.waivedByName}</span>}
              </p>
            )}
          </div>
        )
      },
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const p = row.original
        return (
          <div className="flex items-center justify-end gap-3">
            {p.payments.length > 0 && (
              <button
                type="button"
                onClick={() => openHistoryModal(p)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline whitespace-nowrap"
              >
                Riwayat ({p.payments.filter(pay => !pay.cancelledAt).length})
              </button>
            )}
            {isWaiting(p) && (
              <a
                href={`/purchase-orders/${p.poId}`}
                className="text-xs font-medium text-amber-800 hover:underline whitespace-nowrap"
                title="Isi harga faktur di detail PO dulu, baru bisa dibayar"
              >
                Isi harga dulu →
              </a>
            )}
            {canWaive && isWaivable(p) && (
              <button
                type="button"
                onClick={() => openWaiveModal(p)}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-destructive hover:underline whitespace-nowrap"
                title="Relakan tagihan tanpa uang keluar (alasan wajib)"
              >
                Bebaskan Hutang <NewBadge feature="fitur/bebaskan-hutang-supplier" />
              </button>
            )}
            {canPay && isPayable(p) && (
              <button
                type="button"
                onClick={() => openPayModal(p)}
                className="text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors whitespace-nowrap"
              >
                Catat Pembayaran
              </button>
            )}
          </div>
        )
      },
    },
  ]

  const columns = workScope
    ? [
        ...(bulkEnabled ? [selectColumn] : []),
        ...allColumns.filter(c => !('accessorKey' in c) || (c.accessorKey !== 'supplierName' && c.accessorKey !== 'branchName')),
      ]
    : allColumns

  return (
    <div className="space-y-4">
      {!workScope && (
        <div className="inline-flex rounded-md border border-border p-0.5 bg-muted/40" role="group" aria-label="Tampilan daftar hutang supplier">
          <button
            type="button"
            onClick={() => setViewMode('SUPPLIER')}
            aria-pressed={bySupplier}
            className={`px-3 py-1.5 text-sm rounded ${bySupplier ? 'bg-background shadow-sm font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Per supplier <NewBadge feature="fitur/hutang-supplier-per-supplier" className="ml-1" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('BILL')}
            aria-pressed={!bySupplier}
            className={`px-3 py-1.5 text-sm rounded ${!bySupplier ? 'bg-background shadow-sm font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Per tagihan
          </button>
        </div>
      )}

      {successMsg && (
        <div role="status" aria-live="polite" className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-md text-sm">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Sisa Hutang ke Supplier</p>
          <p className="text-lg font-semibold text-red-600 mt-1">{rupiah(totalOutstanding)}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{openOnes.length} PO belum lunas</p>
          {waitingOnes.length > 0 && (
            <p className="text-xs text-amber-700 mt-0.5">
              + ≈ {rupiah(waitingEstimate)} perkiraan ({waitingOnes.length} PO menunggu faktur)
            </p>
          )}
        </div>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-xs text-red-800">Lewat Jatuh Tempo</p>
          <p className="text-lg font-semibold text-red-900 mt-1">{rupiah(overdueAmount)}</p>
          <p className="text-xs text-red-800 mt-0.5">{overdueOnes.length} PO</p>
        </div>
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
          <p className="text-xs text-yellow-800">Jatuh Tempo ≤ 7 Hari</p>
          <p className="text-lg font-semibold text-yellow-900 mt-1">{rupiah(soonAmount)}</p>
          <p className="text-xs text-yellow-800 mt-0.5">{soonOnes.length} PO</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Sudah Dibayar</p>
          <p className="text-lg font-semibold text-green-600 mt-1">{rupiah(totalPaid)}</p>
          {totalReturDeduction > 0 && (
            <p className="text-xs text-muted-foreground mt-0.5">termasuk potongan retur {rupiah(totalReturDeduction)}</p>
          )}
        </div>
      </div>

      {visibleCredits.length > 0 && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">Saldo di Supplier (kelebihan retur)</p>
          <p className="text-xs text-emerald-800 mt-0.5">
            {workScope
              ? 'Dipakai lewat "Potong Saldo Supplier dulu" di Bayar Sekaligus, atau "Bayar dari Saldo Supplier" di Catat Pembayaran per tagihan.'
              : 'Dipakai saat mencatat pembayaran tagihan supplier itu — pilih "Bayar dari Saldo Supplier".'}
            {workScope && ' Saldo ini milik supplier untuk semua cabang: bila dipakai di sini, saldo di cabang lain ikut berkurang.'}
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {visibleCredits.map(c => (
              <li key={c.supplierId}>
                {c.supplierName}: <span className="font-semibold">{rupiah(c.balance)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {bulkEnabled && workScope && payableOnes.length > 0 && (
        <SupplierBulkPayPanel
          supplierId={workScope.supplierId}
          branchId={workScope.branchId}
          selected={selectedBills}
          payableCount={payableOnes.length}
          creditBalance={creditBySupplier.get(workScope.supplierId) ?? 0}
          paymentMethods={paymentMethods}
          today={today}
          onSelectAll={() => setChecked(new Set(payableOnes.map(p => p.id)))}
          onClear={() => setChecked(new Set())}
          onSaved={(message) => {
            setChecked(new Set())
            setSuccessMsg(message)
            router.refresh()
          }}
        />
      )}

      <div className={`flex flex-wrap items-center justify-between gap-3 ${bySupplier ? '' : 'border-b border-border'}`}>
        {bySupplier ? (
          <p className="text-xs text-muted-foreground">
            Klik nama supplier untuk melihat cabangnya, lalu <span className="font-medium">Buka</span> untuk membayar tagihan supplier itu di cabang itu.
          </p>
        ) : (
        <div className="flex gap-1">
          {TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
                activeTab === tab.key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
              <span className="ml-1.5 text-xs bg-muted rounded-full px-1.5 py-0.5">{tabCount(tab.key)}</span>
            </button>
          ))}
        </div>
        )}
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={bySupplier ? 'Cari nama supplier...' : workScope ? 'Cari no. PO, faktur...' : 'Cari no. PO, faktur, supplier...'}
            className="w-56 px-3 py-1.5 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {!workScope && supplierOptions.length > 1 && (
            <select
              value={supplierFilter}
              onChange={e => setSupplierFilter(e.target.value)}
              aria-label="Filter supplier"
              className={filterSelectClass}
            >
              <option value={ALL}>Semua Supplier</option>
              {supplierOptions.map(s => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
            </select>
          )}
          {!workScope && branchOptions.length > 1 && (
            <select
              value={branchFilter}
              onChange={e => setBranchFilter(e.target.value)}
              aria-label="Filter cabang"
              className={filterSelectClass}
            >
              <option value={ALL}>Semua Cabang</option>
              {branchOptions.map(b => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
            </select>
          )}
        </div>
      </div>

      {bySupplier ? (
        <SupplierGroupsTable groups={groups} creditBySupplier={creditBySupplier} reconcileByPair={reconcileByPair} />
      ) : (
        <DataTable
          data={filtered}
          resetPageKey={JSON.stringify([activeTab, branchFilter, supplierFilter, search])}
          columns={columns}
          emptyMessage="Tidak ada data untuk filter ini."
          persistKey={workScope ? 'po-supplier-payables-work' : 'po-supplier-payables'}
        />
      )}

      {payingRow && (
        <SupplierPaymentDialog
          target={{
            id: payingRow.id,
            poNumber: payingRow.poNumber,
            supplierName: payingRow.supplierName,
            remaining: remainingOf(payingRow),
            creditBalance: creditBySupplier.get(payingRow.supplierId) ?? 0,
          }}
          paymentMethods={paymentMethods}
          today={today}
          onClose={closeModal}
          onSaved={(message) => {
            closeModal()
            setSuccessMsg(message)
            router.refresh()
          }}
        />
      )}

      {waivingRow && (
        <SupplierWaiveDialog
          target={{
            id: waivingRow.id,
            poNumber: waivingRow.poNumber,
            supplierName: waivingRow.supplierName,
            amount: waivingRow.totalAmount,
          }}
          onClose={closeModal}
          onSaved={(message) => {
            closeModal()
            setSuccessMsg(message)
            router.refresh()
          }}
        />
      )}

      {historyRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={closeModal}>
          <div
            role="dialog"
            aria-modal="true"
            onClick={e => e.stopPropagation()}
            className="bg-background rounded-lg shadow-lg w-full max-w-3xl mx-4 p-6"
          >
            <h3 className="text-base font-semibold text-foreground mb-1">Riwayat Pembayaran</h3>
            <p className="text-sm text-muted-foreground mb-4">
              {historyRow.supplierName ?? '-'} · <span className="font-mono">{historyRow.poNumber}</span>
            </p>

            <div className="max-h-[60vh] overflow-auto border border-border rounded-md">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="text-left font-medium px-3 py-2">Tanggal</th>
                    <th className="text-right font-medium px-3 py-2">Nominal</th>
                    <th className="text-left font-medium px-3 py-2">Metode</th>
                    <th className="text-left font-medium px-3 py-2">
                      <span className="inline-flex items-center gap-1.5">Dibayar dari <NewBadge feature="fitur/dibayar-dari-supplier" /></span>
                    </th>
                    <th className="text-left font-medium px-3 py-2">
                      <span className="inline-flex items-center gap-1.5">Bukti / Keterangan <NewBadge feature="fitur/foto-bukti-transfer" /></span>
                    </th>
                    <th className="text-left font-medium px-3 py-2">Dicatat oleh</th>
                    {canCancelPayment && (
                      <th className="px-3 py-2"><NewBadge feature="fitur/batal-bayar-supplier" /></th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {historyRow.payments.map(pay => (
                    <tr key={pay.id} className={`border-t border-border align-top ${pay.cancelledAt ? 'bg-muted/30' : ''}`}>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(pay.paidAt)}</td>
                      <td className={`px-3 py-2 text-right font-medium whitespace-nowrap ${pay.cancelledAt ? 'line-through text-muted-foreground' : ''}`}>{rupiah(pay.amount)}</td>
                      <td className="px-3 py-2">{pay.method}</td>
                      <td className="px-3 py-2">
                        {pay.noMoney ? (
                          <span className="text-muted-foreground">-</span>
                        ) : pay.moneyPlaceName ? (
                          pay.moneyPlaceName
                        ) : (
                          <span className="italic text-muted-foreground">belum diketahui</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {pay.referenceNumber && <div>{pay.referenceNumber}</div>}
                        {pay.note && <div>{pay.note}</div>}
                        <ProofPhotoLink url={pay.proofPhotoUrl} />
                        {!pay.referenceNumber && !pay.note && !pay.proofPhotoUrl && !pay.cancelledAt && '-'}
                        {pay.cancelledAt && (
                          <div className="mt-1 text-xs text-destructive">
                            <span className="font-semibold">Dibatalkan</span> {formatDateTime(pay.cancelledAt)}
                            {pay.cancelledByName && ` oleh ${pay.cancelledByName}`}: {pay.cancelReason}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{pay.paidByName ?? '-'}</td>
                      {canCancelPayment && (
                        <td className="px-3 py-2 text-right">
                          {pay.cancellable && (
                            <button
                              type="button"
                              onClick={() => setCancellingPayment(pay)}
                              className="text-xs font-medium text-destructive hover:underline"
                            >
                              Batalkan
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="flex gap-6">
                <span className="text-muted-foreground">Tagihan <span className="font-semibold text-foreground">{rupiah(historyRow.totalAmount)}</span></span>
                <span className="text-muted-foreground">Dibayar <span className="font-semibold text-green-600">{rupiah(historyRow.paidAmount)}</span></span>
                <span className="text-muted-foreground">Sisa <span className="font-semibold text-red-600">{rupiah(remainingOf(historyRow))}</span></span>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 text-sm rounded-md border border-border text-foreground hover:bg-muted transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {historyRow && cancellingPayment && (
        <SupplierPaymentCancelDialog
          payable={historyRow}
          payment={cancellingPayment}
          onClose={() => setCancellingPayment(null)}
          onSaved={(message) => {
            closeModal()
            setSuccessMsg(message)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

const filterSelectClass = 'px-3 py-1.5 rounded-md border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30'

function uniqueOptions(pairs: [number, string | null][]): Option[] {
  const map = new Map<number, string>()
  for (const [id, name] of pairs) if (name) map.set(id, name)
  return [...map.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id-ID'))
}
