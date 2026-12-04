import { describe, expect, it } from 'vitest'
import { depositDrawerGroups } from './deposit-drawers'

describe('depositDrawerGroups', () => {
  it('mengelompokkan shift per laci dengan jumlah & total', () => {
    const groups = depositDrawerGroups([
      { moneyPlaceId: 7, drawerName: 'Laci Retail', cash: 100 },
      { moneyPlaceId: 9, drawerName: 'Laci Reseller', cash: 50 },
      { moneyPlaceId: 7, drawerName: 'Laci Retail', cash: 25 },
    ])
    expect(groups).toEqual([
      { moneyPlaceId: 7, name: 'Laci Retail', shiftCount: 2, total: 125 },
      { moneyPlaceId: 9, name: 'Laci Reseller', shiftCount: 1, total: 50 },
    ])
  })

  it('toko 1 laci: satu kelompok', () => {
    expect(depositDrawerGroups([{ moneyPlaceId: 3, drawerName: null, cash: 10 }])).toHaveLength(1)
  })
})
