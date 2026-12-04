'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';
import { RED_AGE_DAYS } from '@/modules/inter-branch-debts/rules';

/**
 * Panduan halaman Utang Antar Toko (Finance Tahap 4a). Contoh meniru bagian asli di page.tsx — bila tabel asli diubah,
 * ubah juga contoh ini. Angka contoh saling cocok: sisa awal + utang baru − dibayar = sisa akhir.
 */
const F = { opening: 12_000_000, newDebt: 8_000_000, auto: 9_000_000, manual: 1_000_000, ret: 500_000 };
const CLOSING = F.opening + F.newDebt - F.auto - F.manual - F.ret;
const PAID = F.auto + F.manual + F.ret;

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const th = 'px-2 py-1.5 font-medium';
  const td = 'px-2 py-1.5';
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Spot {...s('total')} className="rounded-lg border border-border bg-card p-2">
          <div className="text-muted-foreground">Total sisa utang semua toko</div>
          <div className="text-lg font-semibold tabular-nums">{rp(CLOSING)}</div>
        </Spot>
        <Spot {...s('month')} className="rounded-md border border-border bg-card px-2 py-1">
          Bulan <strong>Desember 2026</strong> <span className="ml-1 rounded bg-primary px-2 py-0.5 text-white">Tampilkan</span>
        </Spot>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <div className="border-b border-border px-2 py-1 font-semibold">Ringkasan Desember 2026: dari mana sisa utang berubah</div>
        <Spot {...s('sentence')} as="div" className="border-b border-border px-2 py-1.5 text-sm">
          Awal Desember semua toko berutang <strong>{rp(F.opening)}</strong> ke toko lain. Selama Desember ada utang baru <strong>{rp(F.newDebt)}</strong> dan
          sudah dibayar <strong>{rp(PAID)}</strong> (dipotong otomatis dari setoran {rp(F.auto)}), jadi sisanya <strong>{rp(CLOSING)}</strong>.
        </Spot>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="text-muted-foreground">
              <tr className="border-b border-border">
                <th className={`${th} text-left`}>Toko yang berutang</th>
                <th className={`${th} text-right`}>Sisa awal bulan</th>
                <th className={`${th} text-right`}>+ Utang baru</th>
                <th className={`${th} text-right`}>− Dipotong otomatis dari setoran</th>
                <th className={`${th} text-right`}>− Dibayar manual</th>
                <th className={`${th} text-right`}>− Dipotong retur / saldo</th>
                <th className={`${th} text-right`}>= Sisa akhir</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={td}><span className="opacity-50">Toko Contoh</span></td>
                <td className={`${td} text-right tabular-nums`}><Spot {...s('opening')}>{rp(F.opening)}</Spot></td>
                <td className={`${td} text-right tabular-nums`}><Spot {...s('new')}>{rp(F.newDebt)}</Spot></td>
                <td className={`${td} text-right tabular-nums`}><Spot {...s('auto')}>{rp(F.auto)}</Spot></td>
                <td className={`${td} text-right tabular-nums`}><Spot {...s('manual')}>{rp(F.manual)}</Spot></td>
                <td className={`${td} text-right tabular-nums`}><Spot {...s('return')}>{rp(F.ret)}</Spot></td>
                <td className={`${td} text-right font-semibold tabular-nums`}><Spot {...s('closing')}>{rp(CLOSING)}</Spot></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <Spot {...s('age')} as="div" className="rounded-lg border border-border bg-card">
        <div className="border-b border-border px-2 py-1 font-semibold">Per toko yang berutang</div>
        <table className="w-full">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Toko</th><th className={`${th} text-left`}>Ke pemasok</th>
              <th className={`${th} text-right`}>0–7 hari</th><th className={`${th} text-right`}>8–30 hari</th><th className={`${th} text-right`}>&gt; 30 hari</th>
              <th className={`${th} text-left`}>Utang paling lama</th><th className={`${th} text-right`}>Sisa utang</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={td}>Toko Contoh<div className="text-muted-foreground">3 tagihan</div></td>
              <td className={td}>Gudang: {rp(CLOSING)}</td>
              <td className={`${td} text-right tabular-nums`}>{rp(6_000_000)}</td>
              <td className={`${td} text-right tabular-nums`}>{rp(2_500_000)}</td>
              <td className={`${td} text-right tabular-nums text-red-600`}>{rp(1_000_000)}</td>
              <td className={`${td} font-semibold text-red-600`}>1 Nov 2026<div>35 hari</div></td>
              <td className={`${td} text-right font-semibold tabular-nums`}>{rp(CLOSING)}</td>
            </tr>
          </tbody>
        </table>
      </Spot>

      <div className="grid gap-2 sm:grid-cols-3">
        <Spot {...s('trend')} as="div" className="rounded-lg border border-border bg-card p-2">
          <div className="font-semibold">Tren sisa utang per akhir minggu</div>
          <div className="tabular-nums">7 Des {rp(11_000_000)} · 14 Des {rp(10_200_000)} <span className="text-emerald-700">↓</span></div>
        </Spot>
        <Spot {...s('bills')} as="div" className="rounded-lg border border-border bg-card p-2">
          <div className="font-semibold">Tagihan terbuka</div>
          <div>IBT-0123 · Toko Contoh → Gudang · sisa {rp(1_000_000)}</div>
        </Spot>
        <Spot {...s('free')} as="div" className="rounded-lg border border-border bg-card p-2">
          <div className="font-semibold">Setoran bersih, sesudah potong utang</div>
          <div className="tabular-nums">{rp(40_000_000)} − {rp(F.auto)} = {rp(31_000_000)}</div>
        </Spot>
      </div>
    </div>
  );
}

const STEPS: GuideStep[] = [
  {
    focus: 'total',
    title: 'Total sisa utang semua toko',
    body: (
      <>
        <p>Jumlah utang belanja yang <strong>belum lunas</strong> dari semua toko ke toko lain, per hari ini.</p>
        <p>Utang ini lahir saat toko menerima kiriman barang dari toko lain (mis. Gudang atau Toko Pusat) lewat <Menu>Back Office › Pembelian › Transfer Internal</Menu>. Angkanya sama dengan <Menu>Back Office › Pembelian › Hutang Piutang Internal</Menu>.</p>
        <p>Ini <strong>bukan</strong> utang ke supplier luar (itu ada di Hutang Supplier).</p>
      </>
    ),
  },
  {
    focus: 'month',
    title: 'Pilih bulan',
    body: (
      <>
        <p>Pilih bulan lalu tekan <strong>Tampilkan</strong>. Bulan dipakai oleh dua bagian: <strong>Ringkasan bulan</strong> dan <strong>Setoran bersih</strong>.</p>
        <p>Bagian lain (Per toko, Tren, Tagihan terbuka) selalu menunjukkan keadaan <strong>hari ini</strong>.</p>
      </>
    ),
  },
  {
    focus: 'sentence',
    title: 'Kalimat ringkas bulan ini',
    body: (
      <p>Kalau hanya punya waktu sebentar, baca kalimat ini saja. Isinya sama dengan baris Total di tabel bawahnya, ditulis sebagai cerita: berapa utang di awal bulan, berapa yang bertambah, berapa yang dibayar, dan berapa sisanya.</p>
    ),
  },
  {
    focus: 'opening',
    title: 'Sisa awal bulan',
    body: (
      <p>Utang yang belum lunas pada <strong>akhir hari terakhir bulan sebelumnya</strong>. Angka ini sama dengan &quot;Sisa akhir&quot; bulan lalu.</p>
    ),
  },
  {
    focus: 'new',
    title: '+ Utang baru',
    body: (
      <>
        <p>Nilai kiriman barang yang <strong>diterima</strong> toko ini dari toko lain selama bulan ini. Setiap kiriman diterima = satu tagihan baru.</p>
        <p>Asal: <Menu>Back Office › Pembelian › Transfer Internal</Menu> (kiriman yang sudah diterima).</p>
      </>
    ),
  },
  {
    focus: 'auto',
    title: '− Dipotong otomatis dari setoran',
    body: (
      <>
        <p>Saat setoran toko diterima Finance (tunai) atau diverifikasi (QRIS/transfer), sistem <strong>otomatis</strong> memakai sebagian uangnya untuk melunasi utang toko itu, mulai dari utang paling lama.</p>
        <p>Asal: <Menu>Back Office › Shift › Setoran</Menu> (rincian Pelunasan tiap setoran), termasuk pelunasan susulan. Pembatalan setoran ikut mengurangi angka ini.</p>
      </>
    ),
  },
  {
    focus: 'manual',
    title: '− Dibayar manual',
    body: (
      <p>Pembayaran utang yang dicatat tangan lewat tombol Bayar di <Menu>Back Office › Pembelian › Hutang Piutang Internal</Menu>, bukan dari setoran.</p>
    ),
  },
  {
    focus: 'return',
    title: '− Dipotong retur / saldo',
    body: (
      <>
        <p>Utang yang berkurang karena barang <strong>dikembalikan</strong> ke toko pemasok (Retur Internal) atau dipotong dari saldo internal.</p>
        <p>Kalau ada tagihan yang <strong>dihapuskan</strong>, muncul kolom &quot;− Dihapuskan&quot;. Kolom &quot;− Lain-lain&quot; hanya muncul bila ada selisih yang tidak masuk kolom mana pun (mis. bayar melebihi tagihan) — biasanya kosong.</p>
      </>
    ),
  },
  {
    focus: 'closing',
    title: '= Sisa akhir',
    body: (
      <>
        <p>Utang yang belum lunas di akhir bulan (bulan berjalan: sampai hari ini). Hitungannya dari kiri ke kanan:</p>
        <p className="rounded bg-muted px-2 py-1 tabular-nums">{rp(F.opening)} + {rp(F.newDebt)} − {rp(F.auto)} − {rp(F.manual)} − {rp(F.ret)} = <strong>{rp(CLOSING)}</strong></p>
        <p>Sisa akhir yang terus <strong>naik</strong> tiap bulan berarti toko belanja ke toko lain lebih cepat daripada setorannya.</p>
      </>
    ),
  },
  {
    focus: 'age',
    title: 'Per toko yang berutang: umur utang',
    body: (
      <>
        <p>Sisa utang hari ini per toko, dibagi menurut <strong>umur</strong> (berapa hari sejak kiriman diterima): 0–7 hari, 8–30 hari, lebih dari 30 hari.</p>
        <p><span className="text-red-600">Merah</span> = umur lebih dari {RED_AGE_DAYS} hari. Label kuning <span className="rounded bg-amber-100 px-1 text-amber-800">utang lama</span> = utang lahir sebelum 1 Nov 2026; utang lama tidak dipotong otomatis dari setoran, hanya lewat bayar manual atau pelunasan susulan.</p>
        <p>Klik nama toko untuk melihat tagihannya satu per satu.</p>
      </>
    ),
  },
  {
    focus: 'trend',
    title: 'Tren per akhir minggu',
    body: (
      <p>Sisa utang tiap toko pada setiap hari Minggu sejak 1 Nov 2026; kolom terakhir = hari ini. Panah <span className="text-red-600">↑</span> = utang bertambah dari minggu sebelumnya, <span className="text-emerald-700">↓</span> = berkurang.</p>
    ),
  },
  {
    focus: 'bills',
    title: 'Tagihan terbuka',
    body: (
      <>
        <p>Daftar setiap kiriman yang belum lunas: nomor nota, tanggal utang, total, sudah dibayar dengan cara apa, dan sisanya. Pakai kotak <strong>Saring</strong> untuk memilih toko, pemasok, atau umur.</p>
        <p>Klik nomor nota untuk membuka <Menu>Back Office › Pembelian › Hutang Piutang Internal</Menu>.</p>
      </>
    ),
  },
  {
    focus: 'free',
    title: 'Setoran bersih, sesudah potong utang',
    body: (
      <>
        <p>Setoran toko di bulan yang dipilih, dikurangi bagian yang otomatis dipakai melunasi utang ke toko lain. Sisanya = uang setoran yang benar-benar &quot;bebas&quot; untuk perusahaan.</p>
        <p>Setoran bersih <strong>bukan untung</strong>: di dalamnya bercampur modal barang dan untung. Klik &quot;Kenapa bukan laba?&quot; untuk membuka halaman Kenapa Setoran Beda dengan Untung. Hanya setoran yang masuk ke Tempat Uang yang dipegang Finance yang melunasi utang.</p>
      </>
    ),
  },
];

export function DebtsGuide() {
  return <Guide title="Utang Antar Toko" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />;
}
