/**
 * Batas waktu Pengeluaran Susulan (keputusan owner 2026-12-04): hanya selama slip gaji periode shift itu
 * belum ditutup di HRIS. Ditanyakan ke pintu internal HRIS `/api/internal/payslip-lock`.
 *
 * - HRIS belum dikonfigurasi (pengembangan lokal) → dianggap belum terkunci.
 * - HRIS dikonfigurasi tetapi gagal/lambat → gagal tertutup: ajuan ditolak sementara.
 */
export type PayslipLockResult =
  | { ok: true; locked: false }
  | { ok: true; locked: true; names: string[] }
  | { ok: false; error: string }

export async function checkPayslipLock(input: { closedOn: string; posUserIds: number[] }): Promise<PayslipLockResult> {
  const base = process.env.HRIS_INTERNAL_URL?.replace(/\/+$/, '')
  const key = process.env.HRIS_INTERNAL_KEY
  if (!base || !key) return { ok: true, locked: false }
  if (input.posUserIds.length === 0) return { ok: true, locked: false }
  try {
    const url = `${base}/api/internal/payslip-lock?closedOn=${encodeURIComponent(input.closedOn)}&posUserIds=${input.posUserIds.join(',')}`
    const res = await fetch(url, {
      headers: { 'x-internal-key': key },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return { ok: false, error: 'HRIS tidak bisa memeriksa slip gaji saat ini. Coba lagi beberapa saat lagi.' }
    const body = (await res.json()) as { locked?: unknown; names?: unknown }
    if (body.locked === true) {
      return { ok: true, locked: true, names: Array.isArray(body.names) ? body.names.map(String) : [] }
    }
    return { ok: true, locked: false }
  } catch {
    return { ok: false, error: 'HRIS tidak bisa dihubungi untuk memeriksa slip gaji. Coba lagi beberapa saat lagi.' }
  }
}
