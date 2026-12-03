import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeInternalHrisAccount } from '@/lib/internal-gate';
import { recordMonthlyRecount, SoMonthlyError } from '@/lib/services/so-monthly';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const schema = z.object({
  branchId: id, periodStart: z.string().regex(/^\d{4}-\d{2}-26$/), productId: id,
  physicalBaseQty: z.number().int().min(0).max(10_000_000), employeeId: id, employeeName: z.string().min(1).max(150),
});

// Pintu internal HRIS: hitungan ke-2 (Hitung Ulang diminta kantor) dari penjaga produk (SO-3). Jawaban tanpa angka stok.
export async function POST(req: NextRequest) {
  const actor = await authorizeInternalHrisAccount(req);
  if (actor instanceof NextResponse) return actor;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  try {
    const result = await recordMonthlyRecount(parsed.data);
    return NextResponse.json({ ok: true, itemId: result.itemId, repeated: result.repeated });
  } catch (error) {
    if (error instanceof SoMonthlyError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Hitung ulang SO Bulanan gagal:', error);
    return NextResponse.json({ error: 'Gagal menyimpan hitungan ulang.' }, { status: 500 });
  }
}
