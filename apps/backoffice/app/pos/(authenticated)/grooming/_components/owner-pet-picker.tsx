'use client'

import { priceTierName } from '@petshop/shared'
import { useEffect, useState } from 'react'
import { formatPetAge } from '@/lib/pet-age'
import type { Owner, OwnerPet } from './types'

const inputClass =
  'w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring'
const emptyPet = { name: '', species: '', color: '', ageYears: '', ageMonths: '' }

async function searchOwners(q: string, signal?: AbortSignal): Promise<Owner[]> {
  const res = await fetch(`/api/bo/pets/owners?q=${encodeURIComponent(q)}`, { signal })
  return res.ok ? res.json() : []
}

/** Pilih atau daftarkan pemilik, lalu kucingnya. Pemilik baru otomatis menjadi pelanggan. */
export default function OwnerPetPicker({ owner, pet, onChange }: {
  owner: Owner | null
  pet: OwnerPet | null
  onChange: (owner: Owner | null, pet: OwnerPet | null) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Owner[] | null>(null)
  const [registering, setRegistering] = useState(false)
  const [petFormOpen, setPetFormOpen] = useState(false)
  const [newOwner, setNewOwner] = useState({ name: '', phone: '' })
  const [form, setForm] = useState(emptyPet)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [existing, setExisting] = useState<{ id: number; name: string; phone: string | null } | null>(null)

  useEffect(() => {
    const q = query.trim()
    setResults(null)
    if (owner || registering || q.length < 2) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      searchOwners(q, ctrl.signal).then(setResults).catch(() => undefined)
    }, 250)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [owner, registering, query])

  function pick(o: Owner) {
    setQuery('')
    setRegistering(false)
    setExisting(null)
    setError(null)
    setPetFormOpen(o.pets.length === 0)
    onChange(o, o.pets.length === 1 ? o.pets[0] : null)
  }

  function reset() {
    setRegistering(false)
    setPetFormOpen(false)
    setNewOwner({ name: '', phone: '' })
    setForm(emptyPet)
    setExisting(null)
    setError(null)
    onChange(null, null)
  }

  async function pickExisting() {
    if (!existing) return
    const found = await searchOwners(existing.phone ?? existing.name).catch(() => [] as Owner[])
    const match = found.find((o) => o.id === existing.id)
    if (match) pick(match)
    else setError('Data pelanggan gagal dimuat. Cari namanya di kotak pencarian.')
  }

  async function savePet(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setExisting(null)
    const ageYears = Number(form.ageYears || 0)
    const ageMonths = Number(form.ageMonths || 0)
    if (ageYears <= 0 && ageMonths <= 0) return setError('Umur kucing wajib diisi (tahun atau bulan)')
    setBusy(true)
    try {
      const res = await fetch('/api/bo/pets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(), species: form.species.trim(), color: form.color.trim(), ageYears, ageMonths,
          ...(owner ? { customerId: owner.id } : { newOwner: { name: newOwner.name.trim(), phone: newOwner.phone.trim() } }),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? `Gagal menyimpan data kucing (${res.status})`)
        setExisting(data.existingOwner ?? null)
        return
      }
      const saved: OwnerPet = { id: data.id, name: data.name, species: data.species, color: data.color, birthDate: data.birthDate }
      setForm(emptyPet)
      setPetFormOpen(false)
      setRegistering(false)
      onChange(
        owner
          ? { ...owner, pets: [...owner.pets, saved] }
          : { id: data.customerId, name: data.ownerName, phone: data.ownerPhone, address: null, tierType: 'RETAIL', pets: [saved] },
        saved,
      )
    } catch {
      setError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setBusy(false)
    }
  }

  const text = (key: 'name' | 'species' | 'color', label: string, maxLength: number, placeholder?: string) => (
    <label className="block text-sm font-medium">
      {label} *
      <input required className={`${inputClass} mt-1 font-normal`} maxLength={maxLength} placeholder={placeholder} value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  )
  const age = (key: 'ageYears' | 'ageMonths', unit: string, max: number) => (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      <input className={inputClass} type="number" min="0" max={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      {unit}
    </label>
  )

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">1. Pemilik dan kucing</h2>

      {owner ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-green-500/20 bg-green-500/10 px-3 py-2 text-sm">
          <span>
            <b>{owner.name}</b>{owner.phone ? ` · ${owner.phone}` : ''}
            {owner.tierType !== 'RETAIL' && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">{priceTierName(owner.tierType)}</span>}
          </span>
          <button type="button" onClick={reset} className="text-xs font-medium text-primary hover:underline">Ganti pemilik</button>
        </div>
      ) : !registering && (
        <>
          <input className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ketik nama atau nomor HP pemilik" />
          {results && results.length > 0 && (
            <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
              {results.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => pick(o)} className="block w-full px-3 py-2 text-left text-sm hover:bg-muted">
                    <b>{o.name}</b> <span className="text-muted-foreground">{o.phone ?? 'tanpa nomor'}</span>
                    <span className="block text-xs text-muted-foreground">
                      {o.pets.length > 0 ? `Kucing: ${o.pets.map((p) => p.name).join(', ')}` : 'Belum ada data kucing'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {results?.length === 0 && <p className="text-xs text-muted-foreground">Tidak ditemukan.</p>}
          <button type="button" onClick={() => { setRegistering(true); setPetFormOpen(true) }}
            className="rounded-md border border-dashed border-border px-3 py-2 text-sm font-medium hover:bg-muted">
            + Pemilik baru
          </button>
        </>
      )}

      {owner && owner.pets.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {owner.pets.map((p) => (
            <button key={p.id} type="button" onClick={() => onChange(owner, p)}
              className={`rounded-lg border px-3 py-2 text-left text-sm ${pet?.id === p.id ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted'}`}>
              <span className="block font-semibold">{p.name}</span>
              <span className="block text-xs text-muted-foreground">{p.species}, {p.color}, {formatPetAge(p.birthDate)}</span>
            </button>
          ))}
          {!petFormOpen && (
            <button type="button" onClick={() => setPetFormOpen(true)} className="rounded-lg border border-dashed border-border px-3 py-2 text-sm font-medium hover:bg-muted">
              + Kucing baru
            </button>
          )}
        </div>
      )}

      {petFormOpen && (
        <form onSubmit={(e) => { void savePet(e) }} className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
          {!owner && (
            <>
              <label className="block text-sm font-medium">
                Nama pemilik *
                <input required className={`${inputClass} mt-1 font-normal`} maxLength={100} value={newOwner.name} onChange={(e) => setNewOwner({ ...newOwner, name: e.target.value })} />
              </label>
              <label className="block text-sm font-medium">
                Nomor HP *
                <input required type="tel" inputMode="numeric" className={`${inputClass} mt-1 font-normal`} maxLength={20} value={newOwner.phone} onChange={(e) => setNewOwner({ ...newOwner, phone: e.target.value })} />
              </label>
            </>
          )}
          {text('name', 'Nama kucing', 100)}
          {text('species', 'Jenis', 60, 'mis. Persia, Domestik')}
          {text('color', 'Warna', 60, 'mis. putih, oranye')}
          <div>
            <p className="mb-1 text-sm font-medium">Umur *</p>
            <div className="grid grid-cols-2 gap-3">{age('ageYears', 'tahun', 40)}{age('ageMonths', 'bulan', 11)}</div>
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={busy} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {busy ? 'Menyimpan…' : 'Simpan Kucing'}
            </button>
            <button type="button" disabled={busy} onClick={() => { setPetFormOpen(false); setForm(emptyPet); if (!owner) reset() }}
              className="rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted">
              Batal
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
          {existing && (
            <button type="button" onClick={() => { void pickExisting() }} className="mt-1 block font-semibold underline">
              Pakai pelanggan {existing.name}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
