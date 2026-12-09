'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Saklar fitur Cocokkan Hutang (exit plan, Owner/GM): mati = tombol Cocokkan & tanda di daftar
 * disembunyikan, catatan yang sudah ada tetap tersimpan. Tidak perlu deploy.
 */
export function SupplierReconcileToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function apply() {
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/bo/supplier-payables/reconcile/setting', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !enabled }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? `Gagal (${res.status})`)
        return
      }
      setConfirming(false)
      router.refresh()
    } catch {
      setError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="text-xs text-muted-foreground">
      Fitur Cocokkan Hutang: <b className={enabled ? 'text-emerald-700' : 'text-red-700'}>{enabled ? 'Aktif' : 'Dimatikan'}</b>{' '}
      <button type="button" onClick={() => setConfirming(true)} className="text-primary hover:underline">
        {enabled ? 'Matikan' : 'Nyalakan'}
      </button>
      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div role="dialog" aria-modal="true" aria-labelledby="rec-toggle-title" className="bg-background rounded-lg shadow-lg w-full max-w-md mx-4 p-6 space-y-4 text-sm text-foreground">
            <h3 id="rec-toggle-title" className="text-base font-semibold">{enabled ? 'Matikan' : 'Nyalakan'} fitur Cocokkan Hutang?</h3>
            <p>
              {enabled
                ? 'Tombol Cocokkan dan tanda Cocok/Selisih di daftar akan disembunyikan. Catatan yang sudah ada tetap tersimpan dan muncul lagi saat fitur dinyalakan. Hutang dan pembayaran tidak berubah.'
                : 'Tombol Cocokkan dan tanda Cocok/Selisih akan tampil lagi.'}
            </p>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirming(false)} disabled={saving} className="px-4 py-2 rounded-md border border-border hover:bg-muted disabled:opacity-50">Batal</button>
              <button type="button" onClick={apply} disabled={saving} className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                {saving ? 'Menyimpan…' : enabled ? 'Ya, matikan' : 'Ya, nyalakan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
