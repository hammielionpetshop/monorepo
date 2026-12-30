'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan menu Hutang Supplier. Tampilan contoh meniru supplier-groups-table.tsx (daftar per supplier)
 * dan supplier-payables-client.tsx mode layar kerja — bila kolom/tombolnya diubah, ubah juga contoh ini.
 * Angka contoh: Supplier Contoh punya 3 tagihan di Toko Contoh A (Rp 4.500.000, 1 lewat jatuh tempo
 * Rp 1.500.000) dan 1 tagihan di Toko Contoh B (Rp 2.000.000); saldo di supplier Rp 250.000.
 * Bayar Sekaligus (supplier-bulk-pay-panel.tsx): PO-TCA-0012 (sisa 1.500.000) + PO-TCA-0019 (sisa 1.800.000)
 * dicentang = 3.300.000; saldo 250.000 dipotong dulu, uang 3.050.000 → keduanya lunas.
 * Cocokkan Hutang (supplier-reconcile-section.tsx): per 30 Nov sistem 3.300.000, rekap supplier 3.000.000
 * → Selisih Rp 300.000; daftar menampilkan "Selisih Rp 300.000 per 30 Nov" di baris Toko Contoh A.
 */

const th = 'px-2 py-1.5 font-medium'
const td = 'px-2 py-1.5 align-top'

function ListExample({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  return (
    <div className="space-y-3 text-sm">
      <Spot {...s('rectoggle')} as="div" className="p-1 text-right text-xs text-muted-foreground">
        Fitur Cocokkan Hutang: <b className="text-emerald-700">Aktif</b> <span className="text-primary">Matikan</span>
      </Spot>
      <Spot {...s('view')} className="p-1">
        <span className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-xs">
          <span className="rounded bg-background px-2 py-1 font-medium shadow-sm">Per supplier</span>
          <span className="px-2 py-1 text-muted-foreground">Per tagihan</span>
        </span>
      </Spot>
      <Spot {...s('cards')} as="div" className="grid grid-cols-2 gap-2 p-1 text-xs sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-2">Sisa Hutang ke Supplier<div className="font-semibold text-red-600">{rp(6_500_000)}</div></div>
        <div className="rounded-lg border border-red-200 bg-red-50 p-2">Lewat Jatuh Tempo<div className="font-semibold text-red-900">{rp(1_500_000)}</div></div>
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-2">Jatuh Tempo ≤ 7 Hari<div className="font-semibold">{rp(2_000_000)}</div></div>
        <div className="rounded-lg border border-border bg-card p-2">Sudah Dibayar<div className="font-semibold text-green-600">{rp(9_000_000)}</div></div>
      </Spot>
      <Spot {...s('filter')} as="div" className="flex flex-wrap gap-2 p-1 text-xs">
        <span className="rounded-md border border-border bg-background px-2 py-1 text-muted-foreground">Cari nama supplier...</span>
        <span className="rounded-md border border-border bg-background px-2 py-1">Semua Supplier ▾</span>
        <span className="rounded-md border border-border bg-background px-2 py-1">Semua Cabang ▾</span>
      </Spot>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[720px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Supplier / Cabang</th>
              <th className={`${th} text-right`}>Tagihan Belum Lunas</th>
              <th className={`${th} text-left`}>Tagihan Tertua</th>
              <th className={`${th} text-right`}>Lewat Jatuh Tempo</th>
              <th className={`${th} text-right`}>Sisa Hutang</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border bg-muted/20">
              <td className={td}>
                <Spot {...s('supplier')} className="px-1 font-semibold">
                  ▾ Supplier Contoh <span className="font-normal text-muted-foreground">2 cabang</span>
                  <span className="block font-normal text-emerald-700">Saldo di supplier {rp(250_000)} (semua cabang)</span>
                </Spot>
              </td>
              <td className={`${td} text-right`}><span className="opacity-50">4</span></td>
              <td className={td} />
              <td className={`${td} text-right`}><span className="opacity-50 text-destructive">{rp(1_500_000)}</span></td>
              <td className={`${td} text-right`}><span className="opacity-50 font-semibold text-red-600">{rp(6_500_000)}</span></td>
              <td className={td} />
            </tr>
            <tr className="border-b border-border">
              <td className={`${td} pl-8`}>
                <Spot {...s('branch')} className="px-1">Toko Contoh A</Spot>
                <Spot {...s('rectag')} className="px-1 block text-red-700 font-medium">Selisih {rp(300_000)} per 30 Nov</Spot>
              </td>
              <td className={`${td} text-right`}><Spot {...s('branch')} className="px-1">3</Spot></td>
              <td className={td}><Spot {...s('branch')} className="px-1">02 Nov 2026</Spot></td>
              <td className={`${td} text-right`}>
                <Spot {...s('branch')} className="px-1 text-destructive font-semibold">{rp(1_500_000)}<span className="block font-normal">1 tagihan</span></Spot>
              </td>
              <td className={`${td} text-right`}><Spot {...s('branch')} className="px-1 text-red-600">{rp(4_500_000)}</Spot></td>
              <td className={`${td} text-right`}>
                <Spot {...s('open')} className="px-1">
                  <span className="rounded-md bg-primary px-2 py-1 text-primary-foreground">Buka</span>
                </Spot>
              </td>
            </tr>
            <tr>
              <td className={`${td} pl-8`}><span className="opacity-50">Toko Contoh B</span></td>
              <td className={`${td} text-right`}><span className="opacity-50">1</span></td>
              <td className={td}><span className="opacity-50">20 Nov 2026</span></td>
              <td className={`${td} text-right`}><span className="opacity-50">-</span></td>
              <td className={`${td} text-right`}><span className="opacity-50 text-red-600">{rp(2_000_000)}</span></td>
              <td className={`${td} text-right`}><span className="opacity-50 rounded-md bg-primary px-2 py-1 text-primary-foreground">Buka</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

const LIST_STEPS: GuideStep[] = [
  {
    focus: 'view',
    title: 'Pilih tampilan',
    body: (
      <>
        <p>Letak menu: <Menu>Back Office › Pembelian › Hutang Supplier</Menu>. Menu ini dibuka oleh <strong>Owner, GM, Kepala Toko, dan Finance</strong>. Pengguna yang hak lihatnya satu cabang hanya melihat tagihan cabangnya sendiri.</p>
        <p><strong>Per supplier</strong> = hutang dikumpulkan per supplier lalu per cabang (dipakai sehari-hari). <strong>Per tagihan</strong> = daftar lama satu baris per PO, lengkap dengan tab Lunas, Dihapus, dan Semua.</p>
      </>
    ),
  },
  {
    focus: 'cards',
    title: 'Ringkasan angka',
    body: (
      <>
        <p><strong>Sisa Hutang</strong> = jumlah yang masih harus dibayar ke supplier. <strong>Lewat Jatuh Tempo</strong> = bagian yang sudah lewat tanggal bayar. <strong>Jatuh Tempo ≤ 7 Hari</strong> = yang harus disiapkan minggu ini.</p>
        <p>Tagihan yang harga fakturnya belum lengkap ditulis terpisah sebagai <strong>perkiraan (≈)</strong>; tagihan itu belum bisa dibayar sampai harga diisi di detail PO.</p>
      </>
    ),
  },
  {
    focus: 'filter',
    title: 'Cari dan saring',
    body: <p>Ketik nama supplier, atau pilih satu supplier / satu cabang. Angka ringkasan ikut berubah sesuai saringan.</p>,
  },
  {
    focus: 'supplier',
    title: 'Baris supplier — klik untuk membuka',
    body: (
      <>
        <p>Klik nama supplier untuk membuka atau menutup daftar cabangnya. Angka di baris ini = jumlah semua cabang. Tombol <strong>Buka semua</strong> di atas tabel membuka semuanya sekaligus.</p>
        <p>Tulisan hijau <strong>Saldo di supplier</strong> = kelebihan retur barang yang belum terpakai. Saldo ini milik supplier untuk <strong>semua cabang</strong>.</p>
      </>
    ),
  },
  {
    focus: 'branch',
    title: 'Baris cabang',
    body: (
      <p>Satu baris = hutang supplier itu di satu cabang: berapa tagihan belum lunas, tanggal terima tagihan paling lama, yang lewat jatuh tempo, dan sisa hutangnya.</p>
    ),
  },
  {
    focus: 'rectag',
    title: 'Tanda Cocok / Selisih',
    body: (
      <>
        <p><strong>Baru (9 Des 2026).</strong> Di bawah nama cabang tertulis hasil <strong>Cocokkan dengan Rekap Supplier</strong> yang terakhir: hijau <strong>Cocok per …</strong> = sisa hutang di sistem sama dengan rekap supplier pada tanggal itu; merah <strong>Selisih Rp … per …</strong> = belum sama; abu-abu <strong>Belum dicocokkan</strong> = belum pernah dicocokkan.</p>
        <p>Tanda ini hanya catatan. Hutang dan pembayaran tidak berubah karenanya. Cara mencocokkan ada di Panduan layar kerja (tombol Buka).</p>
      </>
    ),
  },
  {
    focus: 'rectoggle',
    title: 'Saklar fitur Cocokkan Hutang',
    body: (
      <>
        <p><strong>Baru (9 Des 2026).</strong> Hanya terlihat oleh <strong>Owner dan GM</strong>. <strong>Matikan</strong> menyembunyikan tombol Cocokkan dan tanda Cocok/Selisih bila fitur ini bermasalah; ada jendela konfirmasi yang wajib dijawab.</p>
        <p>Catatan yang sudah dibuat tetap tersimpan dan muncul lagi saat <strong>Nyalakan</strong> ditekan. Hutang dan pembayaran tidak terpengaruh.</p>
      </>
    ),
  },
  {
    focus: 'open',
    title: 'Buka layar kerja',
    body: (
      <p>Tombol <strong>Buka</strong> membuka semua tagihan supplier itu <strong>di cabang itu saja</strong>. Di sana pembayaran dicatat. Layar itu punya tombol Panduan sendiri.</p>
    ),
  },
]

function WorkExample({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  return (
    <div className="space-y-3 text-sm">
      <Spot {...s('head')} as="div" className="p-1">
        <div className="text-xs text-primary">← Kembali ke Hutang Supplier</div>
        <div className="font-semibold">Hutang Supplier — Supplier Contoh</div>
        <div className="text-xs text-muted-foreground">Cabang Toko Contoh A · tagihan supplier ini di cabang ini saja</div>
      </Spot>
      <Spot {...s('reconcile')} as="div" className="rounded-lg border border-border bg-card p-2 text-xs space-y-1.5">
        <div className="flex justify-between gap-2">
          <div>
            <div className="font-semibold">Cocokkan dengan Rekap Supplier</div>
            <div><span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-800">Selisih {rp(300_000)}</span> <span className="text-muted-foreground">per 30 Nov 2026 · dicatat Owner</span></div>
          </div>
          <span className="self-start rounded-md bg-primary px-2 py-1 text-primary-foreground">Cocokkan dengan Rekap Supplier</span>
        </div>
        <div className="grid grid-cols-5 gap-1 border-t border-border pt-1 text-muted-foreground">
          <span>30 Nov 2026</span><span className="text-right">{rp(3_300_000)}</span><span className="text-right">{rp(3_000_000)}</span>
          <span className="text-red-700">Selisih {rp(300_000)}</span>
          <Spot {...s('reccancel')} className="px-1 text-right text-destructive">Batalkan</Spot>
        </div>
      </Spot>
      <Spot {...s('credit')} as="div" className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-900">
        <span className="font-semibold">Saldo di Supplier (kelebihan retur)</span> — Supplier Contoh: <span className="font-semibold">{rp(250_000)}</span>
      </Spot>
      <Spot {...s('bulk')} as="div" className="rounded-lg border border-primary/30 bg-primary/5 p-2 text-xs space-y-1.5">
        <div className="flex justify-between"><span className="font-semibold">Bayar Sekaligus</span><span className="text-primary">Centang semua (3)</span></div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded border border-border bg-background p-1.5">Sisa tagihan dicentang<div className="font-semibold">{rp(3_300_000)}</div><div className="text-muted-foreground">2 tagihan</div></div>
          <div className="col-span-2 space-y-1">
            <div className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-1 text-emerald-900">☑ Potong Saldo Supplier dulu — tersedia {rp(250_000)}</div>
            <div>Uang Dibayar <span className="rounded border border-border bg-background px-1.5 py-0.5">{rp(3_050_000)}</span> <span className="text-primary">Isi pas (lunasi semua)</span></div>
          </div>
        </div>
        <div className="text-muted-foreground">Metode · Dibayar dari · No. Bukti · Tanggal · Keterangan · foto bukti</div>
        <div className="rounded border border-border bg-background p-1.5">
          PO-TCA-0012: saldo {rp(250_000)} + uang {rp(1_250_000)} → <span className="text-green-700">lunas</span><br />
          PO-TCA-0019: uang {rp(1_800_000)} → <span className="text-green-700">lunas</span>
        </div>
        <div className="text-right"><span className="rounded-md bg-primary px-2 py-1 text-primary-foreground">Simpan Pembayaran</span></div>
      </Spot>
      <Spot {...s('tabs')} as="div" className="flex flex-wrap gap-3 p-1 text-xs">
        <span className="border-b-2 border-primary font-medium text-primary">Belum Lunas 3</span>
        <span className="text-muted-foreground">Terlambat 1</span>
        <span className="text-muted-foreground">Menunggu Faktur 0</span>
        <span className="text-muted-foreground">Lunas 5</span>
        <span className="text-muted-foreground">Dihapus 0</span>
        <span className="text-muted-foreground">Semua 8</span>
      </Spot>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[720px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={th} />
              <th className={`${th} text-left`}>No. PO</th>
              <th className={`${th} text-left`}>Diterima</th>
              <th className={`${th} text-left`}>Jatuh Tempo</th>
              <th className={`${th} text-right`}>Tagihan</th>
              <th className={`${th} text-right`}>Sudah Bayar</th>
              <th className={`${th} text-right`}>Sisa</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <td className={td}><Spot {...s('check')} className="px-1">☑</Spot></td>
              <td className={td}><span className="opacity-50 font-mono">PO-TCA-0012</span></td>
              <td className={td}><span className="opacity-50">02 Nov 2026</span></td>
              <td className={td}>
                <Spot {...s('due')} className="px-1 text-destructive font-semibold">02 Des 2026<span className="block font-normal">⚠ terlambat 6 hari</span></Spot>
              </td>
              <td className={`${td} text-right`}><span className="opacity-50">{rp(2_000_000)}</span></td>
              <td className={`${td} text-right`}><span className="opacity-50 text-green-600">{rp(500_000)}</span></td>
              <td className={`${td} text-right`}><span className="opacity-50 font-semibold text-red-600">{rp(1_500_000)}</span></td>
              <td className={`${td} text-right`}>
                <Spot {...s('history')} className="px-1 text-muted-foreground">Riwayat (1)</Spot>{' '}
                <Spot {...s('pay')} className="px-1"><span className="rounded-md bg-primary px-2 py-1 text-primary-foreground">Catat Pembayaran</span></Spot>
              </td>
            </tr>
            <tr>
              <td className={td}><Spot {...s('check')} className="px-1">☑</Spot></td>
              <td className={td}><span className="opacity-50 font-mono">PO-TCA-0019</span></td>
              <td className={td}><span className="opacity-50">25 Nov 2026</span></td>
              <td className={td}><span className="opacity-50">25 Des 2026</span></td>
              <td className={`${td} text-right`}><span className="opacity-50">{rp(1_800_000)}</span></td>
              <td className={`${td} text-right`}><span className="opacity-50">-</span></td>
              <td className={`${td} text-right`}><span className="opacity-50 font-semibold text-red-600">{rp(1_800_000)}</span></td>
              <td className={`${td} text-right`}>
                <Spot {...s('waive')} className="px-1 text-muted-foreground">Bebaskan Hutang</Spot>{' '}
                <span className="opacity-50 rounded-md bg-primary px-2 py-1 text-primary-foreground">Catat Pembayaran</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

const RECONCILE_STEP: GuideStep = {
  focus: 'reconcile',
  title: 'Cocokkan dengan Rekap Supplier',
  body: (
    <>
      <p><strong>Baru (9 Des 2026).</strong> Dikerjakan oleh <strong>Owner atau GM</strong>. Tujuannya memastikan sisa hutang di sistem sama dengan rekap/tagihan dari supplier. Langkah:</p>
      <ol className="ml-5 list-decimal">
        <li>Tekan <strong>Cocokkan dengan Rekap Supplier</strong>. Muncul jendela yang hanya tertutup lewat tombol Batal atau Simpan.</li>
        <li>Isi <strong>Per tanggal</strong> = tanggal yang tertulis di rekap supplier. Sistem menghitung sisa hutang <strong>pada akhir hari itu</strong>: nota sesudah tanggal itu tidak ikut, bayar sesudah tanggal itu belum mengurangi.</li>
        <li>Ketik <strong>Sisa hutang menurut supplier</strong> dari rekap / WA supplier.</li>
        <li>Lihat kotak <strong>Selisih</strong>. Hijau <strong>Cocok</strong> = sama. Merah: sistem lebih besar biasanya karena ada bayar yang belum dicatat; supplier lebih besar biasanya karena ada nota yang belum masuk sistem.</li>
        <li>Tidak wajib: centang <strong>Ada di rekap?</strong> pada nota yang tertulis di rekap supplier, untuk mencari nota penyebab selisih. Bila No. Faktur supplier masih kosong, boleh diisi di kolomnya — tersimpan ke PO itu (No. Faktur yang sudah ada tidak ditimpa).</li>
        <li>Bila masih ada selisih, <strong>Catatan</strong> wajib diisi (mis. dugaan penyebabnya). Foto rekap tidak wajib.</li>
        <li>Tekan <strong>Simpan — Cocok</strong> (bila selisih 0) atau <strong>Simpan Catatan</strong>.</li>
      </ol>
      <p>Akibat: tercatat di riwayat kotak ini dan tanda di daftar Hutang Supplier. <strong>Hutang dan pembayaran tidak berubah.</strong> Selisih dibetulkan dengan <strong>Catat Pembayaran</strong> (tanggal boleh mundur), <strong>Bebaskan Hutang</strong>, atau Ubah Isi PO di detail PO, lalu cocokkan lagi.</p>
      <p>Nota bertanda <strong>Perkiraan</strong> = harga fakturnya belum diisi, nilainya bisa berbeda dengan rekap supplier.</p>
    </>
  ),
}

const RECONCILE_CANCEL_STEP: GuideStep = {
  focus: 'reccancel',
  title: 'Batalkan catatan cocok',
  body: (
    <p><strong>Baru (9 Des 2026).</strong> Hanya <strong>Owner atau GM</strong>. Untuk catatan yang salah (mis. salah ketik angka rekap). Alasan wajib, minimal 5 huruf. Catatan tidak dihapus: tetap tampil dicoret dengan tulisan <strong>Dibatalkan</strong> dan alasannya. Tanda di daftar kembali ke catatan sebelumnya yang belum dibatalkan.</p>
  ),
}

const WORK_STEPS: GuideStep[] = [
  {
    focus: 'head',
    title: 'Layar kerja satu supplier di satu cabang',
    body: (
      <>
        <p>Letak: <Menu>Back Office › Pembelian › Hutang Supplier › Per supplier › Buka</Menu>. Yang tampil hanya tagihan <strong>supplier ini di cabang ini</strong>.</p>
        <p>Kalau satu transfer melunasi tagihan dua cabang, catat di layar cabang pertama lalu di layar cabang kedua, masing-masing sebesar bagian cabang itu, dengan foto bukti transfer yang sama.</p>
      </>
    ),
  },
  RECONCILE_STEP,
  RECONCILE_CANCEL_STEP,
  {
    focus: 'credit',
    title: 'Saldo di supplier',
    body: (
      <>
        <p>Kelebihan retur barang ke supplier ini yang belum terpakai. Saldo bisa dipakai membayar tagihan: centang <strong>Potong Saldo Supplier dulu</strong> di kotak Bayar Sekaligus, atau <strong>Bayar dari Saldo Supplier</strong> di jendela Catat Pembayaran per tagihan. Untuk bagian yang dibayar saldo, tidak ada uang yang keluar.</p>
        <p>Saldo ini milik supplier untuk <strong>semua cabang</strong>: kalau dipakai di cabang ini, saldo yang terlihat di cabang lain ikut berkurang.</p>
      </>
    ),
  },
  {
    focus: 'check',
    title: 'Centang tagihan yang dibayar',
    body: (
      <>
        <p><strong>Baru (8 Des 2026).</strong> Dikerjakan oleh <strong>Owner, GM, Kepala Toko, atau Finance</strong>. Centang kotak di kiri tagihan yang mau dibayar. Kotak hanya ada di tagihan yang bisa dibayar (bukan yang Menunggu Faktur, Lunas, atau Dihapus).</p>
        <p>Tombol <strong>Centang semua</strong> di kotak Bayar Sekaligus mencentang semua tagihan yang bisa dibayar; <strong>Hapus centang</strong> mengosongkannya.</p>
      </>
    ),
  },
  {
    focus: 'bulk',
    title: 'Bayar Sekaligus',
    body: (
      <>
        <p><strong>Baru (8 Des 2026).</strong> Satu kali simpan untuk banyak tagihan. Isi berurutan:</p>
        <ol className="ml-5 list-decimal">
          <li>Lihat <strong>Sisa tagihan dicentang</strong> — jumlah yang harus dibayar.</li>
          <li>Bila supplier punya saldo, centang <strong>Potong Saldo Supplier dulu</strong> bila mau dipakai. Saldo dipotong lebih dulu ke tagihan paling lama.</li>
          <li>Isi <strong>Uang Dibayar</strong> — uang yang benar-benar ditransfer/dibayar tunai. Tombol <strong>Isi pas</strong> mengisi jumlah yang melunasi semua tagihan dicentang (sesudah dipotong saldo). Bila saldo sudah cukup, biarkan kosong.</li>
          <li>Pilih <strong>Metode Pembayaran</strong> dan <strong>Dibayar dari</strong> (brankas untuk tunai, rekening untuk transfer). Isi No. Bukti, foto bukti, dan Keterangan bila ada.</li>
          <li>Periksa <strong>Pembagian</strong>: uang dibagi mulai dari tagihan paling lama; tiap baris menunjukkan lunas atau sisanya.</li>
          <li>Tekan <strong>Simpan Pembayaran</strong>.</li>
        </ol>
        <p>Bila uang <strong>kurang</strong>, muncul jendela yang wajib dijawab: <strong>Periksa lagi</strong> atau <strong>Ya, simpan</strong> — tagihan yang belum tertutup tetap menjadi hutang. Bila uang <strong>lebih</strong> dari sisa tagihan dicentang, tidak bisa disimpan: kurangi nominal atau centang tagihan lain.</p>
        <p>Akibat: tiap tagihan mendapat baris pembayaran sendiri di <strong>Riwayat</strong> (bisa dua baris: Saldo Supplier dan uang), uang tercatat keluar dari Tempat Uang yang dipilih, dan saldo supplier berkurang. Salah catat? Minta <strong>Owner/GM</strong> membatalkannya lewat <strong>Riwayat</strong> (lihat langkah Batalkan pembayaran), lalu catat lagi yang benar.</p>
      </>
    ),
  },
  {
    focus: 'tabs',
    title: 'Tab tagihan',
    body: (
      <p><strong>Belum Lunas</strong> = tagihan yang bisa dibayar. <strong>Terlambat</strong> = lewat jatuh tempo. <strong>Menunggu Faktur</strong> = harga faktur belum diisi di detail PO, belum bisa dibayar. <strong>Lunas</strong> dan <strong>Dihapus</strong> untuk melihat yang sudah selesai.</p>
    ),
  },
  {
    focus: 'due',
    title: 'Jatuh tempo',
    body: (
      <p>Tanggal terima barang ditambah termin supplier (diatur di <Menu>Master Data › Supplier</Menu>). Merah dengan ⚠ = sudah terlambat; tulisan kuning = jatuh tempo dalam 7 hari. Tanda &quot;-&quot; = termin supplier belum diatur.</p>
    ),
  },
  {
    focus: 'pay',
    title: 'Catat Pembayaran (per tagihan)',
    body: (
      <>
        <p>Dikerjakan oleh <strong>Owner, GM, Kepala Toko, atau Finance</strong>. Untuk membayar satu tagihan saja; banyak tagihan lebih cepat lewat Bayar Sekaligus. Di jendela yang muncul isi:</p>
        <ol className="ml-5 list-decimal">
          <li><strong>Nominal</strong> — terisi sisa tagihan; ubah bila bayar sebagian.</li>
          <li><strong>Tanggal Bayar</strong> dan <strong>Metode Pembayaran</strong>.</li>
          <li><strong>Dibayar dari</strong> — Tempat Uang asal uangnya (brankas untuk tunai, rekening untuk transfer).</li>
          <li><strong>No. Bukti Transfer</strong>, <strong>Keterangan</strong>, dan <strong>foto bukti</strong> bila ada.</li>
        </ol>
        <p>Sesudah disimpan, sisa tagihan berkurang dan uang tercatat keluar dari Tempat Uang yang dipilih. Salah catat? Minta <strong>Owner/GM</strong> membatalkannya lewat <strong>Riwayat</strong> (lihat langkah Batalkan pembayaran), lalu catat lagi yang benar.</p>
      </>
    ),
  },
  {
    focus: 'history',
    title: 'Riwayat pembayaran',
    body: <p>Daftar semua pembayaran tagihan itu: tanggal, nominal, metode, dibayar dari mana, bukti, dan siapa yang mencatat. Potongan retur juga tampil di sini.</p>,
  },
  {
    focus: 'history',
    title: 'Batalkan pembayaran yang salah',
    body: (
      <>
        <p><strong>Baru (30 Des 2026):</strong> dulu pembayaran yang salah catat tidak bisa dibetulkan, sekarang bisa dibatalkan. Hanya <strong>Owner/GM</strong>.</p>
        <ol className="ml-5 list-decimal">
          <li>Tekan <strong>Riwayat</strong> di tagihan itu. Bila sudah lunas, tagihannya ada di tab <strong>Lunas</strong>.</li>
          <li>Tekan <strong>Batalkan</strong> di baris pembayaran yang salah.</li>
          <li>Baca akibatnya, isi <strong>Alasan</strong> (minimal 5 huruf), lalu tekan <strong>Batalkan Pembayaran</strong>.</li>
          <li>Bila uangnya memang keluar, tekan <strong>Catat Pembayaran</strong> dan isi yang benar. Pakai tanggal bayar yang asli.</li>
        </ol>
        <p>Akibat: sisa tagihan bertambah lagi. Di web Finance uangnya tidak lagi tercatat keluar dari Tempat Uang itu; pembayaran dari Saldo Supplier kembali menjadi saldo. Catatannya tidak hilang, hanya dicoret dan bertanda <strong>Dibatalkan</strong>.</p>
        <p>Tidak bisa dibatalkan: pembayaran di bulan yang sudah dikunci di web Finance, dan potongan retur (batalkan returnya di <Menu>Retur Barang</Menu>). Bayar Sekaligus membuat satu baris per tagihan, jadi batalkan di tiap tagihan yang salah.</p>
      </>
    ),
  },
  {
    focus: 'waive',
    title: 'Bebaskan Hutang',
    body: (
      <p>Hanya <strong>Owner/GM</strong>, dan hanya untuk tagihan yang belum dibayar sama sekali. Tagihan direlakan tanpa uang keluar; alasan wajib diisi. Tagihannya pindah ke tab <strong>Dihapus</strong> beserta alasannya.</p>
    ),
  },
]

export function SupplierPayablesListGuide() {
  return <Guide title="Hutang Supplier" steps={LIST_STEPS} example={(f, n) => <ListExample f={f} n={n} />} />
}

export function SupplierPayablesWorkGuide() {
  return <Guide title="Hutang Supplier — layar kerja" steps={WORK_STEPS} example={(f, n) => <WorkExample f={f} n={n} />} />
}
