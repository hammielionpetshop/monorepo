import { describe, it, expect } from 'vitest'
import { hitungPemotonganPiutang, hitungPengembalianPiutang } from './retur-debt'

/** Piutang penuh belum dibayar sepeser pun. */
function hutangBaru(total: number, id = 1) {
  return { id, totalAmount: total, paidAmount: 0, remainingAmount: total }
}

describe('hitungPemotonganPiutang', () => {
  it('memotong piutang sebesar nilai retur saat hutangnya masih utuh', () => {
    const hasil = hitungPemotonganPiutang([hutangBaru(100_000)], 30_000)

    expect(hasil.totalPotongan).toBe(30_000)
    expect(hasil.refundTunai).toBe(0)
    expect(hasil.potongan[0]).toMatchObject({
      debtId: 1,
      potongan: 30_000,
      totalAmountBaru: 70_000,
      remainingAmountBaru: 70_000,
      statusBaru: 'UNPAID',
    })
  })

  it('menandai VOIDED saat retur menghabiskan hutang yang belum pernah dibayar', () => {
    const hasil = hitungPemotonganPiutang([hutangBaru(100_000)], 100_000)

    expect(hasil.totalPotongan).toBe(100_000)
    expect(hasil.refundTunai).toBe(0)
    expect(hasil.potongan[0]).toMatchObject({
      totalAmountBaru: 0,
      remainingAmountBaru: 0,
      statusBaru: 'VOIDED',
    })
  })

  it('hanya memotong SISA hutang; uang yang sudah dibayar dikembalikan tunai', () => {
    // Total 100rb, sudah dibayar 80rb, sisa 20rb. Retur 50rb.
    const hutang = { id: 1, totalAmount: 100_000, paidAmount: 80_000, remainingAmount: 20_000 }
    const hasil = hitungPemotonganPiutang([hutang], 50_000)

    expect(hasil.totalPotongan).toBe(20_000)
    // 30rb sisanya uang pelanggan yang sudah masuk — harus dikembalikan, bukan dihapus.
    expect(hasil.refundTunai).toBe(30_000)
    expect(hasil.potongan[0]).toMatchObject({
      totalAmountBaru: 80_000,
      remainingAmountBaru: 0,
      statusBaru: 'PAID',
    })
    // Invarian yang tidak boleh pecah: remaining = total - paid, dan total tidak pernah
    // jatuh di bawah uang yang sudah diterima.
    const p = hasil.potongan[0]
    expect(p.remainingAmountBaru).toBe(p.totalAmountBaru - hutang.paidAmount)
    expect(p.totalAmountBaru).toBeGreaterThanOrEqual(hutang.paidAmount)
  })

  it('menyisakan status PARTIAL bila masih ada sisa setelah dipotong', () => {
    const hutang = { id: 1, totalAmount: 100_000, paidAmount: 40_000, remainingAmount: 60_000 }
    const hasil = hitungPemotonganPiutang([hutang], 10_000)

    expect(hasil.potongan[0]).toMatchObject({
      totalAmountBaru: 90_000,
      remainingAmountBaru: 50_000,
      statusBaru: 'PARTIAL',
    })
  })

  it('mengembalikan seluruh refund sebagai tunai saat transaksi tidak punya piutang', () => {
    const hasil = hitungPemotonganPiutang([], 75_000)

    expect(hasil.potongan).toHaveLength(0)
    expect(hasil.totalPotongan).toBe(0)
    expect(hasil.refundTunai).toBe(75_000)
  })

  it('membagi refund ke beberapa baris hutang secara berurutan', () => {
    const hasil = hitungPemotonganPiutang([hutangBaru(30_000, 1), hutangBaru(50_000, 2)], 60_000)

    expect(hasil.totalPotongan).toBe(60_000)
    expect(hasil.refundTunai).toBe(0)
    expect(hasil.potongan.map((p) => [p.debtId, p.potongan])).toEqual([
      [1, 30_000],
      [2, 30_000],
    ])
    expect(hasil.potongan[1].statusBaru).toBe('UNPAID')
  })

  it('melewati baris hutang yang sisanya sudah nol', () => {
    const lunas = { id: 1, totalAmount: 50_000, paidAmount: 50_000, remainingAmount: 0 }
    const hasil = hitungPemotonganPiutang([lunas, hutangBaru(40_000, 2)], 25_000)

    expect(hasil.potongan).toHaveLength(1)
    expect(hasil.potongan[0].debtId).toBe(2)
    expect(hasil.totalPotongan).toBe(25_000)
  })

  it('tidak memotong apa pun saat nilai retur nol', () => {
    const hasil = hitungPemotonganPiutang([hutangBaru(100_000)], 0)

    expect(hasil.potongan).toHaveLength(0)
    expect(hasil.totalPotongan).toBe(0)
    expect(hasil.refundTunai).toBe(0)
  })
})

describe('hitungPengembalianPiutang', () => {
  it('mengembalikan hutang persis sebesar yang dulu dipotong', () => {
    const setelahRetur = { id: 1, totalAmount: 70_000, paidAmount: 0, remainingAmount: 70_000 }
    const pulih = hitungPengembalianPiutang(setelahRetur, 30_000)

    expect(pulih).toMatchObject({
      debtId: 1,
      pengembalian: 30_000,
      totalAmountBaru: 100_000,
      remainingAmountBaru: 100_000,
      statusBaru: 'UNPAID',
    })
  })

  it('menghidupkan kembali hutang yang sempat habis jadi VOIDED', () => {
    const habis = { id: 1, totalAmount: 0, paidAmount: 0, remainingAmount: 0 }
    const pulih = hitungPengembalianPiutang(habis, 100_000)

    expect(pulih.totalAmountBaru).toBe(100_000)
    expect(pulih.remainingAmountBaru).toBe(100_000)
    expect(pulih.statusBaru).toBe('UNPAID')
  })

  it('kembali ke PARTIAL bila hutangnya sudah dibayar sebagian', () => {
    const setelahRetur = { id: 1, totalAmount: 80_000, paidAmount: 80_000, remainingAmount: 0 }
    const pulih = hitungPengembalianPiutang(setelahRetur, 20_000)

    expect(pulih.totalAmountBaru).toBe(100_000)
    expect(pulih.remainingAmountBaru).toBe(20_000)
    expect(pulih.statusBaru).toBe('PARTIAL')
  })

  it('potong lalu batalkan mengembalikan hutang ke keadaan semula', () => {
    const awal = { id: 1, totalAmount: 100_000, paidAmount: 40_000, remainingAmount: 60_000 }
    const potong = hitungPemotonganPiutang([awal], 25_000).potongan[0]

    const setelahRetur = {
      id: awal.id,
      totalAmount: potong.totalAmountBaru,
      paidAmount: awal.paidAmount,
      remainingAmount: potong.remainingAmountBaru,
    }
    const pulih = hitungPengembalianPiutang(setelahRetur, potong.potongan)

    expect(pulih.totalAmountBaru).toBe(awal.totalAmount)
    expect(pulih.remainingAmountBaru).toBe(awal.remainingAmount)
    expect(pulih.statusBaru).toBe('PARTIAL')
  })
})

describe('retur atas nota yang sisanya diputihkan (Tahap 3)', () => {
  // Nota 100rb, dibayar 70rb, sisa 30rb diputihkan → tertutup.
  const diputihkan = { id: 1, totalAmount: 100_000, paidAmount: 70_000, remainingAmount: 0, writtenOffAmount: 30_000 }

  it('memotong bagian yang diputihkan dulu, tidak jadi uang tunai', () => {
    const hasil = hitungPemotonganPiutang([diputihkan], 20_000)
    const p = hasil.potongan[0]
    expect(p.writtenOffCut).toBe(20_000)
    expect(p.writtenOffAmountBaru).toBe(10_000)
    expect(p.totalAmountBaru).toBe(80_000)
    expect(p.remainingAmountBaru).toBe(0)
    expect(p.statusBaru).toBe('PAID')
    expect(hasil.refundTunai).toBe(0)
  })

  it('retur melebihi bagian diputihkan: sisanya dikembalikan tunai sebesar yang pernah dibayar', () => {
    const hasil = hitungPemotonganPiutang([diputihkan], 50_000)
    expect(hasil.potongan[0].writtenOffCut).toBe(30_000)
    expect(hasil.potongan[0].writtenOffAmountBaru).toBe(0)
    expect(hasil.totalPotongan).toBe(30_000)
    expect(hasil.refundTunai).toBe(20_000)
  })

  it('sisa tagihan dipotong lebih dulu sebelum bagian diputihkan', () => {
    // Pemutihan lalu pembayaran dibatalkan: sisa 20rb lagi tertagih, 30rb tetap diputihkan.
    const campur = { id: 1, totalAmount: 100_000, paidAmount: 50_000, remainingAmount: 20_000, writtenOffAmount: 30_000 }
    const p = hitungPemotonganPiutang([campur], 25_000).potongan[0]
    expect(p.remainingAmountBaru).toBe(0)
    expect(p.writtenOffCut).toBe(5_000)
    expect(p.writtenOffAmountBaru).toBe(25_000)
    expect(p.totalAmountBaru - campur.paidAmount - p.writtenOffAmountBaru).toBe(p.remainingAmountBaru)
  })

  it('nota belum dibayar & seluruhnya diputihkan, diretur penuh → batal (VOIDED)', () => {
    const p = hitungPemotonganPiutang([{ id: 1, totalAmount: 50_000, paidAmount: 0, remainingAmount: 0, writtenOffAmount: 50_000 }], 50_000).potongan[0]
    expect(p.statusBaru).toBe('VOIDED')
    expect(p.writtenOffAmountBaru).toBe(0)
  })

  it('batal retur mengembalikan bagian diputihkan ke tempatnya', () => {
    const p = hitungPemotonganPiutang([diputihkan], 20_000).potongan[0]
    const setelahRetur = {
      id: 1, totalAmount: p.totalAmountBaru, paidAmount: diputihkan.paidAmount,
      remainingAmount: p.remainingAmountBaru, writtenOffAmount: p.writtenOffAmountBaru,
    }
    const pulih = hitungPengembalianPiutang(setelahRetur, p.potongan, p.writtenOffCut)
    expect(pulih.totalAmountBaru).toBe(100_000)
    expect(pulih.remainingAmountBaru).toBe(0)
    expect(pulih.writtenOffAmountBaru).toBe(30_000)
    expect(pulih.statusBaru).toBe('PAID')
  })
})

describe('retur nota yang dibayar Deposit Pelanggan (Tahap 4b)', () => {
  // Nota 100.000: dibayar tunai 20.000, deposit 50.000, sisa 30.000.
  const pakaiDeposit = { id: 1, totalAmount: 100_000, paidAmount: 20_000, remainingAmount: 30_000, depositAppliedAmount: 50_000 }

  it('urutan potong: sisa tagihan → bagian deposit (kembali ke saldo) → baru tunai', () => {
    const hasil = hitungPemotonganPiutang([pakaiDeposit], 90_000)
    const p = hasil.potongan[0]
    expect([p.remainingAmountBaru, p.depositCut, p.depositAppliedAmountBaru]).toEqual([0, 50_000, 0])
    expect(hasil.totalKeDeposit).toBe(50_000)
    expect(hasil.refundTunai).toBe(10_000)
    expect(p.totalAmountBaru - pakaiDeposit.paidAmount - p.depositAppliedAmountBaru).toBe(p.remainingAmountBaru)
  })

  it('nota hanya dibayar deposit, diretur penuh → batal (VOIDED), deposit kembali utuh', () => {
    const p = hitungPemotonganPiutang([{ id: 1, totalAmount: 40_000, paidAmount: 0, remainingAmount: 0, depositAppliedAmount: 40_000 }], 40_000).potongan[0]
    expect([p.statusBaru, p.depositCut]).toEqual(['VOIDED', 40_000])
  })

  it('batal retur: yang berhasil ditarik dari saldo jadi bagian deposit, kekurangannya jadi tagihan', () => {
    const setelahRetur = { id: 1, totalAmount: 60_000, paidAmount: 0, remainingAmount: 0, depositAppliedAmount: 60_000 }
    const pulih = hitungPengembalianPiutang(setelahRetur, 40_000, 0, 25_000)
    expect([pulih.totalAmountBaru, pulih.depositAppliedAmountBaru, pulih.remainingAmountBaru, pulih.statusBaru])
      .toEqual([100_000, 85_000, 15_000, 'PARTIAL'])
  })
})
