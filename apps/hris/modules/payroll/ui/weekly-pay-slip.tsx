import Link from 'next/link';
import { NewBadge } from '@/components/ui/new-badge';
import { rupiah } from '../rules/salary';
import type { myWeeklyPaySlip, weeklyPaySlip } from '../server/weekly-pay';
import { PrintSlipButton } from './print-slip-button';

type Data = NonNullable<Awaited<ReturnType<typeof weeklyPaySlip>>>;
type Month = NonNullable<Awaited<ReturnType<typeof myWeeklyPaySlip>>>['month'];

/** Slip uang mingguan (gaji 2 jenis tahap 2): A4 tegak; baris dipecah per periode gaji bila minggu melewati tanggal 25/26. */
export function WeeklyPaySlipView({ name, code, branchName, positionName, week, lines, days, amount, paid, printedAt, inMonthly, forfeited, back, formula, grid, month }: Data & {
  /** Link kembali: layar Uang Mingguan (kantor) atau Pendapatan Saya (karyawan sendiri). */
  back?: { href: string; label: string };
  /** Hubungan dengan gaji sebulan: hanya slip milik sendiri. */
  month?: Month;
}) {
  return (
    <div className="mx-auto max-w-[210mm] bg-white text-black">
      <style>{'@page { size: A4 portrait; margin: 14mm; }'}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link className="text-sm text-brand-700 hover:underline" href={back?.href ?? `/payroll/weekly-pay?minggu=${week.start}`}>← {back?.label ?? 'Uang Mingguan'}</Link>
        <PrintSlipButton />
      </div>
      <section className="border border-line p-6 text-sm print:border-0 print:p-0">
        <h1 className="text-lg font-semibold">Slip Uang Mingguan</h1>
        <p>{week.label} · dibayar {week.payDayText}</p>
        <p className="mt-3"><b>{name}</b> ({code})<br />{positionName} · {branchName}</p>
        <div className="mt-3 rounded-md border border-black px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span>
              <span className="block font-semibold">Uang mingguan {paid ? 'diterima' : 'akan diterima'}</span>
              <span className="text-xs">{paid ? paid.moneyDate : `Selasa, ${week.payDayText}`} · kerja {week.label}</span>
            </span>
            <b className="text-2xl tabular-nums">{rupiah(amount)}</b>
          </div>
          {formula && <p className="mt-1 text-base">= <b>{formula}</b></p>}
        </div>
        <div className="mt-3">
          <p className="mb-1 font-semibold">Tanggal hadir ({days} hari) {grid.some((g) => g.tag) && <span className="print:hidden"><NewBadge feature="fitur/slip-hari-dibetulkan" /> </span>}<span className="text-xs font-normal">· dicoret = tidak hadir{grid.some((g) => g.tag) ? ' · bergaris tepi = hadir, uangnya tidak di slip ini (lihat keterangan)' : ''}</span></p>
          <ul className="grid grid-cols-4 gap-1 text-center text-xs sm:grid-cols-7">
            {grid.map((g) => (
              <li key={g.date} className={g.state === 'PRESENT' ? 'rounded bg-ok-bg py-1 font-medium text-ok-fg print:border print:border-black' : g.state === 'LATE_DAY' ? 'rounded border border-info-fg bg-info-bg py-1 font-medium text-info-fg print:border-dashed print:border-black' : g.state === 'ABSENT' ? 'rounded bg-canvas py-1 text-ink-muted line-through' : 'rounded border border-dashed border-line py-1 text-ink-muted'}>
                {g.text}{g.tag && <span className="block text-[10px] leading-tight">{g.tag}</span>}
              </li>
            ))}
          </ul>
        </div>
        <table className="mt-4 w-full">
          <thead className="text-left"><tr className="border-b border-line"><th className="py-1">Tanggal</th><th className="py-1">Hari Hadir</th><th className="py-1">Tarif harian</th><th className="py-1 text-right">Jumlah</th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.from} className="border-b border-line align-top">
                <td className="py-1">{l.range}<div className="text-xs">bagian gaji {l.periodName}</div></td>
                <td className="py-1">{l.days} hari</td>
                <td className="py-1">{rupiah(l.dailyRate)}</td>
                <td className="py-1 text-right tabular-nums">{rupiah(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td className="py-1 font-semibold">Jumlah</td><td className="py-1">{days} hari</td><td /><td className="py-1 text-right font-semibold tabular-nums">{rupiah(amount)}</td></tr></tfoot>
        </table>
        <p className="mt-4">
          {forfeited ? <>Tidak dibayar: berhenti tanpa pemberitahuan (uang mingguan hangus).</> : paid ? <>Dibayar {paid.moneyDate}, {paid.method}{paid.accountTail ? ` ke rekening •••${paid.accountTail}` : ''} oleh {paid.by}.</> : <>Belum dibayar (angka masih bisa berubah mengikuti absen).</>}
        </p>
        {inMonthly.map((t) => <p key={t} className="mt-2 rounded-md border border-info-fg bg-info-bg px-3 py-2 text-sm text-ink print:border-black">{t}</p>)}
        {month ? (
          <div className="mt-3 border-t border-line pt-2">
            <p className="font-semibold">Hubungan dengan gaji sebulan</p>
            {month.main != null && <p className="flex justify-between gap-2"><span>Gaji utama Anda ({month.periodName})</span><span className="tabular-nums">{rupiah(month.main)}</span></p>}
            <p className="flex justify-between gap-2"><span>Uang mingguan sejauh ini</span><span className="tabular-nums">{rupiah(month.soFar)}</span></p>
            <p className="mt-1 text-xs">Uang mingguan bagian dari gaji sebulan, bukan tambahan. Potongan dan bonus dihitung di gaji bulanan. Sisa gaji dibayar <b>{month.payDateText}</b> (lihat slip gaji bulanan).</p>
          </div>
        ) : (
          <p className="mt-2 text-xs">Uang mingguan adalah bagian dari gaji bulan itu, tidak ada potongan di slip ini. Semua potongan diambil dari gaji bulanan; sisa gaji dibayar sebagai gaji bulanan tanggal 1 (lihat slip gaji bulanan).</p>
        )}
        <p className="mt-6 text-xs">Dicetak {printedAt}</p>
      </section>
    </div>
  );
}
