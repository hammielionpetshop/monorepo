import { backofficeUrl } from '@/lib/access';
import { getSql } from '@/lib/db';
import { bulan, rupiah } from '@/lib/format';
import { gate } from '@/lib/gate';
import { MENU, PageTitle } from '@/lib/terms';
import { ProfitLossGuide } from './guide';
import { todayWib } from '@/modules/money';
import {
  addMonths, buildProfitLoss, cell, FIRST_MONTH, isMonth, loadBranches, loadCosts, loadFlags, loadInternalSales, loadSales,
  monthRange, OFFICE_KEY, TOTAL_KEY, type Column, type Line,
} from '@/modules/profit-loss';
import {
  correctionEffect, liveProfitLoss, loadClosings, loadCorrections, netChange, profitLossChanges, restatement, type Change,
} from '@/modules/month-close';

export const dynamic = 'force-dynamic';

/** Istilah resmi kecil di belakang nama baris (Kamus Istilah Finance, bagian C). */
const FORMAL: Record<string, string> = {
  sales: 'Penjualan Bersih', cogs: 'HPP', gross: 'Laba Kotor', damaged: 'Kerugian Persediaan', adjustment: 'Penyesuaian HPP',
  'cost-total': 'Beban Operasional', net: 'Laba Bersih',
};

/** Tujuan klik angka: baris penjualan/modal ke Laporan Laba Rugi Back Office, baris biaya/pendapatan ke daftar catatan asal. */
function cellHref(l: Line, c: Column, month: string): string | null {
  if (['sales', 'cogs', 'gross', 'damaged', 'adjustment'].includes(l.key)) {
    const r = monthRange(month);
    return backofficeUrl(`/reports/profit-loss?startDate=${r.from}&endDate=${r.to}`);
  }
  const row = l.key === 'net' || l.key === 'cost-total' ? 'all' : encodeURIComponent(l.key);
  return `/profit-loss/details?bulan=${month}&kolom=${c.key}&baris=${row}`;
}

export default async function ProfitLossPage({ searchParams }: { searchParams: Promise<{ bulan?: string; kolom?: string }> }) {
  const g = await gate();
  if (g.denied) return g.denied;

  const q = await searchParams;
  const thisMonth = todayWib().slice(0, 7);
  let month = q.bulan && isMonth(q.bulan) ? q.bulan : thisMonth;
  if (month < FIRST_MONTH) month = FIRST_MONTH;
  if (month > thisMonth) month = thisMonth;

  const sql = getSql();
  const closings = await loadClosings(sql);
  const closing = closings.find((c) => c.month === month) ?? null;
  const [branches, sales, costs] = await Promise.all([loadBranches(sql), loadSales(sql, month), loadCosts(sql, month)]);
  const [internalSales, liveFlags] = await Promise.all([loadInternalSales(sql, month, sales), loadFlags(sql, month, costs)]);
  const live = buildProfitLoss({ branches, sales, costs, internalSales });
  // Bulan tertutup: tabel = salinan saat ditutup (spec F2-6f §0 butir 6); angka hidup hanya untuk kotak perubahan.
  const pl = closing ? closing.snapshot.profitLoss : live;
  const flags = closing ? closing.snapshot.flags : liveFlags;
  const changes: Change[] = closing ? profitLossChanges(closing.snapshot.profitLoss, live) : [];
  const corrections = closing ? await loadCorrections(sql, month) : [];
  const restated = closing ? restatement(closing.snapshot.profitLoss, live, corrections) : null;
  // Bulan berjalan: peringatan bila bulan tertutup berubah sesudah ditutup.
  const changedClosed = month === thisMonth
    ? (await Promise.all(closings.map(async (c) => ({ month: c.month, delta: netChange(profitLossChanges(c.snapshot.profitLoss, (await liveProfitLoss(sql, c.month)).profitLoss)) }))))
      .filter((x) => x.delta !== 0)
    : [];
  const monthLabel = bulan(`${month}-01`);
  const months: string[] = [];
  for (let m = thisMonth; m >= FIRST_MONTH; m = addMonths(m, -1)) months.push(m);
  const onlyKey = q.kolom && pl.columns.some((c) => c.key === q.kolom) ? q.kolom : '';
  const shown = onlyKey ? pl.columns.filter((c) => c.key === onlyKey) : pl.columns;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <PageTitle item={MENU.profitLoss} />
            <ProfitLossGuide />
          </div>
          <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
            Untung bersih {monthLabel} per toko yang menanggung. <strong>Kantor</strong> = biaya Bersama / tanpa cabang;{' '}
            <strong>Semua toko</strong> = jumlah toko − Kantor. Ini bukan uang di tangan — untuk itu lihat Dana Perusahaan dan Uang Masuk &amp; Keluar.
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
            <span className="text-xs text-muted-foreground">Kolom</span>
            <select name="kolom" defaultValue={onlyKey} className="rounded-md border border-border bg-background px-2 py-1.5">
              <option value="">Semua</option>
              {pl.columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </label>
          <button className="rounded-md bg-primary px-3 py-1.5 font-medium text-white">Tampilkan</button>
        </form>
      </div>

      {closing && (
        <div className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          🔒 {monthLabel} sudah dikunci{closing.withNotes ? ' dengan catatan' : ''} oleh {closing.closedByName}. Angka di tabel adalah salinan saat dikunci.{' '}
          <a className="font-medium text-primary hover:underline" href={`/month-close?bulan=${month}`}>Rincian kunci bulan</a>
        </div>
      )}
      {closing && restated && (restated.corrections !== 0 || restated.other !== 0 || corrections.length > 0) && (
        <div className="mb-4 rounded-lg border border-blue-300 bg-card text-sm">
          <div className="border-b border-blue-300 bg-blue-50 px-3 py-2 text-blue-900">
            <strong>Angka berubah sesudah bulan dikunci</strong> <span className="text-xs">(penyajian kembali)</span> — untung bersih semua toko {monthLabel} sesudah koreksi. Tabel di bawah tetap angka saat dikunci.
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 px-3 py-2 sm:grid-cols-4">
            {([
              ['Saat dikunci', restated.closed],
              ['Koreksi bulan lalu', restated.corrections],
              ['Perubahan lain', restated.other],
              ['Angka sekarang', restated.restated],
            ] as const).map(([label, v], i) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className={`tabular-nums ${i === 3 ? 'font-semibold' : ''} ${(i === 1 || i === 2) && v !== 0 ? (v < 0 ? 'text-red-600' : 'text-blue-700') : ''}`}>
                  {(i === 1 || i === 2) && v > 0 ? '+' : ''}{v < 0 ? '−' : ''}{rupiah(Math.abs(v))}
                </dd>
              </div>
            ))}
          </dl>
          {corrections.length > 0 && (
            <div className="overflow-x-auto border-t border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="px-3 py-2 font-semibold">Dicatat</th>
                    <th className="px-3 py-2 font-semibold">Cabang</th>
                    <th className="px-3 py-2 font-semibold">Kategori</th>
                    <th className="px-3 py-2 font-semibold">Alasan</th>
                    <th className="px-3 py-2 font-semibold">Oleh</th>
                    <th className="px-3 py-2 text-right font-semibold">Pengaruh ke untung</th>
                  </tr>
                </thead>
                <tbody>
                  {corrections.map((c) => {
                    const effect = correctionEffect(c);
                    return (
                      <tr key={c.id} className="border-b border-border">
                        <td className="px-3 py-2 whitespace-nowrap">{c.occurredOn}</td>
                        <td className="px-3 py-2">{c.branchName}</td>
                        <td className="px-3 py-2">{c.category}</td>
                        <td className="px-3 py-2">{c.reason}</td>
                        <td className="px-3 py-2">{c.createdByName}</td>
                        <td className={`px-3 py-2 text-right tabular-nums ${effect < 0 ? 'text-red-600' : effect > 0 ? 'text-blue-700' : 'text-muted-foreground'}`}>
                          {effect === 0 ? 'tidak masuk untung' : `${effect > 0 ? '+' : '−'}${rupiah(Math.abs(effect))}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="px-3 py-2 text-xs text-muted-foreground">
            Koreksi bulan lalu dicatat di Back Office › Pendapatan &amp; Pengeluaran; uangnya tercatat di bulan dicatat, biayanya di bulan asal.
            Perubahan lain = perubahan sesudah dikunci yang bukan koreksi (mis. nota bulan ini dibatalkan, slip gaji ditutup terlambat).
          </p>
        </div>
      )}
      {changedClosed.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          ⚠️ Bulan yang sudah dikunci berubah sesudah dikunci (untung bersih semua toko):{' '}
          {changedClosed.map((x, i) => (
            <span key={x.month}>
              {i > 0 && ', '}
              <a className="font-medium text-primary hover:underline" href={`/profit-loss?bulan=${x.month}`}>{bulan(`${x.month}-01`)}</a>{' '}
              <span className="tabular-nums">{x.delta > 0 ? '+' : '−'}{rupiah(Math.abs(x.delta))}</span>
            </span>
          ))}. Angka bulan itu disajikan kembali; untung bulan berjalan tidak ikut berubah.
        </div>
      )}

      {flags.length > 0 && (
        <ul className="mb-5 space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {flags.map((f) => (
            <li key={f.key}>
              ⚠️ {f.label}: {f.count} {f.key === 'open-slips' ? 'orang' : f.key === 'rental-unpaid' ? 'mobil' : 'catatan'}
              {f.amount != null && <> · <span className="tabular-nums">{rupiah(f.amount)}</span></>}
              {f.key !== 'open-slips' && f.key !== 'rental-unpaid' && (
                <a className="ml-2 font-medium text-primary hover:underline" href={`/profit-loss/details?bulan=${month}&tanda=${f.key}`}>lihat</a>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="sticky left-0 bg-card px-3 py-2 font-semibold">{monthLabel}</th>
              {shown.map((c) => (
                <th key={c.key} className={`px-3 py-2 text-right font-semibold ${c.key === TOTAL_KEY ? 'bg-muted' : ''}`}>{c.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pl.lines.map((l) => (
              <tr key={l.key} className={`border-b border-border align-top ${l.total ? 'font-semibold' : ''}`}>
                <td className={`sticky left-0 bg-card px-3 py-2 ${l.group && !l.total ? 'pl-6' : ''}`}>
                  {l.sign && <span className="mr-1 text-muted-foreground">{l.sign}</span>}
                  {l.label}
                  {FORMAL[l.key] && <span className="ml-1 text-xs font-normal text-muted-foreground">({FORMAL[l.key]})</span>}
                  {l.kind === 'INCOME' && <span className="ml-1 text-xs font-normal text-muted-foreground">(pemasukan di luar jualan)</span>}
                </td>
                {shown.map((c) => {
                  const v = cell(l, c.key);
                  const href = cellHref(l, c, month);
                  const red = v < 0 && (l.key === 'net' || l.key === 'gross') ? 'text-red-600' : '';
                  return (
                    <td key={c.key} className={`px-3 py-2 text-right ${c.key === TOTAL_KEY ? 'bg-muted' : ''}`}>
                      {href
                        ? <a href={href} title="Lihat asal angka" className={`tabular-nums hover:text-primary hover:underline ${red}`}>{rupiah(v)}</a>
                        : <div className={`tabular-nums ${red}`}>{rupiah(v)}</div>}
                      {l.key === 'net' && c.key !== OFFICE_KEY && (
                        <a className="mt-1 block text-xs font-normal text-primary hover:underline" href={`/deposits-vs-profit?bulan=${month}${c.key === TOTAL_KEY ? '' : `&kolom=${c.key}`}`}>Kenapa setoran beda? →</a>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {closing && changes.length > 0 && (
        <div className="mt-5 overflow-x-auto rounded-lg border border-amber-300 bg-card">
          <div className="border-b border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <strong>Perubahan sesudah dikunci</strong> — rincian per baris: angka sekarang dibanding salinan saat dikunci
            (koreksi bulan lalu, nota dibatalkan, slip gaji ditutup terlambat). Tabel di atas tidak ikut berubah.
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="px-3 py-2 font-semibold">Baris</th>
                <th className="px-3 py-2 font-semibold">Kolom</th>
                <th className="px-3 py-2 text-right font-semibold">Saat dikunci</th>
                <th className="px-3 py-2 text-right font-semibold">Sekarang</th>
                <th className="px-3 py-2 text-right font-semibold">Perubahan</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={`${c.lineKey}-${c.columnKey}`} className="border-b border-border">
                  <td className="px-3 py-2">{c.label}</td>
                  <td className="px-3 py-2">{c.columnName}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupiah(c.closed)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupiah(c.live)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${c.delta < 0 ? 'text-red-600' : 'text-blue-700'}`}>{c.delta > 0 ? '+' : '−'}{rupiah(Math.abs(c.delta))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
