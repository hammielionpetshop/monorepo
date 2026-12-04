import { NextResponse } from 'next/server';
import { internalCallAllowed } from '@/lib/web-split-server';
import { payslipLockFor } from '@/modules/payroll/server/payslip-lock';

export const dynamic = 'force-dynamic';

/**
 * Pintu internal untuk Back Office: apakah slip gaji periode shift kasir sudah ditutup (Pengeluaran Susulan).
 * Hanya dari jaringan dalam; penolakan pagar berbentuk 404 polos agar pintu tidak terdeteksi.
 */
export async function GET(req: Request) {
  if (!internalCallAllowed(req)) return new NextResponse(null, { status: 404 });
  const url = new URL(req.url);
  const closedOn = url.searchParams.get('closedOn') ?? '';
  const ids = (url.searchParams.get('posUserIds') ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(closedOn) || ids.length > 50) {
    return NextResponse.json({ error: 'Parameter tidak valid' }, { status: 400 });
  }
  const result = await payslipLockFor(closedOn, ids);
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
