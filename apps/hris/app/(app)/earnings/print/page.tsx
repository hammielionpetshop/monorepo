import { Alert } from '@/components/ui/surface';
import { getRequestActor, requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SlipPrint, myPrintScreen } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Unduh beberapa slip sendiri sekaligus (GAJ-113): paling banyak 12 slip Ditutup, satu slip satu halaman.
export default async function MyManyPrintPage({ searchParams }: { searchParams: Promise<{ periode?: string | string[] }> }) {
  // Data milik sendiri: target = diri sendiri, supaya hak "Lihat profil" lingkup diri sendiri lolos.
  const { actor: me } = await getRequestActor();
  const actor = await requirePageAction('profile.view', { personId: me?.personId });
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const periods = Array.isArray(q.periode) ? q.periode : q.periode ? [q.periode] : [];
  const data = await myPrintScreen(actor, { slipId: null, periods });
  if (!data) return <Alert tone="warn">Pilih 1 sampai 12 slip yang sudah ditutup.</Alert>;
  return <SlipPrint {...data} />;
}
