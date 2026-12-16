'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatRupiah, formatWIB } from '@petshop/shared'
import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'
import { NewBadge } from '@/components/ui/new-badge'
import { formatRupiahInput, parseRupiahInput } from '@/lib/number-input'
import {
  HANDOVER_NOTE_MAX, HANDOVER_NOTE_MIN, HANDOVER_REPORT_LABEL, type HandoverReportKind, type PendingHandover,
} from '@/lib/services/driver-money-rules'

/**
 * Uang driver yang diserahkan Finance ke cabang ini. Dipakai di POS › Shift dan langkah pertama Settlement: shift baru bisa
 * ditutup bila tiap serahan sudah diterima atau dilaporkan di shift ini (server memeriksa lagi saat tutup shift).
 * Bila susunannya diubah, ubah juga contoh Panduan di bawah.
 */
type Mode = 'ACCEPT' | HandoverReportKind

function HandoverCard({ item, onDone }: { item: PendingHandover; onDone: (text: string) => void }) {
  const [mode, setMode] = useState<Mode | null>(null)
  const [counted, setCounted] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!mode) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/pos/driver-money/${item.id}/${mode === 'ACCEPT' ? 'accept' : 'report'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'ACCEPT' ? { countedAmount: parseRupiahInput(counted) } : { kind: mode, note: note.trim() }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) { setError(data.error ?? 'Gagal menyimpan'); return }
      setMode(null)
      onDone(mode === 'ACCEPT'
        ? `${item.receiptNumber}: ${formatRupiah(item.amount)} diterima. Masukkan uangnya ke laci.`
        : `${item.receiptNumber}: laporan "${HANDOVER_REPORT_LABEL[mode]}" terkirim ke Finance.`)
    } catch {
      setError('Terjadi kesalahan jaringan. Coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  const button = (m: Mode, label: string, primary = false) => (
    <button type="button" onClick={() => { setMode(m); setNote(''); setError(null) }} disabled={busy}
      className={`min-h-[44px] flex-1 rounded-lg border px-3 text-xs font-semibold ${mode === m
        ? 'border-primary bg-primary text-primary-foreground'
        : primary ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border bg-background text-foreground'}`}>
      {label}
    </button>
  )

  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">{item.receiptNumber}</p>
        <p className="text-sm font-bold tabular-nums text-foreground">{formatRupiah(item.amount)}</p>
      </div>
      <p className="text-xs text-muted-foreground">
        Dari Finance{item.handedByName ? ` (${item.handedByName})` : ''} · {formatWIB(item.handedAt)} · dibawa driver {item.carrierName ?? '-'}
      </p>
      <ul className="text-xs text-foreground">
        {item.notes.map((n) => <li key={n.trxNumber}><span className="font-mono">{n.trxNumber}</span> · {n.store} · {formatRupiah(n.cash)}</li>)}
      </ul>
      {item.financeNote && <p className="text-xs text-muted-foreground">Catatan Finance: {item.financeNote}</p>}
      {item.report && (
        <p className="rounded-md bg-muted px-2 py-1 text-xs text-foreground">
          Sudah dilaporkan di shift ini: <strong>{HANDOVER_REPORT_LABEL[item.report.kind]}</strong> — {item.report.note}. Bila uangnya kemudian sampai, tekan Terima.
        </p>
      )}
      <div className="flex flex-wrap gap-2" data-required={item.report ? undefined : true} data-filled={item.report ? 'true' : 'false'}
        data-required-message="Jawab dulu: Terima, atau Belum terima lalu kirim laporannya.">
        {button('ACCEPT', 'Terima', true)}
        {button('NOT_RECEIVED', 'Belum terima')}
        {button('AMOUNT_MISMATCH', 'Jumlah tidak cocok')}
      </div>
      {mode && (
        <form onSubmit={submit} className="space-y-2" data-required-scope>
          {mode === 'ACCEPT' ? (
            <label className="block">
              <span className="mb-1 block text-xs text-muted-foreground">Hitung uangnya, lalu ketik jumlahnya (Rp) <span className="text-red-600">*</span></span>
              <input required inputMode="numeric" value={counted} onChange={(e) => setCounted(formatRupiahInput(e.target.value))} placeholder="0"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-right font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary" />
            </label>
          ) : (
            <label className="block">
              <span className="mb-1 block text-xs text-muted-foreground">
                {mode === 'NOT_RECEIVED' ? 'Laporan: kenapa uangnya belum diterima?' : 'Laporan: berapa uang yang datang? Jangan masukkan ke laci.'} <span className="text-red-600">*</span>
              </span>
              <textarea required minLength={HANDOVER_NOTE_MIN} maxLength={HANDOVER_NOTE_MAX} rows={2} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder={mode === 'NOT_RECEIVED' ? 'Contoh: uang masih dibawa driver, diantar besok pagi' : 'Contoh: yang datang Rp 450.000, uang dikembalikan ke Finance'}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary" />
            </label>
          )}
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <button type="submit" disabled={busy} className="min-h-[44px] w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {busy ? 'Menyimpan…' : mode === 'ACCEPT' ? 'Terima uang, masukkan ke laci' : 'Kirim laporan'}
          </button>
        </form>
      )}
    </div>
  )
}

export default function DriverMoneyHandovers({ closing = false }: { closing?: boolean }) {
  const [items, setItems] = useState<PendingHandover[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch('/api/pos/driver-money')
      const data = (await res.json().catch(() => ({}))) as { items?: PendingHandover[]; error?: string }
      if (!res.ok) throw new Error(data.error)
      setItems(data.items ?? [])
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Gagal memuat uang driver dari Finance')
    }
  }, [])
  useEffect(() => { load() }, [load])

  if (error) {
    return (
      <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
        {error} <button type="button" onClick={load} className="font-medium underline">Coba lagi</button>
      </div>
    )
  }
  if (!items?.length) {
    return message
      ? <p role="status" className="mb-4 rounded-xl border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-800 dark:text-green-300">{message}</p>
      : null
  }

  return (
    <div className="mb-4 space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Uang driver dari Finance ({items.length}) <NewBadge feature="fitur/uang-driver-per-nota" /></p>
        <HandoverGuide />
      </div>
      <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
        {closing
          ? 'Shift belum bisa ditutup sebelum semua uang di bawah dijawab. Selesaikan dulu, baru hitung uang di laci.'
          : 'Uangnya baru dihitung di laci sesudah Anda menekan Terima. Shift tidak bisa ditutup sebelum semua dijawab.'}
      </p>
      {message && <p role="status" className="text-xs font-medium text-green-800 dark:text-green-300">{message}</p>}
      {items.map((item) => (
        <HandoverCard key={item.id} item={item} onDone={(text) => { setMessage(text); load() }} />
      ))}
    </div>
  )
}

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const btn = 'rounded-lg border border-border px-3 py-2 text-xs font-semibold'
  return (
    <div className="mx-auto max-w-sm space-y-2 text-sm">
      <Spot {...s('box')} as="div" className="p-1 font-semibold">Uang driver dari Finance (1)</Spot>
      <div className="space-y-2 rounded-lg border border-border bg-card p-3">
        <Spot {...s('info')} as="div" className="p-1 text-xs">
          <p className="flex justify-between text-sm font-semibold"><span>UD-261216-01</span><span>{rp(471_500)}</span></p>
          <p>Dari Finance (Staf Contoh) · dibawa driver Driver Contoh</p>
          <p>TRX-001 · Toko Contoh A · {rp(471_500)}</p>
        </Spot>
        <div className="flex flex-wrap gap-2">
          <Spot {...s('accept')} className={btn}>Terima</Spot>
          <Spot {...s('report')} className={btn}>Belum terima</Spot>
          <Spot {...s('mismatch')} className={btn}>Jumlah tidak cocok</Spot>
        </div>
      </div>
      <Spot {...s('close')} as="div" className="rounded-lg bg-primary px-3 py-2 text-center text-xs font-semibold text-primary-foreground">Lanjut Input Uang Fisik →</Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'box',
    title: 'Letak menu',
    body: (
      <>
        <p><Menu>POS Kasir › Shift</Menu>. Kotak ini juga muncul di langkah pertama <Menu>POS Kasir › Shift › Settlement / Tutup Shift</Menu>. Yang mengerjakan: <strong>Kasir</strong> yang sedang bergabung di shift.</p>
        <p><strong>Baru (16 Des 2026):</strong> dulu uang driver selalu disimpan Finance, sekarang bisa diserahkan ke toko pemilik nota.</p>
      </>
    ),
  },
  {
    focus: 'info',
    title: 'Cek uangnya',
    body: <p>Ini uang pelanggan yang dibawa driver, lalu diserahkan Finance ke toko Anda. Tertulis nomor, jumlah, dan notanya. Piutang nota itu sudah dibayar, jadi <strong>jangan dicatat lagi</strong> sebagai pelunasan.</p>,
  },
  {
    focus: 'accept',
    title: 'Uangnya sudah di tangan: Terima',
    body: (
      <ol className="ml-5 list-decimal">
        <li>Hitung uangnya.</li>
        <li>Tekan <strong>Terima</strong>.</li>
        <li>Ketik jumlah yang Anda hitung.</li>
        <li>Tekan <strong>Terima uang, masukkan ke laci</strong>.</li>
        <li>Masukkan uangnya ke laci.</li>
      </ol>
    ),
  },
  {
    focus: 'report',
    title: 'Uangnya belum sampai: Belum terima',
    body: <p>Tekan <strong>Belum terima</strong>, tulis sebabnya, lalu <strong>Kirim laporan</strong>. Finance melihat laporan Anda. Hitungan laci tidak berubah. Uang ini muncul lagi di shift berikutnya sampai diterima.</p>,
  },
  {
    focus: 'mismatch',
    title: 'Jumlahnya beda',
    body: <p>Hitung sekali lagi. Bila tetap beda, tekan <strong>Jumlah tidak cocok</strong> dan tulis berapa yang datang. <strong>Jangan masukkan uangnya ke laci</strong>; kembalikan ke Finance. Owner/GM membatalkan serahan itu, lalu Finance menyerahkan ulang dengan jumlah yang benar.</p>,
  },
  {
    focus: 'close',
    title: 'Kaitannya ke tutup shift',
    body: <p>Shift baru bisa ditutup sesudah semua uang di kotak ini dijawab. Uang yang sudah Terima ikut dihitung sebagai kas yang harus ada, tertulis di struk settlement bagian pelunasan piutang, lalu ikut disetor seperti uang penjualan. Salah tekan Terima? Lapor Owner/GM <strong>sebelum shift ditutup</strong>.</p>,
  },
]

function HandoverGuide() {
  return <Guide title="Uang driver dari Finance" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
