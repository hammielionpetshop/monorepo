import type { CSSProperties } from 'react';
import type { SlipView } from '../server/payslip';
import { PrintSlipButton } from './print-slip-button';
import { SlipDocument } from './slip-document';

/** Kertas selalu terang, juga bila HRIS dipakai dengan tema gelap: token warna terang dipasang ulang di sini. */
const PAPER = {
  colorScheme: 'light', '--color-brand-50': '#fff7ed', '--color-brand-500': '#f97316', '--color-line': '#e5e2dd',
  '--color-ink': '#1c1917', '--color-ink-muted': '#6b665f', '--color-surface': '#ffffff',
} as CSSProperties;

/** Nama berkas PDF tanpa huruf yang ditolak Windows. */
function fileNameOf(slips: SlipView[]): string {
  const [first] = slips;
  const name = slips.length === 1
    ? `Slip Gaji ${first.name} ${first.period.start} sd ${first.period.end}${first.status === 'ESTIMATE' ? ' PERKIRAAN' : ''}`
    : `Slip Gaji ${slips.length} slip ${first.period.start}`;
  return name.replace(/[\\/:*?"<>|]/g, '-');
}

/**
 * GAJ-L32 Pratinjau dan unduh slip: A4 tegak, tiap slip mulai di lembar baru, semua rincian terbuka. Berkas PDF dibuat lewat
 * "Simpan sebagai PDF" di jendela cetak browser (spec L4e §9 butir 4).
 */
export function SlipPrint({ slips, printedAt }: { slips: SlipView[]; printedAt: string }) {
  return (
    <div className="mx-auto max-w-[210mm]">
      <style>{'@page { size: A4 portrait; margin: 14mm; } @media print { .slip-sheet { break-after: page; } .slip-sheet:last-child { break-after: auto; } .slip-sheet li, .slip-sheet thead { break-inside: avoid; } }'}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="text-sm">
          <p className="font-medium">Pratinjau {slips.length > 1 ? `${slips.length} slip` : 'slip'}</p>
          <p className="text-ink-muted">Periksa dulu isinya. Tekan tombol, lalu di &ldquo;Tujuan&rdquo; atau &ldquo;Printer&rdquo; pilih <b>Simpan sebagai PDF</b>.</p>
        </div>
        <PrintSlipButton fileName={fileNameOf(slips)} label="Unduh PDF / Cetak" />
      </div>
      {slips.map((s) => (
        <section key={s.slipId} style={PAPER} className="slip-sheet mb-8 border border-line bg-white p-6 text-black print:mb-0 print:border-0 print:p-0">
          {s.status === 'ESTIMATE' && (
            <p className="mb-3 border-2 border-black px-3 py-1 text-center text-sm font-bold">PERKIRAAN, BELUM FINAL: angka masih bisa berubah sampai slip ditutup</p>
          )}
          <SlipDocument slip={s} printing />
          <p className="mt-6 text-xs">Dicetak {printedAt}{s.status === 'ESTIMATE' ? '' : ` · versi ${s.version}`}</p>
        </section>
      ))}
    </div>
  );
}
