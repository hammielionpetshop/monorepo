import Big from 'big.js';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSql } from '@/lib/db';
import { bulan, rupiah, tanggal } from '@/lib/format';
import { gate } from '@/lib/gate';
import { MENU, PageTitle } from '@/lib/terms';
import { debtorSummaries, loadPayables, loadPayments, openDebts } from '@/modules/inter-branch-debts';
import {
  balanceBoard, countFreshness, latestCount, loadCashCounts, loadLines, loadPlaces, loadUnplaced, START_DATE, todayWib,
} from '@/modules/money';
import { liveProfitLoss, loadClosings, overdueMonths } from '@/modules/month-close';
import { loadPendingFunds, pendingByPlace } from '@/modules/pending-funds';
import { addMonths, cell, FIRST_MONTH, TOTAL_KEY, type ProfitLoss } from '@/modules/profit-loss';

export const dynamic = 'force-dynamic';

const sum = (values: number[]) => values.reduce((acc, v) => acc.plus(v), new Big(0)).toNumber();

function lineOf(pl: ProfitLoss, key: string): number {
  const line = pl.lines.find((l) => l.key === key);
  return line ? cell(line, TOTAL_KEY) : 0;
}

type Todo = { text: string; href: string; red?: boolean };

function Box({ no, question, children, href, linkLabel }: { no: number; question: string; children: React.ReactNode; href: string; linkLabel: string }) {
  return (
    <section className="flex flex-col rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">
        <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs text-white">{no}</span>
        {question}
      </h2>
      <div className="mt-3 flex-1">{children}</div>
      <Link href={href} className="mt-3 text-sm font-medium text-primary hover:underline">{linkLabel} →</Link>
    </section>
  );
}

function Big2({ value, negativeRed = true }: { value: number; negativeRed?: boolean }) {
  return <div className={`text-2xl font-semibold tabular-nums ${negativeRed && value < 0 ? 'text-red-600' : ''}`}>{rupiah(value)}</div>;
}

/**
 * Ringkasan (Tahap 2b Finance, keputusan owner 2026-12-04): titik mulai untuk orang awam dan owner yang membaca sebulan
 * sekali. Empat pertanyaan — uang ada berapa, untung berapa, uang yang belum di tangan, yang belum beres — semua angkanya
 * diambil dari rumus halaman masing-masing (tidak ada rumus baru di sini).
 */
export default async function RingkasanPage({ searchParams }: { searchParams: Promise<{ tanggal?: string }> }) {
  const g = await gate();
  if (g.denied) return g.denied;

  // Alamat lama Saldo "/?tanggal=..." (tersimpan/bookmark) → halaman Dana Perusahaan.
  const params = await searchParams;
  if (params.tanggal) redirect(`${MENU.balances.href}?tanggal=${encodeURIComponent(params.tanggal)}`);

  const today = todayWib();
  const to = today < START_DATE ? START_DATE : today;
  const thisMonth = today.slice(0, 7) < FIRST_MONTH ? FIRST_MONTH : today.slice(0, 7);
  const lastMonth = addMonths(thisMonth, -1);

  const sql = getSql();
  const [places, lines, unplaced, pendingRows, counts, closings, current, payables, payments] = await Promise.all([
    loadPlaces(sql), loadLines(sql, to), loadUnplaced(sql, to), loadPendingFunds(sql, today), loadCashCounts(sql, to),
    loadClosings(sql), liveProfitLoss(sql, thisMonth), loadPayables(sql), loadPayments(sql),
  ]);
  const lastClosing = closings.find((c) => c.month === lastMonth) ?? null;
  const last = lastMonth >= FIRST_MONTH ? (lastClosing ? lastClosing.snapshot.profitLoss : (await liveProfitLoss(sql, lastMonth)).profitLoss) : null;

  // 1. Uang yang ada
  const board = balanceBoard(places, lines, to);
  const rows = board.groups.flatMap((gr) => gr.rows);
  const cashTotal = sum(rows.filter((r) => r.place.kind === 'CASH').map((r) => r.balance));
  const bankTotal = sum(rows.filter((r) => r.place.kind === 'BANK').map((r) => r.balance));

  // 2. Untung
  const net = lineOf(current.profitLoss, 'net');
  const sales = lineOf(current.profitLoss, 'sales');

  // 3. Uang yang belum di tangan
  const pending = pendingByPlace(pendingRows, today);
  const debts = openDebts(payables, payments, today);
  const debtSummary = debtorSummaries(debts);
  const unplacedTotal = sum(unplaced.map((u) => u.amount));

  // 4. Yang belum beres — tiap butir menunjuk ke halaman tempat membereskannya.
  const todos: Todo[] = [];
  const noOpening = places.filter((p) => p.isActive && p.opening == null).length;
  if (noOpening) todos.push({ text: `${noOpening} Tempat Uang belum diisi uang awalnya (Back Office › Pengaturan › Tempat Uang) — uangnya dihitung dari 0.`, href: MENU.balances.href, red: true });
  const minus = rows.filter((r) => r.balance < 0);
  if (minus.length) todos.push({ text: `${minus.length} Tempat Uang uangnya minus (${minus.map((r) => r.place.name).join(', ')}) — ada catatan yang salah tempat atau belum dicatat.`, href: MENU.balances.href, red: true });
  const unchecked = places.filter((p) => p.isActive && countFreshness(latestCount(counts, p.id, to)?.countedOn ?? null, to) !== 'FRESH').length;
  if (unchecked) todos.push({ text: `${unchecked} Tempat Uang belum dicek uang fisiknya 7 hari terakhir.`, href: MENU.cashCounts.href });
  if (unplacedTotal) todos.push({ text: `${rupiah(unplacedTotal)} catatan uang belum jelas masuk ke uang mana (belum memilih Tempat Uang).`, href: `${MENU.balances.href}#belum-jelas` });
  const latePending = pending.groups.filter((x) => x.overdue);
  if (latePending.length) todos.push({ text: `QRIS/transfer lebih dari 2 hari belum masuk atau belum dicek Finance di ${latePending.length} rekening.`, href: MENU.pendingFunds.href, red: true });
  const redDebts = debts.filter((d) => d.red);
  if (redDebts.length) todos.push({ text: `${redDebts.length} nota utang antar toko sudah lebih dari 30 hari, sisa ${rupiah(sum(redDebts.map((d) => d.remaining)))}.`, href: MENU.interBranchDebts.href });
  for (const f of current.flags) {
    const unit = f.key === 'open-slips' ? 'orang' : f.key === 'rental-unpaid' ? 'mobil' : 'catatan';
    todos.push({ text: `Untung / Rugi ${bulan(thisMonth)}: ${f.label} (${f.count} ${unit}${f.amount != null ? `, ${rupiah(f.amount)}` : ''}).`, href: `${MENU.profitLoss.href}?bulan=${thisMonth}` });
  }
  const overdue = overdueMonths(closings.map((c) => c.month), today);
  if (overdue.length) todos.push({ text: `Belum dikunci padahal sudah lewat tanggal 10: ${overdue.map((m) => bulan(m)).join(', ')}.`, href: MENU.monthClose.href, red: true });

  return (
    <div>
      <div className="mb-5">
        <PageTitle item={MENU.summary} />
        <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">
          Keadaan uang perusahaan per <strong>{tanggal(today)}</strong>, dalam empat pertanyaan. Mulai dari sini; klik tautan di
          bawah tiap kotak untuk rinciannya.
        </p>
        {today < START_DATE && (
          <p className="mt-2 max-w-3xl rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Finance mulai menghitung uang pada <strong>{tanggal(START_DATE)}</strong> (uang dihitung fisik 4 Desember sore). Sebelum
            tanggal itu angka di bawah hanya uang awal yang sudah diisi.
          </p>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Box no={1} question="Uang perusahaan ada berapa?" href={MENU.balances.href} linkLabel={`Lihat ${MENU.balances.label}`}>
          <Big2 value={board.total} />
          <p className="mt-1 text-xs text-muted-foreground">Semua kas tunai dan rekening, akhir hari {tanggal(to)}. Laci kasir tidak ikut.</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-3"><dt>Uang tunai (brankas & kas)</dt><dd className={`tabular-nums ${cashTotal < 0 ? 'text-red-600' : ''}`}>{rupiah(cashTotal)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Uang di rekening bank</dt><dd className={`tabular-nums ${bankTotal < 0 ? 'text-red-600' : ''}`}>{rupiah(bankTotal)}</dd></div>
          </dl>
        </Box>

        <Box no={2} question={`Untung berapa bulan ini (${bulan(thisMonth)})?`} href={`${MENU.profitLoss.href}?bulan=${thisMonth}`} linkLabel={`Lihat ${MENU.profitLoss.label}`}>
          <Big2 value={net} />
          <p className="mt-1 text-xs text-muted-foreground">
            Untung bersih semua toko sejak tanggal 1 sampai hari ini — sesudah dikurangi modal barang yang terjual, barang rusak, dan
            semua biaya. Minus = rugi. Ini bukan uang di tangan (lihat kotak 1).
          </p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-3"><dt>Uang penjualan bulan ini</dt><dd className="tabular-nums">{rupiah(sales)}</dd></div>
            {last && (
              <div className="flex justify-between gap-3">
                <dt>Untung bersih {bulan(lastMonth)}{lastClosing ? ' (sudah dikunci)' : ' (belum dikunci)'}</dt>
                <dd className={`tabular-nums ${lineOf(last, 'net') < 0 ? 'text-red-600' : ''}`}>{rupiah(lineOf(last, 'net'))}</dd>
              </div>
            )}
          </dl>
          {current.flags.length > 0 && <p className="mt-2 text-xs text-amber-700">Angka bulan ini belum final — lihat kotak 4.</p>}
        </Box>

        <Box no={3} question="Uang yang belum di tangan berapa?" href={MENU.pendingFunds.href} linkLabel={`Lihat ${MENU.pendingFunds.label}`}>
          <Big2 value={pending.total} negativeRed={false} />
          <p className="mt-1 text-xs text-muted-foreground">
            QRIS, transfer, dan debit dari penjualan yang belum dipastikan masuk rekening. Belum ikut kotak 1.
          </p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt>Utang antar toko yang belum lunas</dt>
              <dd className="tabular-nums"><Link href={MENU.interBranchDebts.href} className="hover:text-primary hover:underline">{rupiah(debtSummary.total)}</Link></dd>
            </div>
          </dl>
          <p className="mt-1 text-xs text-muted-foreground">
            Utang antar toko = barang kiriman Gudang yang belum dibayar toko. Uangnya tetap di dalam perusahaan, jadi tidak mengubah
            total uang perusahaan.
          </p>
        </Box>

        <Box no={4} question="Apa yang belum beres?" href={MENU.monthClose.href} linkLabel={`Lihat ${MENU.monthClose.label}`}>
          {todos.length === 0 ? (
            <p className="text-sm text-emerald-700">Tidak ada yang perlu dibereskan saat ini.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {todos.map((t, i) => (
                <li key={i} className="flex gap-2">
                  <span className={t.red ? 'text-red-600' : 'text-amber-600'}>●</span>
                  <Link href={t.href} className="hover:text-primary hover:underline">{t.text}</Link>
                </li>
              ))}
            </ul>
          )}
        </Box>
      </div>
    </div>
  );
}
