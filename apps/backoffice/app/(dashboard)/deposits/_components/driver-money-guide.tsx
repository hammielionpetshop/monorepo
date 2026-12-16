'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Uang Driver. Tampilan contoh meniru TripCard, CashAction, CashNotes, TransferAction, ReceiveCashModal,
 * ReceiveTransferModal, PendingHandovers dan ReceivedList di driver-money-panel.tsx — bila susunannya diubah, ubah juga contoh ini.
 * Merah = lebih dari 3 hari (DRIVER_MONEY_RED_DAYS). Angka contoh saling cocok: titipan 1.750.000 = TRX-001
 * 1.500.000 + TRX-002 250.000; TRX-001 dihitung 1.450.000 → kurang serah 50.000; transfer dicatat 900.000, di mutasi 900.000.
 */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const th = 'px-2 py-1.5 font-medium text-left'
  const td = 'px-2 py-1.5 align-top'
  return (
    <div className="space-y-3 text-sm">
      <Spot {...s('start')} as="div" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
        <span>Uang Driver mulai <strong>14 Des 2026</strong> · uang yang dicatat driver sebelum tanggal itu diurus di kasir.</span>
        <span className="rounded-md border border-border px-2 py-0.5">Ubah tanggal mulai</span>
      </Spot>
      <Spot {...s('section')} as="div" className="text-xs font-semibold">Belum diterima — trip Selesai (1)</Spot>
      <div className="rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-3 py-2">
          <Spot {...s('trip')} as="div" className="px-1">
            <p className="font-semibold text-primary">TR-261211-1 <span className="ml-1 rounded-md border border-blue-500/20 bg-blue-500/10 px-1.5 text-xs text-blue-700">Truk</span></p>
            <p className="text-xs text-muted-foreground">Pembawa uang: <span className="font-medium text-foreground">Driver Contoh</span> · Awak: Driver Contoh, Kenek Contoh</p>
          </Spot>
          <Spot {...s('totals')} as="div" className="px-1 text-right text-xs">
            <p>Tunai <span className="font-semibold">{rp(1_750_000)}</span></p>
            <p>Transfer <span className="font-semibold">{rp(900_000)}</span></p>
          </Spot>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
          <span className="text-xs text-muted-foreground">Tunai belum diterima: <b className="text-foreground">{rp(1_750_000)}</b> · tekan Terima di tiap nota, atau centang beberapa nota yang tujuannya sama</span>
          <Spot {...s('many')} className="rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground">Terima 2 nota yang dicentang</Spot>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-xs">
            <thead className="text-muted-foreground">
              <tr className="border-b border-border">
                <th className={th}>Toko / tujuan</th><th className={th}>Cara bayar</th><th className={th}>Nota (cabang · tagihan)</th>
                <th className={`${th} text-right`}>Dibawa / ditransfer</th><th className={th}>Dicatat</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border bg-red-500/10">
                <td className={`${td} font-medium`}>Toko Contoh A</td>
                <td className={td}><Spot {...s('method')} className="px-1">Bayar sebagian (titip cash)</Spot></td>
                <td className={td}>
                  <Spot {...s('notes')} as="div" className="px-1">☑ <b>TRX-001</b> · Gudang · {rp(1_500_000)}<br /><span className="text-muted-foreground">bagian titipan {rp(1_500_000)} (bisa diubah)</span></Spot>
                  <Spot {...s('receive')} className="my-1 inline-block rounded-md bg-primary px-2 py-1 font-medium text-primary-foreground">Terima</Spot>
                  <div className="px-1">☑ <b>TRX-002</b> · Gudang · {rp(500_000)}<br /><span className="text-muted-foreground">bagian titipan {rp(250_000)} (bisa diubah)</span></div>
                  <span className="my-1 inline-block rounded-md bg-primary px-2 py-1 font-medium text-primary-foreground">Terima</span>
                </td>
                <td className={`${td} text-right`}><Spot {...s('amount')} className="px-1 font-semibold">{rp(1_750_000)}</Spot><div className="text-muted-foreground">dari {rp(2_000_000)}</div></td>
                <td className={td}><Spot {...s('age')} className="px-1 font-semibold text-red-600">07 Des 10.15 (4 hari)</Spot></td>
              </tr>
              <tr>
                <td className={`${td} font-medium`}>Toko Contoh B</td>
                <td className={td}>Lunas transfer <Spot {...s('proof')} className="px-1 text-primary underline">foto bukti</Spot></td>
                <td className={td}><b>TRX-003</b> · Gudang · {rp(900_000)}</td>
                <td className={`${td} text-right`}>
                  <div className="font-semibold">{rp(900_000)}</div>
                  <Spot {...s('transfer')} className="mt-1 inline-block rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground">Terima transfer</Spot>
                </td>
                <td className={`${td} text-muted-foreground`}>11 Des 13.40 (0 hari)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <Spot {...s('form')} as="div" className="rounded-lg border border-border bg-card p-3 text-xs">
        <div className="mb-2 font-semibold">Terima nota TRX-001</div>
        <div className="mb-1 font-medium">Uangnya ke mana? *</div>
        <div className="mb-2 grid grid-cols-2 gap-2">
          <div className="rounded-md border border-primary bg-primary/10 px-2 py-1">Kas / rekening Finance</div>
          <Spot {...s('branch')} as="div" className="rounded-md border border-border px-2 py-1">Serahkan ke Gudang</Spot>
        </div>
        <div className="mb-2"><div className="mb-1 font-medium">Masuk ke Tempat Uang (dipegang Finance) *</div><div className="rounded-md border border-border bg-background px-2 py-1">Brankas Kantor (Tunai)</div></div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Spot {...s('share')} as="div" className="p-1"><div className="mb-1 font-medium">Bagian nota ini dari titipan {rp(1_750_000)} *</div><div className="rounded-md border border-border bg-background px-2 py-1 text-right">1.500.000</div></Spot>
          <div className="p-1"><div className="mb-1 font-medium">Uang yang benar-benar diterima (hitung fisik) *</div><div className="rounded-md border border-border bg-background px-2 py-1 text-right">1.450.000</div></div>
        </div>
        <Spot {...s('short')} as="div" className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-amber-800">
          Kurang serah {rp(50_000)} dicatat atas nama <b>Driver Contoh</b>.
        </Spot>
      </Spot>
      <Spot {...s('waiting')} as="div" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
        <div className="font-semibold">Diserahkan ke cabang, belum diterima kasir (1)</div>
        <div><b>UD-261216-02</b> · Toko Contoh Pusat · <b>{rp(471_500)}</b></div>
        <div className="text-red-600">Laporan kasir Kasir Contoh: Belum terima — uang masih dibawa driver</div>
      </Spot>
      <Spot {...s('transferForm')} as="div" className="rounded-lg border border-border bg-card p-3 text-xs">
        <div className="mb-2 font-semibold">Terima transfer Toko Contoh B</div>
        <div className="mb-2 rounded-md bg-muted/50 px-2 py-1">Trip TR-261211-1 · dicatat oleh <b>Driver Contoh</b> · Transfer yang dicatat driver: <b>{rp(900_000)}</b> <span className="text-primary underline">lihat foto bukti</span></div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div><div className="mb-1 font-medium">Masuk ke rekening (metode bayar) *</div><div className="rounded-md border border-border bg-background px-2 py-1">BCA</div></div>
          <div><div className="mb-1 font-medium">Uang yang masuk menurut mutasi bank *</div><div className="rounded-md border border-border bg-background px-2 py-1 text-right">900.000</div></div>
        </div>
      </Spot>
      <Spot {...s('hold')} as="div" className="rounded-lg border border-border bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
        <b>TRX-010 · Ditahan:</b> Nota TRX-010 (Toko Contoh C): sisa piutang di kasir {rp(0)}, kurang dari {rp(400_000)} yang dibayar toko — kemungkinan sudah dilunasi di kasir.
      </Spot>
      <Spot {...s('self')} as="div" className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <b className="text-foreground">AS-261211-2 · Antar sendiri · Toko Contoh</b> — Tunai antar sendiri diserahkan PJ ke laci kasir cabang, lalu ikut Setoran shift cabang itu — tidak diterima di sini.
      </Spot>
      <Spot {...s('locked')} as="div" className="rounded-lg border border-dashed border-border bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
        <b>Trip belum selesai — terkunci (1)</b> · TR-261211-2 · 🔒 Trip belum Selesai — uang belum bisa diterima.
      </Spot>
      <Spot {...s('received')} as="div" className="rounded-lg border border-border bg-card p-2 text-xs">
        <div className="mb-1 font-semibold">Sudah diterima — 30 hari terakhir (1)</div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><b>UD-261210-01</b> <span className="rounded border border-border px-1 text-[10px] text-muted-foreground">Tunai</span><br />TR-261210-1 · Driver Contoh</div>
          <div className="min-w-[260px] flex-1">
            <div className="flex items-start justify-between gap-2 border-b border-dashed border-border py-1">
              <span>TRX-005 · Toko Contoh D · Gudang · {rp(600_000)}</span>
              <Spot {...s('cancelNote')} className="shrink-0 px-1 text-red-600 underline">Batalkan nota ini</Spot>
            </div>
            <div className="flex items-start justify-between gap-2 py-1">
              <span>TRX-006 · Toko Contoh E · Gudang · {rp(300_000)}<br />TRX-007 · Toko Contoh E · Gudang · {rp(100_000)} <span className="text-amber-700">· sampai {rp(50_000)}</span></span>
              <span className="shrink-0 px-1 text-red-600 underline">Batalkan 2 nota ini</span>
            </div>
          </div>
          <div className="text-right"><b>{rp(950_000)}</b><br /><span className="text-amber-700">kurang serah {rp(50_000)}</span></div>
          <Spot {...s('cancel')} className="px-1 text-red-600 underline">Batalkan semua</Spot>
        </div>
      </Spot>
      <Spot {...s('links')} as="div" className="rounded-md border border-border bg-card p-2 text-xs">
        <div className="mb-1 font-semibold">Angka di tab ini berasal dari:</div>
        <div>Logistik › Trip Saya (driver) · Logistik › Antar Sendiri (PJ toko)</div>
        <div className="mt-1 font-semibold">Sesudah Terima, uangnya tampil di:</div>
        <div>Laporan Piutang (nota lunas) · Finance › Saldo Tempat Uang · Utang Antar Cabang · Setoran vs Untung</div>
        <div>Transfer: Setoran › tab Non-tunai (dicek rekeningnya) · Dana Belum Cair</div>
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'start',
    title: 'Tanggal mulai Uang Driver',
    body: (
      <>
        <p>Baris paling atas menunjukkan sejak tanggal berapa uang driver diterima lewat tab ini. Uang yang dicatat driver <strong>sebelum</strong> tanggal itu tidak tampil dan tidak bisa diterima di sini: uangnya diurus di kasir (pelunasan piutang di kasir).</p>
        <p>Owner/GM menekan <strong>Isi tanggal mulai</strong> / <strong>Ubah tanggal mulai</strong>, memilih tanggal (paling jauh 31 hari ke depan), menulis alasan, lalu Simpan. Perubahannya tercatat di Log Aktivitas.</p>
        <p>Selama tanggal belum diisi, baris ini kuning dan semua uang driver sejak Logistik dipakai ikut tampil, termasuk yang mungkin sudah dilunasi di kasir (tampil Ditahan).</p>
        <p>Yang dihitung adalah tanggal driver mencatat cara bayar di toko, bukan tanggal trip dibuat.</p>
      </>
    ),
  },
  {
    focus: 'section',
    title: 'Uang yang dibawa pulang driver',
    body: (
      <>
        <p>Tab ini menampilkan uang dari toko pelanggan yang <strong>dibawa driver truk</strong> atau <strong>pengantar antar sendiri</strong>, beserta transfer toko yang dilaporkan driver. Yang mengerjakan: <strong>Finance</strong>, Owner, atau GM.</p>
        <p><strong>Tunai trip truk</strong> diterima <strong>per nota</strong> dengan tombol <strong>Terima</strong>. Piutang nota langsung dibayar, dan uangnya masuk Tempat Uang Finance atau diserahkan ke toko pemilik nota.</p>
        <p><strong>Transfer</strong> (truk dan antar sendiri) diterima <strong>per toko</strong> dengan tombol <strong>Terima transfer</strong> sesudah dicocokkan dengan mutasi bank. Piutang nota lunas, lalu transfernya ikut dicek rekeningnya di tab <strong>Non-tunai</strong> seperti pelunasan transfer lain.</p>
        <p>Hanya cara bayar yang ada uangnya yang tampil: <strong>Lunas cash</strong>, <strong>Lunas transfer</strong>, dan <strong>Bayar sebagian</strong>. Tempo dan &quot;tidak ada tagihan&quot; tidak tampil.</p>
      </>
    ),
  },
  {
    focus: 'trip',
    title: 'Satu kotak = satu trip',
    body: (
      <>
        <p>Nomor trip (TR-… truk, AS-… antar sendiri), tanda <strong>Truk</strong> atau <strong>Antar sendiri · cabang</strong>, dan <strong>Pembawa uang</strong>.</p>
        <p>Pembawa uang truk = <strong>driver</strong> (kenek tidak). Antar sendiri = <strong>PJ</strong> yang mengantar. Orang inilah yang menyerahkan uang ke kantor.</p>
        <p>Klik nomor trip truk untuk membuka rincian trip di web Logistik.</p>
      </>
    ),
  },
  {
    focus: 'totals',
    title: 'Jumlah tunai dan transfer',
    body: <p><strong>Tunai</strong> = Lunas cash + Bayar sebagian yang dibawa pulang. <strong>Transfer</strong> = transfer toko yang dilaporkan driver; uangnya sudah di rekening, dicocokkan dengan mutasi.</p>,
  },
  {
    focus: 'method',
    title: 'Cara bayar',
    body: <p>Cara bayar yang dipilih driver saat menekan Terkirim di toko. <strong>Bayar sebagian</strong> = toko hanya membayar sebagian; sisanya tetap piutang toko dan ditagih kantor.</p>,
  },
  {
    focus: 'notes',
    title: 'Nota dan tagihannya',
    body: <p>Nota kasir yang diantar ke toko itu, cabang kasir pembuat nota, dan sisa piutang nota saat Terkirim. Satu kunjungan bisa membawa beberapa nota. Nota yang sudah diterima bertanda ✓ beserta nomor UD-nya.</p>,
  },
  {
    focus: 'amount',
    title: 'Dibawa / ditransfer',
    body: <p>Uang yang <strong>dilaporkan driver</strong> diterima dari toko. Untuk Bayar sebagian tertulis juga total tagihannya (&quot;dari …&quot;). Angka ini laporan driver, belum dihitung Finance.</p>,
  },
  {
    focus: 'receive',
    title: 'Terima satu nota (Finance)',
    body: (
      <>
        <p><strong>Baru (16 Des 2026):</strong> dulu semua tunai satu trip diterima sekaligus ke satu tempat, sekarang diterima per nota dan tiap nota boleh beda tujuan.</p>
        <ol className="ml-5 list-decimal">
          <li>Buka <Menu>Back Office › Shift › Setoran › tab Uang Driver</Menu>.</li>
          <li>Hitung uang dari driver untuk nota itu.</li>
          <li>Tekan <strong>Terima</strong> di sebelah notanya. Tombol muncul bila trip sudah Selesai dan notanya cocok.</li>
        </ol>
        <p>Nota lain tetap menunggu di daftar sampai diterima juga.</p>
      </>
    ),
  },
  {
    focus: 'many',
    title: 'Beberapa nota ke tujuan yang sama',
    body: <p>Centang nota-notanya, lalu tekan <strong>Terima … nota yang dicentang</strong>. Cukup pilih tujuan sekali; uang tiap nota tetap dihitung dan diketik sendiri. Untuk diserahkan ke toko, semua nota yang dicentang harus milik toko yang sama.</p>,
  },
  {
    focus: 'form',
    title: 'Isi jendela Terima',
    body: (
      <ol className="ml-5 list-decimal">
        <li>Pilih <strong>Uangnya ke mana?</strong></li>
        <li>Bila ke <strong>Kas / rekening Finance</strong>, pilih Tempat Uangnya, misalnya Brankas Kantor.</li>
        <li>Ketik <strong>Uang yang benar-benar diterima</strong> dari hasil hitung. Tidak boleh lebih dari uang yang dibawa driver; uang lebih dikembalikan ke driver atau dicatat di Arus Kas.</li>
        <li>Catatan boleh kosong. Tekan <strong>Terima</strong>.</li>
      </ol>
    ),
  },
  {
    focus: 'branch',
    title: 'Uangnya diserahkan ke toko pemilik nota',
    body: (
      <>
        <p><strong>Baru (16 Des 2026):</strong> dulu uang driver selalu disimpan Finance, sekarang boleh diserahkan ke toko/cabang pemilik nota.</p>
        <ol className="ml-5 list-decimal">
          <li><strong>Finance</strong> memilih <strong>Serahkan ke …</strong> (nama toko pemilik nota), lalu menekan <strong>Serahkan</strong>. Piutang nota langsung dibayar.</li>
          <li>Finance menyerahkan uang fisiknya ke toko itu.</li>
          <li><strong>Kasir</strong> toko membuka <Menu>POS Kasir › Shift</Menu>, menghitung uangnya, lalu menekan <strong>Terima</strong>.</li>
        </ol>
        <p>Uangnya baru dihitung di laci toko sesudah kasir menekan Terima. Karena itu setoran shift mereka tidak menjadi kurang atau lebih. Uang itu lalu ikut disetor bersama shift kasir tersebut; utang antar cabang dibayar saat setoran itu diverifikasi.</p>
      </>
    ),
  },
  {
    focus: 'waiting',
    title: 'Menunggu diterima kasir',
    body: (
      <>
        <p>Kotak ini berisi uang yang sudah Anda serahkan ke toko tetapi belum diterima kasirnya. Kasir <strong>tidak bisa menutup shift</strong> sebelum menekan <strong>Terima</strong>, atau <strong>Belum terima</strong> / <strong>Jumlah tidak cocok</strong> dengan laporan. Laporannya tampil merah di sini.</p>
        <p>Uangnya belum sampai: antar uangnya, lalu kasir menekan Terima. Salah serah atau jumlahnya beda: <strong>Owner/GM</strong> menekan <strong>Batalkan</strong> di Sudah diterima, lalu Finance menerima notanya lagi dengan benar.</p>
        <p>Shift yang ditutup otomatis oleh sistem pada malam hari tidak tertahan; uangnya tetap menunggu kasir shift berikutnya.</p>
      </>
    ),
  },
  {
    focus: 'share',
    title: 'Toko menitip satu uang untuk beberapa nota',
    body: (
      <>
        <p>Bila toko hanya menitip sebagian untuk beberapa nota, sistem mengisi nota paling atas dulu. Anda boleh mengubah <strong>Bagian nota ini</strong>, misalnya supaya nota toko lain yang dilunasi dulu.</p>
        <p>Nota yang belum terbayar penuh dianggap <strong>dicicil</strong>: sisanya tetap piutang toko dan ditagih seperti biasa.</p>
      </>
    ),
  },
  {
    focus: 'short',
    title: 'Kalau uangnya kurang',
    body: (
      <>
        <p>Bila uang yang dihitung lebih kecil, selisihnya tercatat sebagai <strong>kurang serah atas nama pembawa uang</strong> (driver). Piutang nota tetap dibayar sebesar yang diserahkan toko ke driver, karena toko sudah membayar.</p>
        <p>Kurang serah otomatis muncul di <strong>HRIS › Logistik › Kurang Serah Uang Driver</strong> dan di Beranda HRIS bagian HR & Finance. Di sana HR mengajukan Potongan Lain (disahkan Owner/GM), Finance mencatat ganti tunai, atau Owner/GM menyatakan tidak dipotong. Gaji <strong>tidak</strong> dipotong otomatis.</p>
      </>
    ),
  },
  {
    focus: 'hold',
    title: 'Tunai ditahan — cocokkan dulu',
    body: (
      <>
        <p>Bila sisa piutang sebuah nota di kasir sudah lebih kecil dari yang dibayar toko (biasanya karena pelunasannya sudah diketik di kasir), nota itu <strong>ditahan</strong> supaya uang tidak tercatat dua kali. Nota lain di trip yang sama tetap bisa diterima.</p>
        <p>Cek pelunasan nota itu di <Menu>Back Office › Laporan › Riwayat Pelunasan</Menu>. Bila pelunasan kasir itu sebenarnya uang dari driver ini, batalkan pelunasan kasir tersebut (Owner/GM), lalu muat ulang tab ini. Alasan lain (nota dibatalkan, nota tidak tercatat) ikut tertulis di kotak kuning.</p>
      </>
    ),
  },
  {
    focus: 'self',
    title: 'Antar sendiri: tunai lewat laci cabang',
    body: <p>Tunai antar sendiri diserahkan PJ ke <strong>laci kasir cabang</strong> (Logistik › Antar Sendiri › Terima tunai oleh cabang), lalu ikut <strong>Setoran shift</strong> cabang itu. Karena itu tidak ada tombol Terima untuk antar sendiri di tab ini; sesudah diterima laci cabang, tunainya hilang dari Belum diterima. Begitu juga tunai truk yang sudah diterima pindah ke Sudah diterima.</p>,
  },
  {
    focus: 'proof',
    title: 'Foto bukti transfer',
    body: <p>Untuk Lunas transfer, klik <strong>foto bukti</strong> untuk melihat foto yang dipotret driver. Foto dibuka di web Logistik/HRIS, jadi perlu masuk dengan akun HRIS.</p>,
  },
  {
    focus: 'transfer',
    title: 'Terima transfer (Finance)',
    body: (
      <>
        <p>Tiap toko yang membayar transfer punya tombol <strong>Terima transfer</strong> sendiri, karena uangnya masuk bank di jam yang berbeda. Tombol muncul bila trip sudah Selesai dan nota toko itu cocok.</p>
        <p>Buka mutasi rekening dulu. Bila transfernya <strong>belum ada</strong> di mutasi, jangan ditekan; biarkan menunggu dan tanyakan ke toko.</p>
        <p>Bila tertulis <strong>Ditahan — cocokkan dulu</strong>, alasannya sama dengan tunai ditahan (lihat langkah <strong>Tunai ditahan — cocokkan dulu</strong> di atas).</p>
      </>
    ),
  },
  {
    focus: 'transferForm',
    title: 'Isi jendela Terima transfer',
    body: (
      <>
        <ol className="ml-5 list-decimal">
          <li>Pilih <strong>Masuk ke rekening</strong>: metode bayar rekening penerima. Yang muncul hanya metode yang ditautkan ke rekening di cabang nota (Metode bayar per toko).</li>
          <li>Ketik <strong>Uang yang masuk menurut mutasi bank</strong>. Tidak boleh lebih dari yang dicatat driver.</li>
          <li>Catatan boleh kosong. Tekan <strong>Terima transfer</strong>.</li>
        </ol>
        <p>Bila uang yang masuk <strong>lebih kecil</strong> dari catatan driver, piutang nota lunas sebesar yang masuk saja; <strong>sisanya tetap piutang toko</strong> dan ditagih lagi ke toko. Driver tidak menanggung, karena uang transfer tidak lewat tangan driver.</p>
        <p>Sesudah Terima, transfer itu muncul di <Menu>Back Office › Shift › Setoran › tab Non-tunai</Menu> pada baris cabang nota, tanggal hari ini, metode yang dipilih. Finance mengeceknya di sana seperti biasa (cocokkan rekening, Sudah masuk / Belum cair); pelunasan otomatis utang antar cabang terjadi di langkah itu.</p>
      </>
    ),
  },
  {
    focus: 'age',
    title: 'Sudah berapa lama',
    body: <p>Jam driver mencatat cara bayar dan sudah berapa hari. Baris <span className="text-red-600">merah</span> = trip sudah Selesai dan uangnya lebih dari 3 hari belum diterima: tagih ke pembawa uang.</p>,
  },
  {
    focus: 'locked',
    title: 'Trip belum selesai — terkunci',
    body: (
      <>
        <p>Trip yang masih berjalan tetap tampil supaya Finance tahu ada uang di jalan, tetapi <strong>terkunci</strong>.</p>
        <p>Bila driver sudah sampai kantor tetapi trip belum Selesai, minta driver menekan <strong>Sampai Garasi</strong> di <Menu>Logistik › Trip Saya</Menu> dulu.</p>
      </>
    ),
  },
  {
    focus: 'received',
    title: 'Sudah diterima',
    body: <p>Daftar penerimaan 30 hari terakhir: nomor <strong>UD-…</strong> bertanda <strong>Tunai</strong> atau <strong>Transfer</strong>, trip, pembawa uang, nota yang lunas, uang yang sampai per nota, Tempat Uang tujuan (transfer: metode/rekening), siapa yang menerima. Kurang serah ditulis kuning. Uang yang diserahkan ke toko bertanda <strong>Menunggu diterima kasir</strong>, atau ✓ dengan nama kasir dan nomor shift-nya. Transfer yang masuk kurang dari catatan driver ditulis &quot;sisa tetap piutang toko&quot;. Penerimaan yang dibatalkan tetap tampil dicoret beserta alasannya; bila hanya satu nota yang dibatalkan, tertulis juga nomor penggantinya.</p>,
  },
  {
    focus: 'cancelNote',
    title: 'Salah satu nota saja: Batalkan nota ini (Owner/GM)',
    body: (
      <>
        <p><strong>Baru (14 Des 2026):</strong> dulu satu nota salah berarti semua nota trip itu ikut dibatalkan, sekarang cukup nota yang salah.</p>
        <ol className="ml-5 list-decimal">
          <li>Di <Menu>Back Office › Shift › Setoran › tab Uang Driver</Menu>, cari notanya di <strong>Sudah diterima</strong>.</li>
          <li><strong>Owner/GM</strong> menekan <strong>Batalkan nota ini</strong> di sebelah nota itu.</li>
          <li>Tulis alasan, lalu tekan <strong>Batalkan nota ini</strong>.</li>
          <li>Bila catatan driver yang salah, betulkan cara bayarnya di Logistik.</li>
          <li>Trip muncul lagi di <strong>Belum diterima</strong> dengan nota itu saja. <strong>Finance</strong> menekan <strong>Terima</strong> lagi.</li>
        </ol>
        <p>Nota toko lain <strong>tetap lunas</strong>. Nomor UD lama dicoret, lalu nota lain pindah ke nomor UD baru dengan tanggal, Tempat Uang, dan kurang serah yang sama. Saldo Tempat Uang hanya berkurang sebesar uang nota yang dibatalkan.</p>
        <p>Bila beberapa nota satu toko diterima sekaligus, tombolnya tertulis <strong>Batalkan 2 nota ini</strong>: nota-nota itu batal bersama, karena driver mencatatnya sebagai satu pembayaran.</p>
      </>
    ),
  },
  {
    focus: 'cancel',
    title: 'Batalkan semua (Owner/GM)',
    body: (
      <>
        <p>Bila yang salah seluruh penerimaan, misalnya salah Tempat Uang, <strong>Owner/GM</strong> menekan <strong>Batalkan semua</strong> (tertulis <strong>Batalkan</strong> bila isinya hanya satu toko) dan mengisi alasan. Pelunasan nota dibatalkan (piutang terbuka lagi), uang dibalik dari Tempat Uang, pelunasan otomatis utang antar cabang ikut dibalik, dan trip kembali ke Belum diterima untuk diterima ulang dengan angka benar.</p>
        <p>Penerimaan tunai yang kurang serahnya <strong>sudah ditindaklanjuti di HRIS</strong> (Potongan Lain menunggu/berjalan, ganti tunai, atau tidak dipotong) tidak bisa dibatalkan. Batalkan atau tolak tindak lanjut itu dulu di HRIS, baru tekan Batalkan di sini. Untuk <strong>Batalkan nota ini</strong>, yang diperiksa hanya kurang serah toko itu.</p>
        <p>Selama penerimaan masih berlaku, cara bayar toko itu juga tidak bisa dikoreksi di Logistik HRIS.</p>
        <p>Untuk <strong>transfer</strong>: pelunasan nota dibatalkan dan transfernya keluar dari antrean Non-tunai. Bila baris Non-tunai itu sudah dicek, baris itu bertanda angka berubah — periksa lagi di tab Non-tunai.</p>
        <p>Untuk uang yang <strong>diserahkan ke toko</strong>: bisa dibatalkan selama kasir belum menerima, atau sudah menerima tetapi shift-nya masih buka (uangnya harus diambil lagi dari laci). Sesudah shift itu ditutup tidak bisa dibatalkan.</p>
        <p>Tidak ada data yang dihapus; semua tercatat di Log Aktivitas.</p>
      </>
    ),
  },
  {
    focus: 'links',
    title: 'Kaitannya ke menu lain',
    body: (
      <ul className="ml-5 list-disc">
        <li>Data dicatat driver di <Menu>Logistik › Trip Saya</Menu> dan pengantar di <Menu>Logistik › Antar Sendiri</Menu>. Bila cara bayar salah, dikoreksi di sana (bukan di Back Office); bila uangnya sudah diterima, tekan Batalkan nota ini dulu.</li>
        <li>Sesudah Terima: piutang nota lunas (Laporan › Piutang dan Riwayat Pelunasan, pelunasan bertanda &quot;Uang Driver UD-…&quot;), uang masuk saldo Tempat Uang di Finance, dan seperti setoran cabang pemilik nota uangnya otomatis membayar utang antar cabang. Setoran vs Untung ikut mencatat kurang serah.</li>
        <li>Uang yang diserahkan ke toko tampil di <Menu>POS Kasir › Shift</Menu> toko itu, lalu masuk <Menu>Setoran › Menunggu Verifikasi</Menu> bersama setoran shift kasir yang menerimanya.</li>
        <li>Transfer yang diterima di sini masuk antrean <Menu>Setoran › Non-tunai</Menu> dan Dana Belum Cair sampai dicek rekeningnya.</li>
        <li>Di HRIS, <Menu>Logistik › Laporan</Menu> membaca penerimaan di tab ini untuk kolom Sudah diterima Finance / Belum diterima Finance.</li>
        <li>Pelunasan dari Uang Driver tidak bisa dibatalkan satu per satu di halaman pelanggan; batalkan lewat tab ini.</li>
      </ul>
    ),
  },
]

export function DriverMoneyGuide() {
  return <Guide title="Uang Driver" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
