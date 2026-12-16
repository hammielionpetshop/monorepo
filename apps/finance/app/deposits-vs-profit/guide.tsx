'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';
import { GROUP_LABEL, RED_RATIO, YELLOW_MIN, YELLOW_RATIO } from '@/modules/deposit-bridge/rules';

/**
 * Panduan halaman Kenapa Setoran Beda dengan Untung (Finance Tahap 4a). Contoh meniru tampilan ringkas di page.tsx —
 * bila tampilan asli diubah, ubah juga contoh ini. Angka contoh saling cocok:
 * untung + A + B + C + D + selisih = setoran bersih.
 */
const NET = 10_000_000;
const G = { A: 30_000_000, B: 4_000_000, C: -3_500_000, D: 500_000 };
const UNEXPLAINED = 100_000;
const FREE = NET + G.A + G.B + G.C + G.D + UNEXPLAINED;

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const td = 'px-2 py-1.5';
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Spot {...s('summary')} as="div" className="rounded-lg border border-border bg-card p-2">
          <div className="font-semibold">Ringkasnya — Semua toko, Desember 2026</div>
          <div className="mt-1 flex gap-4 tabular-nums">
            <span>Untung bersih <strong>{rp(NET)}</strong></span>
            <span>Setoran bersih <strong>{rp(FREE)}</strong></span>
            <span>Beda <strong>{rp(FREE - NET)}</strong></span>
          </div>
          <Spot {...s('causes')} as="div" className="mt-1">
            Sebab terbesar: 1. Modal barang yang terjual … <strong>{rp(38_000_000)}</strong> (menambah setoran) · 2. Bayar utang belanja ke toko lain … <strong>{rp(-8_000_000)}</strong> (mengurangi setoran)
          </Spot>
        </Spot>
        <Spot {...s('filters')} className="rounded-md border border-border bg-card px-2 py-1">
          Bulan <strong>Desember 2026</strong> · Toko <strong>Semua</strong> <span className="ml-1 rounded bg-primary px-2 py-0.5 text-white">Tampilkan</span>
        </Spot>
      </div>
      <div className="flex justify-end">
        <Spot {...s('toggle')} className="rounded-md border border-border px-2 py-0.5 font-medium text-primary">Tampilkan rincian per baris (12 baris)</Spot>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[560px]">
          <thead><tr className="border-b border-border"><th className={`${td} text-left`}>Desember 2026</th><th className={`${td} bg-muted text-right`}>Semua toko</th></tr></thead>
          <tbody>
            <tr className="border-b border-border font-semibold">
              <td className={td}><Spot {...s('net')}>Untung bersih (dari Untung / Rugi)</Spot></td>
              <td className={`${td} bg-muted text-right tabular-nums`}>{rp(NET)}</td>
            </tr>
            {(['A', 'B', 'C', 'D'] as const).map((k) => (
              <tr key={k} className="border-b border-border">
                <td className={td}><Spot {...s(`g${k}`)}>{GROUP_LABEL[k]}</Spot></td>
                <td className={`${td} bg-muted text-right tabular-nums`}>{rp(G[k])}</td>
              </tr>
            ))}
            <tr className="border-b border-border">
              <td className={td}><Spot {...s('unexplained')}>± Selisih yang belum ketemu sebabnya</Spot></td>
              <td className={`${td} bg-muted text-right tabular-nums`}>{rp(UNEXPLAINED)}</td>
            </tr>
            <tr className="font-semibold">
              <td className={td}><Spot {...s('free')}>= Setoran bersih (sesudah potong utang antar toko)</Spot></td>
              <td className={`${td} bg-muted text-right tabular-nums`}>{rp(FREE)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Spot {...s('flags')} as="div" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-900">
        ⚠️ Slip gaji bulan ini belum ditutup — laba belum final: 3 orang
      </Spot>
    </div>
  );
}

const STEPS: GuideStep[] = [
  {
    focus: 'summary',
    title: 'Ringkasnya: untung, setoran, dan bedanya',
    body: (
      <>
        <p><strong>Untung bersih</strong> = hasil jualan dikurangi modal barang dan semua biaya (halaman Untung / Rugi).</p>
        <p><strong>Setoran bersih</strong> = uang setoran toko yang sampai ke Finance, sesudah dipotong otomatis untuk membayar utang belanja ke toko lain (halaman Utang Antar Toko).</p>
        <p>Keduanya hampir tidak pernah sama, dan itu <strong>wajar</strong>. Contoh paling mudah: modal barang mengurangi untung, tetapi uang beli barangnya tidak diambil dari setoran — dibayar Finance langsung ke supplier.</p>
      </>
    ),
  },
  {
    focus: 'causes',
    title: 'Sebab terbesar',
    body: (
      <p>Tiga sebab dengan angka paling besar bulan ini. Biasanya cukup membaca tiga ini untuk paham kenapa setoran jauh berbeda dari untung. Plus = membuat setoran lebih besar dari untung; minus = membuat setoran lebih kecil.</p>
    ),
  },
  {
    focus: 'filters',
    title: 'Pilih bulan dan toko',
    body: (
      <>
        <p>Pilih bulan, lalu pilih satu toko atau <strong>Semua</strong>. Kotak Ringkasnya memakai toko yang dipilih; kalau Semua, kotak memakai kolom Semua toko.</p>
        <p>Untung dihitung menurut <strong>tanggal nota</strong>; setoran menurut <strong>tanggal uang disetor</strong>. Karena itu bulan yang belum dikunci (Kunci Bulan) masih bisa berubah.</p>
      </>
    ),
  },
  {
    focus: 'net',
    title: 'Baris paling atas: Untung bersih',
    body: <p>Titik mulai. Angkanya diambil apa adanya dari halaman <strong>Untung / Rugi</strong> bulan yang sama — tidak dihitung ulang. Klik tulisan &quot;Untung / Rugi&quot; di bawah angka untuk membukanya.</p>,
  },
  {
    focus: 'gA',
    title: 'Kelompok A: barang',
    body: (
      <>
        <p>Modal barang yang terjual dan barang rusak mengurangi untung, tetapi uangnya <strong>tidak</strong> keluar dari setoran → ditambahkan kembali (plus).</p>
        <p>Sebaliknya, sebagian setoran otomatis dipotong untuk membayar utang belanja ke Gudang/Toko Pusat → dikurangi (minus). Asal: <Menu>Back Office › Shift › Setoran</Menu> (rincian Pelunasan).</p>
      </>
    ),
  },
  {
    focus: 'gB',
    title: 'Kelompok B: biaya & pemasukan yang tidak lewat setoran',
    body: (
      <p>Gaji, bongkaran, bensin, sewa mobil, Biaya Rutin, dan penyusutan aset mengurangi untung, tetapi dibayar dari brankas/rekening, bukan dari laci kasir → ditambahkan kembali. Pemasukan di luar jualan menambah untung tetapi tidak lewat setoran → dikurangi.</p>
    ),
  },
  {
    focus: 'gC',
    title: 'Kelompok C: uang penjualan yang belum (atau lebih dulu) disetor',
    body: (
      <>
        <p>Penjualan yang uangnya belum sampai: nota kredit (piutang pelanggan), penjualan ke toko sendiri, QRIS/transfer yang belum dicek Finance, tunai shift yang belum disetor, uang driver yang diserahkan Finance ke toko tetapi belum diterima kasirnya (baru 16 Des 2026), Pengeluaran Kasir yang diambil dari laci, serta selisih kas shift.</p>
        <p>Plus bila uang bulan lalu baru disetor bulan ini, atau pelanggan melunasi piutang lama. Asal: <Menu>Back Office › Shift › Riwayat Shift</Menu> dan <Menu>Back Office › Shift › Setoran</Menu>.</p>
      </>
    ),
  },
  {
    focus: 'gD',
    title: 'Kelompok D: utang antar toko & titipan bayar',
    body: (
      <p>Uang setoran toko lain yang dipakai melunasi utangnya ke toko ini lalu diteruskan (mis. Toko → Toko Pusat → Gudang), dan pelunasan susulan utang lama. Menambah setoran bersih tanpa ada penjualan di toko ini.</p>
    ),
  },
  {
    focus: 'toggle',
    title: 'Tampilkan rincian per baris',
    body: (
      <>
        <p>Awalnya tabel hanya menampilkan <strong>jumlah per kelompok</strong> A–D supaya mudah dibaca. Tekan tombol ini untuk membuka setiap sebab satu per satu, lengkap dengan arti dan asal angkanya.</p>
        <p>Di tampilan rincian, klik <strong>Lihat rincian</strong> di bawah angka untuk melihat daftar catatan asalnya (nota, setoran, slip gaji, dll.) beserta tautan ke layar asalnya.</p>
      </>
    ),
  },
  {
    focus: 'unexplained',
    title: 'Selisih yang belum ketemu sebabnya',
    body: (
      <>
        <p>Bagian setoran yang tidak dijelaskan oleh sebab mana pun. Ditampilkan terbuka, tidak disembunyikan. Hitungannya: Setoran bersih − (Untung bersih + semua kelompok A–D).</p>
        <p><span className="rounded bg-amber-100 px-1 text-amber-900">Kuning</span> bila lebih dari {rp(YELLOW_MIN)} dan lebih dari {YELLOW_RATIO * 100}% uang penjualan; <span className="rounded bg-red-100 px-1 text-red-800">merah</span> bila lebih dari {RED_RATIO * 100}%.</p>
        <p>Sebab yang sering: shift dibuka bulan lalu dan ditutup bulan ini, nota dibatalkan sesudah shift ditutup, setoran dikoreksi bulan berikutnya, pembulatan. Bila besar, buka rincian kelompok C dan bandingkan dengan <Menu>Back Office › Shift › Setoran</Menu>.</p>
      </>
    ),
  },
  {
    focus: 'free',
    title: 'Baris paling bawah: Setoran bersih',
    body: (
      <>
        <p>Titik akhir. Angkanya sama dengan bagian &quot;Setoran bersih&quot; di halaman <strong>Utang Antar Toko</strong>. Hitungannya dari atas ke bawah:</p>
        <p className="rounded bg-muted px-2 py-1 tabular-nums">{rp(NET)} + {rp(G.A)} + {rp(G.B)} + ({rp(G.C)}) + {rp(G.D)} + {rp(UNEXPLAINED)} = <strong>{rp(FREE)}</strong></p>
        <p>Setoran bersih <strong>bukan untung</strong>: di dalamnya masih bercampur uang modal barang.</p>
      </>
    ),
  },
  {
    focus: 'flags',
    title: 'Peringatan kuning: data belum lengkap',
    body: <p>Muncul bila ada catatan yang belum selesai: slip gaji belum ditutup (HRIS), sewa mobil belum dibayar (Logistik), atau setoran/QRIS bulan ini belum semua disetor dan diverifikasi. Selama belum beres, angka untung dan sebab-sebabnya belum final.</p>,
  },
];

export function DepositsVsProfitGuide() {
  return <Guide title="Kenapa Setoran Beda dengan Untung" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />;
}
