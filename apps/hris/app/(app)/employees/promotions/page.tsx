import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { PromotionScreen, listPromotionQueue } from '@/modules/employees';
import { promotionPastStarts } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// KAR-L27 Promosi Training.
export default async function PromotionPage() {
  const actor = await requirePageAnyAction(['training_promotion.decide']);
  if (!actor) return <NoAccess />;
  const queue = await listPromotionQueue(actor);
  // Mulai berlaku mundur hanya untuk Pemilik/GM, selama slip orangnya belum ditutup.
  const pastStarts = actor.fullAccess ? await promotionPastStarts(queue.rows.map((r) => r.id)) : new Map<number, string[]>();
  return (
    <>
      <PageHeader
        title="Promosi Training"
        description="Orang Training yang genap masa training sejak bergabung, atau yang tanggal nilai-lagi-nya sudah tiba."
      />
      <PromotionScreen
        today={queue.today}
        nextPeriodStart={queue.nextPeriodStart}
        rows={queue.rows.map((r) => ({
          id: r.id, name: r.name, code: r.code, branchName: r.branchName, positionName: r.positionName,
          joinedOn: r.joinedOn, promotionDueOn: r.promotionDueOn, pastStarts: pastStarts.get(r.id) ?? [],
        }))}
      />
    </>
  );
}
