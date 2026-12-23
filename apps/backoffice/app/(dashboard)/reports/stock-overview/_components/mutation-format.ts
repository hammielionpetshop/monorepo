import Big from 'big.js'
import { formatWIB } from '@petshop/shared'
import { breakdownQty } from '@/lib/uom-breakdown'
import type { StockBranchBatch, StockBranchRow, StockMutationMovements, StockMutationTimelineEntry, StockUnit } from './types'

export type MovementKey = keyof StockMutationMovements

/**
 * Langkah pada kotak "Kenapa sisanya …?". Stok awal + semua langkah = sisa, jadi setiap jenis
 * mutasi wajib masuk tepat satu langkah (dijaga tes).
 */
export const MUTATION_STEPS: { label: string; hint: string; types: MovementKey[] }[] = [
  { label: 'Masuk', hint: 'dibeli dan dikirim ke sini', types: ['PO_IN', 'TRANSFER_IN'] },
  { label: 'Keluar', hint: 'dijual dan dikirim', types: ['SALE_OUT', 'SALE_VOID', 'EDIT_IN', 'EDIT_OUT', 'TRANSFER_OUT'] },
  {
    label: 'Retur',
    hint: 'barang dikembalikan',
    types: [
      'RETURN_IN', 'RETURN_CANCEL_OUT', 'SUPPLIER_RETURN_OUT', 'SUPPLIER_RETURN_CANCEL_IN',
      'INTERNAL_RETURN_OUT', 'INTERNAL_RETURN_IN', 'INTERNAL_RETURN_CANCEL_IN', 'INTERNAL_RETURN_CANCEL_OUT',
    ],
  },
  { label: 'Barang rusak', hint: 'rusak, kedaluwarsa, hilang', types: ['DAMAGED_OUT'] },
  { label: 'Stok opname', hint: 'selisih hitung barang', types: ['OPNAME'] },
  { label: 'Penyesuaian', hint: 'diubah manual', types: ['ADJUSTMENT', 'BREAK_OUT', 'BREAK_IN'] },
]

export function mutationSteps(movements: StockMutationMovements) {
  return MUTATION_STEPS.map((step) => ({
    ...step,
    qty: step.types.reduce((sum, type) => sum + (movements[type] ?? 0), 0),
  })).filter((step) => step.qty !== 0)
}

/** Total masuk & keluar satu cabang dari langkah bersihnya (void sudah mengurangi penjualan). */
export function inOutTotals(movements: StockMutationMovements): { qtyIn: number; qtyOut: number } {
  const steps = mutationSteps(movements)
  return {
    qtyIn: steps.reduce((sum, s) => sum + Math.max(s.qty, 0), 0),
    qtyOut: steps.reduce((sum, s) => sum + Math.min(s.qty, 0), 0),
  }
}

const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })

/** "−1 sak", "2 sak 15 pcs", "0". `signed` menambah tanda + untuk barang masuk. */
export function formatPack(qty: number, units: StockUnit[], signed = false): string {
  if (qty === 0) return '0'
  const text = breakdownQty(qty, units)
    .parts.filter((p) => p.qty > 0)
    .map((p) => `${numberFormat.format(p.qty)} ${p.code.toLowerCase()}`)
    .join(' ')
  return `${qty < 0 ? '−' : signed ? '+' : ''}${text || '0'}`
}

/** Jumlah dalam satuan dasar, mis. "−25 pcs"; null bila produk tidak punya satuan besar. */
export function formatBase(qty: number, units: StockUnit[]): string | null {
  if (units.length < 2) return null
  return `${qty < 0 ? '−' : ''}${numberFormat.format(Math.abs(qty))} ${units[units.length - 1].code.toLowerCase()}`
}

/** "1 dus = 24 pcs, 1 box = 6 pcs"; null bila hanya ada satuan dasar. */
export function unitLegend(units: StockUnit[]): string | null {
  if (units.length < 2) return null
  const base = units[units.length - 1].code.toLowerCase()
  return units.slice(0, -1).map((u) => `1 ${u.code.toLowerCase()} = ${numberFormat.format(u.ratio)} ${base}`).join(', ')
}

export function balanceTone(qty: number): string {
  if (qty < 0) return 'text-red-600 dark:text-red-400'
  return qty === 0 ? 'text-muted-foreground' : 'text-foreground'
}

export function qtyTone(qty: number): string {
  if (qty === 0) return 'text-muted-foreground'
  return qty > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-300'
}

type EventEntry = Pick<StockMutationTimelineEntry, 'movementType' | 'qtyBase' | 'counterparty'>

/** Judul kejadian sebagai kalimat, mis. "Retur dari Toko Markas" atau "Dijual ke Yulia Poultry". */
export function eventTitle({ movementType, qtyBase, counterparty }: EventEntry): string {
  // Pelanggan internal bernama "Toko Markas (Internal Cabang)"; embel-embelnya tidak berarti bagi pembaca.
  const name = counterparty?.replace(/\s*\(Internal Cabang\)$/i, '') ?? null
  const customer = !name || name === 'Umum' ? 'pelanggan umum' : name
  const to = name ? ` ke ${name}` : ''
  const from = name ? ` dari ${name}` : ''
  switch (movementType) {
    case 'SALE_OUT': return `Dijual ke ${customer}`
    case 'SALE_VOID': return `Nota ${customer} dibatalkan`
    case 'EDIT_IN': return `Nota ${customer} dikoreksi, jumlahnya berkurang`
    case 'EDIT_OUT': return `Nota ${customer} dikoreksi, jumlahnya bertambah`
    case 'PO_IN': return qtyBase < 0 ? `Pembelian${from} dibatalkan` : `Dibeli${from}`
    case 'TRANSFER_IN': return `Diterima${from || ' dari cabang lain'}`
    case 'TRANSFER_OUT': return qtyBase > 0 ? `Kiriman${to} dibatalkan` : `Dikirim${to || ' ke cabang lain'}`
    case 'RETURN_IN': return `Retur dari ${customer}`
    case 'RETURN_CANCEL_OUT': return `Retur dari ${customer} dibatalkan`
    case 'SUPPLIER_RETURN_OUT': return `Diretur${to || ' ke supplier'}`
    case 'SUPPLIER_RETURN_CANCEL_IN': return `Retur${to || ' ke supplier'} dibatalkan`
    case 'INTERNAL_RETURN_IN': return `Retur${from || ' dari cabang lain'}`
    case 'INTERNAL_RETURN_OUT': return `Diretur${to || ' ke cabang pengirim'}`
    case 'INTERNAL_RETURN_CANCEL_OUT': return `Retur${from || ' dari cabang lain'} dibatalkan`
    case 'INTERNAL_RETURN_CANCEL_IN': return `Retur${to || ' ke cabang pengirim'} dibatalkan`
    case 'DAMAGED_OUT': return 'Barang rusak, kedaluwarsa, atau hilang'
    case 'OPNAME': return 'Stok opname'
    case 'ADJUSTMENT': return 'Penyesuaian stok manual'
    case 'BREAK_OUT': return 'Satuan besar dipecah'
    case 'BREAK_IN': return 'Hasil pecah satuan besar'
    default: return movementType
  }
}

const ACTOR_VERB: Record<MovementKey, string> = {
  SALE_OUT: 'Kasir', SALE_VOID: 'Dibatalkan', EDIT_IN: 'Dikoreksi', EDIT_OUT: 'Dikoreksi',
  PO_IN: 'Diterima', TRANSFER_IN: 'Diterima', TRANSFER_OUT: 'Diproses',
  RETURN_IN: 'Diproses', RETURN_CANCEL_OUT: 'Dibatalkan',
  SUPPLIER_RETURN_OUT: 'Disetujui', SUPPLIER_RETURN_CANCEL_IN: 'Dibatalkan',
  INTERNAL_RETURN_OUT: 'Disetujui', INTERNAL_RETURN_IN: 'Disetujui',
  INTERNAL_RETURN_CANCEL_IN: 'Dibatalkan', INTERNAL_RETURN_CANCEL_OUT: 'Dibatalkan',
  DAMAGED_OUT: 'Dilaporkan', OPNAME: 'Disetujui', ADJUSTMENT: 'Diubah', BREAK_OUT: '', BREAK_IN: '',
}

type PeopleEntry = Pick<StockMutationTimelineEntry, 'movementType' | 'qtyBase' | 'actorName' | 'requesterName' | 'opname'>

/** "Diajukan Rani, disetujui Irma" / "Kasir Annisa". */
export function eventPeople({ movementType, qtyBase, actorName, requesterName, opname }: PeopleEntry): string | null {
  const reversed = (movementType === 'TRANSFER_OUT' && qtyBase > 0) || (movementType === 'PO_IN' && qtyBase < 0)
  const verb = reversed ? 'Dibatalkan' : ACTOR_VERB[movementType]
  const parts: string[] = []
  if (requesterName) parts.push(`diajukan ${requesterName}`)
  if (opname?.countedBy) parts.push(`dihitung ${opname.countedBy}`)
  if (verb && actorName !== 'Sistem') parts.push(`${verb.toLowerCase()} ${actorName}`)
  if (parts.length === 0) return null
  const text = parts.join(', ')
  return text[0].toUpperCase() + text.slice(1)
}

type NoteEntry = Pick<StockMutationTimelineEntry, 'movementType' | 'notes' | 'voided' | 'opname'>

/** Keterangan di bawah judul; catatan teknis sistem diganti kalimat biasa. */
export function eventNote({ movementType, notes, voided, opname }: NoteEntry, units: StockUnit[]): string | null {
  const text = notes?.trim() || null
  if (movementType === 'OPNAME') {
    const counted = opname
      ? `Catatan ${formatPack(opname.systemQty, units)}, hasil hitung ${formatPack(opname.physicalQty, units)}. `
      : ''
    return `${counted}${text ? `Alasan: ${text}` : 'Alasan belum diisi'}`
  }
  if (text === 'Void Bulk Sale PO Internal') return null
  const base = text === 'Bulk Sale PO Internal' ? 'Pesanan dari toko' : text
  if (!voided) return base
  return base ? `${base}. Nota ini kemudian dibatalkan` : 'Nota ini kemudian dibatalkan'
}

const WIB_ISO_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function todayWIB(): string {
  return WIB_ISO_DATE.format(new Date())
}

export function formatShortDay(isoDate: string): string {
  return formatWIB(`${isoDate}T00:00:00+07:00`, { day: 'numeric', month: 'short' })
}

/** "Sisa sekarang" hanya bila periodenya sampai hari ini; periode lampau menyebut tanggalnya. */
export function closingLabel(endDate: string): string {
  return endDate >= todayWIB() ? 'Sisa sekarang' : `Sisa ${formatShortDay(endDate)}`
}

/** Tanggal 1 bulan ini s.d. hari ini (WIB). */
export function monthToDateRange(): { startDate: string; endDate: string } {
  const today = todayWIB()
  return { startDate: `${today.slice(0, 8)}01`, endDate: today }
}

export function formatRupiah(value: string | number): string {
  return `Rp${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value))}`
}

/** Modal satu satuan terbesar (mis. 1 sak) dari modal per satuan dasar; null bila tidak ada satuan besar. */
export function packCost(baseCost: number | string, units: StockUnit[]): { value: number; code: string } | null {
  if (units.length < 2) return null
  return { value: new Big(baseCost).times(units[0].ratio).toNumber(), code: units[0].code.toLowerCase() }
}

export function batchOrigin(
  { poNumber, sourceBranchName, supplierName }: Pick<StockBranchBatch, 'poNumber' | 'sourceBranchName' | 'supplierName'>,
): string {
  if (poNumber) return supplierName ? `Pembelian dari ${supplierName}` : 'Pembelian'
  return sourceBranchName ? `Kiriman dari ${sourceBranchName}` : 'Stok masuk lain'
}

type GapBranch = Pick<StockBranchRow, 'systemQty' | 'totalQty' | 'activeShortfallQty' | 'writtenOffQty'>

/**
 * Catatan bila stok sistem berbeda dari jumlah barang masuk yang tersisa. Stok minus sudah
 * dijelaskan peringatan merah, jadi tidak diberi catatan lagi.
 */
export function stockGapNote({ systemQty, totalQty, activeShortfallQty, writtenOffQty }: GapBranch, units: StockUnit[]): string | null {
  const gap = Number(totalQty) - systemQty
  if (gap === 0 || systemQty < 0) return null
  const amount = formatPack(Math.abs(gap), units)
  if (Number(activeShortfallQty) === 0 && Number(writtenOffQty) === gap) {
    return `Ada ${amount} selisih lama. Hitung ulang barangnya supaya cocok.`
  }
  return `Sisa ini berbeda ${amount} dari rincian barang masuk. Hitung ulang barangnya supaya cocok.`
}
