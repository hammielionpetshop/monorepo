import { notFound, redirect } from 'next/navigation';
import { getRequestActor, requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { objectionResubmitHref } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Ajukan ulang keberatan slip dari Pengajuan Saya: diarahkan ke isian slipnya dengan isian lama.
export default async function SlipObjectionResubmitPage({ searchParams }: { searchParams: Promise<{ dari?: string }> }) {
  // Data milik sendiri: target = diri sendiri, supaya hak "Lihat profil" lingkup diri sendiri lolos.
  const { actor: me } = await getRequestActor();
  const actor = await requirePageAction('profile.view', { personId: me?.personId });
  if (!actor) return <NoAccess />;
  const { dari } = await searchParams;
  if (!dari || !/^\d+$/.test(dari)) redirect('/earnings');
  const href = await objectionResubmitHref(actor, Number(dari));
  if (!href) notFound();
  redirect(href);
}
