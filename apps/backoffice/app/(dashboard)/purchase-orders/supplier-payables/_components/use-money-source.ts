'use client'

import { useEffect, useState } from 'react'
import { isNonCashMethod } from '@/lib/proof-photo'
import type { Option } from './types'

export interface SourcePlace {
  id: number
  name: string
  kind: 'CASH' | 'BANK'
  branchName: string | null
  bankName: string | null
  accountNumber: string | null
}

const SOURCE_KEY = 'supplier-pay-source'

function readRememberedSource(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(SOURCE_KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

/**
 * "Dibayar dari" (Tempat Uang asal) untuk pembayaran supplier: memuat daftar, memilih bawaan
 * terakhir per jenis (Tunai → tempat Tunai, non-tunai → Rekening; aturan sama dengan server).
 */
export function useMoneySource(paymentMethods: Option[], payMethod: string) {
  const [places, setPlaces] = useState<SourcePlace[] | null>(null)
  const [placesError, setPlacesError] = useState<string | null>(null)
  const [sourceId, setSourceId] = useState('')
  const neededKind: 'CASH' | 'BANK' = isNonCashMethod(paymentMethods.find(m => m.name === payMethod)) ? 'BANK' : 'CASH'
  const sourceOptions = (places ?? []).filter(p => p.kind === neededKind)

  useEffect(() => {
    let cancelled = false
    fetch('/api/bo/supplier-payables/money-places')
      .then(async res => {
        const data = await res.json()
        if (cancelled) return
        if (!res.ok) setPlacesError(data.error ?? 'Gagal memuat Tempat Uang')
        else setPlaces(data as SourcePlace[])
      })
      .catch(() => { if (!cancelled) setPlacesError('Gagal memuat Tempat Uang') })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!payMethod || !places) return
    const remembered = readRememberedSource()[neededKind]
    const options = places.filter(p => p.kind === neededKind)
    setSourceId(prev => {
      if (options.some(p => String(p.id) === prev)) return prev
      if (remembered && options.some(p => p.id === remembered)) return String(remembered)
      return options.length === 1 ? String(options[0].id) : ''
    })
  }, [payMethod, places, neededKind])

  function rememberSource() {
    try {
      localStorage.setItem(SOURCE_KEY, JSON.stringify({ ...readRememberedSource(), [neededKind]: Number(sourceId) }))
    } catch {
      // penyimpanan peramban tidak tersedia — bawaan tidak diingat
    }
  }

  return { places, placesError, sourceId, setSourceId, neededKind, sourceOptions, rememberSource }
}
