import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyAccessToken } from '@/lib/auth';
import { db, shifts, eq } from '@/lib/db';
import { groomingSettleContext, listUnfinishedGrooming } from '@/lib/services/settle-grooming-check';

export const dynamic = 'force-dynamic';

/** Grooming yang belum beres di cabang shift ini + boleh tidaknya "Diteruskan ke shift berikutnya". */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('accessToken')?.value;
    const payload = token ? await verifyAccessToken(token) : null;
    if (!payload) {
      return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 });
    }

    const { id } = await params;
    const shift = await db.query.shifts.findFirst({ where: eq(shifts.id, parseInt(id)) });
    if (!shift) {
      return NextResponse.json({ error: 'Shift tidak ditemukan' }, { status: 404 });
    }

    const [items, context] = await Promise.all([
      listUnfinishedGrooming(shift.branchId),
      groomingSettleContext(shift.branchId),
    ]);
    return NextResponse.json({ items, ...context });
  } catch (error) {
    console.error('Grooming check API error:', error);
    return NextResponse.json({ error: 'Gagal memeriksa grooming yang belum selesai' }, { status: 500 });
  }
}
