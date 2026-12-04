'use client'

import { useState } from 'react'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import { NewBadge } from '@/components/ui/new-badge'
import type { BranchDrawerSettings, DrawerSlot } from '@/lib/services/branch-drawer-service'

// Multi laci Tahap 1: Jumlah laci (1/2) per cabang, nama laci, dan laci tujuan uang dari Backoffice
// (pelunasan piutang & penjualan grosir dari Backoffice). Kasir memilih laci mulai Tahap 2.

interface Draft {
  drawerCount: DrawerSlot
  backofficeDrawerSlot: DrawerSlot
  name1: string
  name2: string
}

function drawerName(b: BranchDrawerSettings, slot: DrawerSlot): string | null {
  return b.drawers.find((d) => d.slot === slot)?.name ?? null
}

export default function DrawerSettings({ initial }: { initial: BranchDrawerSettings[] }) {
  const [rows, setRows] = useState(initial)
  const [editing, setEditing] = useState<BranchDrawerSettings | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  function open(b: BranchDrawerSettings) {
    setEditing(b)
    setError(null)
    setMessage(null)
    setDraft({
      drawerCount: b.drawerCount,
      backofficeDrawerSlot: b.drawerCount === 2 ? b.backofficeDrawerSlot : 2,
      name1: drawerName(b, 1) ?? '',
      // Laci kedua yang belum pernah dibuat: kosong = nama bawaan "Laci Reseller <cabang>".
      name2: drawerName(b, 2) ?? '',
    })
  }

  function close() {
    if (saving) return
    setEditing(null)
    setDraft(null)
    setError(null)
  }

  async function save() {
    if (!editing || !draft) return
    setSaving(true)
    setError(null)
    try {
      // Nama laci 1 yang tidak diubah dikirim kosong supaya nama bawaan ikut jumlah laci (Kasir ↔ Retail).
      const name1 = draft.name1.trim() === (drawerName(editing, 1) ?? '') ? '' : draft.name1.trim()
      const res = await fetch(`/api/bo/settings/branches/${editing.branchId}/drawers`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          drawerCount: draft.drawerCount,
          backofficeDrawerSlot: draft.drawerCount === 2 ? draft.backofficeDrawerSlot : 1,
          names: { 1: name1, 2: draft.drawerCount === 2 ? draft.name2.trim() : '' },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? `Gagal menyimpan (${res.status})`)
        return
      }
      setRows((prev) => prev.map((r) => (r.branchId === data.branchId ? data : r)))
      setMessage(`Pengaturan laci ${data.branchName} tersimpan`)
      setEditing(null)
      setDraft(null)
    } catch {
      setError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSaving(false)
    }
  }

  const countLocked = editing != null && editing.openShiftCount > 0

  return (
    <div className="mb-6 rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold text-foreground">
        Laci Kasir <NewBadge feature="fitur/pengaturan-laci" />
      </h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Toko dengan dua komputer kasir bisa memakai 2 laci (bawaan: Laci Retail &amp; Laci Reseller); tiap laci punya shift,
        settle, dan setoran sendiri. Jumlah laci hanya bisa diubah saat semua shift toko itu sudah tutup.
      </p>
      {message && <p role="status" className="mt-2 text-sm text-green-700">{message}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 pr-3 font-medium">Cabang</th>
              <th className="py-1 pr-3 font-medium">Jumlah laci</th>
              <th className="py-1 pr-3 font-medium">Nama laci</th>
              <th className="py-1 pr-3 font-medium">Uang dari Backoffice masuk</th>
              <th className="py-1" />
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.branchId} className="border-t border-border">
                <td className="py-2 pr-3 text-foreground">{b.branchName}</td>
                <td className="py-2 pr-3">{b.drawerCount} laci</td>
                <td className="py-2 pr-3 text-muted-foreground">
                  {b.drawers.filter((d) => d.isActive && d.slot <= b.drawerCount).map((d) => d.name).join(' · ') || '—'}
                </td>
                <td className="py-2 pr-3 text-muted-foreground">
                  {b.drawerCount === 2 ? drawerName(b, b.backofficeDrawerSlot) ?? '—' : 'Laci kasir'}
                </td>
                <td className="py-2 text-right">
                  <button onClick={() => open(b)} className="text-xs font-medium text-primary hover:underline">
                    Atur Laci
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && draft && (
        <RequiredChoiceDialog
          title={`Atur Laci — ${editing.branchName}`}
          actions={[
            { label: saving ? 'Menyimpan…' : 'Simpan', onClick: save, variant: 'primary', disabled: saving },
            { label: 'Batal', onClick: close, variant: 'secondary', disabled: saving },
          ]}
        >
          <div className="space-y-4 text-sm">
            {countLocked && (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                Masih ada {editing.openShiftCount} shift berjalan di cabang ini. Jumlah laci dan laci uang Backoffice
                terkunci sampai semua shift ditutup; nama laci tetap bisa diganti.
              </p>
            )}

            <fieldset>
              <legend className="mb-1 font-medium text-foreground">Jumlah laci</legend>
              <div className="flex gap-4">
                {([1, 2] as DrawerSlot[]).map((n) => (
                  <label key={n} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="drawerCount"
                      checked={draft.drawerCount === n}
                      disabled={countLocked}
                      onChange={() => setDraft({ ...draft, drawerCount: n })}
                    />
                    {n} laci
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className="mb-1 block font-medium text-foreground">Nama laci 1</span>
              <input
                value={draft.name1}
                maxLength={100}
                onChange={(e) => setDraft({ ...draft, name1: e.target.value })}
                className="w-full rounded-md border border-border bg-background px-3 py-1.5"
              />
              {draft.drawerCount !== editing.drawerCount && draft.name1.trim() === (drawerName(editing, 1) ?? '') && (
                <span className="mt-1 block text-xs text-muted-foreground">
                  Nama bawaan ikut berganti menjadi &quot;{draft.drawerCount === 2 ? 'Laci Retail' : 'Laci Kasir'} {editing.branchName}&quot;.
                </span>
              )}
            </label>

            {draft.drawerCount === 2 && (
              <>
                <label className="block">
                  <span className="mb-1 block font-medium text-foreground">Nama laci 2</span>
                  <input
                    value={draft.name2}
                    maxLength={100}
                    placeholder={`Laci Reseller ${editing.branchName}`}
                    onChange={(e) => setDraft({ ...draft, name2: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-1.5"
                  />
                </label>

                <fieldset>
                  <legend className="mb-1 font-medium text-foreground">Uang dari Backoffice masuk ke</legend>
                  <p className="mb-1 text-xs text-muted-foreground">Pelunasan piutang dan penjualan grosir yang dicatat dari Backoffice.</p>
                  <div className="flex flex-col gap-1">
                    {([1, 2] as DrawerSlot[]).map((slot) => (
                      <label key={slot} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="backofficeDrawerSlot"
                          checked={draft.backofficeDrawerSlot === slot}
                          disabled={countLocked}
                          onChange={() => setDraft({ ...draft, backofficeDrawerSlot: slot })}
                        />
                        Laci {slot} ({(slot === 1 ? draft.name1 : draft.name2).trim() || `Laci Reseller ${editing.branchName}`})
                      </label>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            {error && <p role="alert" className="text-destructive">{error}</p>}
          </div>
        </RequiredChoiceDialog>
      )}
    </div>
  )
}
