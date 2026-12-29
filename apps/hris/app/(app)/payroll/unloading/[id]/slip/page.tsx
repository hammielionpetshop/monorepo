import { notFound } from 'next/navigation';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { UnloadingSlipPrint, unloadingSlipScreen } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Cetakan Slip Upah Bongkaran (spec 2026-12-29); hak lihat sama dengan Rincian Laporan Bongkaran.
export default async function UnloadingSlipPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageAnyAction(['unloading.view', 'unloading.create', 'unloading.decide']);
  if (!actor) return <NoAccess />;
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const data = await unloadingSlipScreen(actor, Number(id));
  if (!data) notFound();
  return <UnloadingSlipPrint slip={data.slip} />;
}
