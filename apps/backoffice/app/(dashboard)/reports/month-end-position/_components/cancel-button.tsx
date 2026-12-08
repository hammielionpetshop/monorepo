'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Tombol "Batalkan" untuk catatan Posisi MANUAL (Owner/GM). Jendelanya wajib dijawab (tidak tertutup klik di luar
 * atau Esc), alasan wajib. Catatan aslinya tetap ada dan ditandai Dibatalkan.
 */
export function CancelPositionButton({ positionId, compact }: { positionId: number; compact?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/bo/reports/month-end-position/${positionId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Gagal membatalkan catatan')
      setOpen(false)
      setReason('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membatalkan catatan')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={compact
          ? 'text-xs text-destructive underline'
          : 'rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive hover:bg-destructive/10'}
      >
        Batalkan
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50">
          <form
            onSubmit={submit}
            role="alertdialog"
            aria-modal="true"
            className="mx-4 w-full max-w-md overflow-hidden rounded-lg bg-background text-left shadow-xl"
          >
            <div className="h-1 bg-destructive" />
            <div className="space-y-3 p-5 text-sm">
              <h2 className="text-base font-semibold">Batalkan catatan manual?</h2>
              <p className="text-muted-foreground">
                Catatan ini <strong>tidak dihapus</strong>: tetap terlihat di daftar dengan tanda <strong>Dibatalkan</strong>
                {' '}(dicoret) beserta alasan Anda, dan tidak dipakai sebagai patokan. Pembatalan tidak bisa diurungkan.
              </p>
              <label className="block space-y-1">
                <span className="font-medium">Alasan <span className="text-destructive">*</span></span>
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: salah tekan"
                  className="w-full rounded-md border border-input bg-background px-3 py-2"
                />
              </label>
              {error && <p className="text-destructive">{error}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">
              <button
                type="button"
                onClick={() => { setOpen(false); setError(null) }}
                disabled={busy}
                className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
              >
                Tidak jadi
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-destructive px-3 py-2 text-sm font-medium text-white hover:bg-destructive/90 disabled:opacity-60"
              >
                {busy ? 'Membatalkan…' : 'Batalkan catatan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
