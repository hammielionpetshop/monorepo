'use client'

import { useEffect, useState } from 'react'
import { formatRupiah, formatWIB } from '@petshop/shared'
import { NewBadge } from '@/components/ui/new-badge'

type Deposit = { id: number; amount: number; tripNumber: string; carrierName: string | null; recordedAt: string }

/** Peringatan di layar pelunasan: toko ini menitip uang lewat driver dan Finance belum menerimanya. Tidak menahan pelunasan. */
export function DriverDepositNotice({ customerId }: { customerId: number }) {
  const [loaded, setLoaded] = useState<{ customerId: number; deposits: Deposit[] } | null>(null)
  useEffect(() => {
    let active = true
    fetch(`/api/customers/${customerId}/driver-deposits`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (active && data) setLoaded({ customerId, deposits: data.deposits }) })
      .catch(() => {})
    return () => { active = false }
  }, [customerId])
  if (loaded?.customerId !== customerId || !loaded.deposits.length) return null
  return (
    <div role="status" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
      <p className="font-semibold">Toko ini menitip uang untuk nota lama lewat driver <NewBadge feature="fitur/titip-bayar-nota-lama" /></p>
      <ul className="mt-1">
        {loaded.deposits.map((d) => (
          <li key={d.id}><span className="font-semibold tabular-nums">{formatRupiah(d.amount)}</span> · {d.carrierName ?? 'Driver'} · {d.tripNumber} · {formatWIB(d.recordedAt)}</li>
        ))}
      </ul>
      <p className="mt-1">Uangnya belum diterima Finance, jadi sisa piutang di sini belum berkurang. Bila yang Anda terima adalah uang titipan itu, jangan disimpan di sini: serahkan ke Finance.</p>
    </div>
  )
}
