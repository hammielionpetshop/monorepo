'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan Riwayat Hotel Kucing. Contohnya meniru hotel-report-client.tsx; bila susunannya diubah, ubah juga contoh ini.
 * Angka contoh: Mochi 3 hari diretur 1 (60.000) + Oyen 2 hari (60.000) = 120.000.
 */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const box = 'rounded-md border border-border bg-background px-2 py-1'
  const th = 'px-2 py-1.5 text-left font-medium'
  const td = 'px-2 py-1.5 align-top'
  return (
    <div className="space-y-3 text-xs">
      <Spot {...s('place')} className="px-1 text-sm font-semibold">Riwayat Hotel Kucing</Spot>
      <Spot {...s('filter')} as="div" className="flex flex-wrap gap-2 p-2">
        <span className={box}>Dari 01/12/2026</span>
        <span className={box}>Sampai 31/12/2026</span>
        <span className={box}>Semua cabang</span>
        <span className={box}>Status bayar: Semua</span>
        <span className={box}>Cari…</span>
        <span className="rounded-md bg-primary px-2 py-1 font-medium text-primary-foreground">Tampilkan</span>
      </Spot>
      <div className="grid grid-cols-3 gap-1 text-center font-semibold">
        <span className="rounded-md bg-primary px-2 py-1 text-primary-foreground">Pendapatan Hotel (2)</span>
        <Spot {...s('active')} className={box}>Sedang Menginap (4)</Spot>
        <Spot {...s('cancelled')} className={box}>Dibatalkan (1)</Spot>
      </div>
      <Spot {...s('totals')} as="div" className="grid grid-cols-3 gap-2 p-1">
        <span className={box}>Pendapatan hotel<b className="block text-sm">{rp(120_000)}</b>Nilai nota {rp(150_000)} − retur {rp(30_000)}</span>
        <span className={box}>Kucing yang dibayar<b className="block text-sm">2 ekor</b>1 ekor notanya belum lunas</span>
        <span className={box}>Jumlah hari<b className="block text-sm">4 hari</b></span>
      </Spot>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[640px]">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={th}>Nota / cabang</th><th className={th}>Kucing &amp; pemilik</th><th className={th}>Jasa</th>
              <th className={th}>Hari</th><th className={th}>Pendapatan</th><th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <td className={td}><Spot {...s('nota')} className="px-1 text-primary underline">TRX-CONTOH-01</Spot><span className="block">HOTEL-12 · Toko Pusat</span></td>
              <td className={td}>Mochi (Persia)<span className="block">Bu Rina · 0812xxxx</span></td>
              <td className={td}>HOTEL CAT<Spot {...s('grooming')} as="div" className="px-1">Grooming: GROOMING SEHAT</Spot></td>
              <td className={td}><Spot {...s('return')} className="px-1">3<span className="block">diretur 1</span></Spot></td>
              <td className={td}><b>{rp(60_000)}</b><span className="block">nota {rp(90_000)}</span></td>
              <td className={td}>LUNAS</td>
            </tr>
            <tr>
              <td className={td}>TRX-CONTOH-02<span className="block">HOTEL-15 · Toko Raja</span></td>
              <td className={td}>Oyen (Domestik)<span className="block">Pak Budi · 0813xxxx</span></td>
              <td className={td}>HOTEL CAT</td>
              <td className={td}>2</td>
              <td className={td}><b>{rp(60_000)}</b></td>
              <td className={td}><Spot {...s('unpaid')} className="px-1 text-red-700">BELUM LUNAS</Spot></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'place',
    title: 'Letak menu dan siapa yang membuka',
    body: (
      <>
        <p>Letaknya di <Menu>Back Office › Laporan › Riwayat Hotel Kucing</Menu>. Dibuka oleh <strong>Owner, GM, dan Manager</strong>.</p>
        <p>Halaman ini hanya untuk melihat. Menerima dan membayar kucing dikerjakan kasir di <Menu>POS Kasir › Grooming › Hotel</Menu>.</p>
        <p><strong>Baru (Des 2026):</strong> dulu penjualan HOTEL CAT hanya terlihat di laporan produk, tanpa nama kucing dan tanggal menginapnya. Sekarang ada halaman sendiri.</p>
      </>
    ),
  },
  {
    focus: 'filter',
    title: 'Pilih tanggal, lalu tekan Tampilkan',
    body: (
      <>
        <p>Awalnya tampil bulan ini. Tanggal yang dipakai adalah <strong>tanggal nota</strong>, bukan tanggal kucing masuk. Kucing masuk 30 November dan dibayar 2 Desember dihitung di Desember.</p>
        <p>Kotak Cari menerima nama kucing, nama pemilik, nomor HP, nomor nota, atau nomor karcis seperti HOTEL-12.</p>
        <p>Pilihan Cabang hanya muncul untuk akun yang boleh melihat semua cabang.</p>
      </>
    ),
  },
  {
    focus: 'totals',
    title: 'Baca jumlahnya',
    body: (
      <>
        <p><strong>Pendapatan hotel</strong> = nilai hotel di nota sesudah diskon, dikurangi uang yang diretur. Makanan dan grooming di nota yang sama tidak ikut.</p>
        <p>Nota yang belum lunas tetap dihitung sebagai pendapatan. Jadi angka ini bisa lebih besar daripada uang yang sudah diterima.</p>
        <p>Bila ada lebih dari satu cabang atau jasa, rinciannya tampil di bawah kotak ini.</p>
      </>
    ),
  },
  {
    focus: 'nota',
    title: 'Cocokkan dengan notanya',
    body: <p>Klik nomor nota. Detail notanya terbuka di tab baru, sama dengan yang ada di Riwayat Transaksi.</p>,
  },
  {
    focus: 'return',
    title: 'Hari yang diretur',
    body: (
      <>
        <p>Contoh: Mochi dibayar 3 hari, lalu 1 hari diretur. Pendapatannya tinggal 2 hari.</p>
        <p>Retur mengurangi pendapatan di <strong>tanggal nota asalnya</strong>, walau returnya dibuat belakangan. Jadi angka bulan lalu bisa turun bila ada retur baru.</p>
      </>
    ),
  },
  {
    focus: 'grooming',
    title: 'Grooming selama menginap',
    body: <p>Di sini hanya disebut nama jasanya. Uang dan bonus groomernya ada di <Menu>Laporan › Riwayat Grooming &amp; Bonus</Menu>, supaya tidak terhitung dua kali.</p>,
  },
  {
    focus: 'unpaid',
    title: 'Belum lunas',
    body: <p>Nota itu masih punya sisa piutang, bisa dari hotel atau belanjaan lain di nota yang sama. Lihat sisanya di <Menu>Laporan › Piutang</Menu>.</p>,
  },
  {
    focus: 'active',
    title: 'Lihat kucing yang sedang menginap',
    body: (
      <>
        <p>Berisi keadaan sekarang, jadi pilihan tanggal tidak berlaku. Kucing yang belum dijemput sesudah rencana keluar bertanda merah <strong>Lewat jadwal</strong>; nomor HP pemiliknya ada di baris itu.</p>
        <p><strong>Perlu nota ulang</strong> berarti kucing sudah keluar tetapi notanya dibatalkan. Uangnya tidak masuk pendapatan sampai kasir menekan <strong>Buat Nota Ulang</strong> di tab Hotel.</p>
      </>
    ),
  },
  {
    focus: 'cancelled',
    title: 'Catatan yang dibatalkan',
    body: (
      <>
        <p>Berisi catatan menginap yang dibatalkan kasir beserta alasannya, menurut tanggal batal. Tidak ada uang di sini.</p>
        <p>Ada angka yang salah? Betulkan di notanya: <strong>batalkan nota</strong> atau <strong>Retur</strong>. Laporan ini ikut berubah sendiri.</p>
      </>
    ),
  },
]

export function HotelReportGuide() {
  return <Guide title="Riwayat Hotel Kucing" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
