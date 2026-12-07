import { NextResponse } from 'next/server';
import { checkMutation } from '@/lib/auth';
import { checkApplicationStatus } from '@/modules/recruitment';
import { clientKey } from '../client-key';

export const dynamic = 'force-dynamic';

// Cek status lamaran (tanpa sesi): nomor WhatsApp lengkap + tanggal lahir (keputusan owner 2026-12-07).
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { phone?: unknown; birthDate?: unknown } | null;
  const result = await checkApplicationStatus({ phone: body?.phone, birthDate: body?.birthDate, clientKey: clientKey(req) });
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
