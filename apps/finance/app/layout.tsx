import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { gatewayUrl } from '@/lib/access';
import { MENU_ORDER } from '@/lib/terms';
import { RequiredGuard } from '@/components/required-guard';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hammielion — Finance (staging)',
  description: 'Analisa uang Hammielion Petshop: Ringkasan, Dana Perusahaan, Uang Masuk & Keluar, Untung / Rugi, Kenapa Setoran Beda dengan Untung, Utang Antar Toko, QRIS & Transfer Belum Masuk, Cek Uang Fisik, dan Kunci Bulan. Hanya membaca, kecuali mengunci bulan.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Web Finance hanya untuk Owner/GM yang selalu punya POS juga, jadi tombol Pindah web selalu berguna (spec F2-7a §4).
  const switchUrl = gatewayUrl('/?dari=finance');
  return (
    <html lang="id">
      <body className="antialiased">
        <RequiredGuard />
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <span className="font-semibold">
              Finance <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">staging · membaca (+ kunci bulan)</span>
            </span>
            <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {MENU_ORDER.map((m) => (
                <Link key={m.href} href={m.href} className="hover:text-primary">{m.label}</Link>
              ))}
            </nav>
            {switchUrl && (
              <a href={switchUrl} className="ml-auto rounded-md border border-border px-3 py-1 text-sm hover:bg-muted">Pindah web</a>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
