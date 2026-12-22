import type { HotelStayStatus } from '../hotel-stay-rules'

// Baris dan ringkasan Riwayat Hotel Kucing. Tanpa DB, supaya bisa dipakai layar.

export interface HotelReportBase {
  id: number
  ticketNumber: string
  status: HotelStayStatus
  branchId: number
  branchName: string
  petName: string
  petSpecies: string
  ownerName: string
  ownerPhone: string | null
  serviceName: string
  checkedInAt: Date
}

export interface HotelBilledRow extends HotelReportBase {
  trxNumber: string
  billedAt: Date
  checkedOutAt: Date | null
  /** Hari di nota, sebelum retur. */
  days: number
  returnedDays: number
  /** Nilai baris hotel sesudah diskon, sebelum retur. */
  price: number
  refunded: number
  /** Pendapatan = price − refunded. */
  net: number
  /** Jasa grooming yang dikerjakan selama menginap; uangnya ada di Riwayat Grooming & Bonus. */
  groomingNames: string | null
  isPaid: boolean
}

export interface HotelActiveRow extends HotelReportBase {
  plannedOutOn: string
  days: number
  overdueDays: number
}

export interface HotelCancelledRow extends HotelReportBase {
  cancelledAt: Date | null
  cancelReason: string | null
}

export interface HotelTotals {
  /** Kucing yang dibayar; yang seluruh harinya diretur tidak dihitung. */
  cats: number
  /** Hari yang dibayar sesudah retur. */
  days: number
  price: number
  refunded: number
  net: number
  unpaidCats: number
}

export interface HotelGroup extends HotelTotals {
  key: string
  label: string
}

const emptyTotals = (): HotelTotals => ({ cats: 0, days: 0, price: 0, refunded: 0, net: 0, unpaidCats: 0 })

function addRow(t: HotelTotals, r: HotelBilledRow): void {
  if (r.status !== 'DIRETUR') {
    t.cats += 1
    if (!r.isPaid) t.unpaidCats += 1
  }
  t.days += r.days - r.returnedDays
  t.price += r.price
  t.refunded += r.refunded
  t.net += r.net
}

export function summarizeHotel(rows: HotelBilledRow[]): { total: HotelTotals; byBranch: HotelGroup[]; byService: HotelGroup[] } {
  const total = emptyTotals()
  const branchMap = new Map<string, HotelGroup>()
  const serviceMap = new Map<string, HotelGroup>()
  const add = (map: Map<string, HotelGroup>, key: string, label: string, row: HotelBilledRow) => {
    const group = map.get(key) ?? { key, label, ...emptyTotals() }
    addRow(group, row)
    map.set(key, group)
  }
  for (const r of rows) {
    addRow(total, r)
    add(branchMap, String(r.branchId), r.branchName, r)
    add(serviceMap, r.serviceName, r.serviceName, r)
  }
  const sorted = (map: Map<string, HotelGroup>) => [...map.values()].sort((a, b) => b.net - a.net || a.label.localeCompare(b.label))
  return { total, byBranch: sorted(branchMap), byService: sorted(serviceMap) }
}
