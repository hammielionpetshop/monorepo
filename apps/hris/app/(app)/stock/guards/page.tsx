import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { GuardsView, OfficeHelpTasksView, guardScreen, officeHelpTasks } from '@/modules/stock';

export const dynamic = 'force-dynamic';

// Kantor › Penjaga Produk (spec Penjaga Produk §5.5, SO-1).
export default async function ProductGuardsPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const { actor } = await getRequestActor();
  const { branch } = await searchParams;
  const screen = await guardScreen(actor, { branchId: branch ? Number(branch) : null });
  if (!screen) return <NoAccess />;
  // Tugas Hitung Bantuan cabang bermode Satu penanggung, periode berjalan (SO-5).
  const help = screen.branchId ? await officeHelpTasks(screen.branchId) : null;
  return (
    <>
      <PageHeader title="Penjaga Produk" description="Setiap barang cabang punya satu penjaga yang menghitungnya saat SO bulanan." actions={<NewBadge feature="/stock/guards" />} />
      <div className="space-y-4">
        <GuardsView screen={screen} />
        {help && <OfficeHelpTasksView data={help} canManage={screen.can.manage || screen.can.split} />}
      </div>
    </>
  );
}
