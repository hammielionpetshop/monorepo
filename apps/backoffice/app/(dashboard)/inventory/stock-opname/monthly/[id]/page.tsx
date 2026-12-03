import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { verifyAccessToken } from '@/lib/auth'
import { hasPermission } from '@/lib/authz'
import { monthlyReview } from '@/lib/services/so-monthly'
import MonthlyClient from './monthly-client'

export const dynamic = 'force-dynamic'

// SO Bulanan dari penjaga produk HRIS (Penjaga Produk SO-3): kantor memeriksa per barang — Setujui atau Hitung Ulang.
export default async function MonthlySoPage({ params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get('accessToken')?.value
  const payload = token ? await verifyAccessToken(token) : null
  if (!payload) redirect('/login')
  if (!hasPermission(payload, 'stock_opname.approve')) {
    return <div className="p-6 text-sm text-muted-foreground">Akses ditolak. Halaman ini untuk yang berhak menyetujui stock opname.</div>
  }
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const data = await monthlyReview(id)
  if (!data) notFound()
  if (payload.branchScope !== 'ALL' && payload.branchId !== data.header.branchId) notFound()
  return <MonthlyClient data={data} />
}
