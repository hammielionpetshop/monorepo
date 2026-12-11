import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SettingsGuideButton } from '@/modules/guides';
import { PrepScreen, addDays, prepScreen, wibDate, type PrepTab } from '@/modules/logistics';

export const dynamic = 'force-dynamic';

const TABS: PrepTab[] = ['WAITING', 'DRAFT', 'DONE', 'CANCELLED'];
const dateOf = (value: string | undefined, fallback: string) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback);

// Siapkan Kiriman (dulu Laporan Muat Toko; owner 11 Des 2026): nota Truk masuk daftar otomatis, karyawan cabang menyiapkan
// barang dan memfoto nota + barang. Semua karyawan yang bisa absen boleh membuka (penempatan cabang atau Perbantuan).
export default async function LoadReportsPage({ searchParams }: { searchParams: Promise<{ tab?: string; cabang?: string; dari?: string; sampai?: string; cari?: string }> }) {
  const actor = await requirePageAnyAction(['logistics.load_report.create', 'logistics.load_report.view', 'logistics.load_report.close', 'attendance.self.check']);
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const today = wibDate(new Date());
  const tab = TABS.includes(q.tab as PrepTab) ? (q.tab as PrepTab) : 'WAITING';
  const branchId = /^\d+$/.test(q.cabang ?? '') ? Number(q.cabang) : null;
  const filter = { tab, branchId, from: dateOf(q.dari, addDays(today, -7)), to: dateOf(q.sampai, today), q: (q.cari ?? '').slice(0, 60) };
  const data = await prepScreen(actor, filter);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Siapkan Kiriman"
        description="Nota Truk masuk daftar otomatis. Siapkan barangnya, foto nota dan barang, lalu tekan Sudah siap."
        actions={<><NewBadge feature="/logistics/load-reports" /><SettingsGuideButton guideKey="/logistics/load-reports" /></>}
      />
      <PrepScreen data={data} filter={{ ...filter, branchId: data.branch?.id ?? null }} />
    </>
  );
}
