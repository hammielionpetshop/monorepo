'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import {
  Search,
  Camera,
  Loader2,
  Check,
  X,
  Trash2,
  ChevronLeft,
  ClipboardList,
  Minus,
  Plus,
  AlertTriangle,
} from 'lucide-react'
import BarcodeScanner from '@/components/pos/barcode-scanner'
import {
  applySnapshotFailure,
  applySnapshotSuccess,
  markLineForRecount,
} from './stock-opname-snapshot-state'

type Method = 'MANUAL' | 'BEST_SELLER' | 'SOLD_TODAY' | 'BY_CATEGORY'
type Step = 'PILIH_SO' | 'PILIH_METODE' | 'HITUNG' | 'REVIEW' | 'RECOUNT' | 'SUKSES'
type Mode = 'MANDIRI' | 'FULL'

interface ActiveFullSo {
  id: number
  soNumber: string
  notes: string | null
}

interface UomOption {
  id: number
  code: string
  isBase: boolean
}

interface Candidate {
  productId: number
  productName: string
  sku: string | null
  baseUomId: number
  baseUomCode: string | null
  uoms: UomOption[]
}

interface CountLine {
  productId: number
  productName: string
  sku: string | null
  uoms: UomOption[]
  uomId: number
  physicalQty: string
  // Token snapshot stok saat menghitung, diterbitkan server. Tanpa ini, selisih akan
  // dihitung terhadap stok saat submit — bisa berjam-jam kemudian setelah ada penjualan.
  snapshotToken: string | null
  snapshotPending: boolean
  snapshotVersion: number
}

interface SoProgress {
  countedProductIds: number[]
  totalActiveProducts: number
}

interface CategoryOption {
  id: number
  name: string
  productCount: number
}

interface PendingItem {
  itemId: number
  productId: number
  productName: string
  sku: string | null
  uomId: number
  uomCode: string
  isRecounted: boolean
}

const METHOD_LABELS: Record<Method, { title: string; desc: string }> = {
  MANUAL: { title: 'Cari Manual', desc: 'Cari produk satu per satu' },
  BEST_SELLER: { title: 'Produk Laris', desc: '30 produk terlaris hari ini' },
  SOLD_TODAY: { title: 'Terjual Hari Ini', desc: 'Semua produk yang terjual hari ini' },
  BY_CATEGORY: { title: 'Per Kategori', desc: 'Hitung semua produk dalam satu kategori' },
}

export default function StockOpnameClient({ mode = 'MANDIRI' }: { mode?: Mode }) {
  const [step, setStep] = useState<Step>('PILIH_METODE')
  const [method, setMethod] = useState<Method>('MANUAL')

  const [fullSo, setFullSo] = useState<ActiveFullSo | null>(null)
  const [fullList, setFullList] = useState<ActiveFullSo[]>([])
  const [fullChecked, setFullChecked] = useState(false)
  const [progress, setProgress] = useState<SoProgress | null>(null)

  const [pendingItems, setPendingItems] = useState<PendingItem[]>([])
  const [pendingLoading, setPendingLoading] = useState(false)
  const [recountInputs, setRecountInputs] = useState<Record<number, string>>({})
  const [recountSubmitting, setRecountSubmitting] = useState<number | null>(null)
  const [deletingItemId, setDeletingItemId] = useState<number | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Candidate[]>([])
  const [searching, setSearching] = useState(false)

  const [categoryOptions, setCategoryOptions] = useState<CategoryOption[]>([])
  const [category, setCategory] = useState<CategoryOption | null>(null)

  const [lines, setLines] = useState<CountLine[]>([])
  const [scanning, setScanning] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [soNumber, setSoNumber] = useState<string | null>(null)

  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  const flash = useCallback((type: 'ok' | 'err', text: string) => {
    setMsg({ type, text })
    setTimeout(() => setMsg(null), 3500)
  }, [])

  // Deteksi SO Besar (FULL) aktif dari admin untuk cabang ini. Bisa lebih dari satu
  // kalau admin membuat beberapa SO sekaligus (mis. per kategori/petugas) — kalau
  // cuma satu, langsung dipakai; kalau lebih, kasir harus pilih dulu (step PILIH_SO)
  // supaya hitungannya tergroup ke SO yang benar.
  useEffect(() => {
    let active = true
    fetch('/api/pos/stock-opnames/active-full')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (!active) return
        const list: ActiveFullSo[] = Array.isArray(data)
          ? data.map((so) => ({ id: so.id, soNumber: so.soNumber, notes: so.notes ?? null }))
          : []
        setFullList(list)
        setFullSo(list.length === 1 ? list[0] : null)
        setFullChecked(true)
      })
      .catch(() => {
        if (active) setFullChecked(true)
      })
    return () => {
      active = false
    }
  }, [])

  function chooseFullSo(so: ActiveFullSo) {
    setFullSo(so)
    setStep('PILIH_METODE')
  }

  // Progres SO Besar: produk mana yang sudah dihitung (tersimpan di server)
  const loadProgress = useCallback(async (soId: number) => {
    try {
      const res = await fetch(`/api/pos/stock-opnames/${soId}/progress`)
      if (!res.ok) return
      const data = await res.json()
      setProgress({
        countedProductIds: Array.isArray(data.countedProductIds) ? data.countedProductIds : [],
        totalActiveProducts: Number(data.totalActiveProducts) || 0,
      })
    } catch {
      // Indikator progres bersifat opsional — abaikan kegagalan
    }
  }, [])

  useEffect(() => {
    if (mode === 'FULL' && fullSo) void loadProgress(fullSo.id)
  }, [mode, fullSo, loadProgress])

  // Item selisih (PENDING) di SO Besar yang bisa dihitung ulang — dimuat lebih dulu
  // di sini (bukan cuma saat masuk step RECOUNT) supaya badge jumlahnya kelihatan
  // dari layar pilih metode.
  const loadPendingItems = useCallback(async (soId: number) => {
    setPendingLoading(true)
    try {
      const res = await fetch(`/api/pos/stock-opnames/${soId}/pending-items`)
      const data = await res.json()
      setPendingItems(res.ok && Array.isArray(data) ? data : [])
    } catch {
      setPendingItems([])
    } finally {
      setPendingLoading(false)
    }
  }, [])

  useEffect(() => {
    if (mode === 'FULL' && fullSo) void loadPendingItems(fullSo.id)
  }, [mode, fullSo, loadPendingItems])

  function openRecount() {
    setRecountInputs({})
    setConfirmDeleteId(null)
    setStep('RECOUNT')
  }

  // Batalkan satu baris hitungan yang terlanjur tersimpan ke SO Besar — mis. produk
  // salah pindai. Beda dari hitung ulang: barisnya hilang sama sekali, jadi admin
  // tidak perlu memutuskan selisih yang memang tidak pernah dimaksud ada.
  async function deleteCountLine(item: PendingItem) {
    setDeletingItemId(item.itemId)
    try {
      const res = await fetch(`/api/pos/stock-opnames/${fullSo!.id}/items/${item.itemId}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) {
        flash('err', data.error ?? `Gagal membatalkan hitungan ${item.productName}`)
        return
      }

      setPendingItems((prev) => prev.filter((p) => p.itemId !== item.itemId))
      setRecountInputs((prev) => {
        const next = { ...prev }
        delete next[item.itemId]
        return next
      })
      setConfirmDeleteId(null)
      // Produknya kembali "belum dihitung", jadi progres & daftar kandidat harus segar.
      void loadProgress(fullSo!.id)
      flash('ok', `Hitungan ${item.productName} dibatalkan — produknya bisa dihitung ulang dari awal`)
    } catch {
      flash('err', 'Terjadi kesalahan jaringan')
    } finally {
      setDeletingItemId(null)
    }
  }

  async function submitRecount(item: PendingItem) {
    const qtyStr = recountInputs[item.itemId] ?? ''
    if (qtyStr.trim() === '' || Number(qtyStr) < 0) {
      flash('err', `Isi jumlah hitung ulang untuk ${item.productName}`)
      return
    }
    setRecountSubmitting(item.itemId)
    try {
      const snapRes = await fetch('/api/pos/stock-opname/count-snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: item.productId, uomId: item.uomId }),
      })
      if (!snapRes.ok) throw new Error('snapshot gagal')
      const snapData = await snapRes.json()

      const res = await fetch(`/api/pos/stock-opnames/${fullSo!.id}/items/${item.itemId}/recount`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recountPhysicalQty: Number(qtyStr),
          snapshotToken: snapData.snapshotToken,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        flash('err', data.error ?? `Gagal menyimpan hitung ulang ${item.productName}`)
        return
      }

      setPendingItems((prev) =>
        prev.map((p) => (p.itemId === item.itemId ? { ...p, isRecounted: true } : p))
      )
      flash(
        'ok',
        data.itemStatus === 'MATCHED'
          ? `${item.productName} pas — selesai otomatis`
          : `${item.productName} tersimpan, masih beda — menunggu keputusan admin`
      )
    } catch {
      flash('err', 'Terjadi kesalahan jaringan')
    } finally {
      setRecountSubmitting(null)
    }
  }

  const addLine = useCallback(
    (c: Candidate) => {
      setLines((prev) => {
        if (prev.some((l) => l.productId === c.productId)) {
          flash('err', `${c.productName} sudah ditambahkan`)
          return prev
        }
        return [
          ...prev,
          {
            productId: c.productId,
            productName: c.productName,
            sku: c.sku,
            uoms: c.uoms,
            uomId: c.baseUomId,
            physicalQty: '',
            snapshotToken: null,
            snapshotPending: false,
            snapshotVersion: 0,
          },
        ]
      })
    },
    [flash]
  )

  // Pencarian manual (debounce)
  useEffect(() => {
    if (step !== 'HITUNG' || method !== 'MANUAL') return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!query.trim()) {
      setResults([])
      return
    }
    debounceRef.current = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(
          `/api/pos/stock-opname/count-candidates?method=MANUAL&q=${encodeURIComponent(query.trim())}`
        )
        const data = await res.json()
        setResults(res.ok ? data : [])
      } catch {
        setResults([])
      } finally {
        setSearching(false)
      }
    }, 300)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, step, method])

  async function chooseMethod(m: Method) {
    setMethod(m)
    setStep('HITUNG')
    setQuery('')
    setResults([])
    setCategory(null)
    if (m === 'BEST_SELLER' || m === 'SOLD_TODAY') {
      setSearching(true)
      try {
        const res = await fetch(`/api/pos/stock-opname/count-candidates?method=${m}`)
        const data = await res.json()
        setResults(res.ok ? data : [])
        if (res.ok && data.length === 0) flash('err', 'Belum ada produk terjual hari ini')
      } catch {
        flash('err', 'Gagal memuat produk')
      } finally {
        setSearching(false)
      }
    }
    if (m === 'BY_CATEGORY') {
      setSearching(true)
      try {
        const res = await fetch('/api/pos/stock-opname/categories')
        const data = await res.json()
        setCategoryOptions(res.ok ? data : [])
        if (res.ok && data.length === 0) flash('err', 'Belum ada kategori dengan produk aktif')
      } catch {
        flash('err', 'Gagal memuat kategori')
      } finally {
        setSearching(false)
      }
    }
  }

  async function chooseCategory(c: CategoryOption) {
    setCategory(c)
    setSearching(true)
    try {
      const res = await fetch(
        `/api/pos/stock-opname/count-candidates?method=BY_CATEGORY&categoryId=${c.id}`
      )
      const data = await res.json()
      setResults(res.ok ? data : [])
      if (!res.ok) flash('err', data.error ?? 'Gagal memuat produk kategori ini')
    } catch {
      setResults([])
      flash('err', 'Terjadi kesalahan jaringan')
    } finally {
      setSearching(false)
    }
  }

  function changeCategory() {
    setCategory(null)
    setResults([])
  }

  async function handleScan(code: string) {
    setScanning(false)
    try {
      const res = await fetch(
        `/api/pos/stock-opname/count-candidates?barcode=${encodeURIComponent(code)}`
      )
      const data = await res.json()
      if (!res.ok) {
        flash('err', data.error ?? 'Produk tidak ditemukan')
        return
      }
      if (Array.isArray(data) && data[0]) {
        addLine(data[0])
        flash('ok', `${data[0].productName} ditambahkan`)
      }
    } catch {
      flash('err', 'Terjadi kesalahan jaringan')
    }
  }

  // Minta server membekukan systemQty produk ini SEKARANG (saat kasir baru saja
  // menghitungnya), lalu simpan tokennya untuk dikirim saat submit.
  const captureSnapshot = useCallback(
    async (productId: number, uomId: number, requestVersion: number) => {
      try {
        const res = await fetch('/api/pos/stock-opname/count-snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId, uomId }),
        })
        if (!res.ok) throw new Error('snapshot gagal')
        const data = await res.json()
        setLines((prev) =>
          prev.map((l) =>
            // Abaikan bila UOM sudah berubah lagi — token lama tak lagi cocok
            l.productId === productId
              ? applySnapshotSuccess(l, {
                  requestVersion,
                  uomId,
                  snapshotToken: data.snapshotToken,
                })
              : l
          )
        )
      } catch {
        setLines((prev) =>
          prev.map((l) =>
            l.productId === productId ? applySnapshotFailure(l, requestVersion) : l
          )
        )
        flash('err', 'Gagal membekukan stok, ketik ulang jumlahnya untuk mencoba lagi')
      }
    },
    [flash]
  )

  const snapshotTimers = useRef<Record<number, NodeJS.Timeout>>({})

  const scheduleSnapshot = useCallback(
    (productId: number, uomId: number, requestVersion: number) => {
      clearTimeout(snapshotTimers.current[productId])
      snapshotTimers.current[productId] = setTimeout(() => {
        void captureSnapshot(productId, uomId, requestVersion)
      }, 600)
    },
    [captureSnapshot]
  )

  useEffect(() => {
    const timers = snapshotTimers.current
    return () => {
      Object.values(timers).forEach(clearTimeout)
    }
  }, [])

  function updateLine(productId: number, patch: Partial<CountLine>) {
    setLines((prev) =>
      prev.map((l) => {
        if (l.productId !== productId) return l
        // Jumlah atau UOM berubah = hitungan berubah, token lama tak berlaku lagi
        const recount =
          (patch.physicalQty !== undefined && patch.physicalQty !== l.physicalQty) ||
          (patch.uomId !== undefined && patch.uomId !== l.uomId)
        if (!recount) return { ...l, ...patch }

        const result = markLineForRecount(l, patch)
        if (result.shouldSchedule && result.requestVersion !== null) {
          scheduleSnapshot(productId, result.line.uomId, result.requestVersion)
        } else {
          clearTimeout(snapshotTimers.current[productId])
          delete snapshotTimers.current[productId]
        }
        return result.line
      })
    )
  }

  function removeLine(productId: number) {
    clearTimeout(snapshotTimers.current[productId])
    delete snapshotTimers.current[productId]
    setLines((prev) => prev.filter((l) => l.productId !== productId))
  }

  // Review buta: selisih TIDAK ditampilkan ke kasir — dihitung server saat submit,
  // ditinjau admin saat approval. Mencegah kasir "menyesuaikan" hitungan dengan stok sistem.
  function goToReview() {
    const invalid = lines.find((l) => l.physicalQty.trim() === '' || Number(l.physicalQty) < 0)
    if (invalid) {
      flash('err', `Isi jumlah fisik untuk ${invalid.productName}`)
      return
    }

    const pending = lines.find((l) => l.snapshotPending)
    if (pending) {
      flash('err', `Tunggu sebentar, stok ${pending.productName} sedang dibekukan`)
      return
    }

    const unsnapshot = lines.find((l) => !l.snapshotToken)
    if (unsnapshot) {
      flash('err', `Stok ${unsnapshot.productName} gagal dibekukan, ketik ulang jumlahnya`)
      return
    }

    setStep('REVIEW')
  }

  async function submitSO() {
    if (mode === 'FULL' && !fullSo) {
      flash('err', 'SO Besar tidak ditemukan, muat ulang halaman')
      return
    }
    setSubmitting(true)
    try {
      const items = lines.map((l) => ({
        productId: l.productId,
        uomId: l.uomId,
        physicalQty: Number(l.physicalQty),
        snapshotToken: l.snapshotToken,
      }))

      const res =
        mode === 'FULL'
          ? await fetch(`/api/pos/stock-opnames/${fullSo!.id}/add-items`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ items }),
            })
          : await fetch('/api/pos/stock-opnames', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ type: 'DAILY', method, items }),
            })

      const data = await res.json()
      if (!res.ok) {
        flash('err', data.error ?? 'Gagal mengajukan stock opname')
        return
      }
      setSoNumber(mode === 'FULL' ? fullSo!.soNumber : data.so?.soNumber ?? null)
      if (mode === 'FULL') void loadProgress(fullSo!.id)
      setStep('SUKSES')
    } catch {
      flash('err', 'Terjadi kesalahan jaringan')
    } finally {
      setSubmitting(false)
    }
  }

  function reset() {
    setStep('PILIH_METODE')
    setMethod('MANUAL')
    setQuery('')
    setResults([])
    setCategory(null)
    setCategoryOptions([])
    setLines([])
    setSoNumber(null)
  }

  const countedSet = new Set(mode === 'FULL' ? progress?.countedProductIds ?? [] : [])
  const uncountedResults = results.filter(
    (c) => !lines.some((l) => l.productId === c.productId) && !countedSet.has(c.productId)
  )

  return (
    <div className="max-w-md mx-auto p-4 space-y-4">
      <div className="flex items-center gap-2 px-1">
        {step !== 'PILIH_METODE' && step !== 'SUKSES' && (
          <button
            type="button"
            onClick={() => {
              if (step === 'REVIEW') setStep('HITUNG')
              else if (step === 'RECOUNT') setStep('PILIH_METODE')
              else reset()
            }}
            aria-label="Kembali"
            className="p-1 -ml-1 text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}
        <h1 className="text-lg font-bold text-foreground">
          {mode === 'FULL' ? 'Stock Opname Besar' : 'Stock Opname'}
          {step === 'HITUNG' && ' — Hitung'}
          {step === 'REVIEW' && ' — Review Hitungan'}
          {step === 'RECOUNT' && ' — Hitung Ulang'}
        </h1>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 text-sm rounded-lg px-3 py-2 ${
            msg.type === 'ok'
              ? 'bg-green-500/10 text-green-600 dark:text-green-400'
              : 'bg-destructive/10 text-destructive'
          }`}
        >
          {msg.type === 'ok' ? <Check className="w-4 h-4 shrink-0" /> : <X className="w-4 h-4 shrink-0" />}
          {msg.text}
        </div>
      )}

      {/* SO Besar (FULL) — status muat / kosong */}
      {mode === 'FULL' && !fullChecked && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
          <Loader2 className="w-4 h-4 animate-spin" /> Memuat Stock Opname Besar…
        </div>
      )}

      {/* Lebih dari satu SO Besar aktif — kasir harus pilih dulu supaya hitungan
          tergroup ke SO yang benar, bukan otomatis ke yang pertama ditemukan */}
      {mode === 'FULL' && fullChecked && !fullSo && fullList.length > 1 && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground px-1">
            Ada {fullList.length} Stock Opname Besar aktif untuk cabang ini. Pilih yang mau dikerjakan.
          </p>
          {fullList.map((so) => (
            <button
              key={so.id}
              type="button"
              onClick={() => chooseFullSo(so)}
              className="w-full text-left p-4 bg-card border border-border rounded-xl hover:bg-accent transition-colors"
            >
              <p className="font-semibold text-foreground font-mono">{so.soNumber}</p>
              {so.notes && <p className="text-xs text-muted-foreground mt-1">{so.notes}</p>}
            </button>
          ))}
        </div>
      )}

      {mode === 'FULL' && fullChecked && !fullSo && fullList.length === 0 && (
        <div className="space-y-3 text-center pt-6">
          <p className="text-sm text-muted-foreground px-2">
            Tidak ada Stock Opname Besar aktif untuk cabang ini. Admin belum memulai SO, atau sudah selesai.
          </p>
          <Link
            href="/pos/produk/stock-opname"
            className="inline-block w-full py-3 bg-primary text-primary-foreground rounded-xl font-semibold active:opacity-80"
          >
            SO Mandiri Harian
          </Link>
          <Link
            href="/pos/produk"
            className="inline-block w-full py-3 bg-card border border-border text-foreground rounded-xl font-semibold active:opacity-80"
          >
            Kembali ke Produk
          </Link>
        </div>
      )}

      {/* ---------- TAHAP: PILIH METODE ---------- */}
      {step === 'PILIH_METODE' && !(mode === 'FULL' && !fullSo) && (
        <div className="space-y-3">
          {/* Banner: SO Besar dari admin (mode FULL) */}
          {mode === 'FULL' && fullSo && (
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-1">
              <p className="text-sm font-semibold text-foreground">
                SO Besar dari admin · <span className="font-mono">{fullSo.soNumber}</span>
              </p>
              {fullSo.notes && (
                <p className="text-xs text-muted-foreground">Catatan admin: {fullSo.notes}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Hitungan kamu disimpan ke SO ini. Bisa dilanjutkan bertahap; admin menyetujui di akhir.
              </p>
              {progress && progress.totalActiveProducts > 0 && (
                <p className="text-xs font-medium text-foreground">
                  Sudah dihitung {progress.countedProductIds.length} dari{' '}
                  {progress.totalActiveProducts} produk aktif ·{' '}
                  <span className="text-amber-600 dark:text-amber-400">
                    {Math.max(0, progress.totalActiveProducts - progress.countedProductIds.length)}{' '}
                    belum dihitung
                  </span>
                </p>
              )}
              {pendingItems.length > 0 && (
                <button
                  type="button"
                  onClick={openRecount}
                  className="mt-1 w-full flex items-center justify-center gap-2 py-2 bg-amber-500/10 text-amber-700 dark:text-amber-400 rounded-lg text-sm font-semibold active:opacity-80"
                >
                  <AlertTriangle className="w-4 h-4" />
                  Hitung Ulang Selisih ({pendingItems.length} produk)
                </button>
              )}
            </div>
          )}

          {/* Banner: ada SO Besar aktif (mode MANDIRI) */}
          {mode === 'MANDIRI' && fullSo && (
            <Link
              href="/pos/produk/stock-opname/besar"
              className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 active:opacity-80"
            >
              <AlertTriangle className="w-5 h-5 text-primary shrink-0" />
              <span className="text-sm text-foreground">
                Ada <span className="font-semibold">Stock Opname Besar</span> dari admin. Ketuk untuk
                mengerjakan.
              </span>
            </Link>
          )}

          <p className="text-sm text-muted-foreground px-1">
            Pilih cara memilih produk yang akan dihitung. Stok sistem dan selisih disembunyikan —
            admin yang meninjau hasilnya.
          </p>
          {(Object.keys(METHOD_LABELS) as Method[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => chooseMethod(m)}
              className="w-full flex items-center gap-4 p-4 bg-card border border-border rounded-xl hover:bg-accent transition-colors min-h-[72px] text-left"
            >
              <span className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary/10 text-primary flex-shrink-0">
                <ClipboardList className="w-6 h-6" />
              </span>
              <span className="flex flex-col">
                <span className="font-semibold text-foreground">{METHOD_LABELS[m].title}</span>
                <span className="text-sm text-muted-foreground">{METHOD_LABELS[m].desc}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {/* ---------- TAHAP: HITUNG ULANG ITEM SELISIH ---------- */}
      {step === 'RECOUNT' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground px-1">
            Hitung ulang fisik produk-produk ini untuk memastikan selisihnya bukan salah hitung.
            Stok sistem tetap disembunyikan — admin yang memutuskan setelah ini.
          </p>

          {pendingLoading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
              <Loader2 className="w-4 h-4 animate-spin" /> Memuat daftar item…
            </div>
          )}

          {!pendingLoading && pendingItems.length === 0 && (
            <p className="text-sm text-muted-foreground px-1">
              Tidak ada item selisih yang perlu dihitung ulang.
            </p>
          )}

          {pendingItems.map((item) => (
            <div key={item.itemId} className="p-3 bg-card border border-border rounded-xl space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-foreground">{item.productName}</p>
                  {item.sku && <p className="text-xs text-muted-foreground">SKU: {item.sku}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(item.itemId)}
                  disabled={recountSubmitting === item.itemId || deletingItemId !== null}
                  aria-label={`Batalkan hitungan ${item.productName}`}
                  className="shrink-0 p-2 -m-1 text-muted-foreground hover:text-destructive disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {confirmDeleteId === item.itemId ? (
                <div className="space-y-2 rounded-lg bg-destructive/10 p-2.5">
                  <p className="text-sm text-foreground">
                    Batalkan hitungan produk ini? Barisnya dihapus dari SO Besar dan produknya
                    kembali belum terhitung.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => deleteCountLine(item)}
                      disabled={deletingItemId === item.itemId}
                      className="flex-1 flex items-center justify-center h-11 bg-destructive text-destructive-foreground rounded-lg font-semibold active:opacity-80 disabled:opacity-50"
                    >
                      {deletingItemId === item.itemId ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        'Ya, batalkan'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      disabled={deletingItemId === item.itemId}
                      className="flex-1 h-11 bg-card border border-border text-foreground rounded-lg font-semibold active:opacity-80 disabled:opacity-50"
                    >
                      Tidak
                    </button>
                  </div>
                </div>
              ) : item.isRecounted ? (
                <p className="flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
                  <Check className="w-4 h-4" /> Sudah dihitung ulang
                </p>
              ) : (
                <div className="flex items-center gap-2" data-required-scope>
                  <span className="px-2 py-2 text-sm text-muted-foreground whitespace-nowrap">
                    {item.uomCode}
                  </span>
                  <input
                    value={recountInputs[item.itemId] ?? ''}
                    onChange={(e) =>
                      setRecountInputs((prev) => ({
                        ...prev,
                        [item.itemId]: e.target.value.replace(/[^0-9]/g, ''),
                      }))
                    }
                    inputMode="numeric"
                    placeholder="Qty hitung ulang"
                    required
                    data-required-message="Isi jumlah hitung ulang."
                    disabled={recountSubmitting === item.itemId}
                    className="flex-1 w-full text-center px-2 py-2.5 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => submitRecount(item)}
                    data-check-required
                    disabled={recountSubmitting === item.itemId}
                    className="flex items-center justify-center px-4 h-11 bg-primary text-primary-foreground rounded-lg font-semibold active:opacity-80 disabled:opacity-50"
                  >
                    {recountSubmitting === item.itemId ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      'Simpan'
                    )}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ---------- TAHAP: HITUNG (BUTA) ---------- */}
      {step === 'HITUNG' && (
        <div className="space-y-4">
          {/* Kategori terpilih (metode Per Kategori) */}
          {method === 'BY_CATEGORY' && category && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
              <p className="text-sm text-foreground min-w-0 truncate">
                Kategori: <span className="font-semibold">{category.name}</span>
                <span className="text-muted-foreground"> · {category.productCount} produk</span>
              </p>
              <button
                type="button"
                onClick={changeCategory}
                className="text-sm font-medium text-primary shrink-0 active:opacity-70"
              >
                Ganti
              </button>
            </div>
          )}

          {/* Cari / scan */}
          {(method !== 'BY_CATEGORY' || category) && (
            <div className="flex gap-2">
              {method === 'MANUAL' && (
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari produk (nama / SKU)"
                    className="w-full pl-10 pr-3 py-3 bg-card border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => setScanning(true)}
                aria-label="Scan barcode"
                className={`flex items-center justify-center gap-2 ${
                  method === 'MANUAL' ? 'w-14' : 'flex-1 py-3'
                } bg-primary text-primary-foreground rounded-xl active:opacity-80`}
              >
                <Camera className="w-6 h-6" />
                {method !== 'MANUAL' && <span className="font-semibold">Scan Barcode</span>}
              </button>
            </div>
          )}

          {searching && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
              <Loader2 className="w-4 h-4 animate-spin" /> Memuat…
            </div>
          )}

          {/* Pilih kategori (metode Per Kategori) */}
          {method === 'BY_CATEGORY' && !category && !searching && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground px-1">
                Pilih kategori yang produknya akan dihitung.
              </p>
              {categoryOptions.length === 0 ? (
                <p className="text-sm text-muted-foreground px-1">
                  Tidak ada kategori dengan produk aktif.
                </p>
              ) : (
                categoryOptions.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => chooseCategory(k)}
                    className="w-full flex items-center justify-between gap-2 text-left p-3 bg-card border border-border rounded-xl hover:bg-accent transition-colors min-h-[56px]"
                  >
                    <span className="font-medium text-foreground">{k.name}</span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {k.productCount} produk
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* Hasil pencarian / saran */}
          {results.length > 0 && (
            <div className="space-y-2">
              {method !== 'MANUAL' && (
                <p className="text-xs font-medium text-muted-foreground px-1">
                  {uncountedResults.length === 0 ? (
                    'Semua produk di daftar ini sudah dihitung'
                  ) : (
                    <>
                      <span className="text-amber-600 dark:text-amber-400">
                        {uncountedResults.length} produk belum dihitung
                      </span>{' '}
                      dari {results.length} produk
                    </>
                  )}
                </p>
              )}
              {results.map((c) => {
                const added = lines.some((l) => l.productId === c.productId)
                const alreadyCounted = !added && countedSet.has(c.productId)
                return (
                  <button
                    key={c.productId}
                    type="button"
                    onClick={() => addLine(c)}
                    disabled={added}
                    className="w-full text-left p-3 bg-card border border-border rounded-xl hover:bg-accent transition-colors min-h-[56px] disabled:opacity-50"
                  >
                    <p className="font-medium text-foreground">{c.productName}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {c.sku ? `SKU: ${c.sku}` : 'Tanpa SKU'}
                      {' · '}
                      {added ? (
                        'sudah ditambahkan'
                      ) : alreadyCounted ? (
                        <span className="text-green-600 dark:text-green-400">
                          sudah dihitung di SO ini
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">belum dihitung</span>
                      )}
                    </p>
                  </button>
                )
              })}
            </div>
          )}

          {/* Daftar hitung */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground px-1">
              Daftar Hitung ({lines.length})
            </p>
            {lines.length === 0 ? (
              <p className="text-sm text-muted-foreground px-1">
                Belum ada produk. Cari atau scan untuk menambahkan.
              </p>
            ) : (
              lines.map((l) => (
                <div key={l.productId} className="p-3 bg-card border border-border rounded-xl space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground">{l.productName}</p>
                      {l.sku && <p className="text-xs text-muted-foreground">SKU: {l.sku}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(l.productId)}
                      aria-label="Hapus"
                      className="p-1.5 text-destructive hover:bg-destructive/10 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {l.uoms.length > 1 ? (
                      <select
                        value={l.uomId}
                        onChange={(e) => updateLine(l.productId, { uomId: Number(e.target.value) })}
                        className="px-2 py-2 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        {l.uoms.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.code}
                            {u.isBase ? ' (dasar)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="px-2 py-2 text-sm text-muted-foreground whitespace-nowrap">
                        {l.uoms[0]?.code}
                      </span>
                    )}
                    <div className="flex items-center gap-1 flex-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateLine(l.productId, {
                            physicalQty: String(Math.max(0, Number(l.physicalQty || 0) - 1)),
                          })
                        }
                        aria-label="Kurangi"
                        className="flex items-center justify-center w-10 h-11 bg-muted text-foreground rounded-lg active:opacity-70"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        value={l.physicalQty}
                        onChange={(e) =>
                          updateLine(l.productId, { physicalQty: e.target.value.replace(/[^0-9]/g, '') })
                        }
                        inputMode="numeric"
                        placeholder="Qty"
                        className="flex-1 w-full text-center px-2 py-2.5 bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateLine(l.productId, {
                            physicalQty: String(Number(l.physicalQty || 0) + 1),
                          })
                        }
                        aria-label="Tambah"
                        className="flex items-center justify-center w-10 h-11 bg-muted text-foreground rounded-lg active:opacity-70"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {lines.length > 0 && (
            <button
              type="button"
              onClick={goToReview}
              className="w-full flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground rounded-xl font-semibold active:opacity-80"
            >
              Lanjut ke Review
            </button>
          )}
        </div>
      )}

      {/* ---------- TAHAP: REVIEW HITUNGAN (BUTA — selisih tidak ditampilkan) ---------- */}
      {step === 'REVIEW' && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground px-1">
            Periksa kembali hasil hitungan fisikmu. Selisih terhadap stok sistem dihitung otomatis
            dan ditinjau admin saat persetujuan.
          </p>

          <div className="space-y-2">
            {lines.map((l) => (
              <div
                key={l.productId}
                className="flex items-center justify-between gap-3 p-3 bg-card border border-border rounded-xl"
              >
                <div className="min-w-0">
                  <p className="font-medium text-foreground truncate">{l.productName}</p>
                  {l.sku && <p className="text-xs text-muted-foreground">SKU: {l.sku}</p>}
                </div>
                <p className="font-semibold text-foreground whitespace-nowrap">
                  {l.physicalQty} {l.uoms.find((u) => u.id === l.uomId)?.code ?? ''}
                </p>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={submitSO}
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground rounded-xl font-semibold disabled:opacity-50 active:opacity-80"
          >
            {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
            {mode === 'FULL' ? 'Simpan ke SO Besar' : 'Ajukan Stock Opname'}
          </button>
        </div>
      )}

      {/* ---------- TAHAP: SUKSES ---------- */}
      {step === 'SUKSES' && (
        <div className="space-y-4 text-center pt-6">
          <div className="flex items-center justify-center w-16 h-16 mx-auto rounded-full bg-green-500/10 text-green-600 dark:text-green-400">
            <Check className="w-8 h-8" />
          </div>
          <div>
            <p className="font-semibold text-foreground">
              {mode === 'FULL' ? 'Hitungan tersimpan ke SO Besar' : 'Stock Opname diajukan'}
            </p>
            {soNumber && <p className="text-sm text-muted-foreground mt-1 font-mono">{soNumber}</p>}
            <p className="text-sm text-muted-foreground mt-2">
              {mode === 'FULL'
                ? 'Kamu bisa lanjut menghitung produk lain. Admin menyetujui SO ini saat sudah lengkap.'
                : 'Menunggu persetujuan admin sebelum stok disesuaikan.'}
            </p>
          </div>
          {mode === 'FULL' ? (
            <>
              <button
                type="button"
                onClick={reset}
                className="w-full py-3 bg-primary text-primary-foreground rounded-xl font-semibold active:opacity-80"
              >
                Hitung Produk Lain
              </button>
              <Link
                href="/pos/produk"
                className="inline-block w-full py-3 bg-card border border-border text-foreground rounded-xl font-semibold active:opacity-80"
              >
                Selesai
              </Link>
            </>
          ) : (
            <button
              type="button"
              onClick={reset}
              className="w-full py-3 bg-primary text-primary-foreground rounded-xl font-semibold active:opacity-80"
            >
              Stock Opname Baru
            </button>
          )}
        </div>
      )}

      {scanning && (
        <BarcodeScanner onScan={handleScan} onClose={() => setScanning(false)} />
      )}
    </div>
  )
}
