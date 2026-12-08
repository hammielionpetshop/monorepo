import Link from 'next/link';
import { rupiah } from '../rules/salary';
import type { settlementSlip } from '../server/settlement';
import { PrintSlipButton } from './print-slip-button';

type Data = NonNullable<Awaited<ReturnType<typeof settlementSlip>>>;

/** Slip pelunasan gaji s.d. tanggal (penggajian tahap 2): A4 tegak; rincian slip saat dibayar. */
export function SettlementSlipView({ name, code, branchName, positionName, range, periodName, days, periodDays, income, alreadyPaid, deducted, amount, lines, paid, cancelled, monthlyPayText, printedAt, back }: Data & {
  back?: { href: string; label: string };
}) {
  const income_ = lines.filter((l) => l.section === 'INCOME');
  const received = lines.filter((l) => l.weekly && l.amount > 0);
  const cuts = lines.filter((l) => l.section === 'DEDUCTION' && !l.weekly && l.amount > 0);
  return (
    <div className="mx-auto max-w-[210mm] bg-white text-black">
      <style>{'@page { size: A4 portrait; margin: 14mm; }'}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link className="text-sm text-brand-700 hover:underline" href={back?.href ?? '/payroll/settle'}>← {back?.label ?? 'Pelunasan Gaji'}</Link>
        <PrintSlipButton />
      </div>
      <section className="border border-line p-6 text-sm print:border-0 print:p-0">
        <h1 className="text-lg font-semibold">Slip Pelunasan Gaji</h1>
        <p>Kerja {range} ({days} dari {periodDays} hari) · bagian gaji {periodName}</p>
        <p className="mt-3"><b>{name}</b> ({code})<br />{positionName} · {branchName}</p>
        {cancelled && <p className="mt-3 font-semibold">DIBATALKAN {cancelled.at} oleh {cancelled.by}: {cancelled.reason}</p>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-black px-4 py-3">
          <span>
            <span className="block font-semibold">Gaji yang diterima</span>
            <span className="text-xs">{paid.moneyDate} · kerja {range}</span>
          </span>
          <b className="text-2xl tabular-nums">{rupiah(amount)}</b>
        </div>
        <table className="mt-4 w-full">
          <tbody>
            <tr className="border-b border-line"><td colSpan={2} className="py-1 font-semibold">Pendapatan</td></tr>
            {income_.map((l, i) => <tr key={`i${i}`} className="border-b border-line align-top"><td className="py-1">{l.label}</td><td className="py-1 text-right tabular-nums">{rupiah(l.amount)}</td></tr>)}
            <tr><td className="py-1 font-semibold">Jumlah pendapatan</td><td className="py-1 text-right font-semibold tabular-nums">{rupiah(income)}</td></tr>
            {received.length > 0 && <tr className="border-b border-line"><td colSpan={2} className="pt-3 font-semibold">Sudah diterima sebelumnya</td></tr>}
            {received.map((l, i) => <tr key={`w${i}`} className="border-b border-line align-top"><td className="py-1">{l.label}{l.text && <div className="text-xs">{l.text}</div>}</td><td className="py-1 text-right tabular-nums">− {rupiah(l.amount)}</td></tr>)}
            {cuts.length > 0 && <tr className="border-b border-line"><td colSpan={2} className="pt-3 font-semibold">Potongan</td></tr>}
            {cuts.map((l, i) => (
              <tr key={`d${i}`} className="border-b border-line align-top">
                <td className="py-1">{l.label}{l.remaining > 0 && <div className="text-xs">Sisa {rupiah(l.remaining)} dipotong di gaji berikutnya.</div>}</td>
                <td className="py-1 text-right tabular-nums">− {rupiah(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td className="pt-3 font-semibold">Diterima sekarang ({rupiah(income)} − {rupiah(alreadyPaid)} − {rupiah(deducted)})</td><td className="pt-3 text-right font-semibold tabular-nums">{rupiah(amount)}</td></tr>
          </tfoot>
        </table>
        <p className="mt-4">Dibayar {paid.moneyDate} lewat {paid.method} dari {paid.place}{paid.accountTail ? ` ke rekening •••${paid.accountTail}` : ''} oleh {paid.by}.</p>
        <p className="mt-2 text-xs">Ini gaji penuh untuk hari kerja di atas. Sisa gaji {periodName} dibayar sebagai gaji bulanan tanggal {monthlyPayText}; slip gaji bulanan mengurangkan jumlah ini sehingga potongan di atas tidak dipotong dua kali.</p>
        <p className="mt-6 text-xs">Dicetak {printedAt}</p>
      </section>
    </div>
  );
}
