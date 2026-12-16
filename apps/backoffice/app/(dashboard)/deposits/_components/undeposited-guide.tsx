'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Tunai belum disetor. Tampilan contoh meniru tabel di deposits-client.tsx (tab undeposited) —
 * bila kolomnya diubah, ubah juga contoh ini. Batas contoh: 3 hari atau Rp 10.000.000 (diatur di Pengaturan).
 */
const ROWS = [
  { name: 'Toko Contoh A', shifts: 6, total: 12_400_000, oldest: '09 Des (3 hari)', level: 'OVER' },
  { name: 'Toko Contoh B', shifts: 2, total: 4_100_000, oldest: '11 Des (1 hari)', level: 'OK' },
] as const
const DETAIL = [
  { label: '09 Des · Shift #1', cash: 2_300_000, tag: '' },
  { label: '09 Des · Shift #2', cash: 1_900_000, tag: 'tutup paksa · kas sistem' },
]

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const th = 'px-2 py-1.5 font-medium'
  const td = 'px-2 py-1.5'
  const a = ROWS[0]
  const b = ROWS[1]
  return (
    <div className="space-y-2 text-sm">
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[640px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Cabang</th>
              <th className={`${th} text-right`}>Shift</th>
              <th className={`${th} text-right`}>Total</th>
              <th className={`${th} text-left`}>Shift tertua</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border bg-red-500/10">
              <td className={td}><Spot {...s('row')} className="px-1 font-medium">{a.name}</Spot></td>
              <td className={`${td} text-right`}><span className="opacity-50">{a.shifts}</span></td>
              <td className={`${td} text-right`}><Spot {...s('total')} className="px-1 font-semibold tabular-nums text-red-600">{rp(a.total)}</Spot></td>
              <td className={td}><Spot {...s('oldest')} className="px-1 font-semibold text-red-600">{a.oldest}</Spot></td>
              <td className={`${td} text-right`}><Spot {...s('receive')} className="px-1 text-primary underline">Terima Setoran</Spot></td>
            </tr>
            {DETAIL.map((d) => (
              <tr key={d.label} className="border-b border-border bg-muted/30">
                <td className="px-6 py-1.5" colSpan={2}>
                  <Spot {...s('detail')} className="px-1">{d.label}{d.tag && <span className="ml-1 text-amber-700">{d.tag}</span>}</Spot>
                </td>
                <td className={`${td} text-right tabular-nums`}><span className="opacity-50">{rp(d.cash)}</span></td>
                <td className={td} colSpan={2}><span className="opacity-50">3 hari</span></td>
              </tr>
            ))}
            <tr className="opacity-50">
              <td className={`${td} font-medium`}>{b.name}</td>
              <td className={`${td} text-right`}>{b.shifts}</td>
              <td className={`${td} text-right tabular-nums`}>{rp(b.total)}</td>
              <td className={td}>{b.oldest}</td>
              <td className={`${td} text-right text-primary`}>Terima Setoran</td>
            </tr>
          </tbody>
        </table>
        <Spot {...s('legend')} as="div" className="px-2 py-1.5 text-xs text-muted-foreground">
          Merah = shift tertua ≥ 3 hari atau total ≥ {rp(10_000_000)}; jingga = mendekati batas.
        </Spot>
      </div>
      <Spot {...s('links')} as="div" className="rounded-md border border-border bg-card p-2 text-xs">
        <div className="mb-1 font-semibold">Angka di tab ini dipakai juga di:</div>
        <div>POS › Setor Tunai · Riwayat Shift · Dana Perusahaan (belum masuk saldo)</div>
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'row',
    title: 'Satu baris = satu toko',
    body: (
      <>
        <p>Daftar toko yang masih menyimpan <strong>uang tunai hasil shift yang belum disetor</strong> (belum diantar ke kantor / belum dilaporkan setor ke bank). Tab ini <strong>hanya untuk dibaca</strong> — tidak ada yang diketik di sini.</p>
        <p>Klik nama toko untuk membuka rincian per shift. Pilihan <strong>Semua cabang</strong> di kanan atas bisa dipakai untuk melihat satu toko saja.</p>
        <p>Shift baru masuk daftar ini setelah <strong>ditutup</strong> di kasir. Shift yang sudah dilaporkan kasir di <Menu>POS › Setor Tunai</Menu> pindah ke tab <strong>Menunggu Verifikasi</strong>.</p>
      </>
    ),
  },
  {
    focus: 'total',
    title: 'Total',
    body: (
      <>
        <p>Jumlah uang tunai semua shift toko itu yang belum disetor, <strong>menurut sistem</strong> (hasil hitung kasir saat tutup shift).</p>
        <p>Ini uang yang <strong>seharusnya</strong> ada di toko. Angka pastinya baru diketahui saat uangnya dihitung di Terima Setoran atau terlihat di mutasi bank.</p>
      </>
    ),
  },
  {
    focus: 'oldest',
    title: 'Shift tertua',
    body: (
      <>
        <p>Tanggal shift paling lama yang uangnya belum disetor, dan sudah berapa hari.</p>
        <p>Makin lama uang tinggal di toko, makin besar risikonya (hilang, terpakai, tercampur). Tagih toko yang angkanya merah lebih dulu.</p>
      </>
    ),
  },
  {
    focus: 'legend',
    title: 'Arti warna merah dan jingga',
    body: (
      <>
        <p><span className="text-red-600">Merah</span> = shift tertua sudah mencapai <strong>batas hari</strong> atau total sudah mencapai <strong>batas nominal</strong>. <span className="text-amber-700">Jingga</span> = sudah lewat 80% salah satu batas.</p>
        <p>Batas diatur Owner/GM lewat tombol <strong>Pengaturan</strong> di menu ini (Peringatan: umur hari … atau total tunai). Kasir juga melihat peringatan yang sama di <Menu>POS › Setor Tunai</Menu>.</p>
        <p>Titik merah di nama tab berarti ada toko yang sudah lewat batas.</p>
      </>
    ),
  },
  {
    focus: 'detail',
    title: 'Rincian per shift',
    body: (
      <>
        <p>Satu baris = satu shift: tanggal, nomor shift, uangnya, dan umurnya. Toko dengan 2 laci menampilkan nama lacinya.</p>
        <ul className="ml-5 list-disc">
          <li><span className="text-amber-700">tutup paksa · kas sistem</span> — kasir lupa tutup shift, jadi sistem menutupnya sendiri jam 23.59. Uangnya belum dihitung kasir; angkanya kas menurut sistem: penjualan tunai − pengeluaran + pelunasan piutang tunai + isi Deposit Pelanggan tunai − pengembaliannya. Hitung teliti saat diterima. <strong>Baru (16 Des 2026):</strong> dulu pelunasan piutang dan Deposit Pelanggan tidak ikut dihitung, sekarang ikut. Shift yang ditutup sistem sebelum tanggal itu angkanya tidak berubah.</li>
          <li><span className="text-blue-700">Bulk Sale</span> — tunai penjualan Bulk Sale yang dicatat di Back Office (biasanya Gudang).</li>
          <li><strong>(lama)</strong> — shift sebelum tanggal mulai Setoran.</li>
        </ul>
      </>
    ),
  },
  {
    focus: 'receive',
    title: 'Terima Setoran',
    body: (
      <>
        <p>Kalau amplop toko ini sudah sampai di kantor, klik <strong>Terima Setoran</strong> di baris tokonya. Jendela Terima Setoran langsung terbuka dengan toko itu terpilih.</p>
        <p>Cara mengisinya ada di tombol <strong>Panduan</strong> di dalam jendela tersebut.</p>
      </>
    ),
  },
  {
    focus: 'links',
    title: 'Kaitannya ke menu lain',
    body: (
      <>
        <ul className="ml-5 list-disc">
          <li>Shift yang sama tampil di <Menu>POS › Setor Tunai</Menu> toko itu sebagai &quot;Tunai belum disetor&quot;.</li>
          <li>Di <Menu>Shift › Riwayat Shift</Menu>, kolom Setoran shift-shift ini bertuliskan <strong>Belum disetor</strong>.</li>
          <li>Uang ini <strong>belum masuk</strong> saldo mana pun di web Finance <Menu>Dana Perusahaan</Menu>: uang laci baru menambah saldo setelah setoran diterima/diverifikasi.</li>
        </ul>
      </>
    ),
  },
]

export function UndepositedGuide() {
  return <Guide title="Tunai belum disetor" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
