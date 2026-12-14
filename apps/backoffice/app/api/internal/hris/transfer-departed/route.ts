import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeInternalService } from '@/lib/internal-gate';
import { shipDepartedTransfers } from '@/lib/services/internal-transfer-ship';

export const dynamic = 'force-dynamic';

const schema = z.object({ transferIds: z.array(z.number().int().positive()).min(1).max(50) });

/**
 * Pintu internal HRIS: PO Internal yang sudah dibawa truk menjadi Dalam perjalanan (alur internal tahap 2). Tanpa pelaku
 * karena juga dipanggil pemeriksa berkala; kebenarannya dibaca sendiri dari view logistics.bo_transfer_departures, jadi PO
 * yang tidak tercatat sudah dibawa tidak berubah walau diminta. Aman diulang.
 */
export async function POST(req: NextRequest) {
  const denied = authorizeInternalService(req);
  if (denied) return denied;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  try {
    return NextResponse.json({ shipped: await shipDepartedTransfers(parsed.data.transferIds) });
  } catch (error) {
    console.error('Mengubah PO Internal jadi Dalam perjalanan dari kabar HRIS gagal:', error);
    return NextResponse.json({ error: 'Gagal mengubah status PO Internal.' }, { status: 500 });
  }
}
