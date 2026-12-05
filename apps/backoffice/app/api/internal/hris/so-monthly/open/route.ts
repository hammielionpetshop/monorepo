import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeInternalPermission } from '@/lib/internal-gate';
import { openMonthlySo, SoMonthlyError } from '@/lib/services/so-monthly';

export const dynamic = 'force-dynamic';

const schema = z.object({ branchId: z.number().int().positive(), periodStart: z.string().regex(/^\d{4}-\d{2}-26$/) });

// Pintu internal HRIS: kantor membuka SO Bulanan cabang + periode (Penjaga Produk SO-2). Idempoten.
export async function POST(req: NextRequest) {
  const actor = await authorizeInternalPermission(req, 'stock_opname.create', 'Akun kasir Anda tidak berhak membuat Stock Opname.');
  if (actor instanceof NextResponse) return actor;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  try {
    return NextResponse.json(await openMonthlySo({ ...parsed.data, userId: actor.localUserId }));
  } catch (error) {
    if (error instanceof SoMonthlyError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Buka SO Bulanan gagal:', error);
    return NextResponse.json({ error: 'Gagal membuka SO Bulanan.' }, { status: 500 });
  }
}
