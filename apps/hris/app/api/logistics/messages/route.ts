import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { myUnreadMessages } from '@/modules/logistics';

export const dynamic = 'force-dynamic';

// Pesan kantor yang belum dibaca orang yang masuk (Perbaikan Logistik Tahap 5). Ditanya Trip Saya tiap 30 detik.
export async function GET() {
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  if (!actor) return NextResponse.json({ messages: [] });
  return NextResponse.json({ messages: await myUnreadMessages(actor.personId) });
}
