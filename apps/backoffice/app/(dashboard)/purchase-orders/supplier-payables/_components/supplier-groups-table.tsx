'use client'

import { Fragment, useState } from 'react'
import Link from 'next/link'
import { formatWIB } from '@petshop/shared'
import type { SupplierGroup } from '../_lib/payable-state'
import type { LatestReconcile } from '@/lib/services/supplier-reconcile'

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

/** Tautan layar kerja satu supplier di satu cabang. */
export function supplierWorkHref(supplierId: number, branchId: number): string {
  return `/purchase-orders/supplier-payables/supplier/${supplierId}?branch=${branchId}`
}

interface Props {
  groups: SupplierGroup[]
  /** Saldo supplier (kelebihan retur) per supplier — berlaku untuk semua cabang. */
  creditBySupplier: Map<number, number>
  /** Cocokkan Hutang: catatan terakhir per "supplierId:branchId"; tidak diisi = tanda disembunyikan. */
  reconcileByPair?: Record<string, LatestReconcile>
}

/**
 * Daftar Hutang Supplier per supplier (keputusan owner 8 Des): baris supplier bisa dibuka/ditutup,
 * di bawahnya satu baris per cabang dengan tombol Buka ke layar kerja supplier + cabang itu.
 */
export function SupplierGroupsTable({ groups, creditBySupplier, reconcileByPair }: Props) {
  const [openIds, setOpenIds] = useState<Set<number>>(() => new Set())
  const allOpen = groups.length > 0 && groups.every(g => openIds.has(g.supplierId))

  function toggle(id: number) {
    setOpenIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (groups.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
        Tidak ada hutang supplier yang belum lunas untuk filter ini.
      </div>
    )
  }

  const th = 'px-3 py-2 font-medium'
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpenIds(allOpen ? new Set() : new Set(groups.map(g => g.supplierId)))}
          className="text-xs font-medium text-primary hover:underline"
        >
          {allOpen ? 'Tutup semua' : 'Buka semua'}
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className={`${th} text-left`}>Supplier / Cabang</th>
              <th className={`${th} text-right`}>Tagihan Belum Lunas</th>
              <th className={`${th} text-left`}>Tagihan Tertua</th>
              <th className={`${th} text-right`}>Lewat Jatuh Tempo</th>
              <th className={`${th} text-right`}>Sisa Hutang</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            {groups.map(g => {
              const open = openIds.has(g.supplierId)
              const credit = creditBySupplier.get(g.supplierId) ?? 0
              return (
                <Fragment key={g.supplierId}>
                  <tr className="border-t border-border bg-muted/20 hover:bg-muted/40 cursor-pointer" onClick={() => toggle(g.supplierId)}>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={e => { e.stopPropagation(); toggle(g.supplierId) }}
                        className="inline-flex items-center gap-2 text-left font-semibold text-foreground"
                      >
                        <span aria-hidden className="w-3 text-muted-foreground">{open ? '▾' : '▸'}</span>
                        {g.supplierName}
                        <span className="text-xs font-normal text-muted-foreground">{g.branches.length} cabang</span>
                      </button>
                      {credit > 0 && (
                        <div className="ml-5 text-xs text-emerald-700">Saldo di supplier {rupiah(credit)} (semua cabang)</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {g.billCount}
                      {g.waitingCount > 0 && <span className="block text-xs text-amber-700">+{g.waitingCount} menunggu faktur</span>}
                    </td>
                    <td className="px-3 py-2" />
                    <OverdueCell amount={g.overdueAmount} count={g.overdueCount} />
                    <RemainingCell remaining={g.remaining} waitingEstimate={g.waitingEstimate} bold />
                    <td className="px-3 py-2" />
                  </tr>
                  {open && g.branches.map(b => (
                    <tr key={b.key} className="border-t border-border">
                      <td className="px-3 py-2 pl-10 text-foreground">
                        {b.branchName}
                        {reconcileByPair && <ReconcileTag latest={reconcileByPair[`${b.supplierId}:${b.branchId}`]} />}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {b.billCount}
                        {b.waitingCount > 0 && <span className="block text-xs text-amber-700">+{b.waitingCount} menunggu faktur</span>}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{b.oldestAt ? formatWIB(b.oldestAt) : '-'}</td>
                      <OverdueCell amount={b.overdueAmount} count={b.overdueCount} />
                      <RemainingCell remaining={b.remaining} waitingEstimate={b.waitingEstimate} />
                      <td className="px-3 py-2 text-right">
                        <Link
                          href={supplierWorkHref(b.supplierId, b.branchId)}
                          className="inline-block text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
                        >
                          Buka
                        </Link>
                      </td>
                    </tr>
                  ))}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function OverdueCell({ amount, count }: { amount: number; count: number }) {
  if (amount <= 0) return <td className="px-3 py-2 text-right text-muted-foreground">-</td>
  return (
    <td className="px-3 py-2 text-right text-destructive font-semibold whitespace-nowrap">
      {rupiah(amount)}
      <span className="block text-xs font-normal">{count} tagihan</span>
    </td>
  )
}

function RemainingCell({ remaining, waitingEstimate, bold }: { remaining: number; waitingEstimate: number; bold?: boolean }) {
  return (
    <td className={`px-3 py-2 text-right whitespace-nowrap ${bold ? 'font-semibold' : ''} text-red-600`}>
      {remaining > 0 ? rupiah(remaining) : <span className="text-muted-foreground font-normal">-</span>}
      {waitingEstimate > 0 && (
        <span className="block text-xs font-normal text-amber-700">+ ≈ {rupiah(waitingEstimate)} perkiraan</span>
      )}
    </td>
  )
}

/** Tanda hasil Cocokkan Hutang terakhir untuk satu supplier × cabang. */
function ReconcileTag({ latest }: { latest: LatestReconcile | undefined }) {
  if (!latest) return <span className="block text-xs text-muted-foreground">Belum dicocokkan</span>
  const date = new Date(`${latest.asOfDate}T12:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
  return latest.status === 'MATCHED' ? (
    <span className="block text-xs font-medium text-emerald-700">Cocok per {date}</span>
  ) : (
    <span className="block text-xs font-medium text-red-700">Selisih {rupiah(Math.abs(latest.difference))} per {date}</span>
  )
}
