import QRCode from 'qrcode';
import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { PostingScreen, postingSettings } from '@/modules/recruitment';
import { applyUrl } from '../apply-url';

export const dynamic = 'force-dynamic';

// Pengaturan Lowongan + QR lamaran (Owner/GM, permintaan owner 2026-12-07).
export default async function PostingPage() {
  const actor = await requirePageAction('recruitment.manage');
  if (!actor) return <NoAccess />;
  const result = await postingSettings(actor);
  if (!result.ok) return <NoAccess />;
  const url = await applyUrl();
  const qrSvg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return (
    <>
      <PageHeader
        title="Pengaturan Lowongan"
        description="Isi halaman penjelasan untuk pelamar: rentang tanggal, posisi, jam operasional, training, gaji, dan bonus."
        actions={<NewBadge feature="/recruitment/posting" />}
      />
      <PostingScreen posting={result.data.posting} open={result.data.open} applyUrl={url} qrSvg={qrSvg} />
    </>
  );
}
