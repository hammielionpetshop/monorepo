'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Hotel. Contohnya meniru kartu di hotel-panel.tsx, isian di hotel-intake-panel.tsx, dan jendela
 * hotel-checkout-dialog.tsx; bila susunannya diubah, ubah juga contoh ini.
 */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const button = 'rounded-md border border-border bg-background px-2 py-1'
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap gap-2">
        <Spot {...s('place')} className={`${button} font-semibold`}>Sedang Menginap</Spot>
        <Spot {...s('receive')} className={`${button} font-semibold`}>+ Terima Kucing</Spot>
        <Spot {...s('history')} className={`${button} font-semibold`}>Riwayat</Spot>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded-lg border border-border bg-card p-3">
          <p className="font-semibold">2. Titip Mochi</p>
          <Spot {...s('dates')} as="div" className="p-1">Tanggal masuk: 22 Des 2026 · Rencana keluar: 24 Des 2026</Spot>
          <Spot {...s('food')} as="div" className="p-1">Makanan: Dibawa pemilik · Whiskas basah, 2x sehari</Spot>
          <Spot {...s('ask')} as="div" className="p-1">Mau di-grooming selama menginap? Ya, GROOMING SEHAT</Spot>
          <Spot {...s('save')} className="rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground">Terima & Cetak Karcis</Spot>
        </div>
        <div className="space-y-2 rounded-lg border border-red-500/60 bg-card p-3">
          <p><b className="text-sm">Mochi</b> · HOTEL-12 <Spot {...s('late')} className="rounded bg-red-600 px-1.5 py-0.5 font-bold text-white">LEWAT JADWAL 1 HARI</Spot></p>
          <Spot {...s('days')} as="div" className="p-1">Masuk 22 Des · Rencana keluar 24 Des · <b>3 hari</b> = {rp(90_000)}</Spot>
          <div className="flex flex-wrap gap-2">
            <Spot {...s('pay')} className="rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground">Keluar & Bayar</Spot>
            <Spot {...s('grooming')} className={button}>Catat Grooming</Spot>
            <Spot {...s('plan')} className={button}>Ubah Rencana Keluar</Spot>
            <Spot {...s('fix')} className={`${button} text-destructive`}>Batalkan</Spot>
          </div>
        </div>
      </div>
      <div className="max-w-sm space-y-1 rounded-lg border border-border bg-card p-3">
        <p className="font-semibold">Keluar & Bayar — Bu Rina</p>
        <div className="flex justify-between"><span>HOTEL CAT - Mochi · 3 hari</span><span>{rp(90_000)}</span></div>
        <div className="flex justify-between"><span>GROOMING SEHAT - Mochi</span><span>{rp(60_000)}</span></div>
        <Spot {...s('method')} as="div" className="grid gap-1 p-1 text-center font-semibold">
          <span className="rounded border border-border p-1">Lunas sekarang</span>
          <span className="rounded border border-border p-1">+ Tambah belanja (makanan, barang lain)</span>
          <span className="rounded border border-border p-1">Belum bayar (piutang)</span>
        </Spot>
      </div>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'place',
    title: 'Letak menu dan siapa yang mengerjakan',
    body: (
      <>
        <p>Letaknya di <Menu>POS Kasir › Grooming › Hotel</Menu>. Dikerjakan <strong>Kasir</strong>; Kepala Toko, GM, dan Owner juga bisa.</p>
        <p><strong>Sedang Menginap</strong> berisi kucing yang masih di toko ini. Angka di nama tab Hotel adalah jumlahnya.</p>
        <p><strong>Baru (Des 2026):</strong> dulu HOTEL CAT dijual dari tab Kasir dan harinya dihitung sendiri. Sekarang hotel hanya dijual dari tab ini, dan harinya dihitung sistem.</p>
      </>
    ),
  },
  {
    focus: 'receive',
    title: 'Kucing datang: tekan + Terima Kucing',
    body: (
      <>
        <p>Ketik nama atau nomor HP pemilik, lalu pilih kucingnya. Bila belum terdaftar, tekan <strong>+ Pemilik baru</strong> atau <strong>+ Kucing baru</strong>.</p>
        <p>Belum ada uang yang diterima, jadi langkah ini bisa dikerjakan walau shift belum dibuka.</p>
      </>
    ),
  },
  {
    focus: 'dates',
    title: 'Isi tanggal masuk dan rencana keluar',
    body: (
      <>
        <p>Tanggal masuk sudah terisi hari ini. Ubah hanya bila kucing sebenarnya masuk lebih dulu, paling jauh 30 hari, dan tulis alasannya.</p>
        <p>Rencana keluar adalah hari pemilik berjanji menjemput. Tanggal ini tidak menentukan harga.</p>
      </>
    ),
  },
  {
    focus: 'food',
    title: 'Isi makanan',
    body: (
      <>
        <p><strong>Dibawa pemilik</strong>: tulis nama makanan dan takarannya. Tulisan ini tercetak di kartu kandang.</p>
        <p><strong>Dari toko</strong>: makanan dijual terpisah. Tambahkan saat kucing keluar lewat <strong>+ Tambah belanja</strong>, supaya stoknya berkurang.</p>
      </>
    ),
  },
  {
    focus: 'ask',
    title: 'Tanyakan mau di-grooming atau tidak',
    body: <p>Bila ya, pilih jasanya. Groomer belum dipilih sekarang, tetapi nanti saat kucingnya benar-benar dikerjakan.</p>,
  },
  {
    focus: 'save',
    title: 'Simpan dan cetak karcis',
    body: (
      <>
        <p>Keluar 2 lembar: <strong>Bukti Titip Kucing</strong> untuk pemilik, dan <strong>Kartu Kandang</strong> untuk ditempel di kandang.</p>
        <p>Satu catatan untuk satu kucing. Bila pemilik membawa dua kucing, terima satu per satu; bayarnya nanti bisa satu nota.</p>
      </>
    ),
  },
  {
    focus: 'days',
    title: 'Cara hari dihitung',
    body: (
      <>
        <p>Dihitung <strong>per malam, paling sedikit 1 hari</strong>. Masuk 22 dan keluar 24 = 2 hari. Masuk dan keluar di hari yang sama = 1 hari. Jam tidak berpengaruh.</p>
        <p>Harga mengikuti golongan pelanggan dan harga pada hari kucing keluar. Rupiah di kartu ini masih perkiraan.</p>
      </>
    ),
  },
  {
    focus: 'late',
    title: 'Tanda merah: lewat jadwal',
    body: <p>Kucing belum dijemput padahal rencana keluarnya sudah lewat. Telepon pemiliknya; nomornya ada di kartu. Hari terus dihitung sampai kucing dijemput.</p>,
  },
  {
    focus: 'plan',
    title: 'Pemilik minta diperpanjang',
    body: <p>Tekan <strong>Ubah Rencana Keluar</strong>, pilih tanggal baru, lalu Simpan. Tanda merahnya hilang. Tanggal lama dan pengubahnya tetap tercatat.</p>,
  },
  {
    focus: 'grooming',
    title: 'Kucing di-grooming selama menginap',
    body: (
      <>
        <p>Tekan <strong>Catat Grooming</strong>, pilih jasa dan groomer, isi kondisi, lalu simpan. Karcis groomer tercetak.</p>
        <p>Grooming ditagih bersama hotel saat kucing keluar. Bonus groomer baru masuk pada hari itu.</p>
        <p>Salah groomer? Tekan <strong>Batalkan</strong> di sebelah catatan grooming-nya, tulis alasan, lalu catat ulang.</p>
      </>
    ),
  },
  {
    focus: 'pay',
    title: 'Kucing dijemput: tekan Keluar & Bayar',
    body: (
      <>
        <p>Shift harus sudah dibuka. Bila pemilik punya beberapa kucing yang menginap, centang yang keluar sekarang.</p>
        <p>Kucing yang minta di-grooming tetapi belum dicatat akan ditanyakan dulu: <strong>Catat sekarang</strong> atau <strong>Tidak jadi di-grooming</strong>.</p>
      </>
    ),
  },
  {
    focus: 'method',
    title: 'Pilih cara bayar',
    body: (
      <>
        <ul className="ml-5 list-disc">
          <li><strong>Lunas sekarang</strong>: layar bayar terbuka, uangnya masuk shift Anda.</li>
          <li><strong>+ Tambah belanja</strong>: pindah ke keranjang tab Kasir untuk menambah makanan, barang lain, atau ongkir. Semuanya jadi satu nota.</li>
          <li><strong>Belum bayar (piutang)</strong>: tercatat sebagai piutang pemilik dan dilunasi seperti piutang biasa.</li>
        </ul>
        <p>Begitu nota tersimpan, kucing otomatis tercatat keluar. Bila keranjang Tambah belanja ditinggal, kucing tetap tercatat menginap.</p>
      </>
    ),
  },
  {
    focus: 'fix',
    title: 'Membetulkan yang salah',
    body: (
      <ul className="ml-5 list-disc space-y-1">
        <li><strong>Salah saat menerima</strong> (kucing, tanggal, jasa): tekan <strong>Batalkan</strong>, tulis alasan, lalu terima ulang.</li>
        <li><strong>Nota salah</strong>: batalkan notanya seperti nota biasa. Kucing muncul lagi bertanda <strong>Perlu nota ulang</strong> dengan jumlah hari yang sama; tekan <strong>Buat Nota Ulang</strong>.</li>
        <li><strong>Salah kucing yang dikeluarkan</strong>: batalkan notanya, batalkan catatan yang perlu nota ulang, lalu terima ulang dengan tanggal masuk yang benar.</li>
        <li><strong>Uang harus dikembalikan</strong>: lewat Retur, dengan persetujuan Owner atau GM.</li>
      </ul>
    ),
  },
  {
    focus: 'history',
    title: 'Riwayat dan kaitan ke menu lain',
    body: (
      <>
        <p><strong>Riwayat</strong> berisi kucing yang sudah keluar atau dibatalkan, menurut tanggal masuk. Bisa juga dicari dengan nomor nota.</p>
        <ul className="ml-5 list-disc">
          <li>Notanya ada di Riwayat Transaksi seperti nota lain.</li>
          <li>Owner, GM, dan Manager melihat pendapatannya di <Menu>Back Office › Laporan › Riwayat Hotel Kucing</Menu>, menurut tanggal nota.</li>
          <li>Hotel adalah jasa: stok tidak berkurang dan tidak ada bonus. Grooming-nya tetap dapat bonus.</li>
          <li>Kucing yang menginap tidak menahan tutup shift.</li>
        </ul>
      </>
    ),
  },
]

export function HotelGuide() {
  return <Guide title="Hotel Kucing" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
