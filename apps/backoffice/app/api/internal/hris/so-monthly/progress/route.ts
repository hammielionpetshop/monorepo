import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeInternalHrisAccount } from '@/lib/internal-gate';
import { monthlyProgress, SoMonthlyError } from '@/lib/services/so-monthly';

export const dynamic = 'force-dynamic';

const schema = z.object({ branchId: z.number().int().positive(), periodStart: z.string().regex(/^\d{4}-\d{2}-26$/) });

// Pintu internal HRIS: barang mana yang sudah masuk SO Bulanan dan statusnya, tanpa angka stok/selisih.
export async function POST(req: NextRequest) {
  const actor = await authorizeInternalHrisAccount(req);
  if (actor instanceof NextResponse) return actor;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  try {
    return NextResponse.json(await monthlyProgress(parsed.data));
  } catch (error) {
    if (error instanceof SoMonthlyError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Kemajuan SO Bulanan gagal:', error);
    return NextResponse.json({ error: 'Gagal membaca kemajuan SO Bulanan.' }, { status: 500 });
  }
}
