import { ThemeToggle } from '@/components/theme-toggle';
import { ApplyScreen, publicPosting } from '@/modules/recruitment';

export const dynamic = 'force-dynamic';

// Halaman lamaran kerja umum lewat link/QR, tanpa masuk (permintaan owner 2026-12-07).
export default async function ApplyPage() {
  const { posting, open } = await publicPosting();
  return (
    <div className="relative min-h-screen">
      <ThemeToggle className="absolute right-3 top-3" />
      <main className="mx-auto max-w-xl p-4 pt-12">
        <ApplyScreen posting={posting} open={open} />
      </main>
    </div>
  );
}
