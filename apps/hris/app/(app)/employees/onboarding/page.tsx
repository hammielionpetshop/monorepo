import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess, can, getOrgLookup } from '@/modules/access';
import {
  OnboardingReviewScreen, RegistrationLinkPanel, changedFromApplicant, listOnboarding, positionForApplicant, registrationLinkState, todayWib,
  type ApplicantSnapshot,
} from '@/modules/employees';

export const dynamic = 'force-dynamic';

const FIELDS = [
  'name', 'birthPlace', 'birthDate', 'gender', 'religion', 'maritalStatus', 'dependents', 'education', 'nationalId', 'phone',
  'address', 'emergencyContactName', 'emergencyContactPhone', 'emergencyContactRelation', 'bankName', 'bankAccountNumber',
  'bankAccountHolder', 'joinedOn',
] as const;

// Periksa formulir data karyawan & email login baru (keputusan owner 2026-12-02): Owner/GM menyetujui, HR memperbaiki.
export default async function OnboardingReviewPage() {
  const actor = await requirePageAnyAction(['onboarding.decide', 'onboarding.correct']);
  if (!actor) return <NoAccess />;
  const [result, org, link] = await Promise.all([listOnboarding(actor), getOrgLookup(), registrationLinkState(actor)]);
  if (!result.ok) return <NoAccess />;
  const activePositions = org.positions.filter((p) => p.active).map(({ id, name }) => ({ id, name }));
  const rows = result.data.map((row) => {
    // Dari pelamar Diterima (owner 2026-12-07): isian yang berbeda dari lamaran + jabatan sesuai posisi lamaran.
    const snapshot = row.applicantSnapshot as ApplicantSnapshot | null;
    const applicant = snapshot ? {
      position: snapshot.position,
      positionId: positionForApplicant(activePositions, snapshot.position)?.id ?? null,
      changed: changedFromApplicant(snapshot, row).map((field) => ({ field, before: String(snapshot[field] ?? '') })),
    } : null;
    return {
    id: row.id,
    status: row.status,
    values: Object.fromEntries(FIELDS.map((f) => [f, row[f] == null ? '' : String(row[f])])),
    branchId: row.branchId,
    branchName: row.branchName,
    photoFileId: row.photoFileId,
    proposedLoginEmail: row.proposedLoginEmail,
    oldLogin: [row.identity?.username, row.identity?.email].filter(Boolean).join(' / ')
      || (row.viaRegistration ? 'tidak ada (daftar lewat link)' : '—'),
    viaRegistration: row.viaRegistration,
    fixNote: row.fixNote,
    submittedAt: row.submittedAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    needsCompletion: row.needsCompletion,
    applicant,
  };
  });
  return (
    <>
      <PageHeader
        title="Formulir data karyawan"
        description="Data, foto, dan email login baru yang diusulkan. Setuju = email baru berlaku dan karyawan bisa masuk HRIS. Salah = HR memperbaiki."
        actions={<NewBadge feature="/employees/onboarding" />}
      />
      {link.ok && <RegistrationLinkPanel state={link.data} />}
      <OnboardingReviewScreen
        rows={rows}
        today={todayWib()}
        branches={org.branches.filter((b) => b.active).map(({ id, name }) => ({ id, name }))}
        positions={activePositions}
        canDecide={can(actor, 'onboarding.decide')}
        canCorrect={can(actor, 'onboarding.correct')}
      />
    </>
  );
}
