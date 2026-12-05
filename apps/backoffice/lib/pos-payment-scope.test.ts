import { describe, expect, it } from 'vitest'

import { cashDepositBanksForBranch, paymentMethodsForBranch } from './pos-payment-scope'

const methods = [
  { id: 1, type: 'CASH' },
  { id: 2, type: 'BANK_TRANSFER' }, // BCA
  { id: 3, type: 'QRIS' },
  { id: 4, type: 'DEBT' },
  { id: 10, type: 'BANK_TRANSFER' }, // EDC MANDIRI, tanpa tautan
  { id: 12, type: 'BANK_TRANSFER' }, // BRI SAE
]
const links = [
  { paymentMethodId: 2, branchId: 3 },
  { paymentMethodId: 3, branchId: 3 },
  { paymentMethodId: 3, branchId: 5 },
  { paymentMethodId: 12, branchId: 5 },
]

describe('paymentMethodsForBranch', () => {
  it('hanya menampilkan Tunai, Piutang, dan metode bertaut di toko itu', () => {
    expect(paymentMethodsForBranch(methods, links, 3).map((m) => m.id)).toEqual([1, 2, 3, 4])
    expect(paymentMethodsForBranch(methods, links, 5).map((m) => m.id)).toEqual([1, 3, 4, 12])
  })

  it('toko tanpa tautan sama sekali tetap melihat semua metode seperti dulu', () => {
    expect(paymentMethodsForBranch(methods, links, 6)).toEqual(methods)
  })
})

describe('cashDepositBanksForBranch', () => {
  const banks = [{ id: 9 }, { id: 10 }, { id: 11 }, { id: 14 }]
  // Raja(5)/Markas(7) → rekening 14; Pusat(3)/Depan(4) → brankas 15 (bukan rekening).
  const defaults = [
    { branchId: 3, moneyPlaceId: 15 },
    { branchId: 4, moneyPlaceId: 15 },
    { branchId: 5, moneyPlaceId: 14 },
    { branchId: 7, moneyPlaceId: 14 },
  ]

  it('toko dengan rekening setoran tetap terkunci ke rekening itu', () => {
    expect(cashDepositBanksForBranch(banks, defaults, 5)).toEqual({ banks: [{ id: 14 }], locked: true })
  })

  it('toko lain boleh memilih semua rekening kecuali rekening tetap toko lain', () => {
    expect(cashDepositBanksForBranch(banks, defaults, 3)).toEqual({ banks: [{ id: 9 }, { id: 10 }, { id: 11 }], locked: false })
  })
})
