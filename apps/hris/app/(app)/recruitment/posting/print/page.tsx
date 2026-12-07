import QRCode from 'qrcode';
import { requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { postingSettings } from '@/modules/recruitment';
import { PrintButton } from '../../../attendance/qr/print/print-button';
import { applyUrl } from '../../apply-url';

export const dynamic = 'force-dynamic';

// Lembar cetak QR lowongan.
export default async function PrintPostingQrPage() {
  const actor = await requirePageAction('recruitment.manage');
  if (!actor) return <NoAccess />;
  const result = await postingSettings(actor);
  if (!result.ok) return <NoAccess />;
  const url = await applyUrl();
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  const positions = result.data.posting.positions;
  return (
    <div className="mx-auto max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-semibold">Lowongan Kerja Hammielion Petshop</h1>
      {positions.length > 0 && <p className="text-lg">{positions.join(' · ')}</p>}
      <div className="mx-auto w-72 bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} />
      <p>Pindai untuk melamar atau cek status lamaran</p>
      <PrintButton />
    </div>
  );
}
