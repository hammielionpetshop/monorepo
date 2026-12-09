import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import {
  DepositsToRecord, KasirFollowups, ToRecordScreen, depositsToRecord, droppedToRecord, moneyToRecord, toRecordScreen,
} from '@/modules/logistics';

export const dynamic = 'force-dynamic';

// Perlu dicatat di kasir (spec LT1 §14.2 butir 3, Tahap 3a/3b): semua yang harus dicatat Finance di kasir dalam satu daftar.
export default async function ToRecordPage() {
  const actor = await requirePageAction('logistics.note_cut.decide');
  if (!actor) return <NoAccess />;
  const [data, deposits, money, dropped] = await Promise.all([toRecordScreen(actor), depositsToRecord(actor), moneyToRecord(), droppedToRecord()]);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Perlu dicatat di kasir"
        description="Uang toko, titipan, Batal kirim, Potong nota, dan Retur BO yang belum dicatat di kasir. Tercentang / hilang sendiri sesudah kasir mencatatnya."
        actions={<NewBadge feature="/logistics/cashier-entries" />}
      />
      <div className="mb-4"><KasirFollowups money={money} dropped={dropped} /></div>
      {deposits && <div className="mb-4"><DepositsToRecord {...deposits} /></div>}
      <ToRecordScreen {...data} />
    </>
  );
}
