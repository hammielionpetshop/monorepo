'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Ringkasan Uang Driver. Contoh meniru DriverMoneySummaryTab, DriverMoneyReport, DriverTable dan ReceiptStory di
 * driver-money-summary.tsx — bila susunannya diubah, ubah juga contoh ini.
 * Angka contoh saling cocok: total 2.321.500 = kas kantor 950.000 + kasir toko 471.500 + transfer 900.000;
 * kas kantor 950.000 = bayar utang 700.000 (2 utang Gudang → Pusat: 500.000 + 200.000) + tetap di kas 250.000.
 * Rincian Driver Contoh: Toko Contoh A 600.000 + Toko Contoh B 350.000 (kas kantor) + Toko Contoh C 471.500 (kasir) + Toko Contoh D 900.000 (transfer).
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
            <div className="font-semibold text-muted-foreground">1 · MASUK KAS KANTOR</div><div className="font-bold">{rp(950_000)}</div>
            <div className="text-green-700">Dipakai bayar utang toko (otomatis) <b>{rp(700_000)}</b> · 2 utang</div>
            <div>Tetap di kas <b>{rp(250_000)}</b></div>
          </Spot>
          <Spot {...s('later')} as="div" className={box}><div className="font-semibold text-muted-foreground">2 · DISERAHKAN KE KASIR TOKO</div><div className="font-bold">{rp(471_500)}</div><div>utang dibayar nanti</div></Spot>
          <div className={box}><div className="font-semibold text-muted-foreground">3 · TRANSFER KE REKENING</div><div className="font-bold">{rp(900_000)}</div><div>utang dibayar nanti</div></div>
        </div>
        <Spot {...s('debts')} as="div" className={box}>
          <div className="mb-1 font-semibold">Utang toko yang dibayar dari uang driver</div>
          <div className="flex justify-between gap-2"><span>10 Des · <b>Gudang</b> membayar ke <b>Pusat</b> · kiriman 2 Des · Driver Contoh</span><b className="text-green-700">{rp(500_000)}</b></div>
          <div className="flex justify-between gap-2"><span>10 Des · <b>Gudang</b> membayar ke <b>Pusat</b> · kiriman 4 Des · Driver Contoh</span><b className="text-green-700">{rp(200_000)}</b></div>
          <div className="flex justify-between gap-2 border-t border-border pt-1 font-bold"><span>Jumlah dibayar otomatis</span><span className="text-green-700">{rp(700_000)}</span></div>
        </Spot>
        <div className={box}>
          <div className="mb-1 font-semibold">Per driver</div>
          <div className="flex justify-between gap-2">
            <Spot {...s('driver')} className="px-1 font-semibold">▾ Driver Contoh <span className="font-normal text-muted-foreground">4 toko · tutup</span></Spot>
            <span>diserahkan <b>{rp(2_321_500)}</b> · bayar utang <b className="text-green-700">{rp(700_000)}</b></span>
          </div>
          <Spot {...s('detail')} as="div" className="mt-1 rounded bg-muted/40 p-1">
            {[['9 Des', 'Toko Contoh A', 'TRX-001, TRX-002', 600_000, 'Kas kantor'], ['9 Des', 'Toko Contoh B', 'TRX-003', 350_000, 'Kas kantor'],
              ['9 Des', 'Toko Contoh C', 'TRX-004', 471_500, 'Kasir Toko Contoh'], ['8 Des', 'Toko Contoh D', 'TRX-005', 900_000, 'Transfer']].map(([d, t, nota, v, k]) => (
              <div key={String(t)} className="flex justify-between gap-2"><span>{d} · <b>{t}</b> · {nota}</span><span>{rp(Number(v))} · {k}</span></div>
            ))}
          </Spot>
        </div>
        <span className="inline-block rounded-md border border-border px-2 py-0.5">▸ Arti kata</span>
      </div>
      <Spot {...s('ud')} as="div" className="rounded-lg border border-border bg-card p-2">
        <div className="mb-1 font-semibold">Tiap penerimaan uang (nomor UD)</div>
        <div className="flex flex-wrap justify-between gap-2">
          <span>10 Des · UD-261210-01 · Driver Contoh · {rp(950_000)}</span>
          <span className="text-green-700">{rp(700_000)} dipakai membayar 2 utang Gudang ke Pusat. <span className="text-muted-foreground">{rp(250_000)} tetap di kas.</span> <span className="text-primary underline">Lihat utang yang dibayar</span></span>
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
    title: 'Masuk kas kantor dan bayar utang otomatis',
    body: (
      <>
        <p><strong>Masuk kas kantor</strong> = tunai yang diterima Finance ke Tempat Uang kantor. Hanya uang ini yang <strong>langsung</strong> dipakai sistem untuk membayar utang toko. Tidak ada orang yang menekan tombol bayar.</p>
        <ul className="ml-5 list-disc">
          <li><strong>Dipakai bayar utang toko (otomatis)</strong>: uang toko pemilik nota yang dipakai membayar barang kiriman dari toko lain atau Gudang. Utang yang paling lama dibayar dulu.</li>
          <li><strong>Tetap di kas</strong>: sisanya, karena toko itu sedang tidak punya utang.</li>
        </ul>
        <p>Cara mengecek: Dipakai bayar utang + Tetap di kas = Masuk kas kantor.</p>
      </>
    ),
  },
  {
    focus: 'later',
    title: 'Ke kasir toko dan transfer: utang dibayar nanti',
    body: <p>Uang yang <strong>diserahkan ke kasir toko</strong> membayar utang saat setoran kasir itu diperiksa di tab <strong>Menunggu Verifikasi</strong>. <strong>Transfer</strong> membayar utang saat dicek di tab <strong>Non-tunai</strong>. Uang kurang dari driver ditulis kuning dan sudah tercatat di HRIS.</p>,
  },
  {
    focus: 'debts',
    title: 'Utang toko yang dibayar dari uang driver',
    body: (
      <>
        <p>Tiap baris dibaca seperti kalimat: tanggal uang diterima, <strong>toko mana membayar ke toko mana</strong>, untuk kiriman barang tanggal berapa (nomor IBT di bawahnya), uangnya dari driver siapa (nomor UD), dan jumlahnya.</p>
        <p><strong>Jumlah dibayar otomatis</strong> sama dengan angka hijau di kotak 1. Baris abu-abu bertuliskan <strong>meneruskan</strong>: toko yang menerima uang itu ikut membayar utangnya sendiri; uangnya sama, jadi tidak dijumlah lagi.</p>
        <p>Utang yang sama bisa dibuka di <Menu>Back Office › Pembelian › Hutang Piutang Internal</Menu>; di riwayat pembayarannya tertulis <strong>Dari uang driver</strong> dengan nomor UD yang sama.</p>
      </>
    ),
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
        <p>Satu baris = uang dari <strong>satu toko</strong>:</p>
        <ul className="ml-5 list-disc">
          <li><strong>Dikirim</strong>: hari driver mencatat uang di toko itu, dan nomor tripnya. Titipan toko untuk nota lama tertulis &quot;titipan toko&quot;.</li>
          <li><strong>Toko</strong> dan cabang pemilik notanya, lalu <strong>Nota</strong> yang dibayar.</li>
          <li><strong>Uang</strong> yang benar-benar diterima kantor, dan <strong>Ke mana</strong> uangnya: Kas kantor, Kasir toko, atau Transfer.</li>
          <li><strong>Diterima kantor</strong>: tanggal dan nomor UD.</li>
        </ul>
      </>
    ),
  },
  {
    focus: 'ud',
    title: 'Tiap penerimaan uang (nomor UD)',
    body: (
      <>
        <p>Satu baris = satu kali Finance menerima uang dari driver. Kolom <strong>Utang toko yang dibayar</strong> ditulis seperti kalimat, misalnya &quot;Rp 700.000 dipakai membayar 2 utang Gudang ke Pusat&quot;. Tekan <strong>Lihat utang yang dibayar</strong> untuk rincian tiap utang.</p>
        <p>Uang ke kasir toko atau transfer tertulis &quot;Belum membayar utang&quot;, beserta kapan utangnya dibayar. Penerimaan yang dibatalkan tidak tampil di tab ini; lihat di tab Uang Driver.</p>
      </>
    ),
  },
]

export function DriverMoneySummaryGuide() {
  return <Guide title="Ringkasan Uang Driver" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
