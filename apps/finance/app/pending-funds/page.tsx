import { backofficeUrl } from '@/lib/access';
import { getSql } from '@/lib/db';
import { rupiah, tanggal } from '@/lib/format';
import { gate } from '@/lib/gate';
import { MENU, PageTitle } from '@/lib/terms';
import { PendingFundsGuide } from './guide';
import { todayWib } from '@/modules/money';
import { AWAITING_FUNDS_DAYS, loadPendingFunds, NONCASH_START, pendingByPlace } from '@/modules/pending-funds';

export const dynamic = 'force-dynamic';

export default async function PendingFundsPage() {
  const g = await gate();
  if (g.denied) return g.denied;

  const today = todayWib();
  const rows = await loadPendingFunds(getSql(), today);
  const board = pendingByPlace(rows, today);
  const link = (() => {
    const href = backofficeUrl('/deposits?tab=noncash');
    return href ? { href, label: 'Setoran › Non-tunai (Back Office)' } : null;
  })();

  return (
    <div>
      <div className="mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <PageTitle item={MENU.pendingFunds} />
          <PendingFundsGuide limitDays={AWAITING_FUNDS_DAYS} startLabel={tanggal(NONCASH_START)} />
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Penjualan non-tunai per <strong>{tanggal(today)}</strong> yang uangnya belum dipastikan masuk rekening, per rekening tujuan.
          <strong> Sudah dicek, belum masuk rekening</strong> = Finance sudah menandai &quot;Dana belum cair&quot;; <strong>belum dicek Finance</strong> = belum diverifikasi.
        </p>
      </div>

      <div className="mb-6 rounded-lg border border-border bg-card p-4">
        <div className="text-xs text-muted-foreground">Total dana non-tunai belum masuk saldo</div>
        <div className="text-2xl font-semibold tabular-nums">{rupiah(board.total)}</div>
        {link && <a href={link.href} className="mt-1 inline-block text-xs font-medium text-primary hover:underline">Buka {link.label} →</a>}
      </div>

      <div className="space-y-6">
        {board.groups.map((grp) => (
          <section key={grp.placeId ?? 'none'} id={`tempat-${grp.placeId ?? 'none'}`} className="overflow-x-auto rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-4 py-2">
              <div>
                <h2 className={`text-sm font-semibold ${grp.placeId == null ? 'text-amber-800' : ''}`}>{grp.placeName}</h2>
                <div className={`text-xs ${grp.overdue ? 'font-semibold text-red-600' : 'text-muted-foreground'}`}>
                  Sudah dicek, belum masuk rekening {rupiah(grp.awaiting.amount)} ({grp.awaiting.count}) · Belum dicek Finance {rupiah(grp.unverified.amount)} ({grp.unverified.count}) ·
                  tertua {tanggal(grp.oldestDate)} ({grp.oldestDays} hari)
                </div>
              </div>
              <div className="text-right">
                <div className="font-semibold tabular-nums">{rupiah(grp.total)}</div>
                {grp.placeId == null && <div className="text-xs text-amber-800">Tautkan metode bayar di Back Office › Pengaturan › Tempat Uang</div>}
              </div>
            </div>
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 text-left font-medium">Tanggal</th>
                  <th className="px-4 py-2 text-left font-medium">Toko / shift</th>
                  <th className="px-4 py-2 text-left font-medium">Metode</th>
                  <th className="px-4 py-2 text-left font-medium">Status</th>
                  <th className="px-4 py-2 text-right font-medium">Angka di kasir</th>
                </tr>
              </thead>
              <tbody>
                {grp.items.map((i) => (
                  <tr key={i.key} className="border-b border-border last:border-0">
                    <td className={`px-4 py-2 ${i.overdue ? 'font-semibold text-red-600' : ''}`}>
                      {tanggal(i.businessDate)} <span className="text-xs">({i.ageDays} hari)</span>
                    </td>
                    <td className="px-4 py-2">{i.branchName} <span className="text-xs text-muted-foreground">{i.shiftNumber != null ? `shift ${i.shiftNumber}` : 'pelunasan piutang BO'}</span></td>
                    <td className="px-4 py-2">{i.paymentMethodName}</td>
                    <td className="px-4 py-2">
                      {i.status === 'AWAITING'
                        ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">Sudah dicek, belum masuk rekening</span>
                        : <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">Belum dicek Finance</span>}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{rupiah(i.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
        {board.groups.length === 0 && <p className="text-sm text-muted-foreground">Semua penjualan non-tunai sudah diverifikasi.</p>}
      </div>
    </div>
  );
}
