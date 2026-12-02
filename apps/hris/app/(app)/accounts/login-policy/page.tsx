import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAction } from '@/lib/authz';
import { LoginPolicyScreen, loginPolicyScreen } from '@/modules/accounts';
import { NoAccess } from '@/modules/access';

export const dynamic = 'force-dynamic';

// Sakelar "Matikan login dengan email lama" (keputusan owner 2026-12-02): hanya Pemilik dan GM.
export default async function LoginPolicyPage() {
  const actor = await requirePageAction('login_policy.manage');
  const data = actor ? await loginPolicyScreen(actor) : null;
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Login email lama"
        description="Matikan login dengan username/email lama setelah semua karyawan punya email login @hammielion.com yang disetujui."
        actions={<NewBadge feature="/accounts/login-policy" />}
      />
      <LoginPolicyScreen
        disabled={data.policy.legacyLoginDisabled}
        changedAt={data.policy.changedAt}
        notReady={data.notReady}
        exempt={data.exempt}
      />
    </>
  );
}
