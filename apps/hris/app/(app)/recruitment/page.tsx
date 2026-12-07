import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { ApplicationsScreen, listApplications } from '@/modules/recruitment';

export const dynamic = 'force-dynamic';

// Daftar pelamar kerja (Owner/GM, permintaan owner 2026-12-07).
export default async function RecruitmentPage() {
  const actor = await requirePageAction('recruitment.manage');
  if (!actor) return <NoAccess />;
  const result = await listApplications(actor);
  if (!result.ok) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Pelamar Kerja"
        description="Lamaran dari link/QR lowongan. Ubah status dan jadwal interview di sini; pelamar melihatnya lewat Cek status lamaran."
        actions={<NewBadge feature="/recruitment" />}
      />
      <ApplicationsScreen rows={result.data} today={todayWib()} />
    </>
  );
}
