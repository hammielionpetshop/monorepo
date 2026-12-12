import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { suggestReportProducts } from '@/modules/logistics';

export const dynamic = 'force-dynamic';

// Saran nama barang di luar nota untuk laporan masalah driver / antar sendiri (owner 2026-12-12).
export async function GET(req: Request) {
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error }, { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  const result = await suggestReportProducts(actor, (new URL(req.url).searchParams.get('q') ?? '').slice(0, 80));
  return result.ok ? NextResponse.json({ products: result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}
