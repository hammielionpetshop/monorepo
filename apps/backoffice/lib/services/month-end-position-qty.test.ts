import { describe, expect, it } from 'vitest'
import { formatPositionQty } from './month-end-position-qty'

const pcs = { uomId: 1, code: 'PCS', ratio: 1 }
const bal = { uomId: 2, code: 'BAL', ratio: 100 }
const dus = { uomId: 3, code: 'DUS', ratio: 1000 }

describe('formatPositionQty', () => {
  it('memecah ke satuan terbesar dan tidak menulis bagian 0', () => {
    expect(formatPositionQty(6600, [pcs, bal])).toBe('66 BAL')
    expect(formatPositionQty(6650, [pcs, bal])).toBe('66 BAL 50 PCS')
    expect(formatPositionQty(12_050, [pcs, bal, dus])).toBe('12 DUS 50 PCS')
  })

  it('tanpa satuan besar tetap satuan dasar, dengan pemisah ribuan', () => {
    expect(formatPositionQty(3650, [{ uomId: 9, code: 'KG', ratio: 1 }])).toBe('3.650 KG')
  })

  it('satuan dasar ganda dihitung sekali; nol ditulis "0 PCS"', () => {
    expect(formatPositionQty(150, [pcs, pcs, bal])).toBe('1 BAL 50 PCS')
    expect(formatPositionQty(0, [pcs, bal])).toBe('0 PCS')
  })
})
