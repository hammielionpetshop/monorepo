'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';

/**
 * Panduan halaman Cek Uang Fisik (Finance Tahap 4b). Contoh meniru tabel page.tsx — bila tampilan asli diubah, ubah juga
 * contoh ini. Angka contoh: selisih = hasil hitung − menurut catatan.
 */
const ROWS = [
  { date: '31 Des 2026', place: 'Brankas Kantor', kind: 'Tunai', book: 12_500_000, count: 12_500_000, adj: null as string | null },
  { date: '31 Des 2026', place: 'Kas Tunai Toko', kind: 'Tunai', book: 3_400_000, count: 3_250_000, adj: null },
  { date: '31 Des 2026', place: 'Rekening BCA', kind: 'Rekening', book: 48_000_000, count: 48_020_000, adj: 'Selisih kas lebih Rp 20.000' },
];
const variance = (r: (typeof ROWS)[number]) => r.count - r.book;
const SHORT = ROWS.filter((r) => variance(r) < 0).reduce((s, r) => s - variance(r), 0);
const OVER = ROWS.filter((r) => variance(r) > 0).reduce((s, r) => s + variance(r), 0);
const EX = ROWS[1];

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const td = 'px-2 py-1.5';
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Spot {...s('record')} className="text-primary">Catat hitungan di Back Office →</Spot>
        <Spot {...s('filters')} className="rounded-md border border-border bg-card px-2 py-1">
          Bulan <strong>Desember 2026</strong> · Tempat Uang <strong>Semua</strong> <span className="ml-1 rounded bg-primary px-2 py-0.5 text-white">Tampilkan</span>
        </Spot>
      </div>
      <Spot {...s('cards')} as="div" className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-border bg-card p-2"><div className="text-muted-foreground">Hitungan bulan ini</div><div className="font-semibold">{ROWS.length}</div></div>
        <div className="rounded-lg border border-border bg-card p-2"><div className="text-muted-foreground">Jumlah kurang</div><div className="font-semibold tabular-nums text-red-600">{rp(SHORT)}</div></div>
        <div className="rounded-lg border border-border bg-card p-2"><div className="text-muted-foreground">Jumlah lebih</div><div className="font-semibold tabular-nums text-blue-700">{rp(OVER)}</div></div>
      </Spot>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[640px]">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${td} text-left`}>Tanggal</th>
              <th className={`${td} text-left`}><Spot {...s('place')}>Tempat Uang</Spot></th>
              <th className={`${td} text-right`}><Spot {...s('book')}>Menurut catatan</Spot></th>
              <th className={`${td} text-right`}><Spot {...s('count')}>Hasil hitung</Spot></th>
              <th className={`${td} text-right`}><Spot {...s('variance')}>Selisih</Spot></th>
              <th className={`${td} text-left`}><Spot {...s('adjust')}>Koreksi selisih</Spot></th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => {
              const v = variance(r);
              return (
                <tr key={r.place} className="border-b border-border">
                  <td className={td}>{r.date}</td>
                  <td className={td}><span className="font-medium text-primary underline decoration-dotted">{r.place}</span><div className="text-muted-foreground">{r.kind}</div></td>
                  <td className={`${td} text-right tabular-nums`}>{rp(r.book)}</td>
                  <td className={`${td} text-right tabular-nums`}>{rp(r.count)}</td>
                  <td className={`${td} text-right font-semibold tabular-nums ${v < 0 ? 'text-red-600' : v > 0 ? 'text-blue-700' : ''}`}>
                    {v === 0 ? 'cocok' : `${v < 0 ? 'kurang' : 'lebih'} ${rp(Math.abs(v))}`}
                  </td>
                  <td className={td}>
                    {r.adj ? <span className="text-blue-700">{r.adj}</span> : v !== 0 ? <span className="text-primary">Catat penyesuaian di Back Office →</span> : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const STEPS: GuideStep[] = [
  {
    focus: 'record',
    title: 'Hitung uang lalu catat di Back Office',
    body: (
      <>
        <p>Halaman ini menjawab: <strong>uang yang benar-benar ada sama dengan catatan atau tidak?</strong> Hitung uang di brankas/kas tunai, atau lihat saldo di aplikasi bank, lalu catat di <Menu>Back Office › Keuangan › Hitung Kas</Menu> (Owner, GM, Finance).</p>
        <p>Sarannya paling tidak seminggu sekali, dan <strong>wajib pada hari terakhir bulan</strong> untuk setiap brankas &amp; rekening — kalau tidak, Kunci Bulan menandainya &quot;belum beres&quot;.</p>
        <p>Hitungan pertama 17.00 tanggal 4 Des 2026 tidak dicatat di sini, melainkan sebagai <strong>Saldo awal 5 Des</strong> di <Menu>Pengaturan › Tempat Uang</Menu>. Hitung Kas bisa dicatat mulai 5 Des 2026.</p>
      </>
    ),
  },
  {
    focus: 'filters',
    title: 'Pilih bulan dan Tempat Uang',
    body: <p>Tabel memuat semua hitungan di bulan itu. Pilih satu Tempat Uang bila ingin melihat riwayat hitungan satu brankas/rekening saja.</p>,
  },
  {
    focus: 'cards',
    title: 'Ringkasan bulan',
    body: <p>Berapa kali menghitung, jumlah semua <strong>kurang</strong> (uang lebih sedikit dari catatan), dan jumlah semua <strong>lebih</strong>. Contoh: kurang {rp(SHORT)}, lebih {rp(OVER)}.</p>,
  },
  {
    focus: 'place',
    title: 'Tempat Uang',
    body: <p>Brankas atau rekening yang dihitung. Klik namanya untuk membuka <strong>Riwayat masuk-keluar</strong> tempat itu bulan ini — dipakai untuk mencari catatan yang terlupa bila ada selisih.</p>,
  },
  {
    focus: 'book',
    title: 'Menurut catatan',
    body: <p>Uang yang semestinya ada pada akhir hari hitung, dihitung sama seperti halaman Dana Perusahaan: saldo awal + semua uang masuk − semua uang keluar ± pindah dana sampai tanggal itu.</p>,
  },
  {
    focus: 'count',
    title: 'Hasil hitung',
    body: <p>Angka yang diketik saat mencatat di <Menu>Back Office › Keuangan › Hitung Kas</Menu>: uang fisik yang dihitung, atau saldo rekening di aplikasi bank.</p>,
  },
  {
    focus: 'variance',
    title: 'Selisih',
    body: (
      <>
        <p>Hasil hitung dikurangi menurut catatan. Contoh {EX.place}: <span className="tabular-nums">{rp(EX.count)} − {rp(EX.book)} = {rp(variance(EX))}</span> → <span className="font-semibold text-red-600">kurang {rp(-variance(EX))}</span>.</p>
        <p>Sebab yang sering: ada uang keluar/masuk yang belum dicatat, atau dicatat dengan tanggal salah. Bila catatan yang terlupa diketik belakangan dengan tanggal sampai hari hitung, selisih ini ikut berubah sendiri.</p>
      </>
    ),
  },
  {
    focus: 'adjust',
    title: 'Koreksi selisih',
    body: (
      <>
        <p>Bila sebabnya sudah dicari dan tidak ketemu, Owner/GM menekan <strong>Catat penyesuaian di Back Office</strong>. Sesudah itu selisih menjadi cocok dan tercatat sebagai <strong>Selisih kas kurang</strong> atau <strong>Selisih kas lebih</strong>.</p>
        <p>Penyesuaian adalah jalan terakhir — utamakan mencari catatan yang terlupa.</p>
      </>
    ),
  },
];

export function CashCountsGuide() {
  return <Guide title="Cek Uang Fisik" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />;
}
