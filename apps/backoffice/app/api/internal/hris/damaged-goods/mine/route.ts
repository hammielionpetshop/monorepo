import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeInternalHrisAccount } from '@/lib/internal-gate';
import { listHrisEmployeeReports } from '@/lib/services/damaged-goods-report';

export const dynamic = 'force-dynamic';

const schema = z.object({ employeeId: z.number().int().positive() });

// Pintu internal HRIS: daftar "Laporan Saya" (status Menunggu/Disetujui/Ditolak) milik satu karyawan (SO-6, B6).
// HRIS hanya meneruskan id karyawan yang sedang login.
export async function POST(req: NextRequest) {
  const actor = await authorizeInternalHrisAccount(req);
  if (actor instanceof NextResponse) return actor;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  try {
    return NextResponse.json({ reports: await listHrisEmployeeReports(parsed.data.employeeId) });
  } catch (error) {
    console.error('Daftar laporan barang rusak HRIS gagal:', error);
    return NextResponse.json({ error: 'Gagal membaca laporan.' }, { status: 500 });
  }
}
