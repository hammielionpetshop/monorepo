'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import OpenShiftDialog from './open-shift-dialog'
import type { PosDrawerCard } from '@/lib/services/pos-drawer-shift'

// Multi laci Tahap 2: layar Pilih Laci untuk toko 2 laci. Laci terbuka → Gabung; laci tertutup →
// Buka laci ini (isi modal, saran modal dari serah terima laci yang sama). Pindah laci = logout dulu.

interface DrawerPickerClientProps {
  drawers: PosDrawerCard[]
  cashierId: number
  branchId: number
  branchName: string
  userRole: string
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value)

const formatTime = (date: Date | string | null | undefined) => {
  if (!date) return '-'
  const d = new Date(date)
  if (isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(d)
}

export default function DrawerPickerClient({ drawers, cashierId, branchId, branchName, userRole }: DrawerPickerClientProps) {
  const router = useRouter()
  const [busySlot, setBusySlot] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [openingDrawer, setOpeningDrawer] = useState<PosDrawerCard | null>(null)

  const join = async (drawer: PosDrawerCard) => {
    if (!drawer.openShift || busySlot !== null) return
    setBusySlot(drawer.slot)
    setError('')
    try {
      const res = await fetch(`/api/pos/shifts/${drawer.openShift.id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cashierId }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Gagal bergabung ke laci')
        setBusySlot(null)
        return
      }
      router.refresh()
    } catch {
      setError('Terjadi kesalahan jaringan. Coba lagi.')
      setBusySlot(null)
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-64px-44px)] p-6">
      <div className="w-full max-w-3xl">
        <div className="text-center mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/60 mb-1">{branchName}</p>
          <h2 className="text-2xl font-bold text-foreground">Pilih Laci</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Uang yang Anda terima masuk ke laci yang dipilih. Untuk pindah laci nanti, keluar (logout) dulu.
          </p>
        </div>

        {error && <p className="mb-4 text-center text-sm text-destructive">{error}</p>}

        <div className="grid gap-4 sm:grid-cols-2">
          {drawers.map((d) => (
            <div key={d.moneyPlaceId} className="rounded-xl border-2 border-border bg-card p-5 flex flex-col">
              <p className="text-xl font-bold text-foreground">{d.name}</p>
              {d.openShift ? (
                <>
                  <p className="mt-1 text-sm font-medium text-green-700 dark:text-green-400">
                    Terbuka · Shift #{d.openShift.shiftNumber} sejak {formatTime(d.openShift.openedAt)}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Kasir di laci ini:{' '}
                    <span className="font-medium text-foreground">
                      {d.cashierNames.length > 0 ? d.cashierNames.join(', ') : 'belum ada'}
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground">Modal awal {formatCurrency(d.openShift.openingCash)}</p>
                  <button
                    onClick={() => join(d)}
                    disabled={busySlot !== null}
                    className="mt-5 w-full bg-primary text-primary-foreground font-semibold rounded-lg min-h-[48px] px-6 py-3 hover:bg-primary/90 transition-colors disabled:opacity-60"
                  >
                    {busySlot === d.slot ? 'Memproses...' : `Gabung ${d.name}`}
                  </button>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm font-medium text-muted-foreground">Tertutup</p>
                  {d.handover && (
                    <p className="mt-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm text-muted-foreground">
                      Serah terima dari shift #{d.handover.shiftNumber} ({d.handover.closedByName ?? '-'}, pukul{' '}
                      {formatTime(d.handover.closedAt)}). Modal{' '}
                      <span className="font-semibold text-foreground">{formatCurrency(d.handover.openingCash)}</span> ditinggal di
                      laci ini.
                    </p>
                  )}
                  <button
                    onClick={() => setOpeningDrawer(d)}
                    disabled={busySlot !== null}
                    className="mt-5 w-full border-2 border-primary text-primary font-semibold rounded-lg min-h-[48px] px-6 py-3 hover:bg-primary/10 transition-colors disabled:opacity-60"
                  >
                    Buka {d.name}
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <OpenShiftDialog
        isOpen={openingDrawer !== null}
        branchId={branchId}
        cashierId={cashierId}
        userRole={userRole}
        drawerSlot={openingDrawer?.slot ?? 1}
        drawerName={openingDrawer?.name ?? null}
        suggestedOpeningCash={openingDrawer?.handover?.openingCash ?? null}
        onClose={() => setOpeningDrawer(null)}
        onSuccess={() => router.refresh()}
      />
    </div>
  )
}
