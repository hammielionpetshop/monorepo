'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { NewBadge } from '@/components/ui/new-badge'
import type { ColumnDef } from '@tanstack/react-table'
import type { ShiftBreakdownSummary, ShiftDayRecap } from '@petshop/shared'
import { formatWIB } from '@petshop/shared'
import { DataTable } from '@/components/ui/data-table'
import SettlementPrint from '@/components/pos/settlement-print'
import { printSettlement } from '@/lib/print-settlement'
import { warmUpQz } from '@/lib/print-receipt'
import { DepositVerification, type DepositInfo } from './deposit-verification'
import { LateExpensePanel, LateExpensePendingBanner } from './late-expense-panel'
import { DepositStatusPanel, type ShiftDepositStatusView } from './deposit-status-panel'
import Link from 'next/link'
import { groupEstafetShifts, groupTotals, type ShiftGroupTotals, type ShiftRowGroup } from './shift-history-groups'
import { ShiftDayDetail } from './shift-day-detail'
import { ShiftTransactionsModal } from './shift-transactions-modal'

type ShiftListItem = {
  id: number
  shiftNumber: number
  branchId: number
  branchName: string | null
  /** Multi laci: laci shift ini; `drawerName` hanya diisi untuk cabang 2 laci. */
  moneyPlaceId?: number
  drawerName?: string | null
  openedByName: string | null
  openedAt: string
  closedAt: string | null
  forceClosedAt: string | null
  status: string
  origin: string
  openingCash: number
  totalClosingCashReal: number | null
  totalClosingCashExpected: number | null
  totalVariance: number | null
  cashierCount: number
  settlementNotes: string | null
  /** F2-2: shift ini diverifikasi lewat menu Setoran. */
  depositFlow?: boolean
  cashDepositStatus?: string | null
  cashDepositNumber?: string | null
} & DepositInfo

type CashierBreakdown = {
  cashierId: number
  cashierName: string | null
  totalSalesCash: number
  totalSalesQris: number
  totalSalesDebit: number
  totalSalesCredit: number
  totalSalesDebt: number
  totalSales: number
  totalDiscount: number
  totalTransactions: number
  totalExpenses: number
  modalShare: number | null
  expectedCash: number | null
  realCash: number | null
  variance: number | null
  isVarianceFlagged: boolean
}

type Expense = {
  id: number
  cashierName: string | null
  categoryName: string | null
  categoryCustom: string | null
  amount: number
  note: string
  proofImage: string | null
  createdAt: string
}

type Session = {
  id: number
  cashierName: string | null
  joinedAt: string
  stoppedAt: string | null
  status: string
}

type NonCashPayment = {
  createdAt: string
  amount: number
  paymentMethodName: string
}

type DebtPaymentReceived = {
  createdAt: string
  amount: number
  paymentMethodName: string
  isCash: boolean
  customerName: string | null
  trxNumber: string | null
  receivedByName: string | null
}

type ShiftEstimate = {
  totalSales: number
  totalTransactions: number
  totalExpenses: number
  totalDiscount: number
  totalDebtPaymentCash: number
  /** Kas penjualan + pelunasan tunai yang harus ada di laci, DI LUAR modal awal. */
  expectedCash: number
}

type ShiftDetail = {
  shift: ShiftListItem & {
    openedByName: string | null
    closedByName: string | null
    forceClosedByName: string | null
  }
  breakdowns: CashierBreakdown[]
  /** true bila shift masih berjalan — angka dihitung langsung, belum dikunci settlement. */
  breakdownIsEstimated?: boolean
  estimate?: ShiftEstimate | null
  expenses: Expense[]
  sessions: Session[]
  nonCashPayments: NonCashPayment[]
  debtPaymentsReceived?: DebtPaymentReceived[]
  totalDebtPaymentCash?: number
  dayRecap?: ShiftDayRecap | null
  depositStatus?: ShiftDepositStatusView
}

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  OPEN: { label: 'Berlangsung', className: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  CLOSED: { label: 'Selesai', className: 'bg-green-500/10 text-green-600 border-green-500/20' },
  FORCE_CLOSED: { label: 'Ditutup Paksa', className: 'bg-red-500/10 text-red-600 border-red-500/20' },
}

const SESSION_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Aktif',
  STOPPED: 'Selesai',
}

function formatRupiah(amount: number | null | undefined) {
  if (amount == null) return '-'
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
}

function formatDateTime(dateStr: string | null | undefined) {
  return formatWIB(dateStr, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDate(dateStr: string | null | undefined) {
  return formatWIB(dateStr, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

function buildPrintSummary(detail: ShiftDetail): ShiftBreakdownSummary {
  const s = detail.shift
  return {
    shift: {
      ...s,
      openedAt: s.openedAt as unknown as Date,
      closedAt: (s.closedAt ?? s.forceClosedAt) as unknown as Date,
      settlementNotes: s.settlementNotes ?? undefined,
    } as unknown as ShiftBreakdownSummary['shift'],
    breakdowns: detail.breakdowns.map((b) => ({
      ...b,
      cashierName: b.cashierName ?? undefined,
      totalDiscount: b.totalDiscount ?? 0,
      modalShare: b.modalShare ?? 0,
      expectedCash: b.expectedCash ?? 0,
      realCash: b.realCash ?? null,
      variance: b.variance ?? null,
    })),
    totalExpectedCash: s.totalClosingCashExpected ?? 0,
    totalRealCash: s.totalClosingCashReal ?? 0,
    totalVariance: s.totalVariance ?? 0,
    nonCashPayments: detail.nonCashPayments ?? [],
    debtPaymentsReceived: detail.debtPaymentsReceived ?? [],
    totalDebtPaymentCash: detail.totalDebtPaymentCash ?? 0,
    expenses: (detail.expenses ?? []).map((e) => ({
      createdAt: e.createdAt,
      amount: e.amount,
      note: e.note,
      categoryName: e.categoryName,
      categoryCustom: e.categoryCustom,
      cashierName: e.cashierName,
    })),
    dayRecap: detail.dayRecap ?? null,
  }
}

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_LABELS[status] ?? { label: status, className: 'bg-muted text-muted-foreground border-border' }
  return (
    <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-md border ${cfg.className}`}>
      {cfg.label}
    </span>
  )
}

function OriginBadge({ origin }: { origin: string }) {
  if (origin !== 'BACKOFFICE') return null
  return (
    <span
      className="inline-block px-2 py-0.5 text-xs font-medium rounded-md border bg-blue-50 text-blue-700 border-blue-200"
      title="Shift dibuka otomatis oleh backoffice (bulk sale), bukan shift kasir"
    >
      Backoffice
    </span>
  )
}

/** Setoran kelompok estafet: verifikasi tetap per shift, di sini hanya ringkasannya. */
function GroupDepositCell({ totals }: { totals: ShiftGroupTotals }) {
  if (totals.depositEligible === 0) return <span className="text-muted-foreground">-</span>
  if (totals.depositVerified < totals.depositEligible) {
    return (
      <span className="inline-block px-2 py-0.5 text-xs font-medium rounded-md border bg-amber-500/10 text-amber-700 border-amber-500/20">
        {totals.depositVerified}/{totals.depositEligible} diverifikasi
      </span>
    )
  }
  if (totals.depositVariance === 0) {
    return <span className="text-green-600 text-xs font-medium">✓ Cocok ({totals.depositVerified}/{totals.depositEligible})</span>
  }
  return <VarianceCell variance={totals.depositVariance} />
}

/** Kolom Cabang: nama cabang, plus nama laci untuk cabang 2 laci (multi laci). */
function BranchDrawer({ shift, muted = false }: { shift: ShiftListItem; muted?: boolean }) {
  return (
    <span className={muted ? 'text-muted-foreground' : undefined}>
      {shift.branchName ?? '-'}
      {shift.drawerName && <span className="ml-1 text-xs font-medium text-primary">· {shift.drawerName}</span>}
    </span>
  )
}

function DepositCell({ shift }: { shift: ShiftListItem }) {
  if (shift.status === 'OPEN') return <span className="text-muted-foreground">-</span>
  if (shift.depositFlow) {
    if (shift.cashDepositStatus === 'VERIFIED') {
      return <Link href="/deposits?tab=history" className="text-green-600 text-xs font-medium hover:underline">✓ {shift.cashDepositNumber}</Link>
    }
    return (
      <Link
        href={shift.cashDepositStatus === 'PENDING' ? '/deposits' : '/deposits?tab=undeposited'}
        className="inline-block px-2 py-0.5 text-xs font-medium rounded-md border bg-amber-500/10 text-amber-700 border-amber-500/20 hover:underline"
      >
        {shift.cashDepositStatus === 'PENDING' ? 'Menunggu verifikasi' : 'Belum disetor'}
      </Link>
    )
  }
  if (shift.origin === 'BACKOFFICE') return <span className="text-muted-foreground">-</span>
  if (shift.depositVerifiedAt == null) {
    return (
      <span className="inline-block px-2 py-0.5 text-xs font-medium rounded-md border bg-amber-500/10 text-amber-700 border-amber-500/20">
        Belum diverifikasi
      </span>
    )
  }
  const v = shift.depositVariance ?? 0
  if (v === 0) return <span className="text-green-600 text-xs font-medium">✓ Cocok</span>
  return <VarianceCell variance={v} />
}

function VarianceCell({ variance }: { variance: number | null }) {
  if (variance == null) return <span className="text-muted-foreground">-</span>
  const color = variance < 0 ? 'text-red-600' : variance > 0 ? 'text-green-600' : 'text-muted-foreground'
  return <span className={color}>{formatRupiah(variance)}</span>
}

export function ShiftHistoryClient({
  branches,
  canVerify,
  canCorrect,
}: {
  branches: { id: number; name: string }[]
  canVerify: boolean
  canCorrect: boolean
}) {
  const [data, setData] = useState<ShiftListItem[]>([])
  const [appliedFilterKey, setAppliedFilterKey] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [depositFilter, setDepositFilter] = useState('')

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<ShiftDetail | null>(null)
  const [isDetailLoading, setIsDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<'breakdown' | 'expenses' | 'sessions' | 'debt'>('breakdown')
  // Popup daftar nota saat angka Trx di Breakdown Kasir diklik.
  const [trxModal, setTrxModal] = useState<{ cashierId: number; cashierName: string; trxCount: number } | null>(null)
  const [proofImage, setProofImage] = useState<string | null>(null)
  const [isPrinting, setIsPrinting] = useState(false)

  // Estafet: shift kasir satu cabang di hari yang sama tampil sebagai satu baris (tertutup
  // bawaannya). Dimatikan saat filter status/setoran aktif — filter itu untuk mencari shift
  // satuan, dan kelompok yang anggotanya tersaring sebagian akan menampilkan total yang menipu.
  const [groupEstafet, setGroupEstafet] = useState(true)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [dayGroup, setDayGroup] = useState<ShiftRowGroup<ShiftListItem> | null>(null)
  const [dayDetail, setDayDetail] = useState<ShiftDetail | null>(null)
  const [isDayLoading, setIsDayLoading] = useState(false)
  const [dayError, setDayError] = useState<string | null>(null)
  const [lateExpenseRefresh, setLateExpenseRefresh] = useState(0)

  const rowGroups = useMemo<ShiftRowGroup<ShiftListItem>[]>(
    () => groupEstafet
      ? groupEstafetShifts(data)
      : data.map((s) => ({ key: `s${s.id}`, shifts: [s] })),
    [data, groupEstafet],
  )

  // Rekonsiliasi Kas Expected di Detail Shift: jumlah kolom "Kas Penjualan" (= kas tunai −
  // pengeluaran per kasir) belum termasuk pelunasan piutang tunai, padahal Kas Expected
  // menambahkannya. Tanpa baris penjelas, angkanya terlihat tidak cocok (lihat pelunasan piutang).
  const debtPaymentsReceived = detail?.debtPaymentsReceived ?? []
  const sumExpectedCash = detail ? detail.breakdowns.reduce((s, b) => s + (b.expectedCash ?? 0), 0) : 0
  const debtCashTotal = detail?.totalDebtPaymentCash ?? 0
  const headerExpectedCash = detail
    ? detail.shift.status === 'OPEN'
      ? detail.estimate?.expectedCash ?? null
      : detail.shift.totalClosingCashExpected
    : null
  const tabDefs = detail
    ? [
        { key: 'breakdown' as const, label: 'Breakdown Kasir', count: detail.breakdowns.length },
        { key: 'expenses' as const, label: 'Pengeluaran', count: detail.expenses.length },
        { key: 'sessions' as const, label: 'Sesi Kasir', count: detail.sessions.length },
        ...(debtPaymentsReceived.length > 0
          ? [{ key: 'debt' as const, label: 'Pelunasan Piutang', count: debtPaymentsReceived.length }]
          : []),
      ]
    : []

  function toggleGroup(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // Rekap hari diambil dari shift terakhir kelompok: rekapnya mencakup semua shift sebelumnya.
  async function openDayDetail(group: ShiftRowGroup<ShiftListItem>) {
    const last = group.shifts[group.shifts.length - 1]
    setDayGroup(group)
    setDayDetail(null)
    setDayError(null)
    setIsDayLoading(true)
    try {
      const res = await fetch(`/api/bo/shifts/${last.id}`)
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error((json as { error?: string }).error ?? 'Gagal mengambil detail hari')
      }
      setDayDetail(await res.json())
    } catch (err) {
      setDayError(err instanceof Error ? err.message : 'Terjadi kesalahan')
    } finally {
      setIsDayLoading(false)
    }
  }

  function closeDayDetail() {
    setDayGroup(null)
    setDayDetail(null)
    setDayError(null)
  }

  // Sambungkan QZ Tray sejak halaman dibuka supaya "Cetak Settlement" langsung lewat
  // jalur raw (tanpa dialog) bila PC ini punya printer termal + QZ Tray.
  useEffect(() => {
    warmUpQz()
  }, [])

  async function handlePrintSettlement(d: ShiftDetail) {
    setIsPrinting(true)
    try {
      await printSettlement(
        {
          summary: buildPrintSummary(d),
          closedByName: d.shift.closedByName ?? d.shift.forceClosedByName ?? '-',
          shiftNumber: d.shift.shiftNumber,
          drawerName: d.shift.drawerName ?? null,
        },
        () => window.print()
      )
    } finally {
      setIsPrinting(false)
    }
  }

  const fetchList = useCallback(async (start: string, end: string, status: string, branch: string, deposit: string) => {
    setIsLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (start) params.set('startDate', start)
      if (end) params.set('endDate', end)
      if (status) params.set('status', status)
      if (branch) params.set('branchId', branch)
      if (deposit) params.set('deposit', deposit)
      const res = await fetch(`/api/bo/shifts?${params.toString()}`)
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error((json as { error?: string }).error ?? 'Gagal mengambil data')
      }
      const json = await res.json()
      setData(json.data)
      setAppliedFilterKey(params.toString())
      setGroupEstafet(!status && !deposit)
    } catch (err) {
      setData([])
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchList('', '', '', '', '')
  }, [fetchList])

  function applyFilters() {
    if (startDate && endDate && startDate > endDate) {
      setError('Tanggal mulai tidak boleh lebih besar dari tanggal akhir')
      return
    }
    fetchList(startDate, endDate, statusFilter, branchFilter, depositFilter)
  }

  function resetFilters() {
    setStartDate('')
    setEndDate('')
    setStatusFilter('')
    setBranchFilter('')
    setDepositFilter('')
    setError(null)
    fetchList('', '', '', '', '')
  }

  async function openDetail(id: number) {
    setSelectedId(id)
    setDetail(null)
    setDetailError(null)
    setActiveTab('breakdown')
    setIsDetailLoading(true)
    try {
      const res = await fetch(`/api/bo/shifts/${id}`)
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error((json as { error?: string }).error ?? 'Gagal mengambil detail shift')
      }
      const json = await res.json()
      setDetail(json)
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Terjadi kesalahan')
    } finally {
      setIsDetailLoading(false)
    }
  }

  function closeDetail() {
    setSelectedId(null)
    setDetail(null)
    setDetailError(null)
    setProofImage(null)
    setTrxModal(null)
  }

  type RowGroup = ShiftRowGroup<ShiftListItem>

  const closeTimeOf = (s: ShiftListItem) =>
    s.status === 'CLOSED' ? s.closedAt : s.status === 'FORCE_CLOSED' ? s.forceClosedAt : null
  const timeOnly = (iso: string | null) => (iso ? formatWIB(iso, { hour: '2-digit', minute: '2-digit' }) : '-')

  // Satu sel tabel. Shift biasa: isi seperti dulu. Kelompok estafet: baris atas = total hari,
  // lalu (bila dibuka) satu baris per shift. Tiap baris setinggi sama supaya sejajar antar kolom.
  function cellLines(
    g: RowGroup,
    top: React.ReactNode,
    child: (s: ShiftListItem) => React.ReactNode,
    align: 'left' | 'right' | 'center' = 'left',
    single?: (s: ShiftListItem) => React.ReactNode,
  ) {
    const justify = align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'
    if (g.shifts.length === 1) {
      return <div className={`flex items-center whitespace-nowrap ${justify}`}>{(single ?? child)(g.shifts[0])}</div>
    }
    return (
      <div>
        <div className={`flex h-8 items-center whitespace-nowrap font-medium ${justify}`}>{top}</div>
        {expanded.has(g.key) &&
          g.shifts.map((s) => (
            <div
              key={s.id}
              className={`flex h-8 items-center whitespace-nowrap border-t border-dashed border-border text-muted-foreground ${justify}`}
            >
              {child(s)}
            </div>
          ))}
      </div>
    )
  }

  const shiftColumns: ColumnDef<RowGroup>[] = [
    {
      id: 'shiftNumber',
      header: 'No. Shift',
      cell: ({ row }) => {
        const g = row.original
        const open = expanded.has(g.key)
        return cellLines(
          g,
          <button
            type="button"
            onClick={() => toggleGroup(g.key)}
            aria-expanded={open}
            className="inline-flex items-center gap-1.5 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-xs font-semibold text-blue-700 hover:bg-blue-500/20"
          >
            {open ? '▼' : '▶'} Estafet {g.shifts.length} shift <NewBadge feature="fitur/estafet-shift" />
          </button>,
          (s) => <span className="pl-4">↳ #{s.shiftNumber}</span>,
          'left',
          (s) => <span className="font-medium">#{s.shiftNumber}</span>,
        )
      },
    },
    {
      id: 'branchName',
      header: 'Cabang',
      cell: ({ row }) =>
        cellLines(
          row.original,
          <BranchDrawer shift={row.original.shifts[0]} />,
          () => null,
          'left',
          (s) => <BranchDrawer shift={s} muted />,
        ),
    },
    {
      id: 'openedByName',
      header: 'Dibuka Oleh',
      cell: ({ row }) =>
        cellLines(
          row.original,
          <span className="font-normal text-muted-foreground">{row.original.shifts[0].openedByName ?? '-'}</span>,
          (s) => <span>{s.openedByName ?? '-'}</span>,
          'left',
          (s) => <span className="text-muted-foreground">{s.openedByName ?? '-'}</span>,
        ),
    },
    {
      id: 'openedAt',
      header: 'Waktu Buka',
      cell: ({ row }) =>
        cellLines(
          row.original,
          <span className="font-normal text-muted-foreground">{formatDateTime(row.original.shifts[0].openedAt)}</span>,
          (s) => <span>{timeOnly(s.openedAt)}</span>,
          'left',
          (s) => <span className="text-muted-foreground">{formatDateTime(s.openedAt)}</span>,
        ),
    },
    {
      id: 'closedAt',
      header: 'Waktu Tutup',
      cell: ({ row }) => {
        const t = groupTotals(row.original.shifts)
        return cellLines(
          row.original,
          <span className="font-normal text-muted-foreground">{t.closedAt ? formatDateTime(t.closedAt) : '-'}</span>,
          (s) => <span>{timeOnly(closeTimeOf(s))}</span>,
          'left',
          (s) => <span className="text-muted-foreground">{closeTimeOf(s) ? formatDateTime(closeTimeOf(s)) : '-'}</span>,
        )
      },
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) =>
        cellLines(row.original, <StatusBadge status={groupTotals(row.original.shifts).status} />, (s) => (
          <div className="flex items-center gap-1.5">
            <StatusBadge status={s.status} />
            <OriginBadge origin={s.origin} />
          </div>
        )),
    },
    {
      id: 'openingCash',
      header: () => <div className="text-right">Modal Awal</div>,
      // Modal kelompok tidak dijumlah: uang modal yang sama dioper dari shift ke shift.
      cell: ({ row }) =>
        cellLines(
          row.original,
          <span className="font-normal">{formatRupiah(row.original.shifts[0].openingCash)}</span>,
          (s) => formatRupiah(s.openingCash),
          'right',
        ),
    },
    {
      id: 'totalClosingCashExpected',
      header: () => <div className="text-right">Kas Expected</div>,
      cell: ({ row }) =>
        cellLines(row.original, formatRupiah(groupTotals(row.original.shifts).expected), (s) => formatRupiah(s.totalClosingCashExpected), 'right'),
    },
    {
      id: 'totalClosingCashReal',
      header: () => <div className="text-right">Kas Real</div>,
      cell: ({ row }) =>
        cellLines(row.original, formatRupiah(groupTotals(row.original.shifts).real), (s) => formatRupiah(s.totalClosingCashReal), 'right'),
    },
    {
      id: 'totalVariance',
      header: () => <div className="text-right">Selisih</div>,
      cell: ({ row }) =>
        cellLines(
          row.original,
          <VarianceCell variance={groupTotals(row.original.shifts).variance} />,
          (s) => <VarianceCell variance={s.totalVariance} />,
          'right',
        ),
    },
    {
      id: 'deposit',
      header: () => <div className="text-right" title="Kas diterima finance − setoran kasir">Setoran</div>,
      cell: ({ row }) =>
        cellLines(row.original, <GroupDepositCell totals={groupTotals(row.original.shifts)} />, (s) => <DepositCell shift={s} />, 'right'),
    },
    {
      id: 'cashierCount',
      header: () => <div className="text-center">Kasir</div>,
      cell: ({ row }) => cellLines(row.original, null, (s) => <span className="text-muted-foreground">{s.cashierCount}</span>, 'center'),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) =>
        cellLines(
          row.original,
          <button
            onClick={() => { void openDayDetail(row.original) }}
            className="px-3 py-1.5 text-xs font-medium border border-blue-500/40 rounded-md bg-blue-500/10 text-blue-700 hover:bg-blue-500/20 transition-colors whitespace-nowrap"
          >
            Detail Hari
          </button>,
          (s) => (
            <button
              onClick={() => openDetail(s.id)}
              className="px-3 py-1 text-xs font-medium border border-border rounded-md hover:bg-accent hover:text-foreground transition-colors text-muted-foreground whitespace-nowrap"
            >
              Detail
            </button>
          ),
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <LateExpensePendingBanner onOpenShift={(id) => void openDetail(id)} refreshKey={lateExpenseRefresh} />
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-500/20 bg-blue-500/5 px-4 py-2 text-sm text-foreground">
        <span>
          Verifikasi uang shift (tunai dan non-tunai) dilakukan di menu{' '}
          <Link href="/deposits" className="font-medium text-primary hover:underline">Shift › Setoran</Link>. Kolom
          {' '}<strong>Setoran</strong> di bawah hanya menunjukkan statusnya — klik untuk membukanya di menu Setoran.
        </span>
        <NewBadge feature="fitur/panduan-setoran" />
      </div>
      {/* Filter bar */}
      <div className="bg-card border border-border rounded-lg p-4 shadow-sm">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Tanggal Mulai</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Tanggal Akhir</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Cabang</label>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground"
            >
              <option value="">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>{b.name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground"
            >
              <option value="">Semua Status</option>
              <option value="OPEN">Berlangsung</option>
              <option value="CLOSED">Selesai</option>
              <option value="FORCE_CLOSED">Ditutup Paksa</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Setoran</label>
            <select
              value={depositFilter}
              onChange={(e) => setDepositFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground"
            >
              <option value="">Semua</option>
              <option value="PENDING">Belum diverifikasi</option>
              <option value="VERIFIED">Sudah diverifikasi</option>
              <option value="DISCREPANCY">Ada selisih serah-terima</option>
            </select>
          </div>
          <button
            onClick={applyFilters}
            className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-md hover:opacity-90 transition-opacity"
          >
            Terapkan Filter
          </button>
          <button
            onClick={resetFilters}
            className="px-4 py-2 text-sm font-medium text-muted-foreground border border-border rounded-md hover:bg-accent transition-colors"
          >
            Reset
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Shift list table */}
      <DataTable
        data={rowGroups}
        resetPageKey={appliedFilterKey}
        columns={shiftColumns}
        emptyMessage="Tidak ada data shift untuk filter yang dipilih"
        isLoading={isLoading}
        loadingMessage="Memuat data shift..."
      />

      {/* Detail Hari (estafet) — struk gabungan = struk shift terakhir yang sudah ditutup */}
      {dayGroup && (
        <>
          {dayDetail && dayDetail.shift.status !== 'OPEN' && (
            <SettlementPrint
              summary={buildPrintSummary(dayDetail)}
              branchName={dayDetail.shift.branchName ?? '-'}
              closedByName={dayDetail.shift.closedByName ?? dayDetail.shift.forceClosedByName ?? '-'}
              drawerName={dayDetail.shift.drawerName ?? null}
              shiftNumber={dayDetail.shift.shiftNumber}
            />
          )}
          <ShiftDayDetail
            branchName={`${dayGroup.shifts[0].branchName ?? '-'}${dayGroup.shifts[0].drawerName ? ` · ${dayGroup.shifts[0].drawerName}` : ''}`}
            dayRecap={dayDetail?.dayRecap}
            isLoading={isDayLoading}
            error={dayError}
            canPrint={!!dayDetail && dayDetail.shift.status !== 'OPEN'}
            isPrinting={isPrinting}
            onPrint={() => { if (dayDetail) void handlePrintSettlement(dayDetail) }}
            onClose={closeDayDetail}
          />
        </>
      )}

      {/* Detail Modal */}
      {selectedId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
        >
          <div
            className="bg-card border border-border rounded-lg shadow-xl w-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col m-4"
            onClick={(e) => e.stopPropagation()}
          >
            {detail && detail.shift.status !== 'OPEN' && (
              <SettlementPrint
                summary={buildPrintSummary(detail)}
                branchName={detail.shift.branchName ?? '-'}
                closedByName={detail.shift.closedByName ?? detail.shift.forceClosedByName ?? '-'}
                drawerName={detail.shift.drawerName ?? null}
                shiftNumber={detail.shift.shiftNumber}
              />
            )}

            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0">
              <h3 className="text-lg font-semibold text-foreground">
                {detail ? `Detail Shift #${detail.shift.shiftNumber} — ${detail.shift.branchName ?? ''}${detail.shift.drawerName ? ` · ${detail.shift.drawerName}` : ''}` : 'Detail Shift'}
              </h3>
              <div className="flex items-center gap-3">
                {detail && detail.shift.status !== 'OPEN' && (
                  <button
                    onClick={() => { void handlePrintSettlement(detail) }}
                    disabled={isPrinting}
                    className="px-3 py-1.5 text-xs font-medium border border-border rounded-md hover:bg-accent hover:text-foreground transition-colors text-muted-foreground disabled:opacity-60"
                  >
                    {isPrinting ? 'Mencetak...' : '🖨️ Cetak Settlement'}
                  </button>
                )}
                <button
                  onClick={closeDetail}
                  className="text-muted-foreground hover:text-foreground text-xl leading-none"
                >
                  &times;
                </button>
              </div>
            </div>

            {isDetailLoading ? (
              <div className="p-8 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-8 bg-muted rounded animate-pulse" />
                ))}
              </div>
            ) : detailError ? (
              <div className="p-6">
                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-sm text-destructive">
                  {detailError}
                </div>
              </div>
            ) : detail ? (
              <div className="overflow-y-auto flex-1">
                {/* Shift info */}
                <div className="px-6 py-4 border-b border-border">
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Status</p>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={detail.shift.status} />
                        <OriginBadge origin={detail.shift.origin} />
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Cabang</p>
                      <p className="text-foreground">{detail.shift.branchName ?? '-'}</p>
                      {detail.shift.drawerName && <p className="text-xs font-semibold text-primary">{detail.shift.drawerName}</p>}
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Jumlah Kasir</p>
                      <p className="text-foreground">{detail.shift.cashierCount}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Dibuka Oleh</p>
                      <p className="text-foreground">{detail.shift.openedByName ?? '-'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Waktu Buka</p>
                      <p className="text-foreground">{formatDateTime(detail.shift.openedAt)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">Modal Awal</p>
                      <p className="text-foreground font-medium">{formatRupiah(detail.shift.openingCash)}</p>
                    </div>
                    {detail.shift.status === 'CLOSED' && (
                      <>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Ditutup Oleh</p>
                          <p className="text-foreground">{detail.shift.closedByName ?? '-'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Waktu Tutup</p>
                          <p className="text-foreground">{formatDateTime(detail.shift.closedAt)}</p>
                        </div>
                      </>
                    )}
                    {detail.shift.status === 'FORCE_CLOSED' && (
                      <>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Ditutup Paksa Oleh</p>
                          <p className="text-foreground">{detail.shift.forceClosedByName ?? 'Sistem (otomatis 23.59)'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Waktu Tutup</p>
                          <p className="text-foreground">{formatDateTime(detail.shift.forceClosedAt)}</p>
                        </div>
                      </>
                    )}
                    {detail.shift.status === 'OPEN' && detail.estimate && (
                      <>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Estimasi Penjualan</p>
                          <p className="text-foreground font-medium">{formatRupiah(detail.estimate.totalSales)}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">{detail.estimate.totalTransactions} transaksi</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Estimasi Pengeluaran</p>
                          <p className="text-foreground font-medium">{formatRupiah(detail.estimate.totalExpenses)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5" title="Kas Expected = Total Kas Penjualan − Pengeluaran + Pelunasan Piutang Tunai. Modal awal terpisah, tidak ikut dihitung.">
                            Estimasi Kas Expected
                          </p>
                          <p className="text-foreground font-medium">{formatRupiah(detail.estimate.expectedCash)}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">di luar modal awal</p>
                        </div>
                      </>
                    )}
                    {detail.shift.status !== 'OPEN' && (
                      <>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5" title="Kas Expected = Total Kas Penjualan − Pengeluaran + Pelunasan Piutang Tunai. Modal awal terpisah, tidak ikut dihitung.">Kas Expected</p>
                          <p className="text-foreground font-medium">{formatRupiah(detail.shift.totalClosingCashExpected)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Kas Real</p>
                          <p className="text-foreground font-medium">{formatRupiah(detail.shift.totalClosingCashReal)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5">Selisih</p>
                          <p className="font-medium"><VarianceCell variance={detail.shift.totalVariance} /></p>
                        </div>
                      </>
                    )}
                    {detail.shift.settlementNotes && (
                      <div className="col-span-2 md:col-span-3">
                        <p className="text-xs text-muted-foreground mb-0.5">Catatan Settlement</p>
                        <p className="text-foreground">{detail.shift.settlementNotes}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* F2-2: verifikasi baru lewat menu Setoran; panel lama hanya untuk shift yang sudah diverifikasi cara lama. */}
                {detail.depositStatus && !detail.shift.depositVerifiedAt && <DepositStatusPanel status={detail.depositStatus} />}
                {detail.shift.status !== 'OPEN' && detail.shift.origin !== 'BACKOFFICE' && detail.shift.depositVerifiedAt && (
                  <DepositVerification
                    key={detail.shift.id}
                    shiftId={detail.shift.id}
                    status={detail.shift.status}
                    totalClosingCashReal={detail.shift.totalClosingCashReal}
                    totalClosingCashExpected={detail.shift.totalClosingCashExpected}
                    deposit={detail.shift}
                    canVerify={canVerify}
                    canCorrect={canCorrect}
                    onSaved={(dep) => {
                      setDetail((d) => (d ? { ...d, shift: { ...d.shift, ...dep } } : d))
                      setData((rows) => rows.map((r) => (r.id === detail.shift.id ? { ...r, ...dep } : r)))
                    }}
                  />
                )}

                {detail.shift.status !== 'OPEN' && detail.shift.origin !== 'BACKOFFICE' && (
                  <LateExpensePanel
                    key={`late-${detail.shift.id}`}
                    shiftId={detail.shift.id}
                    onChanged={() => {
                      setLateExpenseRefresh((n) => n + 1)
                      void openDetail(detail.shift.id)
                      applyFilters()
                    }}
                  />
                )}

                {/* Tabs */}
                <div className="px-6 pt-4">
                  <div className="flex gap-1 border-b border-border">
                    {tabDefs.map((t) => (
                      <button
                        key={t.key}
                        onClick={() => setActiveTab(t.key)}
                        className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                          activeTab === t.key
                            ? 'border-primary text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {t.label}{' '}
                        {t.key === 'debt' && (
                          <NewBadge feature="fitur/shift-pelunasan-piutang" className="mr-0.5 align-middle" />
                        )}
                        <span className="text-xs">({t.count})</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="px-6 py-4">
                  {/* Breakdown tab */}
                  {activeTab === 'breakdown' && (
                    detail.breakdowns.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-4 text-center">
                        {detail.shift.status === 'OPEN'
                          ? 'Belum ada transaksi atau pengeluaran pada shift ini.'
                          : 'Tidak ada data breakdown.'}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {detail.breakdownIsEstimated && (
                          <div className="rounded-md border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-xs text-blue-700">
                            Estimasi — shift masih berlangsung. Angka dihitung langsung dari transaksi
                            berjalan dan masih bisa berubah sampai settlement.
                          </div>
                        )}
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b border-border bg-muted/30">
                                <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Kasir</th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">
                                  Trx <NewBadge feature="fitur/shift-trx-klik" className="ml-1 align-middle" />
                                </th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Cash</th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">QRIS</th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Debit</th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Kredit</th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Utang</th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Total Jual</th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Pengeluaran</th>
                                <th
                                  className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap"
                                  title="Kas tunai − pengeluaran per kasir. Belum termasuk pelunasan piutang tunai — lihat ringkasan Kas Expected di bawah."
                                >
                                  Kas Penjualan
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {detail.breakdowns.map((b) => (
                                <tr key={b.cashierId} className={`border-b border-border ${b.isVarianceFlagged ? 'bg-red-500/5' : ''}`}>
                                  <td className="px-3 py-2 text-foreground whitespace-nowrap">
                                    {b.cashierName ?? `Kasir #${b.cashierId}`}
                                    {b.isVarianceFlagged && (
                                      <span className="ml-1 text-xs text-red-600">⚠</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-right text-muted-foreground">
                                    {b.totalTransactions > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setTrxModal({
                                            cashierId: b.cashierId,
                                            cashierName: b.cashierName ?? `Kasir #${b.cashierId}`,
                                            trxCount: b.totalTransactions,
                                          })
                                        }
                                        className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
                                        title="Lihat daftar transaksi"
                                      >
                                        {b.totalTransactions}
                                      </button>
                                    ) : (
                                      b.totalTransactions
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-right text-muted-foreground whitespace-nowrap">{formatRupiah(b.totalSalesCash)}</td>
                                  <td className="px-3 py-2 text-right text-muted-foreground whitespace-nowrap">{formatRupiah(b.totalSalesQris)}</td>
                                  <td className="px-3 py-2 text-right text-muted-foreground whitespace-nowrap">{formatRupiah(b.totalSalesDebit)}</td>
                                  <td className="px-3 py-2 text-right text-muted-foreground whitespace-nowrap">{formatRupiah(b.totalSalesCredit)}</td>
                                  <td className="px-3 py-2 text-right text-muted-foreground whitespace-nowrap">{formatRupiah(b.totalSalesDebt)}</td>
                                  <td className="px-3 py-2 text-right font-medium text-foreground whitespace-nowrap">{formatRupiah(b.totalSales)}</td>
                                  <td className="px-3 py-2 text-right text-muted-foreground whitespace-nowrap">{formatRupiah(b.totalExpenses)}</td>
                                  <td className="px-3 py-2 text-right text-foreground whitespace-nowrap">{formatRupiah(b.expectedCash)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Rekonsiliasi Kas Expected: jembatan dari kolom "Kas Penjualan" ke angka
                            header, supaya pelunasan piutang tunai yang tak punya kolom tidak terlihat
                            seperti selisih yang hilang. */}
                        <div className="flex justify-end">
                          <div className="w-full max-w-sm rounded-md border border-border bg-muted/20 p-3 text-sm">
                            <div className="flex items-center justify-between py-1">
                              <span className="text-muted-foreground">Total Kas Penjualan</span>
                              <span className="text-foreground">{formatRupiah(sumExpectedCash)}</span>
                            </div>
                            {debtCashTotal !== 0 && (
                              <div className="flex items-center justify-between py-1">
                                <span
                                  className="text-muted-foreground"
                                  title="Pelunasan piutang yang dibayar TUNAI selama shift ini — uangnya masuk laci walau bukan omzet shift ini. Lihat tab Pelunasan Piutang."
                                >
                                  + Pelunasan Piutang Tunai
                                </span>
                                <span className="text-foreground">{formatRupiah(debtCashTotal)}</span>
                              </div>
                            )}
                            <div className="mt-1 flex items-center justify-between border-t border-border pt-2 font-semibold">
                              <span className="text-foreground">= Kas Expected (di luar modal)</span>
                              <span className="text-foreground">{formatRupiah(headerExpectedCash)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  )}

                  {/* Expenses tab */}
                  {activeTab === 'expenses' && (
                    detail.expenses.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-4 text-center">Tidak ada pengeluaran pada shift ini.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-border bg-muted/30">
                              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Kasir</th>
                              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Kategori</th>
                              <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Jumlah</th>
                              <th className="text-left px-3 py-2 font-medium text-muted-foreground">Catatan</th>
                              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Waktu</th>
                              <th className="text-center px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Bukti</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.expenses.map((e) => (
                              <tr key={e.id} className="border-b border-border">
                                <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{e.cashierName ?? '-'}</td>
                                <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">
                                  {e.categoryName ?? e.categoryCustom ?? '-'}
                                </td>
                                <td className="px-3 py-2 text-right font-medium text-foreground whitespace-nowrap">
                                  {formatRupiah(e.amount)}
                                </td>
                                <td className="px-3 py-2 text-muted-foreground">{e.note}</td>
                                <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                                <td className="px-3 py-2 text-center">
                                  {e.proofImage ? (
                                    <button
                                      onClick={() => setProofImage(e.proofImage)}
                                      className="text-xs text-primary underline hover:opacity-70"
                                    >
                                      Lihat
                                    </button>
                                  ) : (
                                    <span className="text-muted-foreground text-xs">-</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  )}

                  {/* Sessions tab */}
                  {activeTab === 'sessions' && (
                    detail.sessions.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-4 text-center">Tidak ada sesi kasir pada shift ini.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-border bg-muted/30">
                              <th className="text-left px-3 py-2 font-medium text-muted-foreground">Kasir</th>
                              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Masuk</th>
                              <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Selesai</th>
                              <th className="text-left px-3 py-2 font-medium text-muted-foreground">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.sessions.map((s) => (
                              <tr key={s.id} className="border-b border-border">
                                <td className="px-3 py-2 text-foreground">{s.cashierName ?? '-'}</td>
                                <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{formatDateTime(s.joinedAt)}</td>
                                <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{formatDateTime(s.stoppedAt)}</td>
                                <td className="px-3 py-2">
                                  <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-md border ${
                                    s.status === 'ACTIVE'
                                      ? 'bg-blue-500/10 text-blue-600 border-blue-500/20'
                                      : 'bg-muted text-muted-foreground border-border'
                                  }`}>
                                    {SESSION_STATUS_LABELS[s.status] ?? s.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  )}

                  {/* Pelunasan Piutang tab — hanya muncul bila ada datanya (tabDefs). Menjelaskan
                      siapa & nota mana pelunasan yang menambah Kas Expected. */}
                  {activeTab === 'debt' && (
                    debtPaymentsReceived.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-4 text-center">Tidak ada pelunasan piutang pada shift ini.</p>
                    ) : (
                      <div className="space-y-3">
                        <div className="rounded-md border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                          Hanya pelunasan <span className="font-medium">tunai</span> yang menambah Kas Expected (uangnya masuk laci).
                          Pelunasan non-tunai hanya informasi — omzetnya sudah diakui saat hutang dibuat.
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b border-border bg-muted/30">
                                <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Waktu</th>
                                <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Pelanggan</th>
                                <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">No. Nota</th>
                                <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Metode</th>
                                <th className="text-left px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Diterima Oleh</th>
                                <th className="text-right px-3 py-2 font-medium text-muted-foreground whitespace-nowrap">Nominal</th>
                              </tr>
                            </thead>
                            <tbody>
                              {debtPaymentsReceived.map((d, i) => (
                                <tr key={i} className="border-b border-border">
                                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{formatDateTime(d.createdAt)}</td>
                                  <td className="px-3 py-2 text-foreground whitespace-nowrap">{d.customerName ?? '-'}</td>
                                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{d.trxNumber ?? '-'}</td>
                                  <td className="px-3 py-2 whitespace-nowrap">
                                    <span className={d.isCash ? 'text-foreground' : 'text-muted-foreground'}>{d.paymentMethodName}</span>
                                    {d.isCash && (
                                      <span className="ml-1.5 inline-block rounded border border-green-500/20 bg-green-500/10 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                                        Tunai
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{d.receivedByName ?? '-'}</td>
                                  <td className="px-3 py-2 text-right font-medium text-foreground whitespace-nowrap">{formatRupiah(d.amount)}</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr className="border-t border-border">
                                <td colSpan={5} className="px-3 py-2 text-right font-medium text-muted-foreground">Total pelunasan tunai (masuk Kas Expected)</td>
                                <td className="px-3 py-2 text-right font-semibold text-foreground whitespace-nowrap">{formatRupiah(debtCashTotal)}</td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>
                    )
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Popup daftar transaksi per kasir (klik angka Trx) */}
      {trxModal && selectedId !== null && detail && (
        <ShiftTransactionsModal
          shiftId={selectedId}
          shiftNumber={detail.shift.shiftNumber}
          cashierId={trxModal.cashierId}
          cashierName={trxModal.cashierName}
          trxCount={trxModal.trxCount}
          onClose={() => setTrxModal(null)}
        />
      )}

      {/* Proof image lightbox */}
      {proofImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80"
          onClick={() => setProofImage(null)}
        >
          <div className="relative max-w-lg max-h-[80vh] m-4" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setProofImage(null)}
              className="absolute -top-3 -right-3 bg-card text-foreground rounded-full w-7 h-7 flex items-center justify-center border border-border shadow"
            >
              &times;
            </button>
            {proofImage.startsWith('data:') || proofImage.startsWith('http') ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={proofImage} alt="Bukti pengeluaran" className="max-w-full max-h-[80vh] rounded-lg object-contain" />
            ) : (
              <div className="bg-card rounded-lg p-4 text-sm text-muted-foreground break-all">
                {proofImage}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
