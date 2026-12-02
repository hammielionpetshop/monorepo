import { describe, expect, it } from 'vitest'
import {
  buildPromoDatesPayload, buildPromoPayload, changeShape, describePromo, emptyPromoForm, formatPromoPeriod, parseWholeNumber,
  previewPromoForm, promoPricePreview, promoToForm, timeToMinute, usedProductIdsFor, wibDateTime, type PromoFormSlot, type PromoFormState,
} from './promo-form'

const A = { productId: 1, uomId: 10 }
const B = { productId: 2, uomId: 20 }

const slot = (role: PromoFormSlot['role'], members: { productId: number; uomId: number }[], qty = '1', value = ''): PromoFormSlot =>
  ({ role, members, qty, value })

function form(over: Partial<PromoFormState> = {}): PromoFormState {
  return {
    ...emptyPromoForm('2026-10-13', [1]),
    name: 'Promo Uji',
    endDate: '2026-10-20',
    slots: [slot('POTONG_PER_PCS', [A], '1', '2.000')],
    ...over,
  }
}

function payloadOf(f: PromoFormState) {
  const built = buildPromoPayload(f)
  if ('error' in built) throw new Error(built.error)
  return built.payload
}

describe('isian form promo', () => {
  it('angka, jam, dan tanggal WIB', () => {
    expect(parseWholeNumber('Rp 12.500')).toBe(12500)
    expect(parseWholeNumber('')).toBeNull()
    expect(timeToMinute('08:30')).toBe(510)
    expect(timeToMinute('24:00')).toBeNull()
    expect(wibDateTime('2026-10-13', '08:00')).toBe('2026-10-13T08:00:00+07:00')
    expect(wibDateTime('2026-13-40', '08:00')).toBeNull()
    expect(wibDateTime('', '08:00')).toBeNull()
  })

  it('potongan satu barang: syarat 1 pcs, semua pcs dipotong, tanpa kelipatan', () => {
    const p = payloadOf(form())
    expect(p.kind).toBe('POTONGAN')
    expect(p.startsAt).toBe('2026-10-13T00:00:00+07:00')
    expect(p.endsAt).toBe('2026-10-20T23:59:00+07:00')
    expect(p.conditions).toEqual([{ ...A, minQty: 1 }])
    expect(p.rewards).toEqual([{ ...A, type: 'POTONG_PER_PCS', value: 2000, qty: null }])
    expect(p.isMultiple).toBe(false)
    expect(p.dailyStartMinute).toBeNull()
  })

  it('potongan banyak rasa sekaligus: satu kelompok syarat & satu kelompok dipotong (semua pcs)', () => {
    const C = { productId: 3, uomId: 10 }
    const p = payloadOf(form({ slots: [slot('HARGA_JADI', [A, C], '1', '9000')] }))
    expect(p.conditions).toEqual([{ ...A, minQty: 1, groupNo: 1 }, { ...C, minQty: 1, groupNo: 1 }])
    expect(p.rewards).toEqual([
      { ...A, type: 'HARGA_JADI', value: 9000, qty: null, groupNo: 1 },
      { ...C, type: 'HARGA_JADI', value: 9000, qty: null, groupNo: 1 },
    ])
  })

  it('mulai N pcs memakai jumlah slot; 1 pcs ditolak', () => {
    expect(payloadOf(form({ shape: 'MULAI_N', slots: [slot('POTONG_PER_PCS', [A], '3', '2000')] })).conditions).toEqual([{ ...A, minQty: 3 }])
    expect(buildPromoPayload(form({ shape: 'MULAI_N', slots: [slot('POTONG_PER_PCS', [A], '1', '2000')] }))).toHaveProperty('error')
    expect(buildPromoPayload(form({ shape: 'MULAI_N', slots: [slot('POTONG_PER_PCS', [A], '', '2000')] }))).toHaveProperty('error')
  })

  it('flash sale dengan jam tiap hari', () => {
    const p = payloadOf(form({ shape: 'FLASH_SALE', useDailyHours: true, dailyFrom: '22:00', dailyTo: '02:00', slots: [slot('HARGA_JADI', [A], '1', '2000')] }))
    expect(p.kind).toBe('FLASH_SALE')
    expect([p.dailyStartMinute, p.dailyEndMinute]).toEqual([1320, 120])
    expect(p.rewards[0]!.type).toBe('HARGA_JADI')
    expect(buildPromoPayload(form({ shape: 'FLASH_SALE', useDailyHours: true, dailyFrom: '22:00' }))).toHaveProperty('error')
  })

  it('beli A, B lebih murah: syarat & hadiah terpisah, kelipatan dan batas per nota', () => {
    const p = payloadOf(form({
      shape: 'BELI_A_POTONG_B', slots: [slot('SYARAT', [A], '2'), slot('POTONG_PER_PCS', [B], '1', '2.000')], isMultiple: true, maxPerNote: '3',
    }))
    expect(p.conditions).toEqual([{ ...A, minQty: 2 }])
    expect(p.rewards).toEqual([{ ...B, type: 'POTONG_PER_PCS', value: 2000, qty: 1 }])
    expect([p.isMultiple, p.maxPerNote]).toEqual([true, 3])
    expect(buildPromoPayload(form({ shape: 'BELI_A_POTONG_B', slots: [slot('POTONG_PER_PCS', [B], '1', '2000')] }))).toHaveProperty('error')
    expect(buildPromoPayload(form({ shape: 'BELI_A_POTONG_B', slots: [slot('SYARAT', [A], '2'), slot('POTONG_PER_PCS', [B], '', '2000')] }))).toHaveProperty('error')
  })

  it('beli X gratis Y: hadiah GRATIS tanpa nilai potongan, syarat & hadiah terpisah', () => {
    const p = payloadOf(form({
      shape: 'BELI_GRATIS', slots: [slot('SYARAT', [A], '2'), slot('GRATIS', [B], '1')], isMultiple: true, maxPerNote: '5',
    }))
    expect(p.kind).toBe('BELI_GRATIS')
    expect(p.conditions).toEqual([{ ...A, minQty: 2 }])
    expect(p.rewards).toEqual([{ ...B, type: 'GRATIS', value: 0, qty: 1 }])
    expect([p.isMultiple, p.maxPerNote]).toEqual([true, 5])
  })

  it('beli 2 gratis 1 barang yang sama', () => {
    const p = payloadOf(form({ shape: 'BELI_GRATIS', slots: [slot('SYARAT', [A], '2'), slot('GRATIS', [A], '1')] }))
    expect(p.conditions).toEqual([{ ...A, minQty: 2 }])
    expect(p.rewards).toEqual([{ ...A, type: 'GRATIS', value: 0, qty: 1 }])
  })

  it('beli X gratis Y: hadiah tanpa pcs / tanpa syarat / slot gratis berisi banyak barang ditolak', () => {
    expect(buildPromoPayload(form({ shape: 'BELI_GRATIS', slots: [slot('SYARAT', [A], '2'), slot('GRATIS', [B], '')] }))).toHaveProperty('error')
    expect(buildPromoPayload(form({ shape: 'BELI_GRATIS', slots: [slot('GRATIS', [B], '1')] }))).toHaveProperty('error')
    expect(buildPromoPayload(form({ shape: 'BELI_GRATIS', slots: [slot('SYARAT', [A], '2'), slot('GRATIS', [B, { productId: 3, uomId: 20 }], '1')] })))
      .toEqual({ error: 'Slot 2: barang gratis dipilih satu per satu — buat satu slot Gratis untuk tiap barang' })
  })

  it('kelompok syarat campur: anggota bernomor kelompok dengan jumlah minimal yang sama', () => {
    const C = { productId: 3, uomId: 20 }
    const D = { productId: 4, uomId: 40 }
    const p = payloadOf(form({ shape: 'BELI_GRATIS', slots: [slot('SYARAT', [B, C], '3'), slot('GRATIS', [D], '1')] }))
    expect(p.conditions).toEqual([{ ...B, minQty: 3, groupNo: 1 }, { ...C, minQty: 3, groupNo: 1 }])
    expect(buildPromoPayload(form({ shape: 'BELI_GRATIS', slots: [slot('SYARAT', [B, C], ''), slot('GRATIS', [D], '1')] })))
      .toEqual({ error: 'Slot 1: isi jumlah pcs untuk satu kali pakai promo' })
  })

  it('kuota pcs & nota per cabang + syarat stok masuk ke kiriman', () => {
    const pcs = payloadOf(form({ quotaKind: 'PCS', quotaPerBranch: '25', requireStock: true }))
    expect([pcs.quotaKind, pcs.quotaPerBranch, pcs.requireStock]).toEqual(['PCS', 25, true])
    const nota = payloadOf(form({ quotaKind: 'NOTA', quotaPerBranch: '10' }))
    expect([nota.quotaKind, nota.quotaPerBranch, nota.requireStock]).toEqual(['NOTA', 10, false])
    const none = payloadOf(form())
    expect([none.quotaKind, none.quotaPerBranch, none.requireStock]).toEqual([null, null, false])
  })

  it('kuota dipilih tetapi jatah kosong / nol ditolak', () => {
    expect(buildPromoPayload(form({ quotaKind: 'PCS', quotaPerBranch: '' }))).toHaveProperty('error')
    expect(buildPromoPayload(form({ quotaKind: 'NOTA', quotaPerBranch: '0' }))).toHaveProperty('error')
  })

  it('isian kurang ditolak dengan pesan, termasuk pemeriksaan mesin promo', () => {
    expect(buildPromoPayload(form({ slots: [slot('POTONG_PER_PCS', [], '1', '2000')] }))).toEqual({ error: 'Pilih barang promonya' })
    expect(buildPromoPayload(form({ slots: [slot('POTONG_PER_PCS', [A], '1', '')] }))).toHaveProperty('error')
    expect(buildPromoPayload(form({ name: '  ' }))).toEqual({ error: 'Nama promo wajib diisi' })
    expect(buildPromoPayload(form({ branchIds: [] }))).toEqual({ error: 'Pilih sekurangnya satu cabang' })
    expect(buildPromoPayload(form({ endDate: '2026-10-12' }))).toEqual({ error: 'Promo harus berakhir sesudah waktu mulainya' })
  })
})

describe('Paket Harga Spesial (slot)', () => {
  const dry = [11, 12, 13, 14].map((productId) => ({ productId, uomId: 1 }))
  const pouch = [21, 22, 23, 24].map((productId) => ({ productId, uomId: 1 }))
  const paket = (over: Partial<PromoFormState> = {}) => form({
    shape: 'PAKET', isMultiple: true,
    slots: [slot('HARGA_JADI', dry, '1', '40.000'), slot('HARGA_JADI', pouch, '1', '10.000')],
    ...over,
  })

  it('tiap slot = syarat berkelompok + hadiah berkelompok bernomor sama, cara potong sendiri-sendiri', () => {
    const p = payloadOf(paket())
    expect(p.kind).toBe('BUNDLING')
    expect(p.conditions).toEqual([...dry.map((d) => ({ ...d, minQty: 1, groupNo: 1 })), ...pouch.map((d) => ({ ...d, minQty: 1, groupNo: 2 }))])
    expect(p.rewards).toEqual([
      ...dry.map((d) => ({ ...d, type: 'HARGA_JADI', value: 40000, qty: 1, groupNo: 1 })),
      ...pouch.map((d) => ({ ...d, type: 'HARGA_JADI', value: 10000, qty: 1, groupNo: 2 })),
    ])
    expect(p.isMultiple).toBe(true)
  })

  it('slot satu barang tanpa nomor kelompok; slot Syarat saja hanya jadi syarat; kelipatan mati', () => {
    const p = payloadOf(paket({ isMultiple: false, maxPerNote: '3', slots: [slot('SYARAT', [A], '2'), slot('POTONG_PER_PCS', pouch, '1', '5000'), slot('HARGA_JADI', [B], '1', '7000')] }))
    expect(p.conditions).toEqual([{ ...A, minQty: 2 }, ...pouch.map((d) => ({ ...d, minQty: 1, groupNo: 1 })), { ...B, minQty: 1 }])
    expect(p.rewards).toEqual([...pouch.map((d) => ({ ...d, type: 'POTONG_PER_PCS', value: 5000, qty: 1, groupNo: 1 })), { ...B, type: 'HARGA_JADI', value: 7000, qty: 1 }])
    expect(p.isMultiple).toBe(false)
    expect(p.maxPerNote).toBeNull()
  })

  it('paket butuh ≥ 2 slot, ≥ 1 slot berpotongan, dan barang tidak boleh di dua slot', () => {
    expect(buildPromoPayload(paket({ slots: [slot('HARGA_JADI', dry, '1', '40000')] }))).toEqual({ error: 'Paket berisi sekurangnya 2 slot' })
    expect(buildPromoPayload(paket({ slots: [slot('SYARAT', dry), slot('SYARAT', pouch)] })))
      .toEqual({ error: 'Sekurangnya satu slot harus dipotong (Harga jadi / Potong Rp)' })
    expect(buildPromoPayload(paket({ slots: [slot('HARGA_JADI', dry, '1', '40000'), slot('HARGA_JADI', [dry[0]!], '1', '1000')] }))).toHaveProperty('error')
    expect(buildPromoPayload(paket({ slots: [slot('HARGA_JADI', dry, '1', ''), slot('HARGA_JADI', pouch, '1', '10000')] })))
      .toEqual({ error: 'Slot 1: isi besar potongan / harga promo dalam rupiah' })
    expect(buildPromoPayload(paket({ slots: [slot('HARGA_JADI', dry, '1', '40000'), slot('GRATIS', [B], '1')] }))).toHaveProperty('error')
  })

  it('barang yang sudah dipakai slot lain tidak bisa dipilih lagi (sesuai daftar slotnya)', () => {
    expect([...usedProductIdsFor({ shape: 'PAKET', slots: [slot('SYARAT', [A]), slot('HARGA_JADI', [B], '1', '1')] }, 0)]).toEqual([2])
    // Beli A, B lebih murah: barang syarat boleh juga jadi barang dipotong (daftar berbeda).
    expect([...usedProductIdsFor({ shape: 'BELI_A_POTONG_B', slots: [slot('SYARAT', [A]), slot('POTONG_PER_PCS', [A], '1', '1')] }, 0)]).toEqual([])
  })

  it('pratinjau: harga akhir per rasa, tanda tidak dipotong, contoh harga paket termurah–termahal', () => {
    const prices: Record<number, number> = { 11: 45000, 12: 48000, 13: 39000, 14: 45000, 21: 12000, 22: 12000, 23: 11000, 24: 13000 }
    const lookup = (i: { productId: number }) => ({ name: `#${i.productId}`, price: prices[i.productId] ?? null })
    const preview = previewPromoForm(paket(), lookup)
    expect(preview.slots[0]!.rows.map((r) => [r.promoPrice, r.notCut])).toEqual([[40000, false], [40000, false], [39000, true], [40000, false]])
    expect(preview.packagePrice).toEqual({ min: 49000, max: 50000, normalMin: 50000, normalMax: 61000 })
    const potong = previewPromoForm({ shape: 'PAKET', slots: [slot('POTONG_PER_PCS', [dry[0]!, dry[1]!], '2', '5000'), slot('SYARAT', [pouch[0]!])] }, lookup)
    expect(potong.packagePrice).toEqual({ min: 80000 + 12000, max: 86000 + 12000, normalMin: 90000 + 12000, normalMax: 96000 + 12000 })
    expect(previewPromoForm({ shape: 'PAKET', slots: [slot('HARGA_JADI', [{ productId: 99, uomId: 1 }], '1', '1')] }, () => ({ name: '', price: null })).packagePrice).toBeNull()
    const gratis = previewPromoForm({ shape: 'BELI_GRATIS', slots: [slot('SYARAT', [dry[0]!], '2'), slot('GRATIS', [pouch[0]!])] }, lookup)
    expect(gratis.slots[1]!.rows[0]!.promoPrice).toBe(0)
    expect(gratis.packagePrice).toBeNull()
  })

  it('ganti bentuk membawa barang yang sudah dipilih', () => {
    const f = changeShape(form({ slots: [slot('HARGA_JADI', dry, '1', '40000')] }), 'PAKET')
    expect(f.slots).toEqual([slot('HARGA_JADI', dry, '1', '40000')])
    const gratis = changeShape(paket(), 'BELI_GRATIS')
    expect(gratis.slots.map((s) => [s.role, s.members.length])).toEqual([['GRATIS', 1], ['GRATIS', 1]])
    const back = changeShape(paket({ slots: [slot('SYARAT', [A]), slot('HARGA_JADI', pouch, '1', '9000')] }), 'POTONGAN')
    expect(back.slots).toEqual([slot('HARGA_JADI', pouch, '1', '9000')])
    expect(changeShape(emptyPromoForm('2026-12-02', [1]), 'PAKET').slots.length).toBe(2)
  })
})

describe('kalimat daftar promo', () => {
  const named = (i: { productId: number; uomId: number }, productName: string) => ({ ...i, productName, uomCode: 'PCS' })

  it('potongan satu barang & mulai N pcs', () => {
    expect(describePromo({
      kind: 'POTONGAN', isMultiple: false, maxPerNote: null,
      conditions: [{ ...named(A, 'Barang A'), minQty: 3 }],
      rewards: [{ ...named(A, 'Barang A'), type: 'HARGA_JADI', value: 9000, qty: null }],
    })).toEqual(['Barang A (PCS): mulai 3 pcs, harga jadi Rp 9.000 per pcs (semua pcs)'])
  })

  it('potongan banyak rasa sekaligus', () => {
    const C = { productId: 3, uomId: 10 }
    expect(describePromo({
      kind: 'POTONGAN', isMultiple: false, maxPerNote: null,
      conditions: [{ ...named(A, 'Pouch Tuna'), minQty: 3, groupNo: 1 }, { ...named(C, 'Pouch Ayam'), minQty: 3, groupNo: 1 }],
      rewards: [
        { ...named(A, 'Pouch Tuna'), type: 'POTONG_PER_PCS', value: 1000, qty: null, groupNo: 1 },
        { ...named(C, 'Pouch Ayam'), type: 'POTONG_PER_PCS', value: 1000, qty: null, groupNo: 1 },
      ],
    })).toEqual(['Pouch Tuna / Pouch Ayam (PCS): mulai 3 pcs (rasa boleh campur), potong Rp 1.000 per pcs (semua pcs)'])
  })

  it('beli A, B lebih murah (B boleh kelompok rasa)', () => {
    expect(describePromo({
      kind: 'POTONGAN', isMultiple: true, maxPerNote: 2,
      conditions: [{ ...named(A, 'Barang A'), minQty: 2 }],
      rewards: [{ ...named(B, 'Barang B'), type: 'POTONG_PER_PCS', value: 1000, qty: 1 }],
    })).toEqual([
      'Syarat: 2 pcs Barang A (PCS)',
      'Dipotong: Barang B (PCS) — potong Rp 1.000 per pcs, 1 pcs tiap kali terpakai',
      'Berlaku kelipatan, paling banyak 2× per nota',
    ])
    expect(describePromo({
      kind: 'POTONGAN', isMultiple: false, maxPerNote: null,
      conditions: [{ ...named(A, 'Barang A'), minQty: 2 }],
      rewards: [
        { ...named(B, 'Pouch Tuna'), type: 'POTONG_PER_PCS', value: 1000, qty: 1, groupNo: 1 },
        { ...named({ productId: 3, uomId: 20 }, 'Pouch Ayam'), type: 'POTONG_PER_PCS', value: 1000, qty: 1, groupNo: 1 },
      ],
    })[1]).toBe('Dipotong: 1 PCS dari Pouch Tuna / Pouch Ayam — potong Rp 1.000 per pcs, 1 pcs tiap kali terpakai')
  })

  it('paket harga spesial: tiap slot satu baris "Isi paket"', () => {
    const dry = [{ ...named({ productId: 11, uomId: 1 }, 'Dry Tuna'), minQty: 1, groupNo: 1 }, { ...named({ productId: 12, uomId: 1 }, 'Dry Ayam'), minQty: 1, groupNo: 1 }]
    const pouch = [{ ...named({ productId: 21, uomId: 1 }, 'Pouch Tuna'), minQty: 1, groupNo: 2 }, { ...named({ productId: 22, uomId: 1 }, 'Pouch Ayam'), minQty: 1, groupNo: 2 }]
    expect(describePromo({
      kind: 'BUNDLING', isMultiple: true, maxPerNote: null,
      conditions: [...dry, ...pouch, { ...named(A, 'Mangkok'), minQty: 1 }],
      rewards: [
        ...dry.map((d) => ({ ...d, minQty: undefined, type: 'HARGA_JADI' as const, value: 40000, qty: 1 })),
        ...pouch.map((d) => ({ ...d, minQty: undefined, type: 'HARGA_JADI' as const, value: 10000, qty: 1 })),
      ],
    })).toEqual([
      'Isi paket: 1 PCS dari Dry Tuna / Dry Ayam — harga jadi Rp 40.000 per pcs',
      'Isi paket: 1 PCS dari Pouch Tuna / Pouch Ayam — harga jadi Rp 10.000 per pcs',
      'Isi paket: 1 pcs Mangkok (PCS) — harga normal',
      'Berlaku kelipatan',
    ])
  })

  it('bundling lama (barang dipotong bukan syarat) tetap dibaca cara lama', () => {
    expect(describePromo({
      kind: 'BUNDLING', isMultiple: false, maxPerNote: null,
      conditions: [{ ...named(A, 'Barang A'), minQty: 1 }],
      rewards: [{ ...named(B, 'Barang B'), type: 'HARGA_JADI', value: 15000, qty: 1 }],
    })).toEqual([
      'Syarat: 1 pcs Barang A (PCS)',
      'Dipotong: Barang B (PCS) — harga jadi Rp 15.000 per pcs, 1 pcs tiap kali terpakai',
      'Satu kali per nota',
    ])
  })

  it('beli X gratis Y tampil sebagai hadiah gratis', () => {
    expect(describePromo({
      kind: 'BELI_GRATIS', isMultiple: true, maxPerNote: null,
      conditions: [{ ...named(A, 'Barang A'), minQty: 2 }],
      rewards: [{ ...named(B, 'Barang B'), type: 'GRATIS', value: 0, qty: 1 }],
    })).toEqual([
      'Syarat: 2 pcs Barang A (PCS)',
      'Gratis: Barang B (PCS) — 1 pcs tiap kali terpakai',
      'Berlaku kelipatan',
    ])
  })

  it('kuota per cabang & syarat stok tampil di rincian promo', () => {
    expect(describePromo({
      kind: 'POTONGAN', isMultiple: false, maxPerNote: null, quotaKind: 'PCS', quotaPerBranch: 25, requireStock: true,
      conditions: [{ ...named(A, 'Barang A'), minQty: 1 }],
      rewards: [{ ...named(A, 'Barang A'), type: 'POTONG_PER_PCS', value: 2000, qty: null }],
    })).toEqual([
      'Barang A (PCS): potong Rp 2.000 per pcs (semua pcs)',
      'Kuota: 25 pcs hadiah per cabang',
      'Hanya selama stok barang hadiah di cabang itu masih ada',
    ])
  })

  it('ringkasan promo menyebut campur dari semua anggota kelompok syarat', () => {
    const C = { productId: 3, uomId: 20 }
    const D = { productId: 4, uomId: 40 }
    const lines = describePromo({
      kind: 'BELI_GRATIS', isMultiple: false, maxPerNote: null, quotaKind: null, quotaPerBranch: null, requireStock: false,
      conditions: [
        { ...B, minQty: 3, groupNo: 1, productName: 'Pasir 10L Lavender', uomCode: 'PCS' },
        { ...C, minQty: 3, groupNo: 1, productName: 'Pasir 10L Apel', uomCode: 'PCS' },
      ],
      rewards: [{ ...D, type: 'GRATIS', value: 0, qty: 1, productName: 'Sekop', uomCode: 'PCS' }],
    })
    expect(lines[0]).toBe('Syarat: 3 PCS campur dari Pasir 10L Lavender / Pasir 10L Apel')
  })

  it('masa berlaku dalam WIB dan pratinjau harga', () => {
    const text = formatPromoPeriod({ startsAt: '2026-10-13T01:00:00Z', endsAt: '2026-10-20T15:00:00Z', dailyStartMinute: 600, dailyEndMinute: 720 })
    expect(text).toContain('13 Okt 2026')
    expect(text).toContain('08.00')
    expect(text).toContain('22.00')
    expect(text).toContain('tiap hari 10.00–12.00')
    expect(promoPricePreview({ type: 'POTONG_PER_PCS', value: 2000 }, 10000)).toBe('Rp 10.000 → Rp 8.000')
    expect(promoPricePreview({ type: 'HARGA_JADI', value: 12000 }, 10000)).toBe('Rp 10.000 → Rp 10.000')
  })
})

describe('salin promo jadi isian form', () => {
  const NOW = new Date('2026-11-10T05:00:00Z') // 10 Nov 12.00 WIB
  const roundTrip = (f: PromoFormState) => {
    const built = buildPromoPayload(f)
    if ('error' in built) throw new Error(built.error)
    const copied = promoToForm(built.payload, '2026-11-10', NOW, [1, 2])
    expect(copied).not.toBeNull()
    expect(copied!.copiedFromOldBundling).toBeUndefined()
    const again = buildPromoPayload(copied!)
    if ('error' in again) throw new Error(again.error)
    expect(again.payload).toEqual(built.payload)
    return copied!
  }

  it('semua bentuk promo tersalin persis (kiriman ulang sama dengan aslinya)', () => {
    const base = { startDate: '2026-11-12', startTime: '08:00', endDate: '2026-11-20', endTime: '21:30', note: 'catatan' }
    const C = { productId: 3, uomId: 10 }
    const D = { productId: 4, uomId: 10 }
    expect(roundTrip(form({ ...base, shape: 'POTONGAN', slots: [slot('HARGA_JADI', [A], '1', '15000')] })).shape).toBe('POTONGAN')
    expect(roundTrip(form({ ...base, shape: 'POTONGAN', slots: [slot('HARGA_JADI', [A, C], '1', '15000')] })).slots[0]!.members).toEqual([A, C])
    expect(roundTrip(form({ ...base, shape: 'MULAI_N', slots: [slot('POTONG_PER_PCS', [A], '3', '2000')] })).shape).toBe('MULAI_N')
    expect(roundTrip(form({ ...base, shape: 'FLASH_SALE', useDailyHours: true, dailyFrom: '22:00', dailyTo: '02:00' })).shape).toBe('FLASH_SALE')
    expect(roundTrip(form({
      ...base, shape: 'BELI_A_POTONG_B', slots: [slot('SYARAT', [A], '2'), slot('POTONG_PER_PCS', [C, D], '1', '2000')], isMultiple: true, maxPerNote: '3',
      quotaKind: 'PCS', quotaPerBranch: '25', requireStock: true,
    })).shape).toBe('BELI_A_POTONG_B')
    expect(roundTrip(form({ ...base, shape: 'BELI_GRATIS', slots: [slot('SYARAT', [C, D], '2'), slot('GRATIS', [A], '1')] })).shape).toBe('BELI_GRATIS')
    const paket = roundTrip(form({
      ...base, shape: 'PAKET', isMultiple: true, maxPerNote: '2',
      slots: [slot('HARGA_JADI', [C, D], '1', '40000'), slot('SYARAT', [A], '2'), slot('POTONG_PER_PCS', [B], '1', '3000')],
    }))
    expect(paket.shape).toBe('PAKET')
    expect(paket.slots.map((s) => s.role)).toEqual(['HARGA_JADI', 'SYARAT', 'POTONG_PER_PCS'])
  })

  it('bundling lama disalin ke Paket: barang dipotongnya jadi slot wajib, dan layar diberi tahu', () => {
    const copied = promoToForm({
      name: 'Bundling lama', kind: 'BUNDLING', note: null, branchIds: [1],
      startsAt: '2026-11-12T00:00:00Z', endsAt: '2026-11-20T00:00:00Z',
      dailyStartMinute: null, dailyEndMinute: null, isMultiple: false, maxPerNote: null,
      quotaKind: null, quotaPerBranch: null, requireStock: false,
      conditions: [{ ...A, minQty: 1 }], rewards: [{ ...B, type: 'HARGA_JADI', value: 15000, qty: 1 }],
    }, '2026-11-10', NOW, [1])!
    expect(copied.shape).toBe('PAKET')
    expect(copied.copiedFromOldBundling).toBe(true)
    expect(copied.slots).toEqual([slot('SYARAT', [A], '1'), slot('HARGA_JADI', [B], '1', '15000')])
  })

  it('promo yang sudah berakhir digeser mulai hari ini dengan lama hari yang sama; cabang di luar pilihan dibuang', () => {
    const copied = promoToForm({
      name: 'Lama', kind: 'POTONGAN', note: null, branchIds: [1, 9],
      startsAt: '2026-10-01T01:00:00Z', endsAt: '2026-10-05T14:00:00Z',
      dailyStartMinute: null, dailyEndMinute: null, isMultiple: false, maxPerNote: null,
      quotaKind: null, quotaPerBranch: null, requireStock: false,
      conditions: [{ ...A, minQty: 1 }], rewards: [{ ...A, type: 'POTONG_PER_PCS', value: 1000, qty: null }],
    }, '2026-11-10', NOW, [1, 2])!
    expect(copied).toMatchObject({ startDate: '2026-11-10', startTime: '08:00', endDate: '2026-11-14', endTime: '21:00', branchIds: [1] })
  })

  it('bentuk yang belum bisa dibuat lewat layar tidak bisa disalin', () => {
    expect(promoToForm({
      name: 'X', kind: 'HADIAH_PILIHAN', note: null, branchIds: [1], startsAt: '2026-11-12T00:00:00Z', endsAt: '2026-11-20T00:00:00Z',
      dailyStartMinute: null, dailyEndMinute: null, isMultiple: false, maxPerNote: null,
      conditions: [{ ...A, minQty: 1 }], rewards: [{ ...B, type: 'GRATIS', value: 0, qty: 1 }],
    }, '2026-11-10', NOW, [1])).toBeNull()
  })

  it('isian ubah tanggal: berakhir harus sesudah mulai dan di masa depan', () => {
    expect(buildPromoDatesPayload({ startDate: '2026-11-01', startTime: '00:00', endDate: '2026-11-30', endTime: '23:59' }, NOW))
      .toEqual({ payload: { startsAt: '2026-11-01T00:00:00+07:00', endsAt: '2026-11-30T23:59:00+07:00' } })
    expect(buildPromoDatesPayload({ startDate: '2026-11-01', startTime: '00:00', endDate: '2026-11-09', endTime: '23:59' }, NOW)).toHaveProperty('error')
    expect(buildPromoDatesPayload({ startDate: '2026-11-20', startTime: '00:00', endDate: '2026-11-19', endTime: '23:59' }, NOW)).toHaveProperty('error')
  })
})
