'use client';

import type { ReactNode } from 'react';
import { Guide, Menu, Spot, type GuideStep } from '@/components/guide';
import { rupiah } from '../rules/salary';

// Panduan Laporan Bongkaran (spec 2026-12-29). Role dan akibat dicek ke kode: unloading.create/pay (migrasi hris 0036), po.manage/po.approve (backoffice).

const Fake = ({ children, main }: { children: ReactNode; main?: boolean }) => (
  <span className={main ? 'inline-block rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white' : 'inline-block rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium'}>{children}</span>
);
const Line = ({ left, right }: { left: ReactNode; right: ReactNode }) => <p className="flex justify-between gap-3"><span>{left}</span><span className="tabular-nums">{right}</span></p>;
const Who = ({ children }: { children: ReactNode }) => <p><b>Yang mengerjakan:</b> {children}</p>;

/** Fungsi, bukan konstanta: JSX di tingkat modul ikut dijalankan setiap kali modul payroll dimuat (juga oleh tes server). */
const guideSteps = (): GuideStep[] => [
  {
    focus: 'new', title: 'Barang datang: buat laporan baru', body: (
      <>
        <Who>Kepala Gudang (Pemilik dan GM juga bisa).</Who>
        <p>Letak: <Menu>HRIS › Kantor › Penggajian › Gajian Pekerja Lepas &amp; Bongkar Muat › tab Bongkaran › tombol Laporan baru</Menu>, atau lewat <Menu>Logistik › Laporan Bongkaran › tombol Laporan baru</Menu>. Halamannya sama. Buat di hari barang dibongkar.</p>
        <p>Pilih tanggal kerja dan supplier. Lalu pilih <b>Barang datang dulu</b> bila PO belum ada, atau <b>Dari PO yang ada</b> bila kantor sudah membuat PO. PO (Purchase Order) adalah catatan pesanan barang ke supplier.</p>
        <p>Bila muncul tulisan <b>Supplier ini masih punya PO yang menunggu barang</b>, tekan <b>Pilih</b> di PO yang barangnya datang. Bila memang barang lain, centang <b>Bukan dari PO di atas</b>. Ini mencegah satu kiriman tercatat dua kali.</p>
        <p><b>Baru (29 Desember 2026):</b> dulu tidak ada peringatan PO dan menunya hanya di Penggajian, sekarang ada peringatan dan menunya juga ada di Logistik.</p>
      </>
    ),
  },
  {
    focus: 'items', title: 'Isi barang dan orang yang membongkar', body: (
      <>
        <Who>Kepala Gudang.</Who>
        <p>Cari barangnya, lalu isi jumlahnya sesuai surat jalan. <b>Tidak ada kotak harga</b>: harga diisi kantor.</p>
        <p>Pilih semua orang yang ikut membongkar. Upah = total kg × tarif per kg, dibagi rata oleh sistem.</p>
      </>
    ),
  },
  {
    focus: 'photo', title: 'Foto surat jalan, periksa, lalu simpan', body: (
      <>
        <Who>Kepala Gudang.</Who>
        <p>Tekan <b>Ambil dari kamera</b> atau <b>Pilih dari galeri</b> untuk foto surat jalan supplier. Tidak ada surat jalan? Centang <b>Tidak ada surat jalan</b>, foto barangnya, lalu tulis alasannya.</p>
        <p>Tekan <b>Lanjut</b>, periksa ringkasannya, lalu tahan tombol <b>Simpan</b>.</p>
        <p><b>Baru (29 Desember 2026):</b> dulu di HP foto hanya bisa dari kamera, sekarang bisa juga dari galeri.</p>
        <p><b>Akibatnya:</b> Finance diberi tahu ada upah yang siap dibayar. Untuk Barang datang dulu, Draft PO tanpa harga dibuat di Back Office. Stok belum bertambah.</p>
        <p>Bila di daftar tertulis <b>Gagal kirim ke kasir</b> atau <b>Belum terkirim ke kasir</b>, buka laporannya lalu tekan tombol kirim di kotak <b>PO di kasir</b>. Bila tidak ada surat jalan, Draft PO baru dibuat sesudah Pemilik atau GM menekan <b>Setujui buat Draft PO</b>.</p>
        <p><b>Baru (29 Desember 2026):</b> dulu gagal kirim hanya terlihat di dalam laporan, sekarang ada tandanya di daftar. Pembuat laporan, Pemilik, dan GM juga diberi tahu. Pemilik dan GM juga diberi tahu bila ada laporan tanpa surat jalan yang menunggu.</p>
      </>
    ),
  },
  {
    focus: 'price', title: 'Periksa PO dan isi harga', body: (
      <>
        <Who>Pemilik. Di sistem, GM dan Manager juga bisa mengubah isi Draft.</Who>
        <p>Letak: <Menu>Back Office › Purchase Orders › tab Rencana</Menu>, lalu klik nomor PO. Angka di menu Purchase Orders ikut menghitung Draft dari bongkaran.</p>
        <p>Cocokkan barang dengan surat jalan, isi <b>Harga Beli</b> semua barang, lalu tekan <b>Simpan isi Draft</b>.</p>
        <p><b>Baru (29 Desember 2026):</b> dulu harga boleh kosong, sekarang wajib diisi sebelum PO dari bongkaran disetujui.</p>
      </>
    ),
  },
  {
    focus: 'approve', title: 'Setujui PO', body: (
      <>
        <Who>Pemilik. GM bisa untuk PO di bawah {rupiah(5_000_000)}.</Who>
        <p>Di halaman PO yang sama, tekan <b>Setujui PO</b>. PO pindah ke tab <b>Disetujui</b>.</p>
        <p>Bila muncul <b>Isi Harga Beli dulu</b>, kembali ke langkah sebelumnya dan lengkapi harganya.</p>
        <p><b>Akibatnya:</b> stok baru bertambah sesudah barangnya diterima di PO itu, bukan saat disetujui.</p>
      </>
    ),
  },
  {
    focus: 'slip', title: 'Buka slip dan periksa jumlahnya', body: (
      <>
        <Who>Finance.</Who>
        <p>Letak: <Menu>HRIS › Kantor › Penggajian › Gajian Pekerja Lepas &amp; Bongkar Muat › tab Bongkaran › Belum dibayar</Menu>, lalu klik nomor laporan. Slip tampil paling atas.</p>
        <p>Cocokkan barang dan kg dengan surat jalan. Jumlah bagian semua orang harus sama dengan <b>TOTAL UPAH</b>. Bila ada yang janggal, tekan <b>Tanyakan dulu</b> di bawah slip.</p>
        <p>Bila ada tulisan <b>Potongan lebih bayar</b>, orang itu pernah menerima upah bongkaran terlalu banyak. Serahkan sebesar <b>Akan diterima</b>.</p>
        <p><b>Baru (29 Desember 2026):</b> dulu hanya ada rincian panjang, sekarang ada slip ringkas di atasnya.</p>
      </>
    ),
  },
  {
    focus: 'pay', title: 'Bayar', body: (
      <>
        <Who>Finance (Pemilik dan GM juga bisa). Finance tidak bisa membayar laporan yang ia buat atau ikuti sendiri.</Who>
        <p><b>Kebiasaan kerja:</b> uang bongkar diberikan sesudah PO beres. Sistem tidak menahannya, jadi periksa sendiri dulu.</p>
        <p>Tekan <b>Bayar</b> di bawah slip. Periksa, pilih sumber uang dan tanggal uang, lalu tahan tombol <b>Bayar</b>.</p>
        <p><b>Akibatnya:</b> saldo sumber uang di web Finance berkurang, dan peserta yang punya akun diberi tahu. Mereka bisa melapor dalam 3 hari bila uangnya belum diterima.</p>
        <p><b>Baru (29 Desember 2026):</b> dulu tombol Bayar ada di kotak Pembayaran, sekarang tepat di bawah slip. Langkah membayarnya sama.</p>
      </>
    ),
  },
  {
    focus: 'print', title: 'Cetak slip dan simpan bersama surat jalan', body: (
      <>
        <Who>Finance.</Who>
        <p>Buka lagi laporannya: statusnya menjadi <b>SUDAH DIBAYAR</b>. Tekan <b>Cetak / Simpan PDF</b>, lalu tekan tombol yang sama di halaman cetak.</p>
        <p><b>Kebiasaan kerja:</b> satukan slip dengan surat jalan, lalu simpan di map Sudah lunas. Yang belum dibayar tetap di map Belum lunas.</p>
        <p><b>Baru (29 Desember 2026):</b> dulu slip bongkaran tidak bisa dicetak, sekarang bisa.</p>
      </>
    ),
  },
  {
    focus: 'fix', title: 'Kalau ada yang salah', body: (
      <>
        <p><b>Belum dibayar:</b> Kepala Gudang, Pemilik, atau GM menekan <b>Koreksi</b> atau <b>Batalkan laporan</b> di kotak Pembayaran.</p>
        <p><b>Sudah dibayar, isi laporannya salah:</b> Pemilik atau GM menekan <b>Koreksi</b>. Kekurangan menjadi <b>susulan</b> yang dibayar Finance lewat tab Belum dibayar. Kelebihan dipotong dari upah bongkaran orang itu berikutnya.</p>
        <p><b>Pembayarannya salah catat</b> (misalnya salah sumber uang): Pemilik atau GM menekan <b>Batal bayar</b>, lalu Finance membayar lagi dengan benar.</p>
        <p>Semua perubahan tercatat. Tidak ada yang dihapus.</p>
        <p><b>Baru (29 Desember 2026):</b> tab <b>Lebih bayar</b> dan <b>Per orang</b> hanya terlihat oleh Finance, Pemilik, dan GM. Dulu Kepala Gudang juga bisa melihatnya.</p>
      </>
    ),
  },
];

function Example({ focus, n }: { focus: string; n: number }) {
  const spot = { focus, n };
  if (['new', 'items', 'photo'].includes(focus)) {
    return (
      <div className="space-y-3">
        <Spot id="new" {...spot}><p className="mb-1 font-semibold">Laporan Bongkaran</p><Fake main>Laporan baru</Fake>
          <p className="mt-2 font-semibold">Supplier ini masih punya PO yang menunggu barang.</p>
          <Line left="PO-CONTOH-001 · 2 barang" right={<Fake>Pilih</Fake>} />
          <p>☐ Bukan dari PO di atas, buat Draft PO baru</p>
        </Spot>
        <Spot id="items" {...spot}>
          <Line left="Makanan Kucing 20 kg" right="100 sak" />
          <Line left="Pasir Kucing 10 kg" right="50 sak" />
          <p className="mt-1">Peserta: Asep, Budi, Cecep, Dedi (pekerja lepas)</p>
        </Spot>
        <Spot id="photo" {...spot}><p className="mb-1">Foto surat jalan supplier: 1 dari 5 foto</p><span className="flex flex-wrap gap-2"><Fake>Ambil dari kamera</Fake><Fake>Pilih dari galeri</Fake><Fake main>Simpan</Fake></span></Spot>
      </div>
    );
  }
  if (['price', 'approve'].includes(focus)) {
    return (
      <div className="space-y-3">
        <p className="font-semibold">PO-CONTOH-001 · Draft</p>
        <Spot id="price" {...spot}>
          <Line left="Makanan Kucing 20 kg · 100 sak" right={`Harga Beli ${rupiah(30_000)}`} />
          <Line left="Pasir Kucing 10 kg · 50 sak" right={`Harga Beli ${rupiah(20_000)}`} />
          <div className="mt-1"><Fake>Simpan isi Draft</Fake></div>
        </Spot>
        <Spot id="approve" {...spot}><p className="mb-1">Aksi</p><Fake main>Setujui PO</Fake></Spot>
      </div>
    );
  }
  const paid = focus === 'print';
  return (
    <div className="mx-auto max-w-sm space-y-3">
      <Spot id="slip" {...spot}>
        <p className="text-center font-semibold">SLIP UPAH BONGKARAN</p>
        <Line left="Makanan Kucing: 100 sak × 20 kg" right="2.000 kg" />
        <Line left="Pasir Kucing: 50 sak × 10 kg" right="500 kg" />
        <Line left="Total 2.500 kg × tarif" right={rupiah(100)} />
        <hr className="my-1 border-line" />
        {['Asep', 'Budi', 'Cecep', 'Dedi (pekerja lepas)'].map((name) => <Line key={name} left={name} right={rupiah(62_500)} />)}
        <hr className="my-1 border-line" />
        <Line left={<b>TOTAL UPAH</b>} right={<b>{rupiah(250_000)}</b>} />
        <Line left="Status" right={<b>{paid ? 'SUDAH DIBAYAR' : 'BELUM DIBAYAR'}</b>} />
      </Spot>
      <div className="flex flex-wrap gap-3">
        {!paid && <Spot id="pay" {...spot}><Fake main>Bayar</Fake></Spot>}
        <Spot id="photo-link" {...spot}><Fake>Lihat foto surat jalan</Fake></Spot>
        <Spot id="print" {...spot}><Fake>Cetak / Simpan PDF</Fake></Spot>
      </div>
      <Spot id="fix" {...spot}>
        <p className="mb-1 font-semibold">Pembayaran</p>
        <span className="flex flex-wrap gap-2"><Fake>Koreksi</Fake><Fake>Batalkan laporan</Fake><Fake>Batal bayar</Fake></span>
      </Spot>
    </div>
  );
}

export function UnloadingGuide() {
  return <Guide title="Laporan Bongkaran: dari barang datang sampai upah dibayar" steps={guideSteps()} example={(focus, n) => <Example focus={focus} n={n} />} />;
}
