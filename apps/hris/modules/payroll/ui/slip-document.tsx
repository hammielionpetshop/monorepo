import type { SlipView } from '../server/payslip';
import { DAY_OFF_GRANT_KIND, WEEKLY_AFTER_PAID_KIND, type SlipLine } from '../rules/payslip';
import { longDate, rupiah } from '../rules/salary';

/**
 * Rincian satu baris (PRI-21): rincian per hari, kalimat, periode asal. Di layar bisa dibuka-tutup; di cetakan/PDF selalu
 * terbuka (owner 1 Jan 2027) supaya karyawan tahu asal tiap pendapatan dan potongan.
 */
function LineDetails({ line, self = false, printing = false }: { line: SlipLine; self?: boolean; printing?: boolean }) {
  const d = line.details;
  if (!d.days?.length && !d.items?.length && !d.text && !line.originPeriod) return null;
  const body = (
    <>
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
      {d.link && !self && !printing && <a className="underline" href={d.link}>Buka catatan asal</a>}
    </>
  );
  if (printing) return <div className="mt-0.5 pl-3 text-xs text-ink-muted">{body}</div>;
  return (
    <details className="mt-1 text-xs text-ink-muted print:hidden">
      <summary className="cursor-pointer">Rincian</summary>
      {body}
    </details>
  );
}

const originText = (l: SlipLine) => (l.originPeriod ? ` (periode ${longDate(l.originPeriod)})` : '');

/** Bentuk slip (GAJ-97): satu bentuk untuk layar kantor, Slip Saya (`self`: tanpa tautan ke layar kantor), dan cetakan. */
export function SlipDocument({ slip, printing = false, self = false, upToText = null }: {
  slip: SlipView; printing?: boolean; self?: boolean;
  /** Slip Saya Perkiraan "sampai hari ini" (owner 7 Des 2026): angka hanya sampai tanggal ini. */
  upToText?: string | null;
}) {
  const estimate = slip.status === 'ESTIMATE';
  const warnings = slip.notes.filter((n) => n.lineKind === DAY_OFF_GRANT_KIND);
  const weeklyNotes = slip.notes.filter((n) => n.lineKind !== DAY_OFF_GRANT_KIND);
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

      {!slip.period.weekly && <MoneySummary slip={slip} estimate={estimate} upToText={upToText} />}

      <section>
        <p className="mb-1 font-semibold">Pendapatan</p>
        <table className="w-full">
          <tbody>
            {slip.income.map((l) => (
              <tr key={l.sourceKey} className="align-top">
                <td className="py-0.5">{l.label}{originText(l)}<LineDetails line={l} self={self} printing={printing} /></td>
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
              <GroupRows key={g.group} group={g} self={self} printing={printing} />
            ))}
            <tr className="border-t border-line font-medium"><td>Jumlah terpotong</td><td /><td className="text-right tabular-nums">{rupiah(slip.totals.taken)}</td><td className="text-right tabular-nums">{slip.totals.carried ? rupiah(slip.totals.carried) : '—'}</td></tr>
          </tbody>
        </table>
      </section>

      <section className="flex justify-between border-y border-line py-2 text-base font-semibold">
        <span>Gaji bersih</span><span className="tabular-nums">{rupiah(slip.totals.net + slip.totals.weekly)}</span>
      </section>

      {warnings.map((n) => (
        <section key={n.sourceKey} className="border-2 border-amber-500 px-3 py-2">
          <p className="font-semibold">{n.label}</p>
          <p className="mt-1 text-xs">{n.details.text}</p>
        </section>
      ))}

      {(slip.weekly.length > 0 || weeklyNotes.length > 0) && <WeeklySection slip={slip} notes={weeklyNotes} estimate={estimate} self={self} printing={printing} />}

      <section className="space-y-1 text-xs text-ink-muted">
        {slip.totals.carried > 0 && <p>Sisa potongan {rupiah(slip.totals.carried)} dibawa ke slip berikutnya.</p>}
        {slip.objectionUntil && <p>Keberatan atas slip ini paling lambat {slip.objectionUntil}.</p>}
        {estimate && <p>Angka perkiraan dihitung dari data terbaru; angka terkunci saat slip ditutup.</p>}
      </section>
    </article>
  );
}

function GroupRows({ group, self, printing }: { group: SlipView['deductions'][number]; self: boolean; printing: boolean }) {
  return (
    <>
      <tr><td colSpan={4} className="pt-2 text-xs font-medium">({group.group}) {group.label}</td></tr>
      {group.lines.map((l) => (
        <tr key={l.sourceKey} className="align-top">
          <td className="py-0.5 pl-3">{l.label}{originText(l)}<LineDetails line={l} self={self} printing={printing} /></td>
          <td className="py-0.5 text-right tabular-nums">{rupiah(l.amount)}</td>
          <td className="py-0.5 text-right tabular-nums">{rupiah(l.taken)}</td>
          <td className="py-0.5 text-right tabular-nums">{l.remaining ? rupiah(l.remaining) : '—'}</td>
        </tr>
      ))}
      {!group.lines.length && <tr><td colSpan={4} className="pl-3 text-xs text-ink-muted">Tidak ada.</td></tr>}
    </>
  );
}

/** Kotak paling atas slip bulanan: kapan uang diterima, berapa, dan dari mana angkanya (permintaan owner 6 Des 2026). */
function MoneySummary({ slip, estimate, upToText = null }: { slip: SlipView; estimate: boolean; upToText?: string | null }) {
  const t = slip.totals;
  const when = slip.payDateText ? `tanggal ${slip.payDateText}` : 'pada tanggal gajian';
  if (upToText) {
    return (
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-brand-600 px-4 py-3 text-white print:border print:border-black print:bg-white print:text-black">
          <span>
            <span className="block font-semibold">Gaji yang belum Anda terima s.d. {upToText}</span>
            <span className="text-xs">bertambah setiap hari kerja sampai akhir periode · dibayar {when}</span>
          </span>
          <b className="text-2xl tabular-nums">{rupiah(t.net)}</b>
        </div>
        <table className="w-full">
          <tbody>
            <tr><td>Pendapatan s.d. {upToText}</td><td className="text-right tabular-nums">{rupiah(t.income)}</td></tr>
            <tr><td>Potongan s.d. {upToText}</td><td className="text-right tabular-nums">− {rupiah(t.taken)}</td></tr>
            {t.weekly > 0 && <tr><td>Sudah diterima lewat uang mingguan (rincian di bawah)</td><td className="text-right tabular-nums">− {rupiah(t.weekly)}</td></tr>}
            <tr className="border-t border-line font-semibold"><td>Belum diterima</td><td className="text-right tabular-nums">{rupiah(t.net)}</td></tr>
          </tbody>
        </table>
        {t.carried > 0 && <p className="text-xs text-ink-muted">Potongan {rupiah(t.carried)} belum tertampung oleh gaji sampai hari ini; dipotong dari gaji hari-hari berikutnya.</p>}
      </section>
    );
  }
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-brand-600 px-4 py-3 text-white print:border print:border-black print:bg-white print:text-black">
        <span>
          <span className="block font-semibold">{t.weekly ? 'Gaji bulanan' : 'Gaji'} yang diterima</span>
          <span className="text-xs">{when}{estimate ? ' · perkiraan, angka bisa berubah sampai slip ditutup' : ''}</span>
        </span>
        <b className="text-2xl tabular-nums">{rupiah(t.net)}</b>
      </div>
      <table className="w-full">
        <tbody>
          <tr><td>Jumlah pendapatan</td><td className="text-right tabular-nums">{rupiah(t.income)}</td></tr>
          <tr><td>Jumlah potongan</td><td className="text-right tabular-nums">− {rupiah(t.taken)}</td></tr>
          <tr className="border-t border-line font-medium"><td>Gaji bersih periode ini</td><td className="text-right tabular-nums">{rupiah(t.net + t.weekly)}</td></tr>
          {t.weekly > 0 && <tr><td>Sudah diterima lewat uang mingguan (rincian di bawah)</td><td className="text-right tabular-nums">− {rupiah(t.weekly)}</td></tr>}
          {t.weekly > 0 && <tr className="border-t border-line font-semibold"><td>Gaji bulanan diterima {when}</td><td className="text-right tabular-nums">{rupiah(t.net)}</td></tr>}
        </tbody>
      </table>
      {t.carried > 0 && <p className="text-xs text-ink-muted">Potongan {rupiah(t.carried)} belum tertampung bulan ini, jadi dipotong di gaji bulan berikutnya.</p>}
    </section>
  );
}

/** Uang mingguan yang sudah diterima + hari kerja yang uangnya ada di gaji bulanan (gaji 2 jenis). */
function WeeklySection({ slip, notes, estimate, self, printing }: { slip: SlipView; notes: SlipLine[]; estimate: boolean; self: boolean; printing: boolean }) {
  const when = slip.payDateText ? `tanggal ${slip.payDateText}` : 'tanggal gajian';
  return (
    <section className="border-l-4 border-brand-500 bg-brand-50 px-3 py-2">
      <p className="mb-1 font-semibold">Gaji bersih dibayar dalam 2 jenis</p>
      <table className="w-full">
        <tbody>
          {slip.weekly.map((l) => (
            <tr key={l.sourceKey} className="align-top">
              <td className="py-0.5">{l.label}, diterima {l.details.date ? longDate(l.details.date) : '-'}<LineDetails line={l} self={self} printing={printing} /></td>
              <td className="py-0.5 text-right tabular-nums">{rupiah(l.taken)}</td>
            </tr>
          ))}
          {slip.weekly.length > 0 && <tr className="border-t border-line"><td>Jumlah uang mingguan sudah diterima</td><td className="text-right tabular-nums">{rupiah(slip.totals.weekly)}</td></tr>}
          <tr className="font-semibold"><td>Gaji bulanan, diterima {when}</td><td className="text-right tabular-nums">{rupiah(slip.totals.net)}</td></tr>
          <tr className="border-t border-line font-semibold"><td>Jumlah = gaji bersih periode ini</td><td className="text-right tabular-nums">{rupiah(slip.totals.net + slip.totals.weekly)}</td></tr>
        </tbody>
      </table>
      {notes.map((n) => (
        <p key={n.sourceKey} className="mt-2 text-xs">
          {n.label}.{' '}
          {n.lineKind === WEEKLY_AFTER_PAID_KIND
            ? `Uangnya (${rupiah(n.amount)}) sudah termasuk di gaji bulanan ini, ${when}; tidak dibayar lagi lewat uang mingguan.`
            : estimate
            ? `Uangnya (${rupiah(n.amount)}) sekarang masih terhitung di gaji bulanan perkiraan ini. Bila dibayar lewat uang mingguan Selasa nanti, gaji bulanan berkurang sebesar itu; bila slip ditutup lebih dulu, uangnya dibayar di gaji bulanan ${when}.`
            : `Uangnya (${rupiah(n.amount)}) sudah termasuk di gaji bulanan ini, ${when}; tidak dibayar lagi lewat uang mingguan.`}
        </p>
      ))}
    </section>
  );
}
