import { describe, expect, it } from 'vitest'
import { toCheckoutItems } from '@/components/pos/checkout-payload'
import { hasServiceLines, useCartStore } from '@/components/pos/cart-store'
import { buildHotelBill, type HotelStay } from './hotel-types'
import type { ServiceOption } from './types'

const hotel: ServiceOption = { productId: 7, name: 'HOTEL CAT', uomId: 3, uomCode: 'HARI', tierPrices: { RETAIL: '30000', RESELLER: '25000' } }
const mandi: ServiceOption = { productId: 8, name: 'GROOMING SEHAT', uomId: 4, uomCode: 'EKR', tierPrices: { RETAIL: '50000' } }
const stay = {
  id: 12, productId: 7, serviceName: 'HOTEL CAT', days: 3, owner: { id: 5, name: 'Rina', phone: null, tierType: 'RESELLER' },
  pet: { id: 9, name: 'Mochi', species: 'Persia', color: 'putih', birthDate: null },
  groomings: [{ id: 4, productId: 8, serviceName: 'GROOMING SEHAT', groomer: { id: 2, name: 'Dedi' }, condition: 'sehat' }],
} as unknown as HotelStay

describe('nota Keluar & Bayar', () => {
  it('hari × harga golongan pelanggan, lalu grooming; data catatannya sampai ke kiriman server', () => {
    const items = buildHotelBill([stay], [hotel], [mandi], {}).map((l) => l.item)
    expect(items.map((i) => [i.qty, i.unitPrice, i.priceTier, i.subtotal])).toEqual([
      [3, '25000', 'RESELLER', '75000'], [1, '50000', 'RETAIL', '50000'],
    ])
    const sent = toCheckoutItems(items)
    expect(sent[0].hotel).toEqual({ stayId: 12 })
    expect(sent[1].grooming).toMatchObject({ petId: 9, groomerId: 2, stayGroomingId: 4 })
  })

  it('diskon per hari dihitung dari jumlah hari', () => {
    const [line] = buildHotelBill([stay], [hotel], [mandi], { S12: { mode: 'PER_PCS', value: 5000, reasonCode: 'LAINNYA', reasonNote: 'langganan' } })
    expect(line.item).toMatchObject({ discountAmount: '15000', subtotal: '60000' })
  })

  it('jasa tanpa harga di cabang ini ditolak dengan pesan', () => {
    expect(() => buildHotelBill([stay], [], [mandi], {})).toThrow('belum punya harga')
  })

  it('di keranjang Kasir baris hotel terkunci: qty dan hapus tidak menyentuhnya', () => {
    const cart = useCartStore.getState()
    cart.clearCart()
    cart.addServiceLines(buildHotelBill([stay], [hotel], [mandi], {}).map((l) => l.item), { id: 5, name: 'Rina', tierType: 'RESELLER' })
    cart.updateQty(7, 3, 'RESELLER', 1)
    cart.removeItem(7, 3, 'RESELLER')
    const { items } = useCartStore.getState()
    expect(hasServiceLines(items)).toBe(true)
    expect(items.find((i) => i.hotel)?.qty).toBe(3)
    cart.clearCart()
  })
})
