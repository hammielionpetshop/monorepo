import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeInternalHrisAccount } from '@/lib/internal-gate';
import { renameBackofficeUserOfAccount } from '@/lib/services/hris-backoffice-access';

export const dynamic = 'force-dynamic';

const schema = z.object({
  accountId: z.number().int().positive(),
  name: z.string().trim().min(2).max(100),
});

/**
 * Pintu internal HRIS: nama pengguna kasir ikut nama karyawan sesudah nama diganti di HRIS (foto profil Tahap 3).
 * HRIS memanggilnya hanya sesudah penggantian nama tersimpan (ACC HR atau HR mengubah langsung); pelakunya bersesi
 * HRIS dan belum tentu punya akun kasir. Hanya mengubah nama tampilan, tidak menyentuh username/role/cabang.
 */
export async function POST(req: NextRequest) {
  const actor = await authorizeInternalHrisAccount(req);
  if (actor instanceof NextResponse) return actor;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  try {
    return NextResponse.json(await renameBackofficeUserOfAccount(parsed.data.accountId, parsed.data.name));
  } catch (error) {
    console.error('Ganti nama pengguna kasir dari HRIS gagal:', error);
    return NextResponse.json({ error: 'Gagal mengganti nama di kasir.' }, { status: 500 });
  }
}
