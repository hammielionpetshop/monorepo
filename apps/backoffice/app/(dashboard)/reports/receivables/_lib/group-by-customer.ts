import type { ReceivableRow } from '../_components/types'

export interface CustomerReceivableGroup {
  /** `customerId:branchId` — hutang lama tanpa cabang memakai `NONE`. */
  key: string
  customerId: number
  customerName: string
  customerCode: string | null
  branchId: number | null
  branchName: string | null
  noteCount: number
  /** Tanggal nota paling lama yang belum lunas. */
  oldestAt: Date | string
  overdueCount: number
  overdueAmount: number
  totalRemaining: number
}

function time(v: Date | string | null): number {
  if (!v) return Number.NaN
  return new Date(v).getTime()
}

export function isOverdue(dueAt: Date | string | null, status: string, now = Date.now()): boolean {
  if (!dueAt || status === 'PAID') return false
  const t = time(dueAt)
  return !Number.isNaN(t) && t < now
}

/**
 * Satu baris per pelanggan per cabang (keputusan owner 4 Des). Urutan: piutang terbesar dulu.
 */
export function groupReceivablesByCustomer(rows: ReceivableRow[], now = Date.now()): CustomerReceivableGroup[] {
  const groups = new Map<string, CustomerReceivableGroup>()
  for (const r of rows) {
    const key = `${r.customerId}:${r.branchId ?? 'NONE'}`
    const noteDate = r.trxCreatedAt ?? r.createdAt
    const overdue = isOverdue(r.dueAt, r.status, now)
    const g = groups.get(key)
    if (!g) {
      groups.set(key, {
        key,
        customerId: r.customerId,
        customerName: r.customerName,
        customerCode: r.customerCode,
        branchId: r.branchId,
        branchName: r.branchName,
        noteCount: 1,
        oldestAt: noteDate,
        overdueCount: overdue ? 1 : 0,
        overdueAmount: overdue ? r.remainingAmount : 0,
        totalRemaining: r.remainingAmount,
      })
      continue
    }
    g.noteCount += 1
    g.totalRemaining += r.remainingAmount
    if (overdue) {
      g.overdueCount += 1
      g.overdueAmount += r.remainingAmount
    }
    if (time(noteDate) < time(g.oldestAt)) g.oldestAt = noteDate
  }
  return [...groups.values()].sort(
    (a, b) => b.totalRemaining - a.totalRemaining || a.customerName.localeCompare(b.customerName, 'id')
  )
}
