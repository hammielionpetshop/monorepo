'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { formatWIB } from '@petshop/shared'
import { PERIOD_RANGES } from '@/lib/date-ranges'
import type { TransactionRow, TransactionListResponse, BranchOption, CashierOption, PaymentMethodOption, CustomerOption } from './types'
import TransactionDetailModal from './transaction-detail-modal'
import { TierTags } from '@/components/ui/tier-tags'
import { SALE_DELIVERY_LABELS, SALE_DELIVERY_METHODS, saleDeliveryLabel } from '@/lib/delivery-method'
import { NewBadge } from '@/components/ui/new-badge'
import { TRANSACTION_TIERS, TRANSACTION_TIER_LABELS } from '@/lib/transaction-tier-filter'

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'COMPLETED', label: 'Selesai' },
  { value: 'PENDING_VOID', label: 'Menunggu Void' },
  { value: 'VOIDED', label: 'Dibatalkan' },
]

const STATUS_BADGE: Record<string, string> = {
  COMPLETED: 'bg-green-100 text-green-700',
  VOIDED: 'bg-red-100 text-red-700',
  PENDING_VOID: 'bg-yellow-100 text-yellow-800',
}

const STATUS_LABEL: Record<string, string> = {
  COMPLETED: 'Selesai',
  VOIDED: 'Dibatalkan',
  PENDING_VOID: 'Menunggu Void',
}

const SALE_TYPE_OPTIONS = [
  { value: '', label: 'Semua Jenis' },
  { value: 'RETAIL', label: 'Retail' },
  { value: 'BULK', label: 'Bulk Sale' },
]

const SALE_TYPE_BADGE: Record<string, string> = {
  BULK: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400',
  RETAIL: 'bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300',
}

const SALE_TYPE_LABEL: Record<string, string> = {
  BULK: 'Bulk',
  RETAIL: 'Retail',
}

function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(value)
}

function formatDateTime(iso: string): string {
  return formatWIB(iso, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

interface Props {
  branches: BranchOption[]
  cashiers: CashierOption[]
  paymentMethodsList: PaymentMethodOption[]
  isPrivileged: boolean
  canBulkSale: boolean
  initialPage: number
  initialQ: string
  initialProductQ: string
  initialStatus: string
  initialSaleType: string
  /** Saringan cara kirim (PICKUP / BRANCH_COURIER / TRUCK / UNSET). */
  initialDeliveryMethod: string
  /** Saklar "Wajib pilih cara kirim" menyala: kolom & saringan Cara Kirim tampil. */
  showDelivery: boolean
  initialBranchId: string
  initialCashierId: string
  initialDateFrom: string
  initialDateTo: string
  initialCustomerId: string
  initialCustomerName: string
  initialCustomerQ: string
  initialPaymentMethodId: string
  initialSuspectDouble: boolean
  /** Tier yang dicentang, dipisah koma (mis. "RETAIL,RESELLER"); kosong = semua. */
  initialTiers: string
  /** Hanya nota yang semua barangnya termasuk tier yang dicentang. */
  initialTierOnly: boolean
  /** Nomor nota yang langsung dibuka modalnya (dibuka dari tautan "Nota Asal" Riwayat Pelunasan). */
  initialTrx?: string
}

export default function TransactionListClient({
  branches,
  cashiers,
  paymentMethodsList,
  isPrivileged,
  canBulkSale,
  initialPage,
  initialQ,
  initialProductQ,
  initialStatus,
  initialSaleType,
  initialDeliveryMethod,
  showDelivery,
  initialBranchId,
  initialCashierId,
  initialDateFrom,
  initialDateTo,
  initialCustomerId,
  initialCustomerName,
  initialCustomerQ,
  initialPaymentMethodId,
  initialSuspectDouble,
  initialTiers,
  initialTierOnly,
  initialTrx,
}: Props) {
  const router = useRouter()

  const [data, setData] = useState<TransactionRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(initialPage)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [q, setQ] = useState(initialQ)
  const [productQ, setProductQ] = useState(initialProductQ)
  const [status, setStatus] = useState(initialStatus)
  const [saleType, setSaleType] = useState(initialSaleType)
  const [deliveryMethod, setDeliveryMethod] = useState(initialDeliveryMethod)
  const [branchId, setBranchId] = useState(initialBranchId)
  const [cashierId, setCashierId] = useState(initialCashierId)
  const [dateFrom, setDateFrom] = useState(initialDateFrom)
  const [dateTo, setDateTo] = useState(initialDateTo)
  const [paymentMethodId, setPaymentMethodId] = useState(initialPaymentMethodId)
  const [suspectDouble, setSuspectDouble] = useState(initialSuspectDouble)
  const [tiers, setTiers] = useState(initialTiers)
  const [tierOnly, setTierOnly] = useState(initialTierOnly)

  const [customerId, setCustomerId] = useState(initialCustomerId)
  const [customerQuery, setCustomerQuery] = useState(initialCustomerName || initialCustomerQ)
  const [customerResults, setCustomerResults] = useState<CustomerOption[]>([])
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false)
  const [customerHighlightIndex, setCustomerHighlightIndex] = useState(0)
  const [isSearchingCustomers, setIsSearchingCustomers] = useState(false)
  const customerDebounceRef = useRef<NodeJS.Timeout | null>(null)
  const customerDropdownRefs = useRef<(HTMLButtonElement | null)[]>([])

  const [voidModal, setVoidModal] = useState<{ trxNumber: string; trxId: number } | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidLoading, setVoidLoading] = useState(false)
  const [voidError, setVoidError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [selectedTrxNumber, setSelectedTrxNumber] = useState<string | null>(initialTrx || null)

  const fetchData = useCallback(async (params: {
    page: number
    q: string
    productQ: string
    status: string
    saleType: string
    deliveryMethod: string
    branchId: string
    cashierId: string
    dateFrom: string
    dateTo: string
    customerId: string
    customerQ: string
    paymentMethodId: string
    suspectDouble: boolean
    tiers: string
    tierOnly: boolean
  }) => {
    setLoading(true)
    setError(null)
    try {
      const sp = new URLSearchParams()
      sp.set('page', String(params.page))
      if (params.q) sp.set('q', params.q)
      if (params.productQ) sp.set('productQ', params.productQ)
      if (params.status) sp.set('status', params.status)
      if (params.saleType) sp.set('saleType', params.saleType)
      if (params.deliveryMethod) sp.set('deliveryMethod', params.deliveryMethod)
      if (params.branchId) sp.set('branchId', params.branchId)
      if (params.cashierId) sp.set('cashierId', params.cashierId)
      if (params.dateFrom) sp.set('dateFrom', params.dateFrom)
      if (params.dateTo) sp.set('dateTo', params.dateTo)
      if (params.customerId) sp.set('customerId', params.customerId)
      if (params.customerQ) sp.set('customerQ', params.customerQ)
      if (params.paymentMethodId) sp.set('paymentMethodId', params.paymentMethodId)
      if (params.suspectDouble) sp.set('suspectDouble', '1')
      if (params.tiers) sp.set('tiers', params.tiers)
      if (params.tiers && params.tierOnly) sp.set('tierOnly', '1')

      const res = await fetch(`/api/bo/transactions?${sp}`)
      const json: TransactionListResponse & { error?: string } = await res.json()
      if (!res.ok) {
        setError(json.error ?? 'Gagal mengambil data transaksi')
        return
      }
      setData(json.data)
      setTotal(json.total)
      setPage(json.page)
      setTotalPages(json.totalPages)
    } catch {
      setError('Terjadi kesalahan jaringan')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData({ page: initialPage, q: initialQ, productQ: initialProductQ, status: initialStatus, saleType: initialSaleType, deliveryMethod: initialDeliveryMethod, branchId: initialBranchId, cashierId: initialCashierId, dateFrom: initialDateFrom, dateTo: initialDateTo, customerId: initialCustomerId, customerQ: initialCustomerQ, paymentMethodId: initialPaymentMethodId, suspectDouble: initialSuspectDouble, tiers: initialTiers, tierOnly: initialTierOnly })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!voidModal) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeVoidModal()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [voidModal])

  useEffect(() => {
    if (!successMsg) return
    const t = setTimeout(() => setSuccessMsg(null), 3000)
    return () => clearTimeout(t)
  }, [successMsg])

  const searchCustomers = useCallback(async (query: string) => {
    if (!query.trim()) {
      setCustomerResults([])
      setShowCustomerDropdown(false)
      return
    }
    setIsSearchingCustomers(true)
    try {
      const res = await fetch(`/api/customers?q=${encodeURIComponent(query)}&limit=8`)
      const json = await res.json()
      setCustomerResults(res.ok && Array.isArray(json) ? json : [])
      setCustomerHighlightIndex(0)
      setShowCustomerDropdown(true)
    } catch {
      setCustomerResults([])
      setShowCustomerDropdown(false)
    } finally {
      setIsSearchingCustomers(false)
    }
  }, [])

  useEffect(() => {
    if (customerDebounceRef.current) clearTimeout(customerDebounceRef.current)
    if (customerId) return
    customerDebounceRef.current = setTimeout(() => searchCustomers(customerQuery), 300)
    return () => {
      if (customerDebounceRef.current) clearTimeout(customerDebounceRef.current)
    }
  }, [customerQuery, customerId, searchCustomers])

  useEffect(() => {
    customerDropdownRefs.current[customerHighlightIndex]?.scrollIntoView({ block: 'nearest' })
  }, [customerHighlightIndex])

  function selectCustomer(c: CustomerOption) {
    setCustomerId(String(c.id))
    setCustomerQuery(c.name)
    setCustomerResults([])
    setShowCustomerDropdown(false)
  }

  function clearCustomer() {
    setCustomerId('')
    setCustomerQuery('')
    setCustomerResults([])
    setShowCustomerDropdown(false)
  }

  function handleCustomerKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showCustomerDropdown || customerResults.length === 0) {
      if (e.key === 'Enter') {
        e.preventDefault()
        handleApply()
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setCustomerHighlightIndex(i => Math.min(i + 1, customerResults.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setCustomerHighlightIndex(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const c = customerResults[customerHighlightIndex]
      if (c) selectCustomer(c)
    } else if (e.key === 'Escape') {
      setShowCustomerDropdown(false)
    }
  }

  function pushUrl(overrides: Partial<{ page: number; q: string; productQ: string; status: string; saleType: string; deliveryMethod: string; branchId: string; cashierId: string; dateFrom: string; dateTo: string; customerId: string; customerQ: string; paymentMethodId: string; suspectDouble: boolean; tiers: string; tierOnly: boolean }>) {
    const nextCustomerId = overrides.customerId ?? customerId
    const next = {
      page: overrides.page ?? page,
      q: overrides.q ?? q,
      productQ: overrides.productQ ?? productQ,
      status: overrides.status ?? status,
      saleType: overrides.saleType ?? saleType,
      deliveryMethod: overrides.deliveryMethod ?? deliveryMethod,
      branchId: overrides.branchId ?? branchId,
      cashierId: overrides.cashierId ?? cashierId,
      dateFrom: overrides.dateFrom ?? dateFrom,
      dateTo: overrides.dateTo ?? dateTo,
      customerId: nextCustomerId,
      customerQ: overrides.customerQ ?? (nextCustomerId ? '' : customerQuery.trim()),
      paymentMethodId: overrides.paymentMethodId ?? paymentMethodId,
      suspectDouble: overrides.suspectDouble ?? suspectDouble,
      tiers: overrides.tiers ?? tiers,
      tierOnly: overrides.tierOnly ?? tierOnly,
    }
    const sp = new URLSearchParams()
    if (next.page > 1) sp.set('page', String(next.page))
    if (next.q) sp.set('q', next.q)
    if (next.productQ) sp.set('productQ', next.productQ)
    if (next.status) sp.set('status', next.status)
    if (next.saleType) sp.set('saleType', next.saleType)
    if (next.deliveryMethod) sp.set('deliveryMethod', next.deliveryMethod)
    if (next.branchId) sp.set('branchId', next.branchId)
    if (next.cashierId) sp.set('cashierId', next.cashierId)
    if (next.dateFrom) sp.set('dateFrom', next.dateFrom)
    if (next.dateTo) sp.set('dateTo', next.dateTo)
    if (next.customerId) sp.set('customerId', next.customerId)
    if (next.customerQ) sp.set('customerQ', next.customerQ)
    if (next.paymentMethodId) sp.set('paymentMethodId', next.paymentMethodId)
    if (next.suspectDouble) sp.set('suspectDouble', '1')
    if (next.tiers) sp.set('tiers', next.tiers)
    if (next.tiers && next.tierOnly) sp.set('tierOnly', '1')
    router.push(`/transactions?${sp}`)
    return next
  }

  function handleApply() {
    const params = pushUrl({ page: 1 })
    fetchData(params)
  }

  function toggleTier(tier: string) {
    const picked = tiers.split(',').filter(Boolean)
    const next = TRANSACTION_TIERS.filter(t => (t === tier ? !picked.includes(t) : picked.includes(t)))
    setTiers(next.join(','))
    if (next.length === 0) setTierOnly(false)
  }

  function applyPeriod(start: string, end: string) {
    setDateFrom(start)
    setDateTo(end)
    const params = pushUrl({ page: 1, dateFrom: start, dateTo: end })
    fetchData(params)
  }

  function handleReset() {
    setQ('')
    setProductQ('')
    setStatus('')
    setSaleType('')
    setDeliveryMethod('')
    setBranchId('')
    setCashierId('')
    setDateFrom('')
    setDateTo('')
    setPaymentMethodId('')
    setSuspectDouble(false)
    setTiers('')
    setTierOnly(false)
    clearCustomer()
    router.push('/transactions')
    fetchData({ page: 1, q: '', productQ: '', status: '', saleType: '', deliveryMethod: '', branchId: '', cashierId: '', dateFrom: '', dateTo: '', customerId: '', customerQ: '', paymentMethodId: '', suspectDouble: false, tiers: '', tierOnly: false })
  }

  function handlePageChange(newPage: number) {
    const params = pushUrl({ page: newPage })
    fetchData(params)
  }

  function openVoidModal(row: TransactionRow) {
    setVoidModal({ trxNumber: row.trxNumber, trxId: row.id })
    setVoidReason('')
    setVoidError(null)
  }

  function closeVoidModal() {
    setVoidModal(null)
    setVoidReason('')
    setVoidError(null)
  }

  async function handleSubmitVoid() {
    if (!voidModal) return
    if (!voidReason.trim()) {
      setVoidError('Alasan void wajib diisi')
      return
    }
    setVoidLoading(true)
    setVoidError(null)
    try {
      const res = await fetch(`/api/bo/transactions/${voidModal.trxNumber}/void-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: voidReason.trim() }),
      })
      const json = await res.json()
      if (!res.ok) {
        setVoidError(json.error ?? 'Gagal mengajukan void')
        return
      }
      setData(prev => prev.map(r =>
        r.id === voidModal.trxId ? { ...r, status: 'PENDING_VOID' } : r
      ))
      setSuccessMsg(`Pengajuan void ${voidModal.trxNumber} berhasil dikirim`)
      closeVoidModal()
    } catch {
      setVoidError('Terjadi kesalahan jaringan')
    } finally {
      setVoidLoading(false)
    }
  }

  const colSpan = (isPrivileged ? 10 : 9) + (showDelivery ? 1 : 0)

  return (
    <div className="space-y-4">
      {successMsg && (
        <div
          role="status"
          aria-live="polite"
          className="px-4 py-3 rounded-md text-sm bg-green-50 border border-green-200 text-green-800"
        >
          {successMsg}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-card border border-border rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {PERIOD_RANGES.map(r => (
            <button
              key={r.label}
              type="button"
              disabled={loading}
              onClick={() => { const { start, end } = r.getRange(); applyPeriod(start, end) }}
              className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50 transition-all"
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">No. Transaksi</label>
            <input
              type="search"
              value={q}
              onChange={e => setQ(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleApply()}
              placeholder="Cari nomor transaksi..."
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Nama Produk</label>
            <input
              type="search"
              value={productQ}
              onChange={e => setProductQ(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleApply()}
              placeholder="Cari nama produk..."
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Status</label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {STATUS_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Jenis Penjualan</label>
            <select
              value={saleType}
              onChange={e => setSaleType(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {SALE_TYPE_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          {showDelivery && (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Cara Kirim <NewBadge feature="fitur/cara-kirim" className="ml-1 align-middle" />
              </label>
              <select
                value={deliveryMethod}
                onChange={e => setDeliveryMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="">Semua</option>
                {SALE_DELIVERY_METHODS.map(m => (
                  <option key={m} value={m}>{SALE_DELIVERY_LABELS[m]}</option>
                ))}
                <option value="UNSET">Belum dipilih</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={e => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Sampai Tanggal</label>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={e => setDateTo(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div className="relative">
            <label className="block text-xs font-medium text-muted-foreground mb-1">Customer</label>
            <div className="relative">
              <input
                type="text"
                value={customerQuery}
                onChange={e => {
                  setCustomerQuery(e.target.value)
                  setCustomerId('')
                }}
                onKeyDown={handleCustomerKeyDown}
                onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 150)}
                onFocus={() => customerResults.length > 0 && setShowCustomerDropdown(true)}
                placeholder="Cari nama customer (cocok sebagian)..."
                autoComplete="off"
                className="w-full px-3 py-2 pr-8 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
              {customerQuery && (
                <button
                  type="button"
                  onClick={clearCustomer}
                  aria-label="Hapus customer"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-lg leading-none"
                >
                  &times;
                </button>
              )}
            </div>
            {isSearchingCustomers && (
              <div className="absolute right-8 top-8 text-xs text-muted-foreground">Mencari...</div>
            )}
            {showCustomerDropdown && customerResults.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-border bg-card shadow-lg">
                {customerResults.map((c, index) => (
                  <li key={c.id}>
                    <button
                      ref={el => { customerDropdownRefs.current[index] = el }}
                      type="button"
                      onMouseDown={() => selectCustomer(c)}
                      className={`w-full px-3 py-2 text-left text-sm transition-colors ${
                        index === customerHighlightIndex ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted/50'
                      }`}
                    >
                      <div className="font-medium truncate">{c.name}</div>
                      <div className={`text-xs ${index === customerHighlightIndex ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                        {c.phone ?? 'Tanpa nomor telepon'}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Metode Bayar</label>
            <select
              value={paymentMethodId}
              onChange={e => setPaymentMethodId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              <option value="">Semua Metode</option>
              {paymentMethodsList.map(m => (
                <option key={m.id} value={String(m.id)}>{m.name}</option>
              ))}
            </select>
          </div>

          {isPrivileged && (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Cabang</label>
              <select
                value={branchId}
                onChange={e => setBranchId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="">Semua Cabang</option>
                {branches.map(b => (
                  <option key={b.id} value={String(b.id)}>{b.name}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="transaction-cashier" className="block text-xs font-medium text-muted-foreground mb-1">
              Kasir <NewBadge feature="fitur/transaksi-filter-kasir" className="ml-1" />
            </label>
            <select
              id="transaction-cashier"
              value={cashierId}
              onChange={e => setCashierId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              <option value="">Semua Kasir</option>
              {cashiers.map(cashier => (
                <option key={cashier.id} value={String(cashier.id)}>
                  {cashier.name}{cashier.isActive ? '' : ' (nonaktif)'}
                </option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="block text-xs font-medium text-muted-foreground mb-1">
              Tier (boleh pilih beberapa) <NewBadge feature="fitur/transaksi-filter-tier" className="ml-1" />
            </legend>
            <div className="flex min-h-[38px] flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-input bg-background px-3 py-2 text-sm">
              {TRANSACTION_TIERS.map(t => (
                <label key={t} className="flex cursor-pointer select-none items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={tiers.split(',').includes(t)}
                    onChange={() => toggleTier(t)}
                    className="h-4 w-4 rounded border-input accent-amber-600"
                  />
                  {TRANSACTION_TIER_LABELS[t]}
                </label>
              ))}
            </div>
            <label className={`mt-1 flex w-fit select-none items-center gap-1.5 text-xs text-muted-foreground ${tiers ? 'cursor-pointer' : 'opacity-50'}`}>
              <input
                type="checkbox"
                checked={tierOnly}
                disabled={!tiers}
                onChange={e => setTierOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-input accent-amber-600"
              />
              Tanpa campuran (semua barang di nota harus tier yang dicentang)
            </label>
          </fieldset>
        </div>

        <label className="flex items-start gap-2 text-sm cursor-pointer select-none w-fit">
          <input
            type="checkbox"
            checked={suspectDouble}
            onChange={e => setSuspectDouble(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-input accent-amber-600"
          />
          <span>
            <span className="font-medium text-foreground">Hanya yang terindikasi double input</span>
            <span className="block text-xs text-muted-foreground">
              Nota kembar (kasir, cabang, customer, total &amp; item sama) berjarak ≤ 60 detik, keduanya belum di-void.
            </span>
          </span>
        </label>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleApply}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {loading ? 'Memuat...' : 'Terapkan Filter'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium border border-border rounded-md hover:bg-accent disabled:opacity-50 transition-colors"
          >
            Reset Filter
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="px-4 py-3 rounded-md text-sm bg-destructive/10 border border-destructive/20 text-destructive"
        >
          {error}
        </div>
      )}

      {/* Tabel */}
      <div className="border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-left">
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">No. Transaksi</th>
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Tanggal</th>
                {isPrivileged && (
                  <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Cabang</th>
                )}
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Kasir</th>
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Customer</th>
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Metode Bayar</th>
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">
                  Tier <NewBadge feature="fitur/transaksi-tier-kolom" className="ml-1 align-middle" />
                </th>
                {showDelivery && (
                  <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">
                    Cara Kirim <NewBadge feature="fitur/cara-kirim" className="ml-1 align-middle" />
                  </th>
                )}
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap text-right">Total</th>
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Status</th>
                <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={colSpan} className="px-4 py-10 text-center text-muted-foreground">
                    Memuat data...
                  </td>
                </tr>
              )}
              {!loading && data.length === 0 && (
                <tr>
                  <td colSpan={colSpan} className="px-4 py-10 text-center text-muted-foreground">
                    Tidak ada transaksi yang ditemukan.
                  </td>
                </tr>
              )}
              {!loading && data.map(row => (
                <tr key={row.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-primary font-medium">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTrxNumber(row.trxNumber)}
                        className="hover:underline text-left focus:outline-none"
                      >
                        {row.trxNumber}
                      </button>
                      {row.saleType === 'BULK' && (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-sans ${SALE_TYPE_BADGE.BULK}`}>
                          {SALE_TYPE_LABEL.BULK}
                        </span>
                      )}
                      {row.doubleInputTwins.length > 0 && (
                        <span
                          title={`Terindikasi double input dengan ${row.doubleInputTwins.join(', ')}`}
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-sans bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400"
                        >
                          Dobel? ↔ {row.doubleInputTwins.join(', ')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                    {formatDateTime(row.createdAt)}
                  </td>
                  {isPrivileged && (
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-foreground">
                      {row.branchName}
                    </td>
                  )}
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-foreground">
                    {row.cashierName}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-muted-foreground">
                    {row.customerName ?? <span className="italic">Umum</span>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-muted-foreground">
                    {row.paymentMethods}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <TierTags tiers={row.tiers} />
                  </td>
                  {showDelivery && (
                    <td className="px-4 py-3 whitespace-nowrap text-xs">
                      {row.deliveryMethod ? (
                        <span className={row.deliveryMethod === 'TRUCK' ? 'font-medium text-sky-700 dark:text-sky-400' : 'text-muted-foreground'}>
                          {saleDeliveryLabel(row.deliveryMethod)}
                        </span>
                      ) : row.deliveryUnset ? (
                        <span className="italic text-amber-700 dark:text-amber-400">Belum dipilih</span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                  )}
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-right tabular-nums font-medium text-foreground">
                    {row.returnAmount > 0 ? (
                      <>
                        {formatRupiah(row.payableAmount - row.returnAmount)}
                        <div className="text-[11px] font-normal text-destructive">retur −{formatRupiah(row.returnAmount)}</div>
                        <div className="text-[11px] font-normal text-muted-foreground line-through">{formatRupiah(row.payableAmount)}</div>
                      </>
                    ) : (
                      formatRupiah(row.payableAmount)
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[row.status] ?? 'bg-muted text-muted-foreground'}`}>
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTrxNumber(row.trxNumber)}
                        className="px-3 py-1.5 text-xs font-medium text-primary border border-primary/30 rounded-md hover:bg-primary/10 transition-colors"
                      >
                        Detail
                      </button>
                      {row.status === 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => openVoidModal(row)}
                          className="px-3 py-1.5 text-xs font-medium text-destructive border border-destructive/30 rounded-md hover:bg-destructive/10 transition-colors"
                        >
                          Ajukan Void
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {!loading && total > 0 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-muted-foreground">
            Halaman <span className="font-medium text-foreground">{page}</span> dari{' '}
            <span className="font-medium text-foreground">{totalPages}</span>{' '}
            (<span className="font-medium text-foreground">{total}</span> data)
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handlePageChange(page - 1)}
              disabled={page <= 1 || loading}
              className="px-3 py-1.5 text-xs font-medium border border-border rounded-md hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => handlePageChange(page + 1)}
              disabled={page >= totalPages || loading}
              className="px-3 py-1.5 text-xs font-medium border border-border rounded-md hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {/* Modal Void */}
      {voidModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        >
          <div
            className="bg-card border border-border rounded-lg shadow-lg w-full max-w-md mx-4"
            onClick={e => e.stopPropagation()}
            data-required-scope
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h3 className="text-base font-semibold text-foreground">Ajukan Void Transaksi</h3>
              <button
                type="button"
                onClick={closeVoidModal}
                className="text-muted-foreground hover:text-foreground text-xl leading-none"
              >
                &times;
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <p className="text-sm text-muted-foreground">
                Transaksi <span className="font-mono font-medium text-foreground">{voidModal.trxNumber}</span> akan diajukan untuk dibatalkan.
              </p>
              <div className="px-3 py-2 rounded-md text-sm bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400">
                <span className="font-semibold">Perhatian:</span> jika shift transaksi ini sudah
                di-settle, uang yang dikembalikan ke pelanggan <span className="font-semibold">tidak tercatat otomatis</span>.
                Setelah void disetujui, catat pengeluarannya secara manual di{' '}
                <span className="font-semibold">Keuangan &rarr; Pendapatan &amp; Pengeluaran</span>.
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  Alasan Void <span className="text-destructive">*</span>
                </label>
                <textarea
                  value={voidReason}
                  onChange={e => setVoidReason(e.target.value)}
                  rows={3}
                  required
                  data-required-message="Tulis alasan void."
                  placeholder="Tuliskan alasan pengajuan void..."
                  className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                />
              </div>
              {voidError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="px-3 py-2 rounded-md text-sm bg-destructive/10 border border-destructive/20 text-destructive"
                >
                  {voidError}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-border">
              <button
                type="button"
                onClick={closeVoidModal}
                disabled={voidLoading}
                className="px-4 py-2 text-sm font-medium border border-border rounded-md hover:bg-accent disabled:opacity-50 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSubmitVoid}
                data-check-required
                disabled={voidLoading}
                className="px-4 py-2 text-sm font-medium bg-destructive text-destructive-foreground rounded-md hover:bg-destructive/90 disabled:opacity-50 transition-colors"
              >
                {voidLoading ? 'Mengirim...' : 'Ajukan Void'}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedTrxNumber && (
        <TransactionDetailModal
          trxNumber={selectedTrxNumber}
          onClose={() => setSelectedTrxNumber(null)}
          canCloneToBulkSale={canBulkSale}
          onDeliveryChanged={() => fetchData(pushUrl({}))}
        />
      )}
    </div>
  )
}
