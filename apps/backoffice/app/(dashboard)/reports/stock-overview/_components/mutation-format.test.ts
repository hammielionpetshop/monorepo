import { describe, expect, it } from 'vitest'
import { counterpartyText, negativeStockNote } from './mutation-format'

describe('counterpartyText', () => {
  it('memberi arah Dari / Ke, dan hanya nama untuk baris pembalik', () => {
    expect(counterpartyText('INTERNAL_RETURN_IN', 25, 'Toko Markas')).toBe('Dari Toko Markas')
    expect(counterpartyText('INTERNAL_RETURN_OUT', -25, 'Gudang')).toBe('Ke Gudang')
    expect(counterpartyText('TRANSFER_OUT', 25, 'Toko Markas')).toBe('Toko Markas') // void Bulk Sale
    expect(counterpartyText('SALE_OUT', -1, 'Umum')).toBe('Umum')
    expect(counterpartyText('OPNAME', 1, null)).toBe('-')
  })
})

describe('negativeStockNote', () => {
  it('menjelaskan barang masuk yang menutup stok minus', () => {
    expect(negativeStockNote(25, -25)).toBe('Stok sebelumnya -50, masih kurang 25')
    expect(negativeStockNote(25, 0)).toBe('Stok sebelumnya -25, sekarang sudah tertutup')
  })

  it('diam bila stok tidak minus atau barang keluar', () => {
    expect(negativeStockNote(25, 25)).toBeNull()
    expect(negativeStockNote(-25, -50)).toBeNull()
  })
})
