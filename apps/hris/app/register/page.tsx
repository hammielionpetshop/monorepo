import { ThemeToggle } from '@/components/theme-toggle';
import { gatewayUrl } from '@/lib/web-switch';
import { RegistrationScreen, registrationBranches, registrationOpen } from '@/modules/employees';
import { hireLinkApplicant } from '@/modules/recruitment';

export const dynamic = 'force-dynamic';

// Pendaftaran karyawan tanpa akun kasir lewat link berkode (keputusan owner 2026-12-02). Tanpa masuk.
// Pelamar kerja Diterima memakai `?hire=` (link pribadi dari Owner/GM, owner 2026-12-07): formulir terisi dari lamarannya.
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ code?: string; hire?: string }> }) {
  const { code, hire } = await searchParams;
  const applicant = hire ? await hireLinkApplicant(hire) : null;
  const open = !hire && (await registrationOpen(code));
  const loginUrl = (gatewayUrl() ?? '').replace(/^https?:\/\//, '') || 'HRIS';
  return (
    <div className="relative min-h-screen">
      <ThemeToggle className="absolute right-3 top-3" />
      {applicant && hire ? (
        <RegistrationScreen
          hire={{ token: hire, snapshot: applicant.snapshot }}
          branches={await registrationBranches()}
          loginUrl={loginUrl}
        />
      ) : hire ? (
        <main className="flex min-h-screen items-center justify-center p-6">
          <div className="max-w-sm space-y-2 text-center">
            <p className="text-lg font-semibold text-brand-700">HRIS Hammielion</p>
            <p>Link data karyawan ini sudah tidak berlaku.</p>
            <p className="text-sm text-ink-muted">
              Link hanya bisa dipakai sekali dan berlaku 7 hari. Bila data Anda sudah terkirim, tunggu persetujuan Owner/GM.
              Bila belum, minta link baru ke Owner/GM.
            </p>
          </div>
        </main>
      ) : open && code ? (
        <RegistrationScreen code={code} branches={await registrationBranches()} loginUrl={loginUrl} />
      ) : (
        <main className="flex min-h-screen items-center justify-center p-6">
          <div className="max-w-sm space-y-2 text-center">
            <p className="text-lg font-semibold text-brand-700">HRIS Hammielion</p>
            <p>Link pendaftaran tidak berlaku atau pendaftaran sedang ditutup.</p>
            <p className="text-sm text-ink-muted">Minta link terbaru ke Owner/HR. Bila sudah punya akun kasir, cukup masuk ke HRIS.</p>
          </div>
        </main>
      )}
    </div>
  );
}
