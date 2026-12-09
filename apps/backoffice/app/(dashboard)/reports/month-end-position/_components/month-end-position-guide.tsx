'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan Posisi Akhir Bulan. Contoh meniru tabel di page.tsx — bila kolomnya diubah, ubah juga contoh ini.
 * Angka contoh: stok 1.750.000.000, piutang luar 400.000.000, hutang supplier 2.700.000.000.
 */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const th = 'px-2 py-1.5 font-medium'
  const td = 'px-2 py-1.5 align-top'
  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="font-semibold">Posisi Akhir Bulan</div>
        <div className="flex items-center gap-2">
          <Spot {...s('live')} className="px-1">
            <span className="rounded-md border border-border px-2 py-1 text-xs">Lihat Posisi Saat Ini</span>
          </Spot>
          <Spot {...s('capture')} className="px-1">
            <span className="rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground">Catat Posisi Sekarang</span>
          </Spot>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Posisi per</th>
              <th className={`${th} text-left`}>Jenis</th>
              <th className={`${th} text-left`}>Dicatat</th>
              <th className={`${th} text-right`}>Nilai stok</th>
              <th className={`${th} text-right`}>Piutang konsumen luar</th>
              <th className={`${th} text-right`}>Hutang supplier</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <td className={td}>
                <Spot {...s('date')} className="px-1 font-medium">31 Januari 2027</Spot>
              </td>
              <td className={td}>
                <Spot {...s('kind')} className="px-1">
                  <span className="rounded-md border border-green-500/20 bg-green-500/10 px-1.5 py-0.5 text-green-700">Otomatis</span>
                </Spot>
              </td>
              <td className={`${td} text-muted-foreground`}>
                <Spot {...s('taken')} className="px-1">01/02/2027 00.05 WIB<span className="block">Sistem</span></Spot>
              </td>
              <td className={`${td} text-right`}>
                <Spot {...s('numbers')} className="px-1 tabular-nums">{rp(1_750_000_000)}</Spot>
              </td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-60">{rp(400_000_000)}</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-60">{rp(2_700_000_000)}</span></td>
              <td className={`${td} text-right`}>
                <Spot {...s('detail')} className="px-1 text-primary underline">Rincian</Spot>
              </td>
            </tr>
            <tr>
              <td className={td}><span className="opacity-60">20 Januari 2027</span></td>
              <td className={td}>
                <Spot {...s('manual')} className="px-1">
                  <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 text-blue-700">Manual</span>
                  <span className="mt-1 block text-muted-foreground">sesudah SO besar Gudang</span>
                </Spot>
              </td>
              <td className={`${td} text-muted-foreground`}><span className="opacity-60">20/01/2027 16.10 WIB<span className="block">Owner Contoh</span></span></td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-60">{rp(1_690_000_000)}</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-60">{rp(395_000_000)}</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-60">{rp(2_650_000_000)}</span></td>
              <td className={td} />
            </tr>
            <tr className="border-t border-border bg-muted/40">
              <td className={td}><span className="text-muted-foreground line-through opacity-60">12 Januari 2027</span></td>
              <td className={td}>
                <Spot {...s('cancel')} className="px-1">
                  <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 text-blue-700">Manual</span>
                  <span className="ml-1 rounded-md border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-destructive">Dibatalkan</span>
                  <span className="mt-1 block text-destructive">Dibatalkan oleh Owner Contoh: salah tekan</span>
                </Spot>
              </td>
              <td className={`${td} text-muted-foreground`}><span className="opacity-60">12/01/2027 09.15 WIB<span className="block">Owner Contoh</span></span></td>
              <td className={`${td} text-right tabular-nums`}><span className="line-through opacity-60">{rp(1_710_000_000)}</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="line-through opacity-60">{rp(398_000_000)}</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="line-through opacity-60">{rp(2_680_000_000)}</span></td>
              <td className={`${td} text-right`}><span className="opacity-60 text-primary underline">Rincian</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'date',
    title: 'Apa itu Posisi Akhir Bulan',
    body: (
      <>
        <p>Letak: <Menu>Back Office › Laporan › Posisi Akhir Bulan</Menu>. Hanya <strong>Owner dan GM</strong> yang bisa membuka.</p>
        <p>Satu baris = salinan keadaan toko pada satu tanggal: <strong>stok semua cabang</strong> (jumlah dan nilai modal per produk), <strong>piutang</strong> konsumen, <strong>hutang supplier</strong>, titipan pelanggan, saldo lebih di supplier, aset, dan barang yang masih di jalan antar cabang.</p>
        <p>Kenapa perlu disalin: stok hanya menyimpan keadaan <strong>sekarang</strong>. Stok tanggal yang sudah lewat tidak bisa dihitung ulang, jadi harus dicatat tepat waktu.</p>
      </>
    ),
  },
  {
    focus: 'kind',
    title: 'Dicatat otomatis tiap tanggal 1',
    body: (
      <>
        <p>Tidak ada yang perlu dikerjakan. Sistem mencatat sendiri tiap <strong>tanggal 1 pukul 00.05 WIB</strong>, dan hasilnya disebut posisi per <strong>tanggal terakhir bulan lalu</strong> (contoh: dicatat 1 Februari 00.05 = posisi 31 Januari). Catatan otomatis pertama: posisi 31 Desember 2026.</p>
        <p>Bila server mati pada jam itu, catatan dibuat begitu server menyala lagi dan diberi tanda <span className="text-amber-700">terlambat</span>: angkanya bisa sudah ikut memuat penjualan pagi itu.</p>
      </>
    ),
  },
  {
    focus: 'taken',
    title: 'Dicatat kapan dan oleh siapa',
    body: <p>Jam pencatatan dalam WIB. <strong>Sistem</strong> = catatan otomatis; nama orang = catatan manual.</p>,
  },
  {
    focus: 'numbers',
    title: 'Angka-angka utama',
    body: (
      <>
        <p><strong>Nilai stok</strong> memakai rumus yang sama dengan <Menu>Inventori › Nilai &amp; Stok Produk</Menu>: sisa tiap batch × modal batch itu. Bedanya, di sini produk nonaktif ikut dihitung.</p>
        <p><strong>Piutang konsumen luar</strong> tidak memasukkan piutang antar cabang sendiri. <strong>Hutang supplier</strong> = sisa semua tagihan supplier yang belum lunas (sama dengan <Menu>Pembelian › Hutang Supplier</Menu>).</p>
      </>
    ),
  },
  {
    focus: 'detail',
    title: 'Rincian',
    body: (
      <>
        <p>Buka <strong>Rincian</strong> untuk melihat semua angka (harta, kewajiban, dan catatan yang tidak dihitung) serta stok per cabang. Klik nama cabang lalu cari produk untuk melihat jumlah dan nilai modalnya pada tanggal itu.</p>
        <p>Jumlah ditulis dalam <strong>satuan besar</strong> (contoh: 66 BAL 50 PCS), dengan jumlah satuan terkecilnya di bawahnya (= 6.650 PCS). Satuan besar disimpan saat dicatat, jadi tetap sama walau isi per dus/bal produk diganti kemudian.</p>
        <p>Uang di kas &amp; bank, setoran yang belum masuk, dan gaji yang belum dibayar tidak disalin di sini karena web Finance bisa menghitungnya untuk tanggal mana pun.</p>
      </>
    ),
  },
  {
    focus: 'detail',
    title: 'Asal stok: supplier, kiriman cabang, tanpa asal',
    body: (
      <>
        <p>Di Rincian, bagian <strong>Nilai stok per supplier</strong> (klik untuk membuka) menunjukkan berapa nilai stok yang berasal dari tiap supplier, ditambah baris <strong>Kiriman dari &lt;cabang&gt;</strong> dan <strong>Tanpa asal</strong>. Jumlah semuanya sama dengan nilai stok semua cabang.</p>
        <p>Di tabel produk ada kolom <strong>Asal</strong>: nama asal dengan nilai terbesar, ditambah &quot;+1 lainnya&quot; bila sisa stoknya dari beberapa asal, dan garis warna tipis yang menunjukkan bagiannya (biru = supplier, oranye = kiriman cabang, abu-abu = tanpa asal). Produk seperti itu punya panah ▶ di depan namanya: klik barisnya untuk membuka rincian. Tiap asal tampil di bawah produk dengan persen, jumlah, dan nilai modalnya, sejajar kolom Jumlah dan Nilai modal. Klik lagi untuk menutup.</p>
        <ul className="ml-5 list-disc">
          <li><strong>Supplier</strong> = barang dari PO supplier yang masih tersisa.</li>
          <li><strong>Kiriman dari Gudang</strong> (atau cabang lain) = barang yang diterima dari cabang sendiri; supplier aslinya belum tercatat di kiriman.</li>
          <li><strong>Tanpa asal</strong> = stok dari SO, penyesuaian, atau penerimaan lama yang tidak tercatat PO-nya.</li>
        </ul>
        <p>Asal disimpan saat dicatat. Catatan yang dibuat sebelum fitur ini tertulis &quot;asal stok tidak tercatat&quot;.</p>
      </>
    ),
  },
  {
    focus: 'live',
    title: 'Lihat Posisi Saat Ini (tidak disimpan)',
    body: (
      <>
        <p>Klik <strong>Lihat Posisi Saat Ini</strong> untuk melihat keadaan detik ini dengan tampilan yang sama seperti Rincian: harta, kewajiban, dan stok per cabang.</p>
        <p>Hasilnya <strong>tidak disimpan</strong> dan tidak masuk daftar, jadi boleh dibuka kapan saja dan sesering apa pun. Muat ulang halaman untuk menghitung lagi.</p>
      </>
    ),
  },
  {
    focus: 'capture',
    title: 'Catat Posisi Sekarang (Owner/GM)',
    body: (
      <>
        <ol className="ml-5 list-decimal">
          <li>Klik <strong>Catat Posisi Sekarang</strong>.</li>
          <li>Tulis alasannya (wajib, minimal 5 huruf), misalnya &quot;sesudah SO besar Gudang&quot;.</li>
          <li>Klik <strong>Catat</strong>. Halaman Rincian catatan baru langsung terbuka.</li>
        </ol>
        <p>Pakai bila perlu patokan yang <strong>disimpan</strong> di tengah bulan, atau bila catatan otomatis ternyata salah (misalnya SO besar baru selesai sesudah tanggal 1). Catatan manual boleh dibuat berkali-kali; catatan otomatis tetap satu kali sebulan.</p>
      </>
    ),
  },
  {
    focus: 'manual',
    title: 'Catatan tidak bisa diubah atau dihapus',
    body: (
      <>
        <p>Semua catatan, otomatis maupun manual, dikunci database: tidak bisa diubah atau dihapus. Untuk membetulkan, buat <strong>catatan manual</strong> baru dengan alasan. Catatan lama tetap ada sehingga keduanya bisa dibandingkan.</p>
        <p>Halaman <strong>Cek Akhir Bulan</strong> akan memakai catatan-catatan ini untuk menghitung harta bersih dan membandingkannya dari bulan ke bulan. Halaman itu dibuat di tahap berikutnya.</p>
      </>
    ),
  },
  {
    focus: 'cancel',
    title: 'Batalkan catatan manual yang salah',
    body: (
      <>
        <ol className="ml-5 list-decimal">
          <li>Klik <strong>Batalkan</strong> di baris catatan manual (atau di halaman Rinciannya).</li>
          <li>Tulis alasannya (wajib, minimal 5 huruf), misalnya &quot;salah tekan&quot;.</li>
          <li>Klik <strong>Batalkan catatan</strong>.</li>
        </ol>
        <p>Catatan tidak hilang: tetap terlihat <strong>dicoret</strong> dengan tanda <span className="text-destructive">Dibatalkan</span>, siapa yang membatalkan, dan alasannya. Catatan yang dibatalkan tidak dipakai sebagai patokan. Pembatalan tidak bisa diurungkan.</p>
        <p>Hanya catatan <strong>manual</strong> yang bisa dibatalkan. Catatan otomatis tidak punya tombol Batalkan.</p>
      </>
    ),
  },
]

export function MonthEndPositionGuide() {
  return <Guide title="Posisi Akhir Bulan" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
