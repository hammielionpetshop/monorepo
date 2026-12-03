import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { submitDamaged } from '@/modules/stock';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const bodySchema = z.object({
  reason: z.enum(['RUSAK', 'EXPIRED']),
  notes: z.string().max(500).optional(),
  clientRef: z.string().min(8).max(80),
  items: z.array(z.object({ productId: id, uomId: id, qty: z.number().int().positive().max(100_000), fileId: z.string().min(1).max(100) })).min(1).max(20),
});

// Laporan Barang Rusak dari HP (spec Penjaga Produk SO-6). Hak (B1) diperiksa di layanan.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  const result = await submitDamaged(actor, parsed.data);
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}
