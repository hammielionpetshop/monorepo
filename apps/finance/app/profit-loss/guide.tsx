'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';

/**
 * Panduan halaman Untung / Rugi (Finance Tahap 4b, spec docs/work/specs/2026-12-05-finance-panduan-4b-design.md).
 * Contoh meniru tabel di page.tsx — bila tampilan asli diubah, ubah juga contoh ini. Angka contoh saling cocok:
 * penjualan − modal = untung jualan; untung jualan − rusak ± koreksi − total biaya + pemasukan lain = untung bersih.
 */
type Col = { name: string; sales: number; cogs: number; damaged: number; adj: number; payroll: number; rent: number; elec: number; income: number };
const COLS: Col[] = [
  { name: 'Toko A', sales: 60_000_000, cogs: 45_000_000, damaged: 300_000, adj: 0, payroll: 6_000_000, rent: 2_500_000, elec: 700_000, income: 0 },
  { name: 'Toko B', sales: 40_000_000, cogs: 31_000_000, damaged: 200_000, adj: -100_000, payroll: 4_500_000, rent: 2_000_000, elec: 500_000, income: 0 },
  { name: 'Kantor', sales: 0, cogs: 0, damaged: 0, adj: 0, payroll: 3_000_000, rent: 0, elec: 400_000, income: 250_000 },
];
const gross = (c: Col) => c.sales - c.cogs;
const costs = (c: Col) => c.payroll + c.rent + c.elec;
const net = (c: Col) => gross(c) - c.damaged + c.adj - costs(c) + c.income;
const sum = (f: (c: Col) => number) => COLS.reduce((s, c) => s + f(c), 0);
const TOTAL: Col = {
  name: 'Semua toko', sales: sum((c) => c.sales), cogs: sum((c) => c.cogs), damaged: sum((c) => c.damaged), adj: sum((c) => c.adj),
  payroll: sum((c) => c.payroll), rent: sum((c) => c.rent), elec: sum((c) => c.elec), income: sum((c) => c.income),
};
const ALL = [...COLS, TOTAL];

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const td = 'px-2 py-1.5 text-right tabular-nums';
  const row = (id: string, sign: string, label: string, v: (c: Col) => number, opts: { bold?: boolean; indent?: boolean; extra?: string } = {}) => (
    <tr className={`border-b border-border ${opts.bold ? 'font-semibold' : ''}`}>
      <td className={`px-2 py-1.5 ${opts.indent ? 'pl-5' : ''}`}>
        <Spot {...s(id)}>
          {sign && <span className="mr-1 text-muted-foreground">{sign}</span>}{label}
          {opts.extra && <span className="ml-1 text-[11px] font-normal text-muted-foreground">({opts.extra})</span>}
        </Spot>
      </td>
      {ALL.map((c) => (
        <td key={c.name} className={`${td} ${c === TOTAL ? 'bg-muted' : ''}`}>
          <span className={id === 'net' || id === 'gross' ? (v(c) < 0 ? 'text-red-600' : '') : 'text-primary underline decoration-dotted'}>{rp(v(c))}</span>
          {id === 'net' && c.name !== 'Kantor' && <div className="text-[11px] font-normal text-primary">Kenapa setoran beda? →</div>}
        </td>
      ))}
    </tr>
  );
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Spot {...s('flags')} as="div" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-900">
          ⚠️ Slip gaji bulan ini belum ditutup — laba belum final: 3 orang
        </Spot>
        <Spot {...s('filters')} className="rounded-md border border-border bg-card px-2 py-1">
          Bulan <strong>Desember 2026</strong> · Kolom <strong>Semua</strong> <span className="ml-1 rounded bg-primary px-2 py-0.5 text-white">Tampilkan</span>
        </Spot>
      </div>
      <Spot {...s('locked')} as="div" className="rounded-lg border border-emerald-300 bg-emerald-50 p-2 text-emerald-900">
        🔒 November 2026 sudah dikunci oleh Owner. Angka di tabel adalah salinan saat dikunci. <span className="text-primary">Rincian kunci bulan</span>
      </Spot>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[720px]">
          <thead>
            <tr className="border-b border-border">
              <th className="px-2 py-1.5 text-left">Desember 2026</th>
              {COLS.map((c) => (
                <th key={c.name} className="px-2 py-1.5 text-right">
                  {c.name === 'Kantor' ? <Spot {...s('office')}>Kantor</Spot> : <Spot {...s('columns')}>{c.name}</Spot>}
                </th>
              ))}
              <th className="bg-muted px-2 py-1.5 text-right"><Spot {...s('total')}>Semua toko</Spot></th>
            </tr>
          </thead>
          <tbody>
            {row('sales', '', 'Uang penjualan', (c) => c.sales, { extra: 'Penjualan Bersih' })}
            {row('cogs', '−', 'Modal barang yang terjual', (c) => c.cogs, { extra: 'HPP' })}
            {row('gross', '=', 'Untung dari jualan', gross, { bold: true, extra: 'Laba Kotor' })}
            {row('damaged', '−', 'Barang rusak', (c) => c.damaged, { extra: 'Kerugian Persediaan' })}
            {row('adjustment', '±', 'Koreksi modal barang kiriman antar toko', (c) => c.adj, { extra: 'Penyesuaian HPP' })}
            {row('costs', '−', 'Gaji', (c) => c.payroll, { indent: true })}
            {row('costs', '−', 'Sewa tempat', (c) => c.rent, { indent: true })}
            {row('costs', '−', 'Listrik', (c) => c.elec, { indent: true })}
            {row('cost-total', '−', 'Total biaya', costs, { bold: true, extra: 'Beban Operasional' })}
            {row('income', '+', 'Sewa lahan parkir', (c) => c.income, { extra: 'pemasukan di luar jualan' })}
            {row('net', '=', 'Untung bersih', net, { bold: true, extra: 'Laba Bersih' })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const A = COLS[0];

const STEPS: GuideStep[] = [
  {
    focus: 'filters',
    title: 'Pilih bulan dan kolom',
    body: (
      <>
        <p>Halaman ini menjawab satu pertanyaan: <strong>bulan ini untung berapa?</strong> Pilih bulan, lalu tekan Tampilkan. Pilihan <strong>Kolom</strong> dipakai bila ingin melihat satu toko saja.</p>
        <p>Angka dihitung mulai Desember 2026. Untung <strong>bukan</strong> uang di tangan: uang yang benar-benar ada dilihat di Dana Perusahaan dan Uang Masuk &amp; Keluar.</p>
      </>
    ),
  },
  {
    focus: 'columns',
    title: 'Satu kolom = satu toko yang menanggung',
    body: <p>Setiap toko punya kolom sendiri: penjualan toko itu, modal barangnya, dan biaya yang dicatat untuk toko itu. Biaya yang dicatat dengan cabang tertentu masuk ke kolom cabang tersebut.</p>,
  },
  {
    focus: 'office',
    title: 'Kolom Kantor',
    body: <p>Biaya yang dicatat <strong>Bersama</strong> atau tanpa cabang (mis. gaji staf kantor, listrik kantor). Kantor tidak berjualan, jadi baris penjualan dan modal barangnya selalu 0 dan untung bersihnya biasanya minus — itu wajar.</p>,
  },
  {
    focus: 'total',
    title: 'Kolom Semua toko',
    body: (
      <>
        <p>Jumlah semua toko ditambah Kantor: untung bersih seluruh usaha.</p>
        <p>Penjualan ke toko sendiri (mis. Gudang mengirim ke toko) dikeluarkan dari baris penjualan dan modal barang dengan jumlah sama, supaya tidak terhitung dua kali. Untung dari jualan tidak berubah karenanya.</p>
      </>
    ),
  },
  {
    focus: 'sales',
    title: 'Uang penjualan',
    body: (
      <>
        <p>Total nota kasir yang <strong>Selesai</strong> di bulan ini, dikurangi retur penjualan. Dihitung menurut tanggal nota, termasuk nota kredit yang uangnya belum diterima.</p>
        <p>Asal: <Menu>Back Office › Laporan › Laporan Laba Rugi</Menu> — angkanya sama. Klik angka untuk membuka laporan itu.</p>
      </>
    ),
  },
  {
    focus: 'cogs',
    title: 'Modal barang yang terjual',
    body: <p>Harga beli (modal) setiap barang di nota yang terjual bulan ini, dikurangi modal barang yang diretur. Barang yang masih di rak belum dihitung — modalnya baru masuk sini saat terjual. Asal: <Menu>Back Office › Laporan › Laporan Laba Rugi</Menu>.</p>,
  },
  {
    focus: 'gross',
    title: 'Untung dari jualan',
    body: (
      <>
        <p>Uang penjualan dikurangi modal barang yang terjual. Contoh {A.name}:</p>
        <p className="rounded bg-muted px-2 py-1 tabular-nums">{rp(A.sales)} − {rp(A.cogs)} = <strong>{rp(gross(A))}</strong></p>
      </>
    ),
  },
  {
    focus: 'damaged',
    title: 'Barang rusak',
    body: <p>Modal barang rusak, kedaluwarsa, atau hilang yang laporannya <strong>disetujui</strong> bulan ini. Asal: <Menu>Back Office › Inventori › Approval Barang Rusak</Menu> (laporannya di <Menu>Laporan › Barang Rusak</Menu>).</p>,
  },
  {
    focus: 'adjustment',
    title: 'Koreksi modal barang kiriman antar toko',
    body: <p>Muncul bila harga beli kiriman internal dibetulkan (Revisi Harga Beli) sesudah sebagian barangnya terjual. Biasanya kecil atau nol. Plus = modal ternyata lebih murah; minus = modal ternyata lebih mahal.</p>,
  },
  {
    focus: 'costs',
    title: 'Baris biaya',
    body: (
      <>
        <p>Satu baris per jenis biaya. Biaya dihitung untuk <strong>bulannya</strong>, bukan tanggal bayar (sewa Desember yang dibayar 2 Januari tetap masuk Desember). Asal per jenis:</p>
        <ul className="ml-4 list-disc space-y-0.5">
          <li>Kategori biaya (listrik, sewa, dll.): <Menu>Back Office › Keuangan › Pendapatan &amp; Pengeluaran</Menu> dan <Menu>Keuangan › Biaya Rutin</Menu>, ditambah <Menu>Keuangan › Pengeluaran Shift</Menu> yang kategorinya sudah dipasangkan.</li>
          <li>Gaji: slip gaji yang sudah <strong>ditutup</strong> di HRIS (slip bulanan periode 26 bulan lalu s.d. 25).</li>
          <li>Bongkaran: laporan bongkaran di HRIS. Bensin &amp; sewa mobil: Logistik di HRIS.</li>
          <li><strong>Baru (14 Des 2026)</strong>: bensin mobil hanya dicatat di Logistik. Bulan Desember 2026 bisa tampil dua baris Bensin: satu dari Pendapatan &amp; Pengeluaran (catatan lama), satu dari Logistik. Keduanya dijumlahkan dan bukan dobel.</li>
          <li>Penyusutan aset: harga aset dibagi umur pakainya, dicicil per bulan (<Menu>Keuangan › Aset</Menu>). Bukan uang keluar bulan ini.</li>
          <li>Piutang diputihkan: sisa piutang pelanggan yang diputihkan Owner/GM bulan ini (<Menu>Back Office › Laporan Piutang</Menu> › buka pelanggan). Pembatalan pemutihan atau retur atas nota yang diputihkan mengurangi baris ini di bulan kejadiannya. Bukan uang keluar.</li>
        </ul>
        <p>Klik angka biaya untuk melihat daftar catatan asalnya.</p>
      </>
    ),
  },
  {
    focus: 'cost-total',
    title: 'Total biaya',
    body: (
      <p>Jumlah semua baris biaya di atasnya. Contoh {A.name}: <span className="tabular-nums">{rp(A.payroll)} + {rp(A.rent)} + {rp(A.elec)} = <strong>{rp(costs(A))}</strong></span>.</p>
    ),
  },
  {
    focus: 'income',
    title: 'Pemasukan di luar jualan',
    body: <p>Uang masuk yang bukan dari jualan barang, mis. sewa lahan atau untung jual aset. Dicatat di <Menu>Back Office › Keuangan › Pendapatan &amp; Pengeluaran</Menu> dengan kategori jenis pendapatan. Setoran kasir <strong>tidak</strong> dicatat di sini — setoran sudah terhitung di Uang penjualan.</p>,
  },
  {
    focus: 'net',
    title: 'Untung bersih',
    body: (
      <>
        <p>Yang tersisa sesudah modal barang, barang rusak, dan semua biaya. Minus (merah) = rugi. Contoh {A.name}:</p>
        <p className="rounded bg-muted px-2 py-1 tabular-nums">
          {rp(gross(A))} − {rp(A.damaged)} ± {rp(A.adj)} − {rp(costs(A))} + {rp(A.income)} = <strong>{rp(net(A))}</strong>
        </p>
        <p>Tautan <strong>Kenapa setoran beda?</strong> di bawah angka membuka halaman yang menjelaskan mengapa uang setoran toko tidak sama dengan untungnya.</p>
      </>
    ),
  },
  {
    focus: 'flags',
    title: 'Peringatan kuning: angka belum final',
    body: (
      <>
        <p>Muncul bila ada catatan yang belum beres, mis. slip gaji belum ditutup di HRIS (gajinya belum ikut dihitung), Biaya Rutin belum dibayar, mobil sewa belum dibayar, atau catatan yang kategorinya belum jelas jenisnya.</p>
        <p>Selama peringatan ini ada, untung bersih bisa masih berubah. Bereskan di layar asalnya, lalu buka lagi halaman ini.</p>
      </>
    ),
  },
  {
    focus: 'locked',
    title: 'Bulan yang sudah dikunci',
    body: (
      <>
        <p>Sesudah bulan dikunci di <strong>Kunci Bulan</strong>, tabel menampilkan <strong>salinan angka saat dikunci</strong> dan tidak berubah diam-diam.</p>
        <p>Bila sesudahnya ada biaya yang terlewat, dicatat sebagai <strong>Koreksi bulan lalu</strong> di <Menu>Back Office › Keuangan › Pendapatan &amp; Pengeluaran</Menu>. Halaman ini lalu menampilkan kotak biru <strong>Angka berubah sesudah bulan dikunci</strong>: saat dikunci, koreksi, perubahan lain, dan angka sekarang. Untung bulan berjalan tidak ikut berubah.</p>
      </>
    ),
  },
];

export function ProfitLossGuide() {
  return <Guide title="Untung / Rugi" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />;
}
