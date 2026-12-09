import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { VisitReportsScreen, visitReportsScreen } from '@/modules/logistics';

export const dynamic = 'force-dynamic';

// Laporan Toko (spec LT1 §13.5 butir 4, 5): laporan driver sesudah Terkirim, ditutup kantor dengan catatan.
export default async function VisitReportsPage() {
  const actor = await requirePageAction('logistics.delivery_note.view');
  if (!actor) return <NoAccess />;
  const data = await visitReportsScreen(actor);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader title="Laporan Toko" description="Salah muat, kurang / lupa muat, rusak, retur, harga beda, dan lainnya dari kunjungan driver dan antar sendiri, lengkap dengan barang dari nota." actions={<NewBadge feature="/logistics/store-reports" />} />
      <VisitReportsScreen {...data} />
    </>
  );
}
