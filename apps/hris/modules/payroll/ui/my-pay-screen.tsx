import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card } from '@/components/ui/surface';
import type { myPayScreen } from '../server/my-pay';
import type { PayIssue } from '../rules/my-pay';
import { longDate, rupiah } from '../rules/salary';

type Data = NonNullable<Awaited<ReturnType<typeof myPayScreen>>>;
export type MyPayTab = 'ringkasan' | 'upah' | 'bonus' | 'potongan' | 'hitungan';
export const MY_PAY_TABS: { key: MyPayTab; label: string }[] = [
  { key: 'ringkasan', label: 'Ringkasan' }, { key: 'upah', label: 'Upah' }, { key: 'bonus', label: 'Bonus' }, { key: 'potongan', label: 'Potongan' }, { key: 'hitungan', label: 'Hitungan' },
];

const timeFormat = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });

/** Kotak "gaji bisa mundur" (GAJ-108): tidak bisa ditutup, hilang sendiri saat urusannya selesai. */
export function PayIssuesBox({ issues, consequence }: { issues: PayIssue[]; consequence: string }) {
  if (!issues.length) return null;
  return (
    <Alert tone="warn" title="Gaji Anda bisa mundur">
      <ul className="mt-1 space-y-1">
        {issues.map((i) => (
          <li key={i.text} className="flex flex-wrap items-center gap-2">
            <Badge tone={i.who === 'YOU' ? 'danger' : 'info'}>{i.who === 'YOU' ? 'Anda' : 'Kantor'}</Badge>
            <span>{i.text}</span>
            {i.link && <Link className="underline" href={i.link}>Isi sekarang</Link>}
          </li>
        ))}
      </ul>
      <p className="mt-2">{consequence}</p>
    </Alert>
  );
}

const Empty = ({ what }: { what: string }) => <p className="text-sm text-ink-muted">Belum ada {what} di periode ini.</p>;

/** GAJ-L39 Pendapatan Saya (HP): pemilih periode, kotak peringatan, tiga angka, lima tab yang selalu tampil. */
export function MyPayScreen({ data, tab }: { data: Data; tab: MyPayTab }) {
  const base = `/earnings?periode=${data.period.start}`;
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-end gap-2" method="get">
        <select name="periode" defaultValue={data.period.start} className="min-h-11 rounded-md border border-line px-3" aria-label="Periode">
          {data.periods.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
        </select>
        <input type="hidden" name="tab" value={tab} />
        <button type="submit" className={buttonClass({ variant: 'secondary' })}>Tampilkan</button>
      </form>

      <PayIssuesBox issues={data.issues} consequence={data.consequence} />

      {!(tab === 'ringkasan' && data.plan) && <div className="grid grid-cols-3 gap-2">
        <Card className="p-3 sm:p-3">
          <p className="text-xs text-ink-muted">{data.slip?.upToText ? `Pendapatan s.d. ${data.slip.upToText}` : `Pendapatan periode ini${data.head.estimate ? ' (perkiraan)' : ''}`}</p>
          <p className="font-semibold tabular-nums">{rupiah(data.head.income)}</p>
        </Card>
        <Card className="p-3 sm:p-3">
          <p className="text-xs text-ink-muted">Sudah diterima</p>
          <p className="font-semibold tabular-nums">{rupiah(data.head.received)}</p>
        </Card>
        <Card className="p-3 sm:p-3">
          <p className="text-xs text-ink-muted">Belum diterima</p>
          <p className="font-semibold tabular-nums">{rupiah(data.head.pending)}</p>
          {data.head.pending > 0 && data.head.pendingDue && <p className="text-xs text-ink-muted">jatuh bayar {data.head.pendingDue}</p>}
        </Card>
      </div>}

      <nav className="flex flex-wrap gap-1" aria-label="Tab Pendapatan Saya">
        {MY_PAY_TABS.map((t) => (
          <Link key={t.key} href={`${base}&tab=${t.key}`} className={buttonClass({ variant: tab === t.key ? 'secondary' : 'ghost', size: 'sm' })}>{t.label}</Link>
        ))}
      </nav>

      {tab === 'ringkasan' && <SummaryTab data={data} />}
      {tab === 'upah' && <UpahTab data={data} />}
      {tab === 'bonus' && <BonusTab data={data} />}
      {tab === 'potongan' && <DeductionsTab data={data} />}
      {tab === 'hitungan' && <HitunganTab data={data} />}

      {data.closedPeriods.length > 0 && <DownloadMany periods={data.closedPeriods} />}
    </div>
  );
}

function SummaryTab({ data }: { data: Data }) {
  if (data.plan) return <PlanSummary plan={data.plan} claims={data.claims} />;
  if (!data.slip && !data.claims.length && !data.weekly?.rows.length) return <Empty what="pendapatan" />;
  const twoKinds = Boolean(data.weekly?.rows.length);
  return (
    <div className="space-y-2">
      {data.weekly && data.weekly.rows.length > 0 && <WeeklyCard weekly={data.weekly} />}
      {data.slip && (
        <Link href={`/earnings/payslips/${data.slip.id}`} className="block rounded-card border border-line bg-surface p-4 hover:bg-canvas">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">{data.slip.upToText ? `Gaji yang belum Anda terima s.d. ${data.slip.upToText}` : twoKinds ? 'Gaji bulanan (sisa sesudah uang mingguan)' : 'Slip gaji bulanan'} {data.slip.number ?? ''}</p>
            <Badge tone={data.slip.state.key === 'PAID' || data.slip.state.key === 'NO_MONEY' ? 'ok' : data.slip.state.key === 'LATE' || data.slip.state.key === 'HELD' ? 'warn' : 'info'}>{data.slip.state.label}</Badge>
          </div>
          <p className="text-sm text-ink-muted">Periode {data.period.label}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{data.slip.hasSalary ? rupiah(data.slip.net) : '—'}</p>
          <p className="text-sm">{data.slip.state.text}</p>
          {data.slip.upToText && <p className="text-xs text-ink-muted">Upah hari yang sudah berjalan, dikurangi potongan dan uang yang sudah Anda terima. Bertambah setiap hari sampai akhir periode.</p>}
          {data.slip.estimate && <p className="text-xs text-ink-muted">Dihitung pukul {timeFormat.format(new Date(data.computedAt))}. Ketuk untuk melihat rinciannya.</p>}
        </Link>
      )}
      {data.claims.map((c) => (
        <Card key={c.id} className="space-y-1 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">Bayar di luar slip: {c.label}</p>
            <Badge tone={c.paymentText ? 'ok' : 'info'}>{c.status}</Badge>
          </div>
          <p className="font-semibold tabular-nums">{rupiah(c.amount)}</p>
          <p>{c.paymentText ?? 'Belum dibayar.'}</p>
        </Card>
      ))}
    </div>
  );
}

type Plan = NonNullable<Data['plan']>;

const pm = (estimate: boolean) => (estimate ? '± ' : '');
const money = (amount: number | null, estimate: boolean) => (amount == null ? '—' : `${pm(estimate)}${rupiah(amount)}`);

/** Titik di jadwal: penuh = sudah diterima, cincin = berjalan/nanti, kotak = gaji bulanan. */
function PlanDot({ status }: { status: Plan['rows'][number]['status'] }) {
  const cls = status === 'DONE' ? 'rounded-full bg-ok-fg' : status === 'NOW' ? 'rounded-full border-2 border-ok-fg'
    : status === 'WARN' ? 'rounded-full border-2 border-warn-fg' : status === 'MONTHLY' ? 'rounded-sm border-2 border-info-fg' : 'rounded-full border-2 border-line';
  return <span aria-hidden="true" className={`mt-1 size-3 flex-none ${cls}`} />;
}

/**
 * Tampilan Gaji Saya "Opsi A + C" (owner 8 Des 2026): gaji utama + cara bayarnya, yang diterima sebulan (dua bagian),
 * dan jadwal tiap Selasa + gaji bulanan. Angka ± = perkiraan dari rencana kerja.
 */
function PlanSummary({ plan, claims }: { plan: Plan; claims: Data['claims'] }) {
  const monthlyRow = plan.rows.find((r) => r.kind === 'MONTHLY');
  return (
    <div className="space-y-3">
      <section className="space-y-1 rounded-card border border-ok-fg/30 bg-ok-bg p-4 text-ink">
        <p className="flex items-center gap-2 text-sm text-ok-fg">Gaji utama Anda <NewBadge feature="fitur/gaji-saya-sebulan" /></p>
        <p className="text-3xl font-bold leading-tight text-ok-fg tabular-nums">{rupiah(plan.main)} <span className="text-base font-medium">/ bulan</span></p>
        <p className="text-sm">Sebagian dibayar tiap Selasa sebagai uang mingguan: <b>{rupiah(plan.rate)} × hari hadir</b>. Sisanya dibayar {monthlyRow?.date ? `tanggal ${Number(monthlyRow.date.slice(8, 10))}` : 'tanggal 1'}.</p>
      </section>

      <Card className="space-y-1.5 text-sm">
        <p className="font-semibold">Yang Anda terima bulan ini</p>
        <p className="text-ink-muted">Periode {plan.periodText}</p>
        <p className="flex justify-between gap-2"><span>Gaji utama</span><span className="tabular-nums">{rupiah(plan.baseAmount)}</span></p>
        {plan.baseNote && <p className="text-xs text-ink-muted">{plan.baseNote}</p>}
        {plan.income.map((l) => <p key={l.key} className="flex justify-between gap-2"><span>+ {l.label}</span><span className="tabular-nums">{rupiah(l.amount)}</span></p>)}
        {plan.deductions.map((d) => <p key={d.key} className="flex justify-between gap-2"><span>− {d.label}</span><span className="tabular-nums">{rupiah(d.amount)}</span></p>)}
        <p className="flex items-baseline justify-between gap-2 border-t border-line pt-2">
          <b>Diterima dalam sebulan</b><b className="text-xl tabular-nums">{money(plan.total.amount, plan.total.estimate)}</b>
        </p>
        {plan.carried > 0 && <p className="text-xs text-ink-muted">Sisa potongan {rupiah(plan.carried)} dibawa ke slip berikutnya.</p>}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="rounded-md bg-ok-bg p-2.5">
            <p className="text-xs text-ink-muted">① Uang mingguan</p>
            <p className="font-bold tabular-nums">{money(plan.weekly.amount, plan.weekly.estimate)}</p>
            <p className="text-xs text-ink-muted">{plan.weekly.amount == null ? `${rupiah(plan.rate)} × hari hadir` : `${pm(plan.weekly.estimate)}${plan.weekly.days} hari × ${rupiah(plan.rate)}`}, tiap Selasa</p>
          </div>
          <div className="rounded-md bg-info-bg p-2.5">
            <p className="text-xs text-ink-muted">② Gaji bulanan</p>
            <p className="font-bold tabular-nums">{money(plan.monthly.amount, plan.monthly.estimate)}</p>
            <p className="text-xs text-ink-muted">Sisanya{plan.monthly.date ? `, ${longDate(plan.monthly.date)}` : ''}</p>
          </div>
        </div>
      </Card>

      <Card className="text-sm">
        <p className="mb-2 font-semibold">Kapan uangnya diterima</p>
        <ul>
          {plan.rows.map((r) => {
            const href = r.kind === 'MONTHLY' ? `/earnings/payslips/${plan.slipId}` : r.weekStart ? `/earnings/weekly?minggu=${r.weekStart}` : null;
            const body = (
              <span className="flex gap-3 py-2">
                <PlanDot status={r.status} />
                <span className="flex flex-1 flex-col">
                  <span className="flex justify-between gap-2"><b>{r.dateText}</b><span className={r.estimate ? 'tabular-nums' : 'font-semibold tabular-nums'}>{money(r.amount, r.estimate)}</span></span>
                  <span className="text-ink-muted">
                    {r.title}{r.detail ? ` · ${r.detail}` : ''}
                    {r.statusLabel ? <> · <span className={r.status === 'DONE' ? 'font-semibold text-ok-fg' : r.status === 'WARN' ? 'font-semibold text-warn-fg' : ''}>{r.statusLabel}</span></> : null}
                  </span>
                  {r.note && <span className="text-xs text-info-fg">{r.note}</span>}
                </span>
              </span>
            );
            return <li key={r.key} className="border-t border-line">{href ? <Link href={href} className="block hover:bg-canvas">{body}</Link> : body}</li>;
          })}
        </ul>
        <p className="flex justify-between gap-2 border-t-2 border-ink pt-2 font-bold"><span>Jumlah sebulan</span><span className="tabular-nums">{money(plan.total.amount, plan.total.estimate)}</span></p>
      </Card>

      {claims.map((c) => (
        <Card key={c.id} className="space-y-1 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">Bayar di luar slip: {c.label}</p>
            <Badge tone={c.paymentText ? 'ok' : 'info'}>{c.status}</Badge>
          </div>
          <p className="font-semibold tabular-nums">{rupiah(c.amount)}</p>
          <p>{c.paymentText ?? 'Belum dibayar.'}</p>
        </Card>
      ))}

      <p className="px-1 text-xs text-ink-muted">
        Tanda ± = perkiraan bila hadir sesuai jadwal; berubah bila ada hari tidak hadir, bonus, atau potongan baru.
        {plan.unpickedDaysOff > 0 && ` Anda belum memilih ${plan.unpickedDaysOff} hari libur periode ini, jadi perkiraan hari hadir bisa kelebihan.`}
        {plan.unplannable && ' Hari hadir minggu mendatang belum bisa diperkirakan karena absen Anda tidak dihitung lewat HRIS.'}
        {' '}Uang mingguan bukan tambahan gaji, melainkan bagian dari gaji utama yang dibayar lebih dulu. Ketuk satu baris untuk melihat slipnya.
      </p>
    </div>
  );
}

const WEEKLY_TONE = { PAID: 'ok', PENDING: 'info', RUNNING: 'info', LATE: 'warn', IN_MONTHLY: 'info', FORFEITED: 'danger', UNTRACKED: 'warn', NONE: 'info' } as const;

/** Gaji 2 jenis tahap 4: uang mingguan bagian periode ini, per minggu Selasa–Senin, dengan link ke slipnya. */
function WeeklyCard({ weekly }: { weekly: NonNullable<Data['weekly']> }) {
  return (
    <Card className="space-y-2 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="flex items-center gap-2 font-medium">Uang mingguan (dibayar tiap Selasa) <NewBadge feature="fitur/uang-mingguan-saya" /></p>
        <p className="text-ink-muted">Sudah diterima <b className="tabular-nums text-ink">{rupiah(weekly.received)}</b>
          {weekly.coming > 0 && <> · akan dibayar <b className="tabular-nums text-ink">{rupiah(weekly.coming)}</b></>}</p>
      </div>
      <ul className="divide-y divide-line">
        {weekly.rows.map((w) => (
          <li key={w.weekStart}>
            <Link href={`/earnings/weekly?minggu=${w.weekStart}`} className="block py-2 hover:bg-canvas">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span>Kerja {w.label} <Badge tone={WEEKLY_TONE[w.state]}>{w.stateLabel}</Badge></span>
                <span className="font-semibold tabular-nums">{w.days > 0 || w.amount > 0 ? rupiah(w.amount) : '—'}</span>
              </div>
              <p className="text-ink-muted">{w.days > 0 ? `${w.days} hari Hadir. ` : ''}{w.text}{w.split ? ' Minggu ini terbelah dua periode gaji; yang tampil hanya bagian periode ini.' : ''}</p>
              {w.lateNote && <p className="text-info-fg">{w.lateNote}.</p>}
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-muted">Uang mingguan = tarif harian × hari Hadir. Uang mingguan bukan tambahan gaji: ini bagian dari gaji bulan ini yang dibayar lebih dulu.
        Sisanya (sesudah potongan) dibayar sebagai gaji bulanan. Ketuk satu minggu untuk melihat slipnya.</p>
    </Card>
  );
}

function UpahTab({ data }: { data: Data }) {
  if (!data.upah.length) return <Empty what="upah" />;
  const ritase = data.upah.filter((r) => r.trip === 'RITASE');
  const shopping = data.upah.filter((r) => r.trip === 'SHOPPING');
  const tripTotal = [...ritase, ...shopping].reduce((s, r) => s + r.amount, 0);
  return (
    <Card className="text-sm">
      {ritase.length + shopping.length > 0 && (
        <p className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-canvas p-2">
          <span>{ritase.length} ritase, {shopping.length} belanja = <b className="tabular-nums">{rupiah(tripTotal)}</b></span>
          <NewBadge feature="fitur/trip-saya-upah" />
        </p>
      )}
      <ul className="divide-y divide-line">
        {data.upah.map((r, i) => (
          <li key={`${r.date}-${r.label}-${i}`} className="flex flex-wrap justify-between gap-2 py-2">
            <span><span className="text-ink-muted">{longDate(r.date)}</span> · {r.label}{r.note ? <span className="text-ink-muted"> · {r.note}</span> : null}</span>
            <span className="tabular-nums">{rupiah(r.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-muted">Upah ritase dan upah belanja driver/kenek ada di slip mingguan (pilih periode &quot;minggu …&quot; di atas). Rincian per trip juga tampil di Trip Saya.</p>
    </Card>
  );
}

function BonusTab({ data }: { data: Data }) {
  if (!data.bonus.length) return <Empty what="bonus" />;
  return (
    <Card className="text-sm">
      <ul className="divide-y divide-line">
        {data.bonus.map((b) => (
          <li key={b.id} className="flex flex-wrap justify-between gap-2 py-2">
            <span>
              <span className="text-ink-muted">{longDate(b.date)}</span> · {b.label}{b.note ? <span className="text-ink-muted"> · {b.note}</span> : null} <Badge tone="info">{b.status}</Badge>
            </span>
            <span className="tabular-nums">{rupiah(b.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-muted">Hanya bonus Disahkan yang masuk slip.</p>
    </Card>
  );
}

function DeductionsTab({ data }: { data: Data }) {
  if (!data.potongan.length) return <Empty what="potongan" />;
  return (
    <Card className="space-y-2 text-sm">
      <table className="w-full">
        <thead><tr className="text-left text-xs text-ink-muted"><th>Potongan</th><th className="text-right">Nominal</th><th className="text-right">Terpotong</th><th className="text-right">Sisa</th></tr></thead>
        <tbody>
          {data.potongan.map((d) => (
            <tr key={d.key} className="align-top">
              <td className="py-1">
                {d.label}
                {d.objectionLink && (
                  <> · <Link className="underline" href={d.objectionLink}>Ajukan keberatan</Link></>
                )}
              </td>
              <td className="py-1 text-right tabular-nums">{rupiah(d.amount)}</td>
              <td className="py-1 text-right tabular-nums">{rupiah(d.taken)}</td>
              <td className="py-1 text-right tabular-nums">{d.remaining ? rupiah(d.remaining) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.potonganTotals && (
        <p className="border-t border-line pt-2 font-medium">Jumlah terpotong <span className="tabular-nums">{rupiah(data.potonganTotals.taken)}</span>
          {data.potonganTotals.carried > 0 ? <span className="font-normal text-ink-muted"> · sisa {rupiah(data.potonganTotals.carried)} dibawa ke slip berikutnya</span> : null}</p>
      )}
      <Link className="underline" href="/guides/deduction-rules">Lihat aturan urutan potongan</Link>
    </Card>
  );
}

function HitunganTab({ data }: { data: Data }) {
  if (data.noHitungan) return <p className="text-sm text-ink-muted">{data.noHitungan}</p>;
  if (!data.hitungan?.length) return <Empty what="hitungan kehadiran" />;
  return (
    <div className="space-y-2">
      {data.hitungan.map((line) => (
        <Card key={line.key} className="text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">{line.label}</p>
            <span className="font-semibold tabular-nums">{line.key === 'BASE' ? '' : line.sign === 1 ? '+ ' : '− '}{rupiah(line.amount)}</span>
          </div>
          {line.key !== 'BASE' && line.days.length > 0 && (
            <ul className="mt-2 divide-y divide-line">
              {line.days.map((d, i) => (
                <li key={`${d.workDate}-${i}`} className="flex flex-wrap justify-between gap-2 py-1">
                  <span><span className="text-ink-muted">{longDate(d.workDate)}</span> · {d.text}{d.note ? <> <Badge tone="info">{d.note}</Badge></> : null}</span>
                  <span className="tabular-nums">{rupiah(d.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
    </div>
  );
}

/** Unduh beberapa slip tertutup sekaligus (paling banyak 12), lewat halaman cetak A4. */
function DownloadMany({ periods }: { periods: { start: string; label: string; number: string | null }[] }) {
  return (
    <Card className="text-sm">
      <details>
        <summary className="flex cursor-pointer items-center gap-2 font-medium">Unduh beberapa slip <NewBadge feature="fitur/unduh-slip-saya" /></summary>
        <form action="/earnings/print" method="get" target="_blank" className="mt-2 space-y-2">
          <p className="text-ink-muted">Pilih paling banyak 12 slip yang sudah ditutup. Di halaman berikutnya pilih &ldquo;Simpan sebagai PDF&rdquo;.</p>
          <ul className="space-y-1">
            {periods.map((p) => (
              <li key={p.start}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="periode" value={p.start} /> {p.label}{p.number ? ` · ${p.number}` : ''}
                </label>
              </li>
            ))}
          </ul>
          <button type="submit" className={buttonClass({ variant: 'secondary' })}>Unduh terpilih</button>
        </form>
      </details>
    </Card>
  );
}
