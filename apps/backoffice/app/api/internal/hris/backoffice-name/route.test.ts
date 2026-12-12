import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Pintu internal HRIS → nama pengguna kasir ikut nama karyawan (foto profil Tahap 3).
const authorizeInternalHrisAccount = vi.fn()
const renameBackofficeUserOfAccount = vi.fn()

vi.mock('@/lib/internal-gate', () => ({ authorizeInternalHrisAccount: (req: unknown) => authorizeInternalHrisAccount(req) }))
vi.mock('@/lib/services/hris-backoffice-access', () => ({
  renameBackofficeUserOfAccount: (accountId: number, name: string) => renameBackofficeUserOfAccount(accountId, name),
}))

const request = (data: unknown) => new Request('http://localhost/api/internal/hris/backoffice-name', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
}) as never

describe('POST /api/internal/hris/backoffice-name', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authorizeInternalHrisAccount.mockResolvedValue({ accountId: 1 })
    renameBackofficeUserOfAccount.mockResolvedValue({ updated: true })
  })

  it('gerbang menolak → nama tidak diubah', async () => {
    authorizeInternalHrisAccount.mockResolvedValueOnce(new NextResponse(null, { status: 404 }))
    const { POST } = await import('./route')
    expect((await POST(request({ accountId: 5, name: 'Naswa Fauziah' }))).status).toBe(404)
    expect(renameBackofficeUserOfAccount).not.toHaveBeenCalled()
  })

  it('isian tidak sah (nama kosong/1 huruf, akun bukan angka) → 400', async () => {
    const { POST } = await import('./route')
    for (const body of [{ accountId: 5, name: ' ' }, { accountId: 5, name: 'A' }, { accountId: 'x', name: 'Naswa' }, null]) {
      expect((await POST(request(body))).status).toBe(400)
    }
    expect(renameBackofficeUserOfAccount).not.toHaveBeenCalled()
  })

  it('nama dirapikan lalu diteruskan; hasil updated dikembalikan', async () => {
    const { POST } = await import('./route')
    const res = await POST(request({ accountId: 5, name: '  Naswa Fauziah  ' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ updated: true })
    expect(renameBackofficeUserOfAccount).toHaveBeenCalledWith(5, 'Naswa Fauziah')
  })

  it('kegagalan basis data → 500 dengan pesan umum', async () => {
    renameBackofficeUserOfAccount.mockRejectedValueOnce(new Error('db down'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { POST } = await import('./route')
    const res = await POST(request({ accountId: 5, name: 'Naswa' }))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Gagal mengganti nama di kasir.' })
  })
})
