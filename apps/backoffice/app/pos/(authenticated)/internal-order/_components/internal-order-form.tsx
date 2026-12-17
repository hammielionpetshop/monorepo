'use client'

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  createRef,
} from 'react'
import { formatWIB } from '@petshop/shared'
import type { ItemRow, BranchOption, ProductSearchResult, BranchStockInfo, InvalidUomItem } from './types'
import { itemUomKey } from './types'
import ItemRowComponent from './item-row'
import { InternalOrderErrorDialog } from './internal-order-error-dialog'
import {
  fetchInternalOrderDraft,
  saveInternalOrderDraft,
  clearInternalOrderDraft,
} from './internal-order-draft-storage'

interface InternalOrderFormProps {
  currentBranchId: number
  otherBranches: BranchOption[]
  allBranches: BranchOption[]
  userRole: string
  onCreated?: (message: string) => void
  onHold?: () => void
}

const MULTI_BRANCH_ROLES = ['OWNER', 'GM']

let nextId = 1

// Cache stok di-scope per (cabang, produk): kalau kasir ganti cabang pengirim,
// angka lama cabang lain tidak ikut terbaca, tapi juga tak perlu dibuang. Cache yang sama
// dipakai untuk stok cabang pengirim MAUPUN cabang tujuan — keduanya cuma beda branchId.
const stockKey = (branchId: number, productId: number) => `${branchId}:${productId}`

function formatSourceStock(info: BranchStockInfo | undefined): string {
  if (info === undefined) return '…'
  if (info.baseQty === null) return '?'
  return `${info.baseQty.toLocaleString('id-ID')}${info.baseUomCode ? ` ${info.baseUomCode}` : ''}`
}

export default function InternalOrderForm({
  currentBranchId,
  otherBranches,
  allBranches,
  userRole,
  onCreated,
  onHold,
}: InternalOrderFormProps) {
  const canChangeBranch = MULTI_BRANCH_ROLES.includes(userRole)

  const [destinationBranchId, setDestinationBranchId] = useState<number>(currentBranchId)
  const [sourceBranchId, setSourceBranchId] = useState<number | null>(otherBranches[0]?.id ?? null)
  const [items, setItems] = useState<ItemRow[]>([])
  const [notes, setNotes] = useState('')
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  // Ditandai true setelah percobaan muat draft awal selesai (ketemu atau tidak) — effect
  // autosave menunggu ini supaya tidak menimpa draft server dengan state kosong sesaat
  // sebelum fetch selesai.
  const draftLoadedRef = useRef(false)
  const itemsRef = useRef<ItemRow[]>([])
  const draftSaveTimerRef = useRef<NodeJS.Timeout | null>(null)
  const [showConfirm, setShowConfirm] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  // Baris bersatuan tidak valid (cek lokal sebelum kirim atau penolakan server). Peringatannya
  // tidak hilang sendiri; baris yang sudah dihapus/diganti satuannya otomatis tidak ditandai lagi.
  const [invalidUomItems, setInvalidUomItems] = useState<InvalidUomItem[]>([])

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<ProductSearchResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [highlightIndex, setHighlightIndex] = useState(0)
  const [showDropdown, setShowDropdown] = useState(false)
  const [branchStocks, setBranchStocks] = useState<Record<string, BranchStockInfo>>({})

  const sourceBranchName = allBranches.find((b) => b.id === sourceBranchId)?.name ?? 'cabang pengirim'
  const destinationBranchName = allBranches.find((b) => b.id === destinationBranchId)?.name ?? 'cabang tujuan'

  const searchInputRef = useRef<HTMLInputElement>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)
  const qtyRefs = useRef<Map<number, React.RefObject<HTMLInputElement | null>>>(new Map())
  const dropdownItemRefs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    if (successMsg) {
      const t = setTimeout(() => setSuccessMsg(''), 3000)
      return () => clearTimeout(t)
    }
  }, [successMsg])

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  // Muat draft tersimpan di server sekali saat form dibuka. Ditolak (bukan ditimpa) kalau
  // kasir ternyata sudah mulai menambah produk sendiri sebelum fetch ini selesai — race yang
  // jarang terjadi tapi bisa menimpa input baru dengan draft lama kalau tidak dijaga.
  useEffect(() => {
    let ignore = false
    void (async () => {
      const draft = await fetchInternalOrderDraft()
      if (ignore || itemsRef.current.length > 0) {
        draftLoadedRef.current = true
        return
      }
      if (draft) {
        if (canChangeBranch) setDestinationBranchId(draft.destinationBranchId)
        setSourceBranchId(draft.sourceBranchId)
        for (const it of draft.items) {
          if (it.id >= nextId) nextId = it.id + 1
        }
        setItems(draft.items)
        setNotes(draft.notes)
        setDraftSavedAt(draft.savedAt)
      }
      draftLoadedRef.current = true
    })()
    return () => {
      ignore = true
    }
    // Draft server dimuat sekali di awal — cabang & role sesi tidak berubah selama form hidup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Simpan draft diam-diam (debounce) tiap kali isi form berubah — supaya kasir yang
  // terdistraksi (menutup tab, pindah halaman, reload) tidak kehilangan input.
  useEffect(() => {
    if (isSubmitting) return
    if (!draftLoadedRef.current) return

    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current)

    if (items.length === 0) {
      void clearInternalOrderDraft()
      setDraftSavedAt(null)
      return
    }

    draftSaveTimerRef.current = setTimeout(() => {
      void saveInternalOrderDraft({ destinationBranchId, sourceBranchId, notes, items })
      setDraftSavedAt(new Date().toISOString())
    }, 600)

    return () => {
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current)
    }
  }, [items, notes, destinationBranchId, sourceBranchId, isSubmitting])

  useEffect(() => {
    const refs = dropdownItemRefs.current
    if (highlightIndex >= 0) {
      refs[highlightIndex]?.scrollIntoView({ block: 'nearest' })
    }
  }, [highlightIndex])

  const doSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }
    setIsSearching(true)
    try {
      const res = await fetch(
        `/api/pos/products?search=${encodeURIComponent(q)}&limit=8&stockOnly=1`
      )
      const data = await res.json()
      setSearchResults(data.products ?? [])
      setHighlightIndex(0)
      setShowDropdown(true)
    } catch {
      setSearchResults([])
    } finally {
      setIsSearching(false)
    }
  }, [])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => doSearch(searchQuery), 300)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [searchQuery, doSearch])

  // Ambil stok sebuah cabang (pengirim ATAU tujuan — cache di-key per branchId, lihat
  // `stockKey`) untuk produk yang belum ada di cache. Dipanggil dari dua tempat: hasil
  // pencarian (biar angka muncul di dropdown) dan item yang sudah masuk daftar (biar tetap
  // terlihat & ikut ganti saat cabang pengirim/tujuan diubah).
  const fetchBranchStocks = useCallback(
    async (branchId: number, productIds: number[]) => {
      const missing = [...new Set(productIds)].filter(
        (pid) => branchStocks[stockKey(branchId, pid)] === undefined
      )
      if (missing.length === 0) return
      try {
        const res = await fetch(
          `/api/pos/branch-stock?branchId=${branchId}&productIds=${missing.join(',')}`
        )
        if (!res.ok) return
        const data = await res.json()
        const stocks = (data.stocks ?? {}) as Record<string, BranchStockInfo>
        setBranchStocks((prev) => {
          const next = { ...prev }
          for (const [pid, info] of Object.entries(stocks)) {
            next[stockKey(branchId, Number(pid))] = info
          }
          return next
        })
      } catch {
        // diam — stok cuma info bantu, kegagalan fetch tidak boleh mengganggu form
      }
    },
    [branchStocks]
  )

  useEffect(() => {
    if (!sourceBranchId || items.length === 0) return
    void fetchBranchStocks(sourceBranchId, items.map((i) => i.productId))
  }, [sourceBranchId, items, fetchBranchStocks])

  useEffect(() => {
    if (!sourceBranchId || searchResults.length === 0) return
    void fetchBranchStocks(sourceBranchId, searchResults.map((r) => r.id))
  }, [sourceBranchId, searchResults, fetchBranchStocks])

  useEffect(() => {
    if (!destinationBranchId || items.length === 0) return
    void fetchBranchStocks(destinationBranchId, items.map((i) => i.productId))
  }, [destinationBranchId, items, fetchBranchStocks])

  useEffect(() => {
    if (!destinationBranchId || searchResults.length === 0) return
    void fetchBranchStocks(destinationBranchId, searchResults.map((r) => r.id))
  }, [destinationBranchId, searchResults, fetchBranchStocks])

  const addProduct = useCallback(
    (product: ProductSearchResult) => {
      // Estimasi HPP dipakai sebagai modal cabang PEMINTA sendiri (bukan cabang pengirim,
      // bukan defaultCostPrice global) — supaya requester tahu perkiraan nilainya dari sudut
      // pandang modal yang sudah mereka catat, bukan angka global yang bisa jauh berbeda.
      const baseDefaultCost =
        product.productUomCosts.find((c) => c.uomId === product.baseUomId)?.costPrice ?? 0

      const availableUoms: ItemRow['availableUoms'] = [
        { id: product.baseUomId, name: 'Base', ratio: 1 },
        ...product.conversions
          .filter((c) => c.uomId != null && c.ratio != null)
          .map((c) => ({
            id: c.uomId,
            name: c.uomCode ?? String(c.uomId),
            ratio: parseInt(c.ratio ?? '1', 10) || 1,
          })),
      ]

      const baseUom = availableUoms[0]

      const id = nextId++
      const ref = createRef<HTMLInputElement>()
      qtyRefs.current.set(id, ref)

      const newItem: ItemRow = {
        id,
        productId: product.id,
        productName: product.name,
        productCode: product.sku ?? product.barcode ?? String(product.id),
        uomId: baseUom.id,
        uomName: baseUom.name,
        availableUoms,
        baseDefaultCostPrice: baseDefaultCost,
        qtyRequested: 1,
        costPrice: baseDefaultCost,
      }

      setItems((prev) => [...prev, newItem])
      setSearchQuery('')
      setSearchResults([])
      setShowDropdown(false)

      setTimeout(() => {
        ref.current?.focus()
        ref.current?.select()
      }, 50)
    },
    []
  )

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown || searchResults.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightIndex((i) => Math.min(i + 1, searchResults.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const selected = searchResults[highlightIndex]
      if (selected) addProduct(selected)
    } else if (e.key === 'Escape') {
      setShowDropdown(false)
    }
  }

  const handleUpdateItem = useCallback(
    (id: number, field: keyof ItemRow, value: unknown) => {
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
      )
    },
    []
  )

  const handleRemoveItem = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
    qtyRefs.current.delete(id)
    setTimeout(() => searchInputRef.current?.focus(), 50)
  }, [])

  const handleQtyKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>, _index: number) => {
      if (e.key === 'Delete' || e.key === 'Backspace') return
    },
    []
  )


  const handleOpenConfirm = () => {
    if (!sourceBranchId) {
      setErrorMsg('Pilih cabang pengirim terlebih dahulu')
      return
    }
    if (!destinationBranchId) {
      setErrorMsg('Pilih cabang tujuan terlebih dahulu')
      return
    }
    if (sourceBranchId === destinationBranchId) {
      setErrorMsg('Cabang pengirim dan tujuan tidak boleh sama')
      return
    }
    if (items.length === 0) {
      setErrorMsg('Tambahkan minimal satu produk')
      return
    }
    const localInvalid = items.filter((item) => !item.availableUoms.some((u) => u.id === item.uomId))
    if (localInvalid.length > 0) {
      setInvalidUomItems(
        localInvalid.map((item) => ({
          productId: item.productId,
          uomId: item.uomId,
          productName: item.productName,
          uomName: item.uomName,
        }))
      )
      return
    }
    const invalidItem = items.find((item) => item.qtyRequested <= 0)
    if (invalidItem) {
      setErrorMsg(`Qty untuk "${invalidItem.productName}" harus lebih dari 0`)
      return
    }
    if (!notes.trim()) {
      setErrorMsg('Catatan wajib diisi')
      return
    }
    setErrorMsg('')
    setShowConfirm(true)
  }

  const handleConfirmSubmit = async () => {
    setIsSubmitting(true)
    setErrorMsg('')
    try {
      const res = await fetch('/api/bo/internal-transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceBranchId,
          destinationBranchId,
          notes: notes.trim() || null,
          items: items.map((item) => ({
            productId: item.productId,
            uomId: item.uomId,
            qtyRequested: item.qtyRequested,
            costPrice: item.costPrice,
          })),
        }),
      })

      if (res.status === 404 || res.status === 405) {
        setSuccessMsg('Fitur segera tersedia')
        setItems([])
        setNotes('')
        setDestinationBranchId(currentBranchId)
        setSourceBranchId(otherBranches[0]?.id ?? null)
        if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current)
        void clearInternalOrderDraft()
        setDraftSavedAt(null)
        setTimeout(() => searchInputRef.current?.focus(), 50)
        return
      }

      const data = await res.json()
      if (!res.ok) {
        setShowConfirm(false)
        if (Array.isArray(data.invalidItems) && data.invalidItems.length > 0) {
          setInvalidUomItems(data.invalidItems as InvalidUomItem[])
          return
        }
        setErrorMsg(data.error ?? 'Gagal membuat permintaan transfer')
        return
      }
      setInvalidUomItems([])

      setShowConfirm(false)
      setItems([])
      setNotes('')
      setDestinationBranchId(currentBranchId)
      setSourceBranchId(otherBranches[0]?.id ?? null)
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current)
      void clearInternalOrderDraft()
      setDraftSavedAt(null)
      onCreated?.(`Permintaan transfer ${data.ibtNumber ?? ''} berhasil dibuat dan menunggu approval`)
    } catch {
      setShowConfirm(false)
      setErrorMsg(
        'Tidak ada jawaban yang jelas dari server. Periksa internet, lalu lihat dulu daftar PO Internal. Kirim ulang hanya jika PO ini belum ada di daftar, supaya tidak dobel.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDiscardDraft = () => {
    setItems([])
    setNotes('')
    setDestinationBranchId(currentBranchId)
    setSourceBranchId(otherBranches[0]?.id ?? null)
    qtyRefs.current.clear()
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current)
    void clearInternalOrderDraft()
    setDraftSavedAt(null)
    setTimeout(() => searchInputRef.current?.focus(), 50)
  }

  const availableSources = allBranches.filter((b) => b.id !== destinationBranchId)
  const currentItemKeys = new Set(items.map(itemUomKey))
  const activeInvalidUomItems = invalidUomItems.filter((i) => currentItemKeys.has(itemUomKey(i)))
  const invalidUomKeys = new Set(activeInvalidUomItems.map(itemUomKey))

  return (
    <div className="space-y-4">
      {successMsg && (
        <div
          role="status"
          aria-live="polite"
          className="bg-green-50 border border-green-200 text-green-800 px-3 py-2 rounded-md text-sm"
        >
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <InternalOrderErrorDialog
          title="PO Internal belum terkirim"
          message={errorMsg}
          onClose={() => setErrorMsg('')}
        />
      )}

      {/* Header form: cabang pengirim & tujuan */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-foreground mb-1">
            Cabang Pengirim
          </label>
          <select
            value={sourceBranchId ?? ''}
            onChange={(e) => setSourceBranchId(parseInt(e.target.value, 10))}
            disabled={isSubmitting || availableSources.length === 0}
            className="w-full border border-border rounded-md px-2.5 py-1.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
          >
            {availableSources.length === 0 ? (
              <option value="">Tidak ada cabang lain</option>
            ) : (
              availableSources.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">
            Cabang Tujuan
          </label>
          {canChangeBranch ? (
            <select
              value={destinationBranchId}
              onChange={(e) => {
                const newDestId = parseInt(e.target.value, 10)
                setDestinationBranchId(newDestId)
                if (sourceBranchId === newDestId) {
                  const newSource = allBranches.find((b) => b.id !== newDestId)
                  setSourceBranchId(newSource?.id ?? null)
                }
              }}
              disabled={isSubmitting}
              className="w-full border border-border rounded-md px-2.5 py-1.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
            >
              {allBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="border border-border rounded-md px-2.5 py-1.5 text-sm bg-muted/30 text-foreground">
              {allBranches.find((b) => b.id === destinationBranchId)?.name ?? '-'}
            </div>
          )}
        </div>
      </div>

      {/* Search produk */}
      <div className="relative">
        <label className="block text-xs font-medium text-foreground mb-1">
          Cari Produk
        </label>
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
          onFocus={() => searchResults.length > 0 && setShowDropdown(true)}
          disabled={isSubmitting}
          placeholder="Nama, SKU, atau barcode produk..."
          autoComplete="off"
          className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
        />
        {isSearching && (
          <div className="absolute right-3 top-8 text-xs text-muted-foreground">
            Mencari...
          </div>
        )}

        {showDropdown && searchResults.length > 0 && (
          <ul className="absolute z-20 w-full mt-1 bg-card border border-border rounded-md shadow-lg max-h-56 overflow-y-auto">
            {searchResults.map((product, idx) => (
              <li key={product.id}>
                <button
                  ref={(el) => { dropdownItemRefs.current[idx] = el }}
                  type="button"
                  onMouseDown={() => addProduct(product)}
                  className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                    idx === highlightIndex
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-muted/50 text-foreground'
                  }`}
                >
                  <div className="font-medium truncate">{product.name}</div>
                  <div
                    className={`text-xs flex items-center gap-1.5 ${
                      idx === highlightIndex ? 'text-primary-foreground/70' : 'text-muted-foreground'
                    }`}
                  >
                    <span>{product.sku ?? product.barcode ?? '—'}</span>
                    {sourceBranchId && (
                      <>
                        <span>&bull;</span>
                        <span>
                          Stok {sourceBranchName}:{' '}
                          {formatSourceStock(branchStocks[stockKey(sourceBranchId, product.id)])}
                        </span>
                      </>
                    )}
                    {destinationBranchId && (
                      <>
                        <span>&bull;</span>
                        <span>
                          Stok {destinationBranchName}:{' '}
                          {formatSourceStock(branchStocks[stockKey(destinationBranchId, product.id)])}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}

        {showDropdown && !isSearching && searchResults.length === 0 && searchQuery.trim() && (
          <div className="absolute z-20 w-full mt-1 bg-card border border-border rounded-md shadow-lg px-3 py-2 text-sm text-muted-foreground">
            Produk tidak ditemukan
          </div>
        )}
      </div>

      {activeInvalidUomItems.length > 0 && (
        <div
          role="alert"
          className="rounded-md border-2 border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p className="font-semibold">⚠ PO Internal belum bisa dikirim: satuan tidak ada di master produk</p>
          <ul className="mt-1 list-disc pl-5">
            {activeInvalidUomItems.map((i) => (
              <li key={itemUomKey(i)}>
                {i.productName} — satuan &quot;{i.uomName}&quot;
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs">
            Baris bertanda merah di bawah: hapus barisnya, lalu cari dan tambahkan ulang produknya. Bila masih
            muncul, hubungi admin untuk memeriksa satuan produk di Master Data.
          </p>
        </div>
      )}

      {/* Tabel item */}
      {items.length > 0 && (
        <div className="border border-border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left px-3 py-2.5 font-medium text-muted-foreground text-xs">
                  Produk
                </th>
                <th className="text-center px-2 py-2.5 font-medium text-muted-foreground text-xs w-20">
                  Qty
                </th>
                <th className="text-center px-2 py-2.5 font-medium text-muted-foreground text-xs w-24">
                  Satuan
                </th>
                <th className="text-center px-2 py-2.5 font-medium text-muted-foreground text-xs w-28">
                  Stok {sourceBranchName}
                </th>
                <th className="text-center px-2 py-2.5 font-medium text-muted-foreground text-xs w-28">
                  Stok {destinationBranchName}
                </th>
                <th className="text-center px-2 py-2.5 font-medium text-muted-foreground text-xs w-28">
                  HPP Estimasi
                </th>
                <th className="px-2 py-2.5 w-10" />
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => {
                const ref = qtyRefs.current.get(item.id) ?? createRef<HTMLInputElement>()
                if (!qtyRefs.current.has(item.id)) {
                  qtyRefs.current.set(item.id, ref)
                }
                const stockInfo = sourceBranchId
                  ? branchStocks[stockKey(sourceBranchId, item.productId)]
                  : undefined
                const destStockInfo = destinationBranchId
                  ? branchStocks[stockKey(destinationBranchId, item.productId)]
                  : undefined
                const selectedRatio =
                  item.availableUoms.find((u) => u.id === item.uomId)?.ratio ?? 1
                const stockWarn =
                  stockInfo !== undefined &&
                  stockInfo.baseQty !== null &&
                  stockInfo.baseQty < item.qtyRequested * selectedRatio
                return (
                  <ItemRowComponent
                    key={item.id}
                    ref={ref}
                    item={item}
                    index={index}
                    sourceStockText={formatSourceStock(stockInfo)}
                    sourceStockWarn={stockWarn}
                    destStockText={formatSourceStock(destStockInfo)}
                    onUpdate={handleUpdateItem}
                    onRemove={handleRemoveItem}
                    onQtyKeyDown={handleQtyKeyDown}
                    onLastFieldTab={(rowIndex) => {
                      const nextItem = items[rowIndex + 1]
                      if (nextItem) {
                        const nextRef = qtyRefs.current.get(nextItem.id)
                        setTimeout(() => nextRef?.current?.focus(), 50)
                      } else {
                        setTimeout(() => searchInputRef.current?.focus(), 50)
                      }
                    }}
                    disabled={isSubmitting}
                    invalidUom={invalidUomKeys.has(itemUomKey(item))}
                  />
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {items.length === 0 && (
        <div className="border border-dashed border-border rounded-lg py-10 text-center text-muted-foreground text-sm">
          Belum ada produk. Gunakan kolom pencarian di atas untuk menambahkan produk.
        </div>
      )}

      {/* Catatan */}
      <div>
        <label className="block text-xs font-medium text-foreground mb-1">
          Catatan <span className="text-destructive">*</span>
        </label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={isSubmitting}
          rows={2}
          placeholder="Alasan permintaan transfer, urgensi, dll."
          required
          data-required-message="Tulis catatan: alasan permintaan transfer."
          className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none disabled:opacity-50"
        />
      </div>

      {/* Footer */}
      <div className="space-y-2 pt-1">
        {draftSavedAt && (
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Tersimpan otomatis sebagai draft &bull;{' '}
              {formatWIB(draftSavedAt, { hour: '2-digit', minute: '2-digit' })}
            </span>
            <button
              type="button"
              onClick={handleDiscardDraft}
              disabled={isSubmitting}
              className="text-destructive hover:underline disabled:opacity-50"
            >
              Buang draft
            </button>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground">
            {items.length} produk &bull;{' '}
            {items.reduce((sum, i) => sum + i.qtyRequested, 0)} total unit
          </div>
          <div className="flex items-center gap-2">
            {onHold && (
              <button
                type="button"
                onClick={() => onHold()}
                disabled={isSubmitting || items.length === 0}
                className="px-4 py-2 text-sm border border-border rounded-md text-foreground hover:bg-muted/50 transition-colors disabled:opacity-50"
              >
                Tahan sebagai draft
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenConfirm}
              data-check-required
              disabled={isSubmitting || items.length === 0}
              className="px-5 py-2 text-sm bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? 'Mengirim...' : 'Kirim Permintaan'}
            </button>
          </div>
        </div>
      </div>

      {/* Modal konfirmasi sebelum kirim */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="bg-card border border-border rounded-xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col">
            {/* Header */}
            <div className="px-5 py-4 border-b border-border">
              <h2 className="text-sm font-semibold text-foreground">Konfirmasi Permintaan Transfer</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Periksa kembali sebelum mengirim</p>
            </div>

            {/* Body */}
            <div className="px-5 py-4 overflow-y-auto space-y-4 flex-1">
              {/* Cabang */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-muted-foreground">Cabang Pengirim</span>
                  <p className="font-medium text-foreground mt-0.5">
                    {allBranches.find((b) => b.id === sourceBranchId)?.name ?? '-'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Cabang Tujuan</span>
                  <p className="font-medium text-foreground mt-0.5">
                    {allBranches.find((b) => b.id === destinationBranchId)?.name ?? '-'}
                  </p>
                </div>
              </div>

              {/* Tabel item */}
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1.5">Daftar Produk</p>
                <table className="w-full text-xs border border-border rounded-md overflow-hidden">
                  <thead className="bg-muted/40">
                    <tr>
                      <th className="text-left px-3 py-1.5 font-medium text-muted-foreground">Produk</th>
                      <th className="text-center px-2 py-1.5 font-medium text-muted-foreground w-16">Qty</th>
                      <th className="text-left px-2 py-1.5 font-medium text-muted-foreground w-16">Satuan</th>
                      <th className="text-right px-3 py-1.5 font-medium text-muted-foreground w-28">Est. HPP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id} className="border-t border-border">
                        <td className="px-3 py-1.5">
                          <div className="font-medium text-foreground truncate max-w-[160px]">{item.productName}</div>
                          <div className="text-muted-foreground">{item.productCode}</div>
                        </td>
                        <td className="px-2 py-1.5 text-center font-medium">{item.qtyRequested}</td>
                        <td className="px-2 py-1.5 text-muted-foreground">{item.uomName}</td>
                        <td className="px-3 py-1.5 text-right">
                          {item.costPrice > 0
                            ? `Rp ${(item.costPrice * item.qtyRequested).toLocaleString('id-ID')}`
                            : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-border bg-muted/20">
                    <tr>
                      <td className="px-3 py-1.5 text-muted-foreground" colSpan={3}>
                        Total — {items.length} produk, {items.reduce((s, i) => s + i.qtyRequested, 0)} unit
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-foreground">
                        {items.some((i) => i.costPrice > 0)
                          ? `Rp ${items.reduce((s, i) => s + i.costPrice * i.qtyRequested, 0).toLocaleString('id-ID')}`
                          : '-'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Catatan */}
              {notes.trim() && (
                <div className="text-xs">
                  <span className="text-muted-foreground">Catatan: </span>
                  <span className="text-foreground">{notes.trim()}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-border flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                disabled={isSubmitting}
                className="px-4 py-2 text-sm border border-border rounded-md text-foreground hover:bg-muted/50 transition-colors disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                disabled={isSubmitting}
                className="px-5 py-2 text-sm bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Mengirim...' : 'Ya, Kirim'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
