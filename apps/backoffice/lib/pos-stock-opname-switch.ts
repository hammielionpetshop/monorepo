// Saklar "Sembunyikan SO di POS" (Penjaga Produk SO-6, K14/B5): satu saklar untuk semua cabang, bawaan MATI.
// Menyala → menu Stock Opname di POS kasir disembunyikan, halaman SO POS menampilkan pemberitahuan, dan POS menolak
// membuat SO baru. Pemilik/GM tetap bisa (mis. SO Besar kantor). SO Bulanan lewat HRIS tidak terpengaruh.
import { cookies } from 'next/headers'
import { verifyAccessToken } from '@/lib/auth'
import { getSetting, setSetting } from '@/lib/app-settings'

export const POS_SO_HIDDEN_KEY = 'pos.hide_stock_opname'
const EXEMPT_ROLES = ['OWNER', 'GM']

export async function isPosStockOpnameHidden(): Promise<boolean> {
  return (await getSetting(POS_SO_HIDDEN_KEY)) === 'true'
}

export async function setPosStockOpnameHidden(hidden: boolean, userId: number): Promise<void> {
  await setSetting(POS_SO_HIDDEN_KEY, hidden ? 'true' : 'false', userId)
}

/** Apakah SO POS tertutup bagi peran ini (Pemilik/GM selalu boleh). */
export async function posStockOpnameClosedFor(role: string | null | undefined): Promise<boolean> {
  if (role && EXEMPT_ROLES.includes(role)) return false
  return isPosStockOpnameHidden()
}

/** Untuk halaman POS (server component): baca peran dari cookie sesi. */
export async function posStockOpnameClosedForViewer(): Promise<boolean> {
  const token = (await cookies()).get('accessToken')?.value
  const payload = token ? await verifyAccessToken(token) : null
  return posStockOpnameClosedFor(payload?.role)
}

export const POS_SO_CLOSED_MESSAGE =
  'Stock Opname di kasir sudah dipindah ke HRIS: penjaga produk menghitung lewat HP di menu Hitung SO. Hubungi kantor bila perlu SO khusus.'
