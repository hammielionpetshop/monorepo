'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Riwayat (setoran tunai + verifikasi non-tunai). Tampilan contoh meniru tabel tab history di
 * deposits-client.tsx — bila kolomnya diubah, ubah juga contoh ini. Angka contoh: kas 5.600.000, diterima
 * 5.550.000 (kurang 50.000 kasir); setoran melunasi 1 tagihan internal 4.000.000, sisanya setoran bebas.
 */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const th = 'px-2 py-1.5 font-medium'
  const td = 'px-2 py-1.5 align-top'
  return (
    <div className="space-y-3 text-sm">
      <Spot {...s('filter')} as="div" className="flex flex-wrap gap-2 p-1 text-xs">
        <span className="rounded-md border border-border bg-background px-2 py-1">Dari 01/12/2026</span>
        <span className="rounded-md border border-border bg-background px-2 py-1">sampai 12/12/2026</span>
      </Spot>
      <div className="text-xs font-semibold">Setoran tunai</div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[860px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Nomor</th>
              <th className={`${th} text-left`}>Cabang</th>
              <th className={`${th} text-left`}>Tujuan</th>
              <th className={`${th} text-right`}>Kas shift</th>
              <th className={`${th} text-right`}>Diterima</th>
              <th className={`${th} text-left`}>Status</th>
              <th className={`${th} text-left`}>Oleh</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <td className={td}>
                <Spot {...s('number')} className="px-1">
                  STN-TC-261212-01
                  <span className="block text-muted-foreground">12/12/2026 · 2 shift · diterima BO</span>
                </Spot>
              </td>
              <td className={td}><span className="opacity-50">Toko Contoh</span></td>
              <td className={td}><span className="opacity-50">Brankas Kantor</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-50">{rp(5_600_000)}</span></td>
              <td className={`${td} text-right`}>
                <Spot {...s('received')} className="px-1 tabular-nums">
                  {rp(5_550_000)}
                  <span className="block text-red-600">{rp(-50_000)}</span>
                  <span className="block text-muted-foreground">Kurang dari kasir {rp(-50_000)} · Kasir Contoh</span>
                </Spot>
              </td>
              <td className={td}>
                <Spot {...s('status')} className="px-1">
                  <span className="rounded-md border border-green-500/20 bg-green-500/10 px-1.5 py-0.5 text-green-700">Terverifikasi</span>
                </Spot>
              </td>
              <td className={td}>
                <Spot {...s('by')} className="px-1 text-muted-foreground">
                  Finance Contoh
                  <span className="block">12/12/2026 10.15</span>
                  <span className="block">dipegang Finance</span>
                </Spot>
                <Spot {...s('settle')} as="div" className="mt-1 px-1 text-muted-foreground">
                  <div>Toko Contoh → Gudang Contoh IBT-0456: {rp(4_000_000)}</div>
                  <div>Setoran bebas Toko Contoh: {rp(1_550_000)}</div>
                </Spot>
              </td>
              <td className={`${td} text-right`}>
                <Spot {...s('actions')} className="px-1">
                  <span className="block text-primary underline">📷 Lihat bukti</span>
                  <span className="block text-primary underline">Koreksi</span>
                </Spot>
              </td>
            </tr>
            <tr>
              <td className={td}>
                <span className="opacity-50">STN-TC-261210-01<span className="block">10/12/2026 · 1 shift · lapor POS</span></span>
              </td>
              <td className={td}><span className="opacity-50">Toko Contoh</span></td>
              <td className={td}><span className="opacity-50">Rekening BRI Contoh</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-50">{rp(2_000_000)}</span></td>
              <td className={`${td} text-right`}><span className="opacity-50">-</span></td>
              <td className={td}>
                <Spot {...s('cancelled')} className="px-1">
                  <span className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-muted-foreground">Batal</span>
                  <span className="block text-muted-foreground">uang tidak ada di mutasi</span>
                </Spot>
              </td>
              <td className={td}><span className="opacity-50">Finance Contoh</span></td>
              <td className={td} />
            </tr>
          </tbody>
        </table>
      </div>
      <Spot {...s('noncash')} as="div" className="space-y-1 p-1">
        <div className="text-xs font-semibold">Verifikasi non-tunai</div>
        <div className="flex flex-wrap gap-3 rounded-lg border border-border bg-card px-2 py-1.5 text-xs">
          <span>11/12/2026</span><span>Toko Contoh · #1</span><span>QRIS Contoh → Rekening BRI Contoh</span>
          <span className="tabular-nums">{rp(3_240_000)} <span className="text-red-600">{rp(-10_000)}</span></span>
          <span className="text-muted-foreground">Potongan bank</span><span className="text-muted-foreground">Finance Contoh · 12/12 09.00</span>
        </div>
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'filter',
    title: 'Rentang tanggal',
    body: (
      <>
        <p>Tab ini <strong>hanya untuk dibaca dan diperiksa</strong>: semua setoran tunai dan verifikasi non-tunai yang sudah diproses. Pilih rentang tanggal untuk membatasi daftar.</p>
        <p>Isinya dua bagian: <strong>Setoran tunai</strong> (atas) dan <strong>Verifikasi non-tunai</strong> (bawah).</p>
      </>
    ),
  },
  {
    focus: 'number',
    title: 'Nomor setoran',
    body: (
      <>
        <p>Nomor setoran: <strong>STN</strong> - kode toko - tanggal (TTBBHH) - urutan. Di bawahnya: tanggal setor/diterima, jumlah shift, dan jalurnya:</p>
        <ul className="ml-5 list-disc">
          <li><strong>lapor POS</strong> — kasir setor ke bank lalu melapor di <Menu>POS › Setor Tunai</Menu>, diperiksa di tab Menunggu Verifikasi.</li>
          <li><strong>diterima BO</strong> — uang diantar ke kantor dan dicatat lewat Terima Setoran.</li>
        </ul>
        <p>Tulisan <span className="text-amber-700">koreksi atas …</span> = setoran ini pengganti setoran lama yang dikoreksi.</p>
      </>
    ),
  },
  {
    focus: 'received',
    title: 'Diterima, selisih, dan sebabnya',
    body: (
      <>
        <p>Angka yang diketik Finance saat verifikasi (dari hitungan uang atau mutasi), selisihnya terhadap Kas shift, lalu rincian sebab selisih — termasuk nama kasir bila dibebankan ke kasir.</p>
        <p>Ini yang tercatat masuk ke saldo Tempat Uang di kolom <strong>Tujuan</strong>.</p>
      </>
    ),
  },
  {
    focus: 'status',
    title: 'Status',
    body: (
      <>
        <ul className="ml-5 list-disc">
          <li><strong className="text-green-700">Terverifikasi</strong> — uang sudah diterima dan masuk saldo.</li>
          <li><strong className="text-amber-700">Dikoreksi</strong> — angkanya sudah dibetulkan Owner/GM; tanda <strong>→ nomor baru</strong> menunjukkan setoran penggantinya. Saldo dari setoran lama sudah dibalik otomatis.</li>
          <li><strong>Batal</strong> — laporan dibatalkan (alasan tertulis di bawahnya); shift-nya kembali ke Tunai belum disetor.</li>
        </ul>
      </>
    ),
  },
  {
    focus: 'cancelled',
    title: 'Setoran batal',
    body: (
      <>
        <p>Setoran yang dibatalkan tetap tercatat di sini (tidak dihapus) beserta alasannya dan siapa yang membatalkan, supaya bisa ditelusuri.</p>
        <p>Batal tidak mengubah saldo apa pun, karena setoran itu belum pernah diverifikasi.</p>
      </>
    ),
  },
  {
    focus: 'by',
    title: 'Oleh — siapa dan dipegang siapa',
    body: (
      <>
        <p>Nama yang memverifikasi (atau membatalkan) dan jamnya, serta <strong>dipegang</strong> siapa Tempat Uang tujuannya: Finance, Toko, atau Lainnya.</p>
        <p>Tulisan jingga <span className="text-amber-700">belum sampai kantor — tidak melunasi utang internal</span> = uang disimpan di Tempat Uang yang bukan dipegang Finance, jadi belum dipakai untuk melunasi utang antar toko.</p>
      </>
    ),
  },
  {
    focus: 'settle',
    title: 'Pelunasan otomatis Utang Antar Toko',
    body: (
      <>
        <p>Daftar kecil ini = <strong>utang toko itu</strong> ke toko/gudang lain yang <strong>dilunasi otomatis</strong> dari uang setoran (nomor kirimannya ikut tertulis). Tanda ↳ = pelunasan diteruskan ke pemasok berikutnya.</p>
        <p><strong>Setoran bebas</strong> = sisa uang setelah semua utang terbuka toko itu lunas. Ringkasan lengkapnya di web Finance <Menu>Utang Antar Toko</Menu>.</p>
      </>
    ),
  },
  {
    focus: 'actions',
    title: 'Lihat bukti & Koreksi',
    body: (
      <>
        <p><strong>Lihat bukti</strong> = foto slip yang dikirim kasir (hanya setoran lapor POS yang ada fotonya).</p>
        <p><strong>Koreksi</strong> hanya terlihat oleh Owner/GM, untuk membetulkan setoran terverifikasi yang angkanya salah. Alasan wajib. Setoran lama jadi <strong>Dikoreksi</strong>, dibuat <strong>nomor baru</strong>, dan saldo + pelunasan utang antar toko dibalik lalu dihitung ulang otomatis. Tidak ada data yang dihapus.</p>
      </>
    ),
  },
  {
    focus: 'noncash',
    title: 'Verifikasi non-tunai',
    body: (
      <>
        <p>Satu baris = satu shift × satu metode yang sudah <strong>Terverifikasi</strong>: tanggal shift, toko, metode → rekening, uang yang masuk dan selisihnya, sebab selisih, siapa yang memverifikasi, dan pelunasan utang antar toko yang terjadi.</p>
        <p>Untuk mengoreksi verifikasi non-tunai, buka tab <strong>Non-tunai</strong> (tombol Koreksi, Owner/GM). Semua angka di riwayat ini juga yang dibaca web Finance <Menu>Dana Perusahaan</Menu>.</p>
      </>
    ),
  },
]

export function HistoryGuide() {
  return <Guide title="Riwayat Setoran" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
