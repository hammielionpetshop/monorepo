import { backofficeUrl } from '@/lib/access';
import { getSql } from '@/lib/db';
import { bulan, rupiah } from '@/lib/format';
import { gate } from '@/lib/gate';
import { MENU, PageTitle } from '@/lib/terms';
import {
  GROUP_LABEL, loadBridge, TOTAL_KEY, value,
  type Bridge, type BridgeGroup, type Column, type Level,
} from '@/modules/deposit-bridge';
import { todayWib } from '@/modules/money';
import { addMonths, FIRST_MONTH, isMonth } from '@/modules/profit-loss';
import { DepositsVsProfitGuide } from './guide';
import { ORIGIN } from './line-text';

export const dynamic = 'force-dynamic';

/**
 * Kenapa Setoran Beda dengan Untung (Finance Tahap 4a): hitungan sama dengan F2-6c-2, tampilannya disederhanakan —
 * kotak ringkas (beda + 3 sebab terbesar), tabel per kelompok A–D; rincian per baris hanya bila diminta (?rinci=1).
 * Penjelasan "Cara membaca" diganti tombol Panduan + keterangan singkat di bawah nama baris saat rincian dibuka.
 */

const LEVEL_CLASS: Record<Level, string> = { ok: '', yellow: 'bg-amber-100 text-amber-900', red: 'bg-red-100 text-red-800' };
const GROUPS: BridgeGroup[] = ['A', 'B', 'C', 'D'];

function groupValue(b: Bridge, gk: BridgeGroup, key: string): number {
  return b.lines.filter((l) => l.group === gk).reduce((s, l) => s + value(l.values, key), 0);
}

type Query = { bulan?: string; kolom?: string; rinci?: string };

export default async function DepositsVsProfitPage({ searchParams }: { searchParams: Promise<Query> }) {
  const g = await gate();
  if (g.denied) return g.denied;

  const q = await searchParams;
  const thisMonth = todayWib().slice(0, 7);
  let month = q.bulan && isMonth(q.bulan) ? q.bulan : thisMonth;
  if (month < FIRST_MONTH) month = FIRST_MONTH;
  if (month > thisMonth) month = thisMonth;

  const { bridge: b, flags } = await loadBridge(getSql(), month);
  const monthLabel = bulan(`${month}-01`);
  const months: string[] = [];
  for (let m = thisMonth; m >= FIRST_MONTH; m = addMonths(m, -1)) months.push(m);
  const onlyKey = q.kolom && b.columns.some((c) => c.key === q.kolom) ? q.kolom : '';
  const shown = onlyKey ? b.columns.filter((c) => c.key === onlyKey) : b.columns;
  const focus = b.columns.find((c) => c.key === (onlyKey || TOTAL_KEY)) ?? b.columns[b.columns.length - 1];
  const detail = q.rinci === '1';
  const groups = GROUPS.filter((gk) => b.lines.some((l) => l.group === gk));
  const depositsUrl = backofficeUrl('/deposits');
  const cellCls = (c: Column) => `px-3 py-2 text-right ${c.key === TOTAL_KEY ? 'bg-muted' : ''}`;
  const link = (rinci: boolean) => `?bulan=${month}${onlyKey ? `&kolom=${onlyKey}` : ''}${rinci ? '&rinci=1' : ''}`;

  const top = focus
    ? [...b.lines].map((l) => ({ ...l, v: value(l.values, focus.key) })).filter((l) => l.v !== 0)
      .sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, 3)
    : [];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <PageTitle item={MENU.depositsVsProfit} />
            <DepositsVsProfitGuide />
          </div>
          <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
            Untung {monthLabel} dan setoran {monthLabel} hampir tidak pernah sama. Halaman ini menunjukkan <strong>kenapa</strong>:
            mulai dari Untung bersih, ditambah/dikurangi setiap sebab, sampai menjadi Setoran bersih.
          </p>
        </div>
        <form className="flex flex-wrap items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Bulan</span>
            <select name="bulan" defaultValue={month} className="rounded-md border border-border bg-background px-2 py-1.5">
              {months.map((m) => <option key={m} value={m}>{bulan(`${m}-01`)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Toko</span>
            <select name="kolom" defaultValue={onlyKey} className="rounded-md border border-border bg-background px-2 py-1.5">
              <option value="">Semua (berdampingan)</option>
              {b.columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </label>
          {detail && <input type="hidden" name="rinci" value="1" />}
          <button className="rounded-md bg-primary px-3 py-1.5 font-medium text-white">Tampilkan</button>
        </form>
      </div>

      {focus && (
        <section className="mb-5 rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-semibold">Ringkasnya — {focus.name}, {monthLabel}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <div className="text-xs text-muted-foreground">Untung bersih</div>
              <div className="text-lg font-semibold tabular-nums">{rupiah(value(b.net, focus.key))}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Setoran bersih (sesudah potong utang antar toko)</div>
              <div className="text-lg font-semibold tabular-nums">{rupiah(value(b.free, focus.key))}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Beda (setoran − untung)</div>
              <div className="text-lg font-semibold tabular-nums">{rupiah(value(b.free, focus.key) - value(b.net, focus.key))}</div>
            </div>
          </div>
          {top.length > 0 && (
            <div className="mt-3 text-sm">
              <div className="text-xs font-medium text-muted-foreground">Sebab terbesar:</div>
              <ol className="ml-5 list-decimal">
                {top.map((l) => (
                  <li key={l.key}>
                    {l.label}: <strong className="tabular-nums">{rupiah(l.v)}</strong>{' '}
                    <span className="text-xs text-muted-foreground">({l.v > 0 ? 'menambah setoran' : 'mengurangi setoran'})</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <p className="mt-3 text-sm">
            Selisih yang belum ketemu sebabnya:{' '}
            <span className={`rounded px-1.5 py-0.5 font-semibold tabular-nums ${LEVEL_CLASS[b.levels[focus.key]]}`}>{rupiah(value(b.unexplained, focus.key))}</span>
            <span className="ml-1 text-xs text-muted-foreground">
              {b.levels[focus.key] === 'ok' ? '(kecil, wajar)' : b.levels[focus.key] === 'yellow' ? '(perlu dicek)' : '(besar — cek sebelum mengambil kesimpulan)'}
            </span>
          </p>
        </section>
      )}

      {flags.length > 0 && (
        <ul className="mb-5 space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {flags.map((f) => (
            <li key={f.key}>
              ⚠️ {f.label}: {f.count} {f.key === 'open-slips' ? 'orang' : f.key === 'rental-unpaid' ? 'mobil' : 'catatan'}
              {f.amount != null && <> · <span className="tabular-nums">{rupiah(f.amount)}</span></>}
            </li>
          ))}
        </ul>
      )}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          {detail ? 'Rincian per baris ditampilkan.' : `Ditampilkan per kelompok (${groups.length} kelompok).`}
        </span>
        <a href={link(!detail)} className="rounded-md border border-border px-3 py-1 font-medium text-primary hover:bg-muted">
          {detail ? 'Sembunyikan rincian' : `Tampilkan rincian per baris (${b.lines.length} baris)`}
        </a>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="sticky left-0 bg-card px-3 py-2 font-semibold">{monthLabel}</th>
              {shown.map((c) => <th key={c.key} className={`${cellCls(c)} font-semibold`}>{c.name}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border align-top font-semibold">
              <td className="sticky left-0 bg-card px-3 py-2">Untung bersih <span className="text-xs font-normal text-muted-foreground">(dari Untung / Rugi)</span></td>
              {shown.map((c) => (
                <td key={c.key} className={cellCls(c)}>
                  <div className="tabular-nums">{rupiah(value(b.net, c.key))}</div>
                  <a className="text-xs font-normal text-primary hover:underline" href={`/profit-loss?bulan=${month}`}>Untung / Rugi</a>
                </td>
              ))}
            </tr>
            {groups.map((gk) => (
              <GroupRows key={gk} gk={gk} b={b} shown={shown} month={month} detail={detail} cellCls={cellCls} />
            ))}
            <tr className="border-b border-border align-top">
              <td className="sticky left-0 bg-card px-3 py-2 font-medium">± Selisih yang belum ketemu sebabnya</td>
              {shown.map((c) => (
                <td key={c.key} className={cellCls(c)}>
                  <span className={`rounded px-1.5 py-0.5 tabular-nums ${LEVEL_CLASS[b.levels[c.key]]}`}>{rupiah(value(b.unexplained, c.key))}</span>
                </td>
              ))}
            </tr>
            <tr className="align-top font-semibold">
              <td className="sticky left-0 bg-card px-3 py-2">= Setoran bersih <span className="text-xs font-normal text-muted-foreground">(sesudah potong utang antar toko)</span></td>
              {shown.map((c) => (
                <td key={c.key} className={cellCls(c)}>
                  <div className="tabular-nums">{rupiah(value(b.free, c.key))}</div>
                  <a className="text-xs font-normal text-primary hover:underline" href={`/inter-branch-debts?bulan=${month}`}>Utang Antar Toko</a>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {depositsUrl && (
        <p className="mt-3 text-xs text-muted-foreground">
          Sumber setoran: <a className="text-primary hover:underline" href={depositsUrl}>Back Office › Shift › Setoran</a>.
        </p>
      )}
    </div>
  );
}

function GroupRows({ gk, b, shown, month, detail, cellCls }: {
  gk: BridgeGroup; b: Bridge; shown: Column[]; month: string; detail: boolean; cellCls: (c: Column) => string;
}) {
  const lines = b.lines.filter((l) => l.group === gk);
  return (
    <>
      <tr className={`border-b border-border align-top ${detail ? 'bg-muted/40' : ''}`}>
        <td className={`sticky left-0 max-w-sm px-3 py-2 ${detail ? 'bg-muted/40 text-xs font-semibold text-muted-foreground' : 'bg-card'}`}>
          {GROUP_LABEL[gk]}
          {!detail && <div className="text-xs text-muted-foreground">{lines.length} sebab</div>}
        </td>
        {shown.map((c) => (
          <td key={c.key} className={`${cellCls(c)} ${detail ? 'text-xs font-semibold text-muted-foreground' : ''}`}>
            <span className="tabular-nums">{rupiah(groupValue(b, gk, c.key))}</span>
          </td>
        ))}
      </tr>
      {detail && lines.map((l) => (
        <tr key={l.key} className="border-b border-border align-top">
          <td className="sticky left-0 max-w-sm bg-card px-3 py-2 pl-6">
            {l.label}
            <div className="mt-0.5 text-xs text-muted-foreground">{ORIGIN[l.key].meaning}</div>
            <div className="mt-0.5 text-xs text-muted-foreground"><span className="font-medium">Asal angka:</span> {ORIGIN[l.key].origin}</div>
          </td>
          {shown.map((c) => (
            <td key={c.key} className={cellCls(c)}>
              <div className="tabular-nums">{rupiah(value(l.values, c.key))}</div>
              {value(l.values, c.key) !== 0 && (
                <a className="text-xs text-primary hover:underline" href={`/deposits-vs-profit/details?bulan=${month}&kolom=${c.key}&baris=${l.key}`}>Lihat rincian</a>
              )}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
