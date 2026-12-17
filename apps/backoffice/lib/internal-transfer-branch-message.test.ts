import { describe, expect, it } from 'vitest'
import {
  createTransferBranchDeniedMessage,
  receiveTransferBranchDeniedMessage,
} from './internal-transfer-branch-message'

describe('pesan tolak cabang transfer internal', () => {
  it.each([createTransferBranchDeniedMessage, receiveTransferBranchDeniedMessage])(
    'menyebut cabang tujuan, cabang akun, dan siapa yang bisa membantu',
    (build) => {
      const message = build('Toko Raja', 'Toko Markas')
      expect(message).toContain('untuk Toko Markas')
      expect(message).toContain('terdaftar di Toko Raja')
      expect(message).toContain('minta kasir Toko Markas, GM, atau Owner')
    },
  )

  it('tetap terbaca bila nama cabang tujuan tidak ditemukan', () => {
    expect(createTransferBranchDeniedMessage('Toko Raja', undefined)).toContain('untuk cabang lain')
  })
})
