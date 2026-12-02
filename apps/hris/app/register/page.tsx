import { ThemeToggle } from '@/components/theme-toggle';
import { gatewayUrl } from '@/lib/web-switch';
import { RegistrationScreen, registrationBranches, registrationOpen } from '@/modules/employees';

export const dynamic = 'force-dynamic';

// Pendaftaran karyawan tanpa akun kasir lewat link berkode (keputusan owner 2026-12-02). Tanpa masuk.
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const open = await registrationOpen(code);
  return (
    <div className="relative min-h-screen">
      <ThemeToggle className="absolute right-3 top-3" />
      {open && code ? (
        <RegistrationScreen
          code={code}
          branches={await registrationBranches()}
          loginUrl={(gatewayUrl() ?? '').replace(/^https?:\/\//, '') || 'HRIS'}
        />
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
