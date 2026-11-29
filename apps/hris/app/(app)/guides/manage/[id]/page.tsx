import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { GuideEditScreen, guideEditor } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// Ubah satu halaman panduan + riwayat versi (spec F3-5 §3.2). ?version=N = lihat isi versi lama.
export default async function EditGuidePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ version?: string }> }) {
  const actor = await requirePageAction('guide.manage');
  if (!actor) return <NoAccess />;
  const [{ id }, { version }] = await Promise.all([params, searchParams]);
  if (!/^\d+$/.test(id)) notFound();
  const data = await guideEditor(actor, Number(id), version && /^\d+$/.test(version) ? Number(version) : null);
  if (!data) notFound();
  return (
    <>
      <PageHeader title={`Ubah: ${data.current?.title ?? ''}`} />
      <GuideEditScreen key={data.current?.version} {...data} />
    </>
  );
}
