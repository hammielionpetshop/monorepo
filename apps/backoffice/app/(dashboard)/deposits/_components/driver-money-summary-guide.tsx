'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Ringkasan Uang Driver. Contoh meniru DriverMoneySummaryTab, DriverMoneyReport, DriverTable dan ReceiptStory di
 * driver-money-summary.tsx — bila susunannya diubah, ubah juga contoh ini.
 * Angka contoh saling cocok: total 2.321.500 = Brankas Tunai Kantor 950.000 + kasir toko 471.500 + transfer 900.000;
 * Brankas Tunai Kantor 950.000 = lunasi utang barang 700.000 (2 utang barang Toko Pusat → Gudang: 500.000 + 200.000) + tetap di brankas 250.000.
 * Rincian Driver Contoh: Toko Contoh A 700.000 (nota Toko Pusat, melunasi 500.000 + 200.000) + Toko Contoh B 250.000 (nota Gudang, tetap) di Brankas Tunai Kantor + Toko Contoh C 471.500 (kasir) + Toko Contoh D 900.000 (transfer).
 */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const box = 'rounded-md border border-border bg-background p-2'
  return (
    <div className="space-y-3 text-xs">
      <div className="rounded-lg border border-border bg-card p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><div className="text-muted-foreground">Laporan uang driver</div><div className="text-sm font-bold">1 Desember 2026 – 18 Desember 2026</div></div>
          <Spot {...s('period')} as="div" className="flex gap-1 p-1">
            {['Minggu Ini', 'Bulan Ini', 'Bulan Lalu'].map((t) => <span key={t} className={`rounded-md border px-2 py-0.5 ${t === 'Bulan Ini' ? 'border-primary text-primary' : 'border-border'}`}>{t}</span>)}
          </Spot>
        </div>
        <Spot {...s('filter')} as="div" className="flex flex-wrap gap-2 p-1">
          {[['Dari tanggal', '01/12/2026'], ['Sampai tanggal', '18/12/2026'], ['Driver', 'Semua driver']].map(([k, v]) => (
            <div key={k}><div className="text-muted-foreground">{k}</div><div className="rounded-md border border-border bg-background px-2 py-1">{v}</div></div>
          ))}
        </Spot>
        <Spot {...s('total')} as="div" className={box}>
          <div>Uang yang sudah diserahkan driver dan diterima kantor</div>
          <div className="text-lg font-bold">{rp(2_321_500)}</div>
          <div className="mt-1 flex h-2.5 overflow-hidden rounded"><div className="w-[30%] bg-green-600" /><div className="w-[11%] bg-green-300" /><div className="w-[20%] bg-amber-500" /><div className="w-[39%] bg-blue-400" /></div>
        </Spot>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
          <Spot {...s('office')} as="div" className={box}>
            <div className="font-semibold text-muted-foreground">1 · MASUK BRANKAS TUNAI KANTOR</div><div className="font-bold">{rp(950_000)}</div>
            <div className="text-green-700">Dipakai melunasi utang barang toko (otomatis) <b>{rp(700_000)}</b> · 2 utang</div>
            <div>Tetap di Brankas Tunai Kantor <b>{rp(250_000)}</b></div>
          </Spot>
          <Spot {...s('later')} as="div" className={box}><div className="font-semibold text-muted-foreground">2 · DISERAHKAN KE KASIR TOKO</div><div className="font-bold">{rp(471_500)}</div><div>utang barang dilunasi nanti</div></Spot>
          <div className={box}><div className="font-semibold text-muted-foreground">3 · TRANSFER KE REKENING</div><div className="font-bold">{rp(900_000)}</div><div>utang barang dilunasi nanti</div></div>
        </div>
        <div className={box}>
          <div className="mb-1 font-semibold">Per driver</div>
          <div className="flex justify-between gap-2">
            <Spot {...s('driver')} className="px-1 font-semibold">▾ Driver Contoh <span className="font-normal text-muted-foreground">4 toko · tutup</span></Spot>
            <span>diserahkan <b>{rp(2_321_500)}</b> · lunasi utang barang <b className="text-green-700">{rp(700_000)}</b></span>
          </div>
          <Spot {...s('detail')} as="div" className="mt-1 space-y-1 rounded bg-muted/40 p-1">
            <div className="grid grid-cols-6 gap-1 text-muted-foreground"><span>Dikirim · Toko</span><span>Nota dari</span><span>Nota</span><span>Uang</span><span>Ke mana</span><span>Dipakai untuk</span></div>
            {([
              ['9 Des · Toko Contoh A', 'Toko Pusat', 'TRX-001, TRX-002', 700_000, 'Brankas Tunai Kantor', 'Melunasi utang barang Toko Pusat ke Gudang Rp 500.000 (kiriman 2 Des) + Rp 200.000 (kiriman 4 Des)', true],
              ['9 Des · Toko Contoh B', 'Gudang', 'TRX-003', 250_000, 'Brankas Tunai Kantor', 'Tetap di Brankas Tunai Kantor (Gudang tidak punya utang barang)', false],
              ['9 Des · Toko Contoh C', 'Toko Pusat', 'TRX-004', 471_500, 'Laci kasir Toko Pusat', 'Dilunasi saat setoran kasir diperiksa', false],
              ['8 Des · Toko Contoh D', 'Gudang', 'TRX-005', 900_000, 'Transfer ke BCA', 'Dilunasi saat transfer dicek di Non-tunai', false],
            ] as const).map(([t, from, nota, v, k, use, paid]) => (
              <div key={t} className="grid grid-cols-6 gap-1"><b>{t}</b><span>{from}</span><span>{nota}</span><span>{rp(v)}</span><span>{k}</span><span className={paid ? 'text-green-700' : ''}>{use}</span></div>
            ))}
          </Spot>
        </div>
        <span className="inline-block rounded-md border border-border px-2 py-0.5">▸ Arti kata</span>
      </div>
      <Spot {...s('ud')} as="div" className="rounded-lg border border-border bg-card p-2">
        <div className="mb-1 font-semibold">Tiap penerimaan uang (nomor UD)</div>
        <div className="flex flex-wrap justify-between gap-2">
          <span>10 Des · UD-261210-01 · Driver Contoh · {rp(950_000)}</span>
          <span className="text-green-700">{rp(700_000)} uang penjualan Toko Pusat dipakai melunasi 2 utang barang Toko Pusat ke Gudang. <span className="text-muted-foreground">{rp(250_000)} tetap di Brankas Tunai Kantor.</span> <span className="text-primary underline">Lihat utang yang dilunasi</span></span>
        </div>
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'total',
    title: 'Untuk apa tab ini',
    body: (
      <>
        <p><strong>Baru (18 Des 2026):</strong> dulu hasil pembayaran utang otomatis dari uang driver hanya tampil sekali sebagai pesan sesudah Terima, sekarang bisa dibaca kapan saja di tab ini. Yang membaca: <strong>Finance</strong>, Owner, atau GM.</p>
        <ol className="ml-5 list-decimal">
          <li>Buka <Menu>Back Office › Shift › Setoran › tab Ringkasan Uang Driver</Menu>.</li>
          <li>Baca angka besar: semua uang yang sudah diserahkan driver dan diterima kantor pada periode itu. Penerimaan yang dibatalkan tidak dihitung.</li>
          <li>Garis berwarna di bawahnya menunjukkan uang itu dibagi ke 3 tempat. Warnanya sama dengan kotak 1, 2, dan 3.</li>
        </ol>
        <p>Tab ini hanya untuk <strong>membaca</strong>. Tidak ada uang yang berubah. Untuk menerima atau membatalkan uang driver, pakai tab <strong>Uang Driver</strong>.</p>
      </>
    ),
  },
  {
    focus: 'period',
    title: 'Memilih periode',
    body: <p>Tab ini dibuka dengan <strong>Bulan Ini</strong>. Tekan <strong>Minggu Ini</strong> atau <strong>Bulan Lalu</strong> untuk periode lain. Yang dihitung adalah hari uangnya diterima kantor.</p>,
  },
  {
    focus: 'filter',
    title: 'Tanggal sendiri dan satu driver saja',
    body: <p>Isi <strong>Dari tanggal</strong> dan <strong>Sampai tanggal</strong> untuk periode lain. Pilih nama di <strong>Driver</strong> untuk melihat uang satu driver saja. Pilihan cabang di kanan atas juga berlaku.</p>,
  },
  {
    focus: 'office',
    title: 'Masuk Tempat Uang Finance dan pelunasan utang barang otomatis',
    body: (
      <>
        <p>Kotak 1 memakai <strong>nama Tempat Uang</strong> yang dipilih Finance saat menerima uang, misalnya <strong>Masuk Brankas Tunai Kantor</strong>. Bila tunai diterima ke lebih dari satu Tempat Uang, tertulis Masuk Tempat Uang Finance. Ini uang <strong>pelanggan</strong> yang membayar nota penjualan toko kita; driver hanya membawanya. Toko kita tidak menyerahkan uang ke driver.</p>
        <p>Uang itu milik toko pembuat nota. Karena itu sistem <strong>langsung</strong> memakainya untuk melunasi utang barang toko itu, sama seperti setoran kasir toko itu. Tidak ada orang yang menekan tombol bayar.</p>
        <ul className="ml-5 list-disc">
          <li><strong>Dipakai melunasi utang barang toko (otomatis)</strong>: uang penjualan toko pembuat nota yang dipakai melunasi barang kiriman dari Gudang atau toko lain ke toko itu. Utang yang paling lama dilunasi dulu.</li>
          <li><strong>Tetap di …</strong> (nama Tempat Uang): sisanya, karena toko itu sedang tidak punya utang barang. Saldonya terlihat di Finance › Saldo Tempat Uang.</li>
        </ul>
        <p>Cara mengecek: Dipakai melunasi utang barang + Tetap di … = angka besar kotak 1.</p>
      </>
    ),
  },
  {
    focus: 'later',
    title: 'Ke kasir toko dan transfer: utang barang dilunasi nanti',
    body: <p>Uang yang <strong>diserahkan ke kasir toko</strong> melunasi utang barang saat setoran kasir itu diperiksa di tab <strong>Menunggu Verifikasi</strong>. <strong>Transfer</strong> melunasi utang barang saat dicek di tab <strong>Non-tunai</strong>. Uang kurang dari driver ditulis kuning dan sudah tercatat di HRIS.</p>,
  },
  {
    focus: 'driver',
    title: 'Per driver: buka rinciannya',
    body: <p>Tabel <strong>Per driver</strong> menunjukkan uang tiap driver. Tekan <strong>nama driver</strong> untuk membuka rinciannya; tekan lagi untuk menutup. Driver yang uangnya kurang diberi tulisan kuning <strong>kurang Rp …</strong>.</p>,
  },
  {
    focus: 'detail',
    title: 'Isi rincian driver',
    body: (
      <>
        <p><strong>Baru (18 Des 2026):</strong> rincian ini menggantikan tabel utang yang terpisah. Satu baris = uang dari <strong>satu toko pelanggan</strong>:</p>
        <ul className="ml-5 list-disc">
          <li><strong>Dikirim</strong>: hari driver mencatat uang di toko itu, dan nomor tripnya. Titipan toko untuk nota lama tertulis &quot;titipan toko&quot;.</li>
          <li><strong>Toko pelanggan</strong> yang membayar, dan <strong>Nota dari</strong>: barangnya dijual oleh <strong>Gudang</strong> atau oleh <strong>cabang</strong> mana (misalnya Toko Pusat).</li>
          <li><strong>Nota</strong> yang dibayar pelanggan, dan <strong>Uang</strong> yang benar-benar diterima kantor.</li>
          <li><strong>Ke mana</strong>: nama Tempat Uang Finance (misalnya Brankas Tunai Kantor), laci kasir toko, atau transfer ke rekening.</li>
          <li><strong>Dipakai untuk</strong>: bila notanya dari <strong>cabang</strong> dan uangnya masuk Tempat Uang Finance, uang itu otomatis melunasi utang barang cabang itu ke Gudang (atau ke toko pengirim). Tertulis nomor IBT, tanggal kiriman, dan jumlahnya. Bila notanya dari <strong>Gudang</strong>, atau utang cabang sudah lunas, uangnya <strong>tetap di Tempat Uang</strong>. Uang ke laci kasir atau transfer melunasi utang nanti.</li>
          <li><strong>Diterima kantor</strong>: tanggal dan nomor UD.</li>
        </ul>
        <p>Sistem mencatat pelunasan per cabang untuk satu penerimaan. Pembagian ke tiap toko diurutkan mengikuti urutan nota, jadi jumlah per cabang selalu sama dengan angka hijau di kotak 1.</p>
        <p>Pelunasan yang sama terlihat di <Menu>Back Office › Pembelian › Hutang Piutang Internal</Menu> dengan tulisan <strong>Dari uang driver</strong> dan nomor UD yang sama.</p>
      </>
    ),
  },
  {
    focus: 'ud',
    title: 'Tiap penerimaan uang (nomor UD)',
    body: (
      <>
        <p>Satu baris = satu kali Finance menerima uang dari driver. Kolom <strong>Utang barang toko yang dilunasi</strong> ditulis seperti kalimat, misalnya &quot;Rp 700.000 uang penjualan Toko Pusat dipakai melunasi 2 utang barang Toko Pusat ke Gudang&quot;. Tekan <strong>Lihat utang yang dilunasi</strong> untuk rincian tiap utang.</p>
        <p>Uang ke kasir toko atau transfer tertulis &quot;Belum melunasi utang barang&quot;, beserta kapan utangnya dilunasi. Penerimaan yang dibatalkan tidak tampil di tab ini; lihat di tab Uang Driver.</p>
      </>
    ),
  },
]

export function DriverMoneySummaryGuide() {
  return <Guide title="Ringkasan Uang Driver" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
