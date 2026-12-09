'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Tombol "Catat Posisi Sekarang" (Owner/GM). Jendelanya wajib dijawab: tidak tertutup klik di luar atau Esc
 * (preferensi owner untuk konfirmasi penting); alasan wajib lewat kotak `required`.
 */
export function CaptureButton() {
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
      const res = await fetch('/api/bo/reports/month-end-position', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Gagal mencatat posisi')
      setOpen(false)
      setReason('')
      router.push(`/reports/month-end-position/${data.id}`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat posisi')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        Catat Posisi Sekarang
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50">
          <form
            onSubmit={submit}
            role="alertdialog"
            aria-modal="true"
            className="mx-4 w-full max-w-md overflow-hidden rounded-lg bg-background shadow-xl"
          >
            <div className="h-1 bg-primary" />
            <div className="space-y-3 p-5 text-sm">
              <h2 className="text-base font-semibold">Catat Posisi Sekarang</h2>
              <p className="text-muted-foreground">
                Sistem menyalin stok semua cabang (jumlah &amp; nilai modal) serta piutang, hutang supplier, titipan,
                dan aset <strong>saat ini juga</strong>. Catatan tidak bisa diubah atau dihapus. Catatan otomatis
                akhir bulan tetap tersimpan; catatan ini menjadi catatan tambahan.
              </p>
              <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                Hanya ingin melihat keadaan sekarang? Tutup jendela ini dan pakai <strong>Lihat Posisi Saat Ini</strong>
                {' '}— tidak disimpan.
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
                  placeholder="Contoh: sesudah SO besar Gudang tanggal 30"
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
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {busy ? 'Mencatat…' : 'Catat'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
