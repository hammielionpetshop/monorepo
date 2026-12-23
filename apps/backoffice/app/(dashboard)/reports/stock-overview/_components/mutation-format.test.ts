import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {}, sql: () => ({}) }))

import { STOCK_LEDGER_MOVEMENT_TYPES } from '@/lib/services/stock-ledger'
import { MUTATION_STEPS, batchOrigin, eventNote, eventPeople, eventTitle, formatBase, formatPack, inOutTotals, mutationSteps, packCost, stockGapNote, unitLegend } from './mutation-format'

const units = [{ uomId: 17, code: 'SAK', ratio: 25 }, { uomId: 15, code: 'PCS', ratio: 1 }]
const pcsOnly = [{ uomId: 15, code: 'PCS', ratio: 1 }]

describe('jumlah dalam satuan besar', () => {
  it('menulis sak dan sisanya, minus cukup tanda minus', () => {
    expect(formatPack(-25, units)).toBe('−1 sak')
    expect(formatPack(65, units)).toBe('2 sak 15 pcs')
    expect(formatPack(25, units, true)).toBe('+1 sak')
    expect(formatPack(0, units, true)).toBe('0')
    expect(formatPack(4675, units)).toBe('187 sak')
    expect(formatPack(1200, pcsOnly)).toBe('1.200 pcs')
  })

  it('satuan dasar hanya ditulis bila ada satuan besar', () => {
    expect(formatBase(-4725, units)).toBe('−4.725 pcs')
    expect(formatBase(5, pcsOnly)).toBeNull()
    expect(unitLegend(units)).toBe('1 sak = 25 pcs')
    expect(unitLegend(pcsOnly)).toBeNull()
  })
})

describe('langkah stok awal → sisa', () => {
  it('setiap jenis mutasi masuk tepat satu langkah', () => {
    expect(MUTATION_STEPS.flatMap((s) => s.types).sort()).toEqual([...STOCK_LEDGER_MOVEMENT_TYPES].sort())
  })

  it('contoh VITAL RABBIT Gudang 1–23 Des 2026: 4.675 + 25 − 4.725 = −25', () => {
    const movements = { SALE_OUT: -4450, SALE_VOID: 25, TRANSFER_OUT: -250, INTERNAL_RETURN_IN: 25, OPNAME: -50 }
    expect(mutationSteps(movements).map((s) => [s.label, s.qty])).toEqual([['Keluar', -4675], ['Retur', 25], ['Stok opname', -50]])
    const { qtyIn, qtyOut } = inOutTotals(movements)
    expect([qtyIn, qtyOut, 4675 + qtyIn + qtyOut]).toEqual([25, -4725, -25])
  })
})

describe('kalimat kejadian', () => {
  const title = (movementType: Parameters<typeof eventTitle>[0]['movementType'], qtyBase: number, counterparty: string | null) =>
    eventTitle({ movementType, qtyBase, counterparty })

  it('menyebut pihaknya, dan membedakan pembatalan', () => {
    expect(title('INTERNAL_RETURN_IN', 25, 'Toko Markas')).toBe('Retur dari Toko Markas')
    expect(title('INTERNAL_RETURN_OUT', -25, 'Gudang')).toBe('Diretur ke Gudang')
    expect(title('TRANSFER_OUT', -25, 'Toko Markas (Internal Cabang)')).toBe('Dikirim ke Toko Markas')
    expect(title('TRANSFER_OUT', 25, 'Toko Markas (Internal Cabang)')).toBe('Kiriman ke Toko Markas dibatalkan')
    expect(title('SALE_OUT', -1, 'Umum')).toBe('Dijual ke pelanggan umum')
  })

  it('menyebut pengaju, penghitung, dan penyetuju', () => {
    const base = { qtyBase: 25, requesterName: null, opname: null }
    expect(eventPeople({ ...base, movementType: 'INTERNAL_RETURN_IN', actorName: 'Irma', requesterName: 'Rani' })).toBe('Diajukan Rani, disetujui Irma')
    expect(eventPeople({ ...base, movementType: 'SALE_OUT', actorName: 'Annisa' })).toBe('Kasir Annisa')
    expect(eventPeople({ ...base, movementType: 'OPNAME', actorName: 'Irma', opname: { systemQty: 0, physicalQty: 25, countedBy: 'Annisa' } })).toBe('Dihitung Annisa, disetujui Irma')
    expect(eventPeople({ ...base, movementType: 'BREAK_IN', actorName: 'Sistem' })).toBeNull()
  })

  it('opname menyebut catatan, hasil hitung, dan alasan yang kosong', () => {
    const opname = { systemQty: -25, physicalQty: 25, countedBy: null }
    expect(eventNote({ movementType: 'OPNAME', notes: null, voided: false, opname }, units)).toBe('Catatan −1 sak, hasil hitung 1 sak. Alasan belum diisi')
    expect(eventNote({ movementType: 'OPNAME', notes: 'nota belum dicatat', voided: false, opname }, units)).toBe('Catatan −1 sak, hasil hitung 1 sak. Alasan: nota belum dicatat')
    expect(eventNote({ movementType: 'SALE_OUT', notes: null, voided: true, opname: null }, units)).toBe('Nota ini kemudian dibatalkan')
    expect(eventNote({ movementType: 'TRANSFER_OUT', notes: 'Bulk Sale PO Internal', voided: false, opname: null }, units)).toBe('Pesanan dari toko')
  })
})

describe('stok per cabang', () => {
  it('selisih lama, selisih lain, dan stok minus dibedakan', () => {
    const base = { totalQty: '94', activeShortfallQty: '0', writtenOffQty: '1' }
    expect(stockGapNote({ ...base, systemQty: 93 }, units)).toBe('Ada 1 pcs selisih lama. Hitung ulang barangnya supaya cocok.')
    expect(stockGapNote({ ...base, systemQty: 119, writtenOffQty: '0' }, units)).toBe('Sisa ini berbeda 1 sak dari rincian barang masuk. Hitung ulang barangnya supaya cocok.')
    expect(stockGapNote({ ...base, systemQty: 94, writtenOffQty: '0' }, units)).toBeNull()
    expect(stockGapNote({ totalQty: '0', activeShortfallQty: '25', writtenOffQty: '0', systemQty: -25 }, units)).toBeNull()
  })

  it('asal barang masuk', () => {
    expect(batchOrigin({ poNumber: 'PO-1', sourceBranchName: null, supplierName: 'KENZIE' })).toBe('Pembelian dari KENZIE')
    expect(batchOrigin({ poNumber: 'PO-1', sourceBranchName: null, supplierName: null })).toBe('Pembelian')
    expect(batchOrigin({ poNumber: null, sourceBranchName: 'Gudang', supplierName: null })).toBe('Kiriman dari Gudang')
    expect(batchOrigin({ poNumber: null, sourceBranchName: null, supplierName: null })).toBe('Stok masuk lain')
  })

  it('modal per satuan terbesar, kosong bila hanya ada satuan dasar', () => {
    expect(packCost('16820', units)).toEqual({ value: 420500, code: 'sak' })
    expect(packCost(500, [{ uomId: 1, code: 'DUS', ratio: 24 }, { uomId: 2, code: 'BOX', ratio: 6 }, { uomId: 15, code: 'PCS', ratio: 1 }]))
      .toEqual({ value: 12000, code: 'dus' })
    expect(packCost(500, pcsOnly)).toBeNull()
  })
})
