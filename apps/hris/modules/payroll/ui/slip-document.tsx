import type { SlipView } from '../server/payslip';
import type { SlipLine } from '../rules/payslip';
import { longDate, rupiah } from '../rules/salary';

/** Rincian satu baris (PRI-21): rincian per hari, kalimat, periode asal. Layar kantor saja; cetakan tidak membukanya. */
function LineDetails({ line, self = false }: { line: SlipLine; self?: boolean }) {
  const d = line.details;
  if (!d.days?.length && !d.items?.length && !d.text && !line.originPeriod) return null;
  return (
    <details className="mt-1 text-xs text-ink-muted print:hidden">
      <summary className="cursor-pointer">Rincian</summary>
      {line.originPeriod && <p>Periode asal {longDate(line.originPeriod)}.</p>}
      {d.text && <p>{d.text}</p>}
      {d.days?.length ? (
        <ul className="mt-1 space-y-0.5">
          {d.days.map((day, i) => (
            <li key={`${day.workDate}-${i}`}>{longDate(day.workDate)}: {day.text} · {rupiah(day.amount)}{day.note ? ` (${day.note})` : ''}</li>
          ))}
        </ul>
      ) : null}
      {d.items?.length ? (
        <ul className="mt-1 space-y-0.5">
          {d.items.map((item, i) => (
            <li key={`${item.name}-${i}`}>
              {item.name}: {item.qty > 0 ? 'lebih' : 'kurang'} {Math.abs(item.qty)}{item.unit ? ` ${item.unit}` : ''} · {item.value > 0 ? '+' : '−'}{rupiah(Math.abs(item.value))}
            </li>
          ))}
        </ul>
      ) : null}
      {d.link && !self && <a className="underline" href={d.link}>Buka catatan asal</a>}
    </details>
  );
}

const originText = (l: SlipLine) => (l.originPeriod ? ` (periode ${longDate(l.originPeriod)})` : '');

/** Bentuk slip (GAJ-97): satu bentuk untuk layar kantor, Slip Saya (`self`: tanpa tautan ke layar kantor), dan cetakan. */
export function SlipDocument({ slip, printing = false, self = false }: { slip: SlipView; printing?: boolean; self?: boolean }) {
  const estimate = slip.status === 'ESTIMATE';
  return (
    <article className="space-y-4 text-sm">
      <header className="flex flex-wrap justify-between gap-3 border-b border-line pb-3">
        <div>
          <p className="text-base font-semibold">{printing ? 'Slip Gaji' : 'Slip gaji'} {slip.number ?? ''}</p>
          <p>{slip.name} · {slip.positionName} · {slip.branchName}</p>
          <p>Periode {slip.period.label}</p>
        </div>
        <div className="text-right">
          <p className="font-medium">{estimate ? 'Perkiraan, belum final' : slip.statusLabel}{slip.version > 1 ? ` · versi ${slip.version}` : ''}</p>
          {slip.closedAt && <p>Ditutup {slip.closedAt}{slip.closedBy ? ` oleh ${slip.closedBy}` : ''}</p>}
        </div>
      </header>

      <section>
        <p className="mb-1 font-semibold">Pendapatan</p>
        <table className="w-full">
          <tbody>
            {slip.income.map((l) => (
              <tr key={l.sourceKey} className="align-top">
                <td className="py-0.5">{l.label}{originText(l)}<LineDetails line={l} self={self} /></td>
                <td className="py-0.5 text-right tabular-nums">{rupiah(l.amount)}</td>
              </tr>
            ))}
            {!slip.income.length && <tr><td className="text-ink-muted">Tidak ada.</td><td /></tr>}
            <tr className="border-t border-line font-medium"><td>Jumlah pendapatan</td><td className="text-right tabular-nums">{rupiah(slip.totals.income)}</td></tr>
          </tbody>
        </table>
      </section>

      <section>
        <p className="mb-1 font-semibold">Potongan</p>
        <table className="w-full">
          <thead><tr className="text-left text-xs text-ink-muted"><th>Potongan</th><th className="text-right">Nominal</th><th className="text-right">Terpotong</th><th className="text-right">Sisa dibawa</th></tr></thead>
          <tbody>
            {slip.deductions.map((g) => (
              <GroupRows key={g.group} group={g} self={self} />
            ))}
            <tr className="border-t border-line font-medium"><td>Jumlah terpotong</td><td /><td className="text-right tabular-nums">{rupiah(slip.totals.taken)}</td><td className="text-right tabular-nums">{slip.totals.carried ? rupiah(slip.totals.carried) : '—'}</td></tr>
          </tbody>
        </table>
      </section>

      {slip.weekly.length ? (
        <>
          <section className="flex justify-between border-y border-line py-2 text-base font-semibold">
            <span>Gaji bersih</span><span className="tabular-nums">{rupiah(slip.totals.net + slip.totals.weekly)}</span>
          </section>
          <section className="border-l-4 border-brand-500 bg-brand-50 px-3 py-2">
            <p className="mb-1 font-semibold">Gaji bersih dibayar dalam 2 jenis</p>
            <table className="w-full">
              <tbody>
                {slip.weekly.map((l) => (
                  <tr key={l.sourceKey} className="align-top">
                    <td className="py-0.5 pl-3">{l.label}{l.details.date ? <span className="text-ink-muted"> (dibayar {longDate(l.details.date)})</span> : null}<LineDetails line={l} self={self} /></td>
                    <td className="py-0.5 text-right tabular-nums">{rupiah(l.taken)}</td>
                  </tr>
                ))}
                <tr className="border-t border-line"><td>Jumlah uang mingguan sudah diterima</td><td className="text-right tabular-nums">{rupiah(slip.totals.weekly)}</td></tr>
                <tr className="font-semibold"><td>Gaji bulanan dibayar dengan slip ini</td><td className="text-right tabular-nums">{rupiah(slip.totals.net)}</td></tr>
              </tbody>
            </table>
          </section>
        </>
      ) : (
        <section className="flex justify-between border-y border-line py-2 text-base font-semibold">
          <span>Gaji bersih</span><span className="tabular-nums">{rupiah(slip.totals.net)}</span>
        </section>
      )}

      <section className="space-y-1 text-xs text-ink-muted">
        {slip.totals.carried > 0 && <p>Sisa potongan {rupiah(slip.totals.carried)} dibawa ke slip berikutnya.</p>}
        {slip.objectionUntil && <p>Keberatan atas slip ini paling lambat {slip.objectionUntil}.</p>}
        {estimate && <p>Angka perkiraan dihitung dari data terbaru; angka terkunci saat slip ditutup.</p>}
        {!slip.period.weekly && slip.weekly.length > 0 && <p>Hari kerja periode ini yang belum dibayar mingguan saat slip ditutup ikut gaji bulanan, tidak dibayar mingguan lagi.</p>}
      </section>
    </article>
  );
}

function GroupRows({ group, self }: { group: SlipView['deductions'][number]; self: boolean }) {
  return (
    <>
      <tr><td colSpan={4} className="pt-2 text-xs font-medium">({group.group}) {group.label}</td></tr>
      {group.lines.map((l) => (
        <tr key={l.sourceKey} className="align-top">
          <td className="py-0.5 pl-3">{l.label}{originText(l)}<LineDetails line={l} self={self} /></td>
          <td className="py-0.5 text-right tabular-nums">{rupiah(l.amount)}</td>
          <td className="py-0.5 text-right tabular-nums">{rupiah(l.taken)}</td>
          <td className="py-0.5 text-right tabular-nums">{l.remaining ? rupiah(l.remaining) : '—'}</td>
        </tr>
      ))}
      {!group.lines.length && <tr><td colSpan={4} className="pl-3 text-xs text-ink-muted">Tidak ada.</td></tr>}
    </>
  );
}
