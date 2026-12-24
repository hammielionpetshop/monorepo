'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan Riwayat Transaksi. Tampilan contoh meniru baris filter dan tabel di transaction-list-client.tsx — bila susunannya
 * diubah, ubah juga contoh ini. Contoh tier: nota 101 Reseller semua, 102 Retail + Reseller, 103 Reseller + Agen.
 */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const box = 'rounded-md border border-border bg-background px-2 py-1'
  const tag = 'mr-1 rounded bg-muted px-1 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground'
  const td = 'px-2 py-1.5 whitespace-nowrap'
  const rows = [
    { no: 'TRX-101', name: 'Toko Contoh A', tiers: ['res'], total: 750_000 },
    { no: 'TRX-102', name: 'Toko Contoh B', tiers: ['ret', 'res'], total: 420_000 },
    { no: 'TRX-103', name: 'Toko Contoh C', tiers: ['res', 'age'], total: 1_300_000 },
  ]
  return (
    <div className="space-y-3 text-xs">
      <div className="space-y-2 rounded-lg border border-border bg-card p-3">
        <Spot {...s('period')} as="div" className="flex flex-wrap gap-2 p-1">
          {['Hari Ini', 'Kemarin', 'Minggu Ini', 'Bulan Ini', 'Bulan Lalu'].map((t) => <span key={t} className="rounded-md border border-border px-2 py-0.5">{t}</span>)}
        </Spot>
        <Spot {...s('fields')} as="div" className="grid grid-cols-2 gap-2 p-1 sm:grid-cols-4">
          {[['No. Transaksi', 'Cari nomor…'], ['Nama Produk', 'Cari nama…'], ['Status', 'Semua Status'], ['Jenis Penjualan', 'Semua Jenis'],
            ['Dari Tanggal', '01/12/2026'], ['Sampai Tanggal', '16/12/2026'], ['Customer', 'Toko Contoh'], ['Kasir', 'Semua Kasir']].map(([k, v]) => (
            <div key={k}><div className="text-muted-foreground">{k}</div><div className={box}>{v}</div></div>
          ))}
        </Spot>
        <div className="flex flex-wrap gap-3">
          <Spot {...s('tier')} className="p-1">
            <span className="block text-muted-foreground">Tier (boleh pilih beberapa)</span>
            <span className={`block ${box}`}>☐ Retail &nbsp; ☑ Reseller &nbsp; ☐ Agen</span>
          </Spot>
          <Spot {...s('only')} className="self-end p-1">☐ Tanpa campuran (semua barang di nota harus tier yang dicentang)</Spot>
        </div>
        <Spot {...s('double')} as="div" className="p-1">☐ Hanya yang terindikasi double input</Spot>
        <Spot {...s('apply')} className="p-1">
          <span className="rounded-md bg-primary px-3 py-1 font-medium text-primary-foreground">Terapkan Filter</span>
          <span className="ml-2 rounded-md border border-border px-3 py-1">Reset Filter</span>
        </Spot>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full">
          <thead className="text-left text-muted-foreground">
            <tr>{['No. Transaksi', 'Customer', 'Tier', 'Total', 'Status', 'Aksi'].map((h) => <th key={h} className={`${td} font-medium`}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.no} className="border-t border-border">
                <td className={`${td} font-medium text-primary`}>{r.no}</td>
                <td className={td}>{r.name}</td>
                <td className={td}>
                  {i === 1
                    ? <Spot {...s('column')} className="px-1">{r.tiers.map((t) => <span key={t} className={tag}>{t}</span>)}</Spot>
                    : r.tiers.map((t) => <span key={t} className={tag}>{t}</span>)}
                </td>
                <td className={`${td} tabular-nums`}>{rp(r.total)}</td>
                <td className={td}>Selesai</td>
                <td className={td}>
                  {i === 0 ? (
                    <>
                      <Spot {...s('detail')} className="px-1"><span className="rounded-md border border-primary/30 px-2 py-0.5 text-primary">Detail</span></Spot>
                      <Spot {...s('void')} className="ml-1 px-1"><span className="rounded-md border border-red-300 px-2 py-0.5 text-red-600">Ajukan Void</span></Spot>
                    </>
                  ) : <span className="text-muted-foreground">Detail · Ajukan Void</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Spot {...s('links')} as="div" className="rounded-md border border-border bg-card p-2">
        Nota berasal dari: POS Kasir · Bulk Sale. Void disetujui di: Transaksi › Permintaan Persetujuan
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'period',
    title: 'Pilih periode',
    body: (
      <>
        <p>Buka <Menu>Back Office › Transaksi › Transaksi</Menu>. Halaman ini dipakai untuk mencari dan memeriksa nota penjualan. <strong>Owner dan GM</strong> bisa memilih cabang. Yang terikat satu cabang hanya melihat nota cabangnya.</p>
        <p>Tekan salah satu tombol, misalnya <strong>Hari Ini</strong>. Daftar langsung berubah.</p>
      </>
    ),
  },
  {
    focus: 'fields',
    title: 'Isi yang ingin dicari',
    body: (
      <>
        <p>Isi satu kotak atau beberapa. Nota yang tampil harus cocok dengan <strong>semua</strong> yang diisi. Nomor, nama produk, dan nama customer cukup sebagian.</p>
        <p><strong>Jenis Penjualan</strong> berbeda dari Tier. Jenis Penjualan = dibuat di kasir (Retail) atau lewat Bulk Sale. Tier = harga yang dipakai barangnya.</p>
      </>
    ),
  },
  {
    focus: 'tier',
    title: 'Filter Tier (harga Retail, Reseller, Agen)',
    body: (
      <>
        <p><strong>Baru (16 Des 2026):</strong> dulu nota tidak bisa dicari menurut tier, sekarang bisa, dan boleh pilih beberapa.</p>
        <ol className="ml-5 list-decimal">
          <li>Centang tier yang ingin dilihat. Boleh satu, dua, atau semua.</li>
          <li>Tekan <strong>Terapkan Filter</strong>.</li>
        </ol>
        <p>Nota tampil bila <strong>ada</strong> barang dengan tier yang dicentang. Pada contoh, centang Reseller menampilkan ketiga nota, karena ketiganya memuat barang Reseller.</p>
        <p>Centang Retail dan Reseller = nota yang memuat Retail <strong>atau</strong> Reseller. Tidak ada yang dicentang = semua nota.</p>
      </>
    ),
  },
  {
    focus: 'only',
    title: 'Tanpa campuran',
    body: (
      <>
        <p>Satu nota bisa berisi barang dengan tier berbeda. Centang <strong>Tanpa campuran</strong> bila <strong>semua</strong> barang di nota harus memakai tier yang dicentang.</p>
        <ul className="ml-5 list-disc">
          <li>Reseller + Tanpa campuran: hanya TRX-101.</li>
          <li>Retail + Reseller + Tanpa campuran: TRX-101 dan TRX-102. TRX-103 tidak tampil karena ada Agen.</li>
        </ul>
        <p>Pilihan ini baru bisa dicentang sesudah ada tier yang dipilih.</p>
      </>
    ),
  },
  {
    focus: 'double',
    title: 'Nota yang mungkin terinput dua kali',
    body: <p>Centang untuk melihat nota kembar: kasir, cabang, customer, total, dan barangnya sama, jaraknya paling lama 60 detik. Periksa dulu notanya; belum tentu salah.</p>,
  },
  {
    focus: 'apply',
    title: 'Terapkan atau Reset',
    body: <p>Tekan <strong>Terapkan Filter</strong> sesudah mengisi. Tekan <strong>Reset Filter</strong> untuk mengosongkan semuanya. Filter hanya mengatur tampilan; nota tidak berubah.</p>,
  },
  {
    focus: 'column',
    title: 'Kolom Tier',
    body: <p><strong>ret</strong> = Retail, <strong>res</strong> = Reseller, <strong>age</strong> = Agen. <strong>Baru (24 Des 2026):</strong> dulu namanya Grosir (<strong>gro</strong>), sekarang <strong>Agen</strong>. Harganya tidak berubah, dan nota lama ikut tampil sebagai Agen. Dua tanda berarti notanya campuran. Barang yang sudah dihapus lewat koreksi nota tidak dihitung. Tanda ini tidak ikut tercetak di struk.</p>,
  },
  {
    focus: 'detail',
    title: 'Lihat isi nota',
    body: <p>Tekan <strong>Detail</strong> atau nomor notanya untuk melihat barang, pembayaran, retur, dan riwayat koreksi. Dari sana struk bisa dicetak ulang atau disimpan sebagai gambar.</p>,
  },
  {
    focus: 'void',
    title: 'Ajukan Void (membatalkan nota)',
    body: (
      <>
        <ol className="ml-5 list-decimal">
          <li>Tekan <strong>Ajukan Void</strong> pada nota yang salah. Tombol hanya ada di nota berstatus Selesai.</li>
          <li>Tulis alasannya, lalu kirim. Status menjadi <strong>Menunggu Void</strong>.</li>
          <li><strong>Owner atau GM</strong> menyetujui atau menolak di <Menu>Back Office › Transaksi › Permintaan Persetujuan</Menu>.</li>
        </ol>
        <p>Nota belum batal sebelum disetujui. Sesudah disetujui, stok barang kembali dan piutang nota itu dibatalkan. Bila shift notanya sudah ditutup, uang yang dikembalikan ke pelanggan harus dicatat sendiri di Pendapatan &amp; Pengeluaran.</p>
      </>
    ),
  },
  {
    focus: 'links',
    title: 'Kaitannya ke menu lain',
    body: (
      <ul className="ml-5 list-disc">
        <li>Nota dibuat di <Menu>POS Kasir</Menu> atau <Menu>Back Office › Transaksi › Bulk Sale</Menu>, lalu tampil di sini.</li>
        <li>Barang yang dikembalikan sebagian diurus di <Menu>Back Office › Transaksi › Manajemen Retur</Menu>. Totalnya di sini tampil sesudah dikurangi retur.</li>
        <li>Nota yang salah tidak dihapus. Nota dibatalkan lewat Ajukan Void dan tetap tercatat.</li>
      </ul>
    ),
  },
]

export function TransactionHistoryGuide() {
  return <Guide title="Riwayat Transaksi" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
