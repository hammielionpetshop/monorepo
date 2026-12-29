import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonClass } from '@/components/ui/button';
import { NewBadge } from '@/components/ui/new-badge';
import { cn } from '@/lib/cn';
import { longDate, rupiah } from '../rules/salary';
import { kgText } from '../rules/unloading';
import type { unloadingSlipScreen } from '../server/unloading-pay';
import { PrintSlipButton } from './print-slip-button';

type Slip = NonNullable<Awaited<ReturnType<typeof unloadingSlipScreen>>>['slip'];

function Row({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return <p className={cn('flex items-baseline justify-between gap-3', strong && 'font-semibold')}><span className="min-w-0">{label}</span><span className="shrink-0 text-right tabular-nums">{children}</span></p>;
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return <p className="flex gap-2"><span className="w-20 shrink-0">{label}</span><span>:</span><span className="min-w-0 break-words">{children}</span></p>;
}

const Section = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="space-y-1 border-t border-black/30 px-4 py-3 break-inside-avoid">{title && <p className="text-xs font-semibold tracking-wide">{title}</p>}{children}</div>
);

/** Lembar slip: selalu putih bertulisan hitam (juga di tema gelap) karena menirukan kertas yang dicetak. */
function SlipPaper({ slip }: { slip: Slip }) {
  const { state, cash, payment } = slip;
  return (
    <div className="mx-auto w-full max-w-md border border-black/40 bg-white text-sm text-black">
      <div className="px-4 py-3">
        <p className="text-center font-semibold tracking-widest">HAMMIELION</p>
        <h2 className="mb-3 text-center font-semibold">SLIP UPAH BONGKARAN</h2>
        <Info label="Nomor">{slip.number}{slip.version > 1 ? ` (dikoreksi, versi ${slip.version})` : ''}</Info>
        <Info label="Tanggal">{longDate(slip.workDate)}</Info>
        <Info label="Supplier">{slip.supplierName}</Info>
        <Info label="No. PO">{slip.poNumber ?? 'belum ada'}</Info>
        <Info label="Dibuat">{slip.createdBy}</Info>
      </div>
      <Section title="BARANG">
        {slip.items.map((i) => (
          <div key={i.id}>
            <p>{i.name}</p>
            <Row label={<span className="pl-3">{i.quantity && i.weightKg ? `${kgText(i.quantity)} ${i.uomName ?? ''} × ${kgText(i.weightKg)} kg` : 'barang lain, kg diketik'}</span>}>{kgText(i.lineKg)} kg</Row>
          </div>
        ))}
        <div className="border-t border-dashed border-black/40 pt-1">
          <Row label="Total berat" strong>{kgText(slip.totalKg)} kg</Row>
          <Row label="Tarif per kg">{rupiah(slip.rate)}</Row>
        </div>
      </Section>
      <Section title={`DIBAGI KE ${slip.people.length} ORANG`}>
        {slip.people.map((p) => (
          <div key={p.key}>
            <Row label={`${p.name}${p.casual ? ' (pekerja lepas)' : ''}`}><span className={cn(state.void && 'line-through')}>{rupiah(p.share)}</span></Row>
            {p.offset > 0 && <Row label={<span className="pl-3 text-xs">Potongan lebih bayar sebelumnya</span>}><span className="text-xs">−{rupiah(p.offset)}</span></Row>}
            {!state.void && p.received !== p.share && <Row label={<span className="pl-3 text-xs">{cash?.paid ? 'Sudah diterima' : 'Akan diterima'}</span>}><b className="text-xs">{rupiah(p.received)}</b></Row>}
          </div>
        ))}
      </Section>
      <Section>
        <div className="text-base"><Row label="TOTAL UPAH" strong><span className={cn(state.void && 'line-through')}>{rupiah(slip.totalPay)}</span></Row></div>
        {cash && (cash.amount !== slip.totalPay || state.void) && <Row label={cash.paid ? 'Uang yang sudah diserahkan' : 'Uang yang perlu diserahkan'} strong>{rupiah(cash.amount)}</Row>}
        <Row label="Status" strong>{state.label}</Row>
        {state.note && <p className="text-xs">{state.note}</p>}
        {payment && (
          <div className="pt-1">
            <Info label="Tanggal">{longDate(payment.moneyDate)}</Info>
            <Info label="Dibayar">{payment.by}</Info>
            {payment.source && <Info label="Sumber">{payment.source}</Info>}
          </div>
        )}
      </Section>
      {(slip.topUps.length > 0 || slip.overpaid.length > 0) && (
        <Section title="SESUDAH DIKOREKSI">
          {slip.topUps.map((t, i) => (
            <div key={i}>
              <Row label={`Susulan ${t.paid ? 'sudah dibayar' : 'BELUM DIBAYAR'}`} strong={!t.paid}>{rupiah(t.amount)}</Row>
              <p className="pl-3 text-xs">{t.lines.map((l) => `${l.name} ${rupiah(l.amount)}`).join(', ')}</p>
            </div>
          ))}
          {slip.overpaid.map((o, i) => <Row key={i} label={`Lebih bayar ${o.name}, sisa`}>{rupiah(o.remaining)}</Row>)}
          {slip.overpaid.length > 0 && <p className="text-xs">Lebih bayar dipotong otomatis dari upah bongkaran orang itu berikutnya.</p>}
        </Section>
      )}
    </div>
  );
}

/** Slip Upah Bongkaran di atas Rincian Laporan Bongkaran, beserta tombolnya (spec 2026-12-29). */
export function UnloadingSlipCard({ slip }: { slip: Slip }) {
  const photo = slip.photos[0]?.kind === 'GOODS' ? 'foto barang' : 'foto surat jalan';
  return (
    <section className="space-y-3">
      <SlipPaper slip={slip} />
      <div className="mx-auto flex max-w-md flex-wrap items-center gap-2">
        {slip.canPay && <Link className={buttonClass({})} href={`/payroll/unloading/pay?r=${slip.id}`}>Bayar</Link>}
        {slip.photos.map((p, i) => (
          <a key={p.id} className={buttonClass({ variant: 'secondary' })} href={`/api/unloading/photos/${p.id}`} target="_blank" rel="noreferrer">Lihat {photo}{slip.photos.length > 1 ? ` ${i + 1}` : ''}</a>
        ))}
        <Link className={buttonClass({ variant: 'secondary' })} href={`/payroll/unloading/${slip.id}/slip`}>Cetak / Simpan PDF</Link>
        <NewBadge feature="fitur/slip-bongkaran" />
      </div>
      {slip.payBlocked && <p className="mx-auto max-w-md text-sm text-ink-muted">Tombol Bayar tidak tampil: {slip.payBlocked}</p>}
      {slip.topUps.some((t) => !t.paid) && <p className="mx-auto max-w-md text-sm text-ink-muted">Susulan dibayar Finance lewat Laporan Bongkaran › tab Belum dibayar.</p>}
    </section>
  );
}

/** Halaman cetak slip: A4 tegak, tanpa menu dan tombol di kertas. */
export function UnloadingSlipPrint({ slip }: { slip: Slip }) {
  return (
    <div className="mx-auto max-w-[210mm] bg-white p-4 text-black print:p-0">
      <style>{'@page { size: A4 portrait; margin: 14mm; }'}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link className="text-sm text-brand-700 hover:underline" href={`/payroll/unloading/${slip.id}`}>← Laporan Bongkaran {slip.number}</Link>
        <PrintSlipButton />
      </div>
      <SlipPaper slip={slip} />
      <p className="mx-auto mt-2 max-w-md text-xs">Dicetak {slip.printedAt}</p>
    </div>
  );
}
