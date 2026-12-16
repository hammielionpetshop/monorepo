'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import type { ShiftBreakdownSummary } from '@petshop/shared'
import { formatRupiah } from './cart-store'
import DriverMoneyHandovers from './driver-money-handovers'
import SettlementPrint from './settlement-print'
import type { ReceiptStoreInfo } from '@/lib/receipt-info'
import { printSettlement } from '@/lib/print-settlement'
import { warmUpQz } from '@/lib/print-receipt'
import {
  EXPLANATION_NOTE_MAX, EXPLANATION_NOTE_MIN, KIND_LABEL,
  type ExplanationChoice, type UnfinishedGroomingItem,
} from '@/lib/services/settle-grooming-check-rules'

interface SettlementClientProps {
  shiftId: number
  shiftNumber: number
  cashierId: number
  branchName: string
  storeInfo: ReceiptStoreInfo
  cashierName: string
  /** Modal awal shift ini — saat serah terima, uang ini ditinggal di laci untuk kasir berikutnya. */
  openingCash: number
  /** Keluar dari kasir supaya kasir berikutnya login & membuka shift baru (kanban #53). */
  handoverAction: () => Promise<void>
  /** Multi laci: nama laci di toko 2 laci (null di toko 1 laci). */
  drawerName?: string | null
}

type Step = 'BREAKDOWN' | 'INPUT' | 'VERIFY' | 'CONFIRM'

interface GroomingCheck {
  items: UnfinishedGroomingItem[]
  closing: string | null
  estafetDeadline: string | null
  canForward: boolean
}

type ExplanationDraft = { choice: ExplanationChoice | null; note: string }

export default function SettlementClient({ shiftId, shiftNumber, cashierId, branchName, storeInfo, cashierName, openingCash, handoverAction, drawerName = null }: SettlementClientProps) {
  const router = useRouter()
  const [step, setStep] = useState<Step>('BREAKDOWN')
  const [summary, setSummary] = useState<ShiftBreakdownSummary | null>(null)
  const [settled, setSettled] = useState<ShiftBreakdownSummary | null>(null)
  const [realCash, setRealCash] = useState(0)
  // Ketikan kedua untuk verifikasi, di layar terpisah. Tidak dibandingkan di tempat yang sama supaya
  // kasir benar-benar mengetik ulang (bukan menyalin angka yang terlihat) — mencegah salah nol 10jt/1jt.
  const [realCashVerify, setRealCashVerify] = useState(0)
  const [settlementNotes, setSettlementNotes] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  // Grooming belum selesai di toko ini: tiap hal wajib dijelaskan sebelum shift bisa ditutup.
  const [groomingCheck, setGroomingCheck] = useState<GroomingCheck | null>(null)
  const [explanations, setExplanations] = useState<Record<string, ExplanationDraft>>({})

  const fetchBreakdown = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [res, groomingRes] = await Promise.all([
        fetch(`/api/pos/shifts/${shiftId}/breakdown`),
        fetch(`/api/pos/shifts/${shiftId}/grooming-check`),
      ])
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError((data as { error?: string }).error ?? 'Gagal memuat data shift')
        return
      }
      if (!groomingRes.ok) {
        const data = await groomingRes.json().catch(() => ({}))
        setError((data as { error?: string }).error ?? 'Gagal memeriksa grooming yang belum selesai')
        return
      }
      const data: ShiftBreakdownSummary = await res.json()
      setGroomingCheck(await groomingRes.json())
      setSummary(data)
    } catch {
      setError('Terjadi kesalahan jaringan. Coba lagi.')
    } finally {
      setIsLoading(false)
    }
  }, [shiftId])

  useEffect(() => {
    fetchBreakdown()
  }, [fetchBreakdown])

  // Sambungkan QZ Tray sejak halaman dibuka supaya "Cetak Settlement" langsung lewat
  // jalur raw (tanpa dialog) tanpa menanggung ongkos koneksi saat tombol ditekan.
  useEffect(() => {
    warmUpQz()
  }, [])

  // Kotak "Shift Ditutup!" hanya boleh ditinggalkan lewat tombolnya (permintaan owner): setelah
  // pergi, struk tidak bisa dicetak lagi dari kasir. Esc ditelan, tombol Kembali browser
  // dibatalkan, dan muat-ulang/tutup tab memunculkan konfirmasi browser.
  useEffect(() => {
    if (!settled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    const onPopState = () => {
      window.history.pushState(null, '', window.location.href)
    }
    window.history.pushState(null, '', window.location.href)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('popstate', onPopState)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('popstate', onPopState)
    }
  }, [settled])

  const [isPrinting, setIsPrinting] = useState(false)
  // Settlement wajib dicetak dulu sebelum kasir boleh menyelesaikan / serah terima (permintaan owner):
  // tidak ada cetak ulang, jadi satu-satunya jaminan kasir tidak kelewat print adalah mengunci tombol
  // lain sampai cetak benar-benar dijalankan.
  const [hasPrinted, setHasPrinted] = useState(false)

  const handleCetakSettlement = useCallback(
    async (summary: ShiftBreakdownSummary) => {
      setIsPrinting(true)
      try {
        await printSettlement(
          {
            summary,
            storeName: storeInfo.storeName,
            storeAddress: storeInfo.storeAddress,
            storePhone: storeInfo.storePhone,
            closedByName: cashierName,
            shiftNumber,
            drawerName,
          },
          () => window.print()
        )
        setHasPrinted(true)
      } finally {
        setIsPrinting(false)
      }
    },
    [storeInfo, cashierName, shiftNumber, drawerName]
  )

  const updateRealCash = (val: string) => {
    const raw = val.replace(/\D/g, '')
    setRealCash(raw ? parseInt(raw, 10) : 0)
  }

  const updateRealCashVerify = (val: string) => {
    const raw = val.replace(/\D/g, '')
    setRealCashVerify(raw ? parseInt(raw, 10) : 0)
  }

  const handleSettle = async () => {
    setIsSubmitting(true)
    setError('')
    try {
      const res = await fetch(`/api/pos/shifts/${shiftId}/settle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          realCash,
          settlementNotes: settlementNotes.trim() || undefined,
          closedById: cashierId,
          groomingExplanations: Object.entries(explanations)
            .filter(([, e]) => e.choice != null)
            .map(([key, e]) => ({ key, choice: e.choice, note: e.choice === 'LAINNYA' ? e.note.trim() : null })),
        }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string; unfinishedGrooming?: unknown; unansweredDriverMoney?: boolean }
        setError(data.error ?? 'Gagal menutup shift')
        // Daftar grooming berubah sejak layar dibuka (mis. ada kucing baru diterima): kembali ke
        // langkah 1; tombol "Coba Lagi" di sana memuat ulang daftarnya.
        if (data.unfinishedGrooming) setStep('BREAKDOWN')
        // Finance menyerahkan uang driver sesudah layar dibuka: dijawab dulu, lalu uang laci dihitung ulang dari awal.
        if (data.unansweredDriverMoney) {
          setRealCash(0)
          setRealCashVerify(0)
          setStep('BREAKDOWN')
        }
        return
      }
      const result: ShiftBreakdownSummary = await res.json()
      setSettled(result)
    } catch {
      setError('Terjadi kesalahan jaringan. Coba lagi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const stepLabels: Record<Step, string> = {
    BREAKDOWN: '1. Ringkasan Shift',
    INPUT: '2. Input Uang Fisik',
    VERIFY: '3. Verifikasi',
    CONFIRM: '4. Konfirmasi',
  }
  const steps: Step[] = ['BREAKDOWN', 'INPUT', 'VERIFY', 'CONFIRM']

  // Sukses — shift sudah ditutup, tampilkan ringkasan + opsi cetak
  if (settled) {
    const closedVariance = settled.totalVariance ?? 0
    const closedShort = closedVariance < 0
    // Serah terima hanya dari shift 1 ke shift 2; shift ke-2 dst. langsung selesai (keputusan owner).
    const canHandover = shiftNumber < 2
    return (
      <>
        <SettlementPrint
          summary={settled}
          branchName={branchName}
          storeName={storeInfo.storeName}
          storeAddress={storeInfo.storeAddress}
          storePhone={storeInfo.storePhone}
          closedByName={cashierName}
          shiftNumber={shiftNumber}
          drawerName={drawerName}
        />

        {/* Menutupi seluruh layar termasuk header & tab kasir, supaya tidak bisa pindah halaman tanpa tombol. */}
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Shift ditutup"
          className="fixed inset-0 z-[60] overflow-y-auto bg-background flex flex-col items-center justify-center p-4 print:hidden"
        >
          <div className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <div className="text-center mb-6">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 mb-4">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-8 h-8" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-foreground">Shift Ditutup!</h3>
              <p className="text-sm text-muted-foreground mt-1">Settlement Shift #{shiftNumber} berhasil disimpan.</p>
            </div>

            <div className="bg-muted/40 rounded-xl p-4 mb-6 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Kas Disetor</span>
                <span className="font-bold text-foreground">{formatRupiah(String(settled.totalRealCash ?? 0))}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Kas Harus Ada</span>
                <span className="text-foreground">{formatRupiah(String(settled.totalExpectedCash))}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="text-muted-foreground">Selisih</span>
                <span className={`font-bold ${closedShort ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {closedVariance >= 0 ? '+' : ''}
                  {formatRupiah(String(closedVariance))}
                </span>
              </div>
            </div>

            {!hasPrinted && (
              <p className="mb-3 text-center text-xs font-medium text-amber-600 dark:text-amber-400">
                Cetak settlement dulu. Tombol lain terbuka setelah struk tercetak.
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => { void handleCetakSettlement(settled) }}
                disabled={isPrinting}
                className={`flex-1 min-h-[52px] rounded-xl text-sm font-bold active:scale-[0.98] transition-all disabled:opacity-60 ${
                  hasPrinted
                    ? 'border border-border font-semibold text-foreground hover:bg-muted'
                    : 'bg-primary text-primary-foreground hover:opacity-90'
                }`}
              >
                {isPrinting ? 'Mencetak...' : hasPrinted ? '🖨️ Cetak Lagi' : '🖨️ Cetak Settlement'}
              </button>
              <button
                type="button"
                onClick={() => router.push('/pos')}
                disabled={!hasPrinted}
                title={!hasPrinted ? 'Cetak settlement dulu' : undefined}
                className="flex-1 min-h-[52px] bg-primary text-primary-foreground rounded-xl text-sm font-bold hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Selesai
              </button>
            </div>

            {canHandover && <form action={handoverAction} className="mt-4 border-t border-border pt-4">
              <p className="mb-2 text-xs text-muted-foreground">
                Ada kasir yang melanjutkan? Tinggalkan modal{' '}
                <span className="font-semibold text-foreground">{formatRupiah(String(openingCash))}</span> di laci, lalu
                serah terima — kasir berikutnya login dan modal itu otomatis jadi modal awal shift barunya.
              </p>
              <button
                type="submit"
                disabled={!hasPrinted}
                title={!hasPrinted ? 'Cetak settlement dulu' : undefined}
                className="w-full min-h-[48px] rounded-xl border border-blue-500/40 bg-blue-500/10 text-sm font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                🔁 Serah Terima ke Kasir Berikutnya
              </button>
            </form>}
          </div>
        </div>
      </>
    )
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card flex-shrink-0">
        <button
          type="button"
          onClick={() => router.back()}
          disabled={isSubmitting}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-muted transition-colors disabled:opacity-50"
          aria-label="Kembali"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            className="w-5 h-5 text-foreground"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-semibold text-foreground">Settlement Shift #{shiftNumber}</h1>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {steps.map((s) => (
              <span
                key={s}
                className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  step === s
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                {stepLabels[s]}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Loading */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground">Memuat data shift...</p>
          </div>
        )}

        {/* Error state (only when not loading) */}
        {!isLoading && error && step === 'BREAKDOWN' && (
          <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-4 space-y-3">
            <p className="text-sm text-destructive font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchBreakdown}
              className="min-h-[44px] px-4 py-2 bg-card border border-border rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Step BREAKDOWN */}
        {!isLoading && !error && summary && step === 'BREAKDOWN' && (
          <div className="space-y-4" data-required-scope>
            <DriverMoneyHandovers closing />
            {groomingCheck && groomingCheck.items.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/40 rounded-xl p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    {groomingCheck.items.length} grooming belum selesai di toko ini
                  </p>
                  <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
                    Shift baru bisa ditutup bila tiap grooming di bawah sudah diselesaikan di menu Grooming
                    (kucing diambil, nota dibuat, atau dibatalkan) atau diberi penjelasan di sini.
                  </p>
                  <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
                    {groomingCheck.closing
                      ? groomingCheck.canForward
                        ? `Toko tutup jam ${groomingCheck.closing}. "Diteruskan ke shift berikutnya" boleh dipilih sampai sebelum jam ${groomingCheck.estafetDeadline}.`
                        : `Toko tutup jam ${groomingCheck.closing}. Mulai jam ${groomingCheck.estafetDeadline} tidak ada shift berikutnya — selesaikan atau tulis alasan.`
                      : 'Jadwal shift toko ini belum ada di HRIS, jadi tidak ada shift berikutnya — selesaikan atau tulis alasan.'}
                  </p>
                </div>
                {groomingCheck.items.map((item) => {
                  const draft = explanations[item.key] ?? { choice: null, note: '' }
                  const setDraft = (next: ExplanationDraft) =>
                    setExplanations((prev) => ({ ...prev, [item.key]: next }))
                  return (
                    <div key={item.key} className="bg-card border border-border rounded-lg p-3 space-y-2">
                      <div>
                        <p className="text-xs text-muted-foreground">{KIND_LABEL[item.kind]} · sejak {item.since}</p>
                        <p className="text-sm font-semibold text-foreground">
                          <span className="font-mono">{item.reference}</span>
                          {item.pets ? ` — ${item.pets}` : ''}
                        </p>
                        {item.customerName && (
                          <p className="text-xs text-muted-foreground">Pelanggan: {item.customerName}</p>
                        )}
                      </div>
                      <div
                        className="flex flex-wrap gap-2"
                        data-required
                        data-filled={draft.choice ? 'true' : 'false'}
                        data-required-message="Pilih penjelasan untuk grooming ini."
                      >
                        {groomingCheck.canForward && (
                          <button
                            type="button"
                            onClick={() => setDraft({ ...draft, choice: 'DITERUSKAN' })}
                            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium ${
                              draft.choice === 'DITERUSKAN'
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background border-border text-foreground'
                            }`}
                          >
                            Diteruskan ke shift berikutnya
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, choice: 'LAINNYA' })}
                          className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium ${
                            draft.choice === 'LAINNYA'
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background border-border text-foreground'
                          }`}
                        >
                          Alasan lain (tulis)
                        </button>
                      </div>
                      {draft.choice === 'LAINNYA' && (
                        <textarea
                          required
                          minLength={EXPLANATION_NOTE_MIN}
                          maxLength={EXPLANATION_NOTE_MAX}
                          value={draft.note}
                          onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                          rows={2}
                          placeholder="Contoh: kucing menginap, pemilik jemput besok pagi"
                          className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      )}
                    </div>
                  )
                })}
                <a
                  href="/pos/grooming"
                  className="block text-center text-xs font-medium text-primary underline"
                >
                  Buka menu Grooming untuk menyelesaikan
                </a>
              </div>
            )}

            <div className="bg-card border border-border rounded-xl p-4 space-y-1">
              <p className="text-sm font-semibold text-foreground">Hitung Uang Fisik Dulu</p>
              <p className="text-xs text-muted-foreground">
                Angka kas menurut sistem sengaja tidak ditampilkan supaya hitungan kasir tidak terpengaruh. Rincian lengkap dan selisihnya muncul setelah shift ditutup.
              </p>
            </div>

            <div className="space-y-3">
              {summary.breakdowns.map((b) => (
                <div
                  key={b.cashierId}
                  className="bg-card border border-border rounded-xl p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-foreground">{b.cashierName ?? 'Kasir'}</p>
                    <p className="text-xs text-muted-foreground">{b.totalTransactions} transaksi</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-card border border-border rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Modal Awal (terpisah, dikembalikan utuh)</span>
                <span className="text-foreground font-medium">
                  {formatRupiah(String(summary.shift.openingCash))}
                </span>
              </div>
              <p className="text-xs text-muted-foreground pt-1">
                Pisahkan modal awal dari uang yang dihitung. Yang diinput di langkah berikutnya hanya kas di luar modal.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setError('')
                setStep('INPUT')
              }}
              data-check-required
              className="w-full min-h-[48px] bg-primary text-primary-foreground font-semibold rounded-xl hover:opacity-90 transition-opacity"
            >
              Lanjut Input Uang Fisik →
            </button>
          </div>
        )}

        {/* Step INPUT */}
        {!isLoading && summary && step === 'INPUT' && (
          <>
            <div className="bg-card border border-border rounded-xl p-4 space-y-3">
              <p className="font-semibold text-foreground">Kas Penjualan di Laci</p>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">
                  Total Uang Tunai di Luar Modal (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={realCash ? realCash.toLocaleString('id-ID') : ''}
                  onChange={(e) => updateRealCash(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground text-lg font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="0"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Hitung seluruh uang tunai di laci, kurangi modal awal, lalu masukkan sisanya.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                aria-live="assertive"
                className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-sm text-destructive"
              >
                {error}
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setStep('BREAKDOWN')
                }}
                className="flex-1 min-h-[48px] border border-border rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors"
              >
                ← Kembali
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('')
                  // Mulai verifikasi dari kosong supaya kasir mengetik ulang, bukan mengoreksi angka yang terlihat.
                  setRealCashVerify(0)
                  setStep('VERIFY')
                }}
                className="flex-[2] min-h-[48px] bg-primary text-primary-foreground font-semibold rounded-xl hover:opacity-90 transition-opacity"
              >
                Lanjut Verifikasi →
              </button>
            </div>
          </>
        )}

        {/* Step VERIFY — ketik ulang nominal di layar terpisah; angka pertama sengaja tidak ditampilkan */}
        {!isLoading && summary && step === 'VERIFY' && (
          <>
            <div className="bg-card border border-border rounded-xl p-4 space-y-3">
              <p className="font-semibold text-foreground">Ketik Ulang untuk Verifikasi</p>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">
                  Masukkan Lagi Total Uang Tunai di Luar Modal (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={realCashVerify ? realCashVerify.toLocaleString('id-ID') : ''}
                  onChange={(e) => updateRealCashVerify(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground text-lg font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="0"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Ketik angka yang sama persis seperti langkah sebelumnya. Kalau tidak sama, Anda diminta menghitung & mengetik ulang.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                aria-live="assertive"
                className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-sm text-destructive"
              >
                {error}
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setStep('INPUT')
                }}
                className="flex-1 min-h-[48px] border border-border rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors"
              >
                ← Kembali
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realCashVerify !== realCash) {
                    // Pantulkan balik ke Input dan kosongkan dua-duanya — kasir menghitung & mengetik ulang dari awal.
                    setRealCash(0)
                    setRealCashVerify(0)
                    setError('Angka tidak sama. Hitung uangnya lagi, lalu ketik ulang.')
                    setStep('INPUT')
                    return
                  }
                  setError('')
                  setStep('CONFIRM')
                }}
                className="flex-[2] min-h-[48px] bg-primary text-primary-foreground font-semibold rounded-xl hover:opacity-90 transition-opacity"
              >
                Review Final →
              </button>
            </div>
          </>
        )}

        {/* Step CONFIRM */}
        {!isLoading && summary && step === 'CONFIRM' && (
          <>
            <div className="bg-card border border-border rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Kas Penjualan Disetor (di luar modal)</span>
                <span className="font-bold text-foreground text-lg">
                  {formatRupiah(String(realCash))}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Modal (terpisah, dikembalikan utuh)</span>
                <span className="text-muted-foreground">
                  {formatRupiah(String(summary.shift.openingCash))}
                </span>
              </div>
              <p className="text-xs text-muted-foreground border-t border-border pt-2">
                Setelah dikonfirmasi, shift langsung ditutup dan jumlah setoran tidak bisa diubah. Selisih terhadap kas sistem baru ditampilkan sesudah itu.
              </p>
            </div>

            <div>
              <label className="text-xs text-muted-foreground block mb-1">
                Catatan Settlement (Opsional)
              </label>
              <textarea
                value={settlementNotes}
                onChange={(e) => setSettlementNotes(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-foreground text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Kondisi uang, kejadian selama shift, atau informasi lain..."
              />
            </div>

            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setStep('INPUT')
                }}
                disabled={isSubmitting}
                className="flex-1 min-h-[48px] border border-border rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-50"
              >
                ← Edit Input
              </button>
              <button
                type="button"
                onClick={handleSettle}
                disabled={isSubmitting}
                className="flex-[2] min-h-[48px] bg-primary text-primary-foreground font-semibold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-60"
              >
                {isSubmitting ? 'Menutup Shift...' : 'Konfirmasi Tutup Shift'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
