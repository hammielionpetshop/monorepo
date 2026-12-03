'use client'

import { useState } from 'react'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'

// Saklar "Sembunyikan SO di POS" (Penjaga Produk SO-6, B5). Konfirmasi wajib pilih (preferensi owner).
export default function PosSoSwitch({ initialHidden }: { initialHidden: boolean }) {
  const [hidden, setHidden] = useState(initialHidden)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function apply() {
    setBusy(true)
    setError(null)
    const res = await fetch('/api/bo/settings/pos-stock-opname', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hidden: !hidden }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    setAsking(false)
    if (!res.ok) return setError(data.error ?? 'Gagal mengubah saklar.')
    setHidden(Boolean(data.hidden))
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
      <span>
        Stock Opname di POS kasir: <b>{hidden ? 'DISEMBUNYIKAN' : 'tampil'}</b>
        <span className="ml-2 text-xs text-muted-foreground">
          (SO bulanan dihitung penjaga produk lewat HRIS; sembunyikan setelah satu periode berdampingan)
        </span>
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={() => setAsking(true)}
        className="rounded-md border border-border px-3 py-1 text-xs font-medium hover:bg-accent disabled:opacity-50"
      >
        {hidden ? 'Tampilkan lagi di POS' : 'Sembunyikan di POS'}
      </button>
      {error && <span className="w-full text-xs text-destructive">{error}</span>}
      {asking && (
        <RequiredChoiceDialog
          title={hidden ? 'Tampilkan lagi menu Stock Opname di POS?' : 'Sembunyikan menu Stock Opname di POS?'}
          tone="warning"
          actions={[
            { label: 'Batal', variant: 'secondary', onClick: () => setAsking(false), disabled: busy },
            { label: hidden ? 'Ya, tampilkan' : 'Ya, sembunyikan', variant: 'primary', onClick: apply, disabled: busy },
          ]}
        >
          {hidden
            ? 'Kasir di semua cabang bisa membuat Stock Opname lagi dari POS.'
            : 'Kasir di semua cabang tidak bisa lagi membuat Stock Opname dari POS. Pemilik/GM tetap bisa. SO bulanan tetap lewat HRIS.'}
        </RequiredChoiceDialog>
      )}
    </div>
  )
}
