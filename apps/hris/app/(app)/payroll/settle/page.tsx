import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SettingsGuideButton } from '@/modules/guides';
import { SettlementScreen, settlementScreen } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Penggajian tahap 2 (spec docs/work/specs/2026-12-08-hris-pelunasan-gaji-design.md): bayar gaji penuh sampai tanggal tertentu.
export default async function SettlementPage({ searchParams }: { searchParams: Promise<{ sampai?: string }> }) {
  const actor = await requirePageAnyAction(['payslip.pay']);
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const data = await settlementScreen(actor, q.sampai ?? null);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Pelunasan Gaji"
        description="Bayar gaji penuh sampai tanggal tertentu: gaji × hari kalender ÷ hari periode, ditambah pendapatan lain, dikurangi potongan dan uang yang sudah diterima. Gaji bulanan nanti dikurangi jumlah ini."
        actions={<SettingsGuideButton guideKey="/payroll/settle" />}
      />
      <SettlementScreen {...data} />
    </>
  );
}
