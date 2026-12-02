import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { ReviewView, reviewScreen } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// KIN-L25 Periksa Laporan Akhir (spec F4-1 §6): pembuat tugas, HR, Pemilik, GM; bukan pelapornya sendiri.
export default async function TaskReviewPage() {
  const { actor } = await getRequestActor();
  const screen = await reviewScreen(actor);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Periksa Laporan Akhir" description="Laporan akhir tugas sekali jalan: Setuju atau Minta revisi." />
      <ReviewView screen={screen} />
    </>
  );
}
