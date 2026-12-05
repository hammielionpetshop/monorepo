import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Pintu internal HRIS → Laporan Barang Rusak (Penjaga Produk SO-6): gerbang, isi wajib, kiriman ulang tanpa dobel.
const authorizeInternalHrisAccount = vi.fn()
const serviceProductMessage = vi.fn<(ids: number[]) => Promise<string | null>>(async () => null)
const assertUnitsBelong = vi.fn(async () => undefined)
const saveDamagedPhoto = vi.fn(async () => '/uploads/x.jpg')
const createDamagedReport = vi.fn()
const damagedReportByClientRef = vi.fn<(ref: string) => Promise<{ id: number; status: string } | null>>(async () => null)

vi.mock('@/lib/internal-gate', () => ({ authorizeInternalHrisAccount: (req: unknown) => authorizeInternalHrisAccount(req) }))
vi.mock('@/lib/service-product-guard', () => ({ serviceProductMessage: (ids: number[]) => serviceProductMessage(ids) }))
vi.mock('@/lib/services/damaged-goods-report', () => {
  class DamagedReportError extends Error {
    constructor(public status: number, message: string) { super(message) }
  }
  return {
    NEW_DAMAGED_REASONS: ['RUSAK', 'EXPIRED'],
    DamagedReportError,
    assertUnitsBelong: () => assertUnitsBelong(),
    saveDamagedPhoto: () => saveDamagedPhoto(),
    createDamagedReport: (input: unknown) => createDamagedReport(input),
    damagedReportByClientRef: (ref: string) => damagedReportByClientRef(ref),
  }
})

const payload = (over: Record<string, unknown> = {}) => ({
  branchId: 3, reason: 'RUSAK', employeeId: 12, employeeName: 'Tari', clientRef: 'ref-12345678',
  items: [{ productId: 1, uomId: 1, qty: 2 }, { productId: 2, uomId: 1, qty: 1 }], ...over,
})
const request = (data: unknown, photos = 2) => {
  const form = new FormData()
  form.append('payload', JSON.stringify(data))
  for (let i = 0; i < photos; i++) form.append(`photo_${i}`, new File([new Uint8Array([1, 2, 3])], `p${i}.jpg`, { type: 'image/jpeg' }))
  return new Request('http://localhost/api/internal/hris/damaged-goods', { method: 'POST', body: form }) as never
}

describe('POST /api/internal/hris/damaged-goods', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authorizeInternalHrisAccount.mockResolvedValue({ accountId: 1 })
    createDamagedReport.mockResolvedValue({ header: { id: 55, status: 'PENDING' }, repeated: false })
  })

  it('gerbang menolak → tidak ada yang disimpan', async () => {
    authorizeInternalHrisAccount.mockResolvedValueOnce(NextResponse.json({ error: 'x' }, { status: 404 }))
    const { POST } = await import('./route')
    expect((await POST(request(payload()))).status).toBe(404)
    expect(createDamagedReport).not.toHaveBeenCalled()
  })

  it('laporan baru: foto disimpan per barang, pelapor HRIS, status 201', async () => {
    const { POST } = await import('./route')
    const res = await POST(request(payload()))
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({ ok: true, id: 55, repeated: false })
    expect(saveDamagedPhoto).toHaveBeenCalledTimes(2)
    expect(createDamagedReport).toHaveBeenCalledWith(expect.objectContaining({
      branchId: 3, reason: 'RUSAK', clientRef: 'ref-12345678',
      reporter: { kind: 'HRIS', employeeId: 12, employeeName: 'Tari' },
      items: [expect.objectContaining({ productId: 1, photoUrl: '/uploads/x.jpg' }), expect.objectContaining({ productId: 2, photoUrl: '/uploads/x.jpg' })],
    }))
  })

  it('alasan HILANG ditolak; foto kurang ditolak; barang jasa ditolak', async () => {
    const { POST } = await import('./route')
    expect((await POST(request(payload({ reason: 'HILANG' })))).status).toBe(400)
    expect((await POST(request(payload(), 1))).status).toBe(400)
    serviceProductMessage.mockResolvedValueOnce('Barang jasa tidak punya stok.')
    expect((await POST(request(payload()))).status).toBe(400)
    expect(createDamagedReport).not.toHaveBeenCalled()
    expect(saveDamagedPhoto).not.toHaveBeenCalled()
  })

  it('kiriman ulang dengan clientRef sama: laporan lama dikembalikan, foto tidak disimpan lagi', async () => {
    damagedReportByClientRef.mockResolvedValueOnce({ id: 55, status: 'PENDING' })
    const { POST } = await import('./route')
    const res = await POST(request(payload()))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ id: 55, repeated: true })
    expect(saveDamagedPhoto).not.toHaveBeenCalled()
    expect(createDamagedReport).not.toHaveBeenCalled()
  })
})
