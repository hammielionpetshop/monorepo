'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Non-tunai (verifikasi QRIS/transfer/EDC per shift per metode). Tampilan contoh meniru tabel tab
 * noncash di deposits-client.tsx dan jendela NoncashModal di deposit-forms.tsx — bila salah satunya diubah,
 * ubah juga contoh ini. Angka contoh: sistem 3.250.000, masuk di mutasi 3.240.000 → potongan bank −10.000.
 */
const EXPECTED = 3_250_000
const RECEIVED = 3_240_000
const VARIANCE = RECEIVED - EXPECTED

const field = 'rounded-md border border-border bg-background px-2 py-1.5'

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const th = 'px-2 py-1.5 font-medium'
  const td = 'px-2 py-1.5'
  return (
    <div className="space-y-3 text-sm">
      <Spot {...s('filter')} as="div" className="flex flex-wrap gap-2 p-1 text-xs">
        <span className={field}>Dari 10/12/2026</span>
        <span className={field}>sampai 12/12/2026</span>
        <span className={field}>Semua metode</span>
        <span className={field}>Semua status</span>
      </Spot>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Tanggal</th>
              <th className={`${th} text-left`}>Cabang · Shift</th>
              <th className={`${th} text-left`}>Metode</th>
              <th className={`${th} text-right`}>Angka sistem</th>
              <th className={`${th} text-left`}>Rekening</th>
              <th className={`${th} text-left`}>Status</th>
              <th className={`${th} text-right`}>Diterima / selisih</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <td className={td}><Spot {...s('row')} className="px-1">11/12/2026</Spot></td>
              <td className={td}><span className="opacity-50">Toko Contoh · #1</span></td>
              <td className={td}><span className="opacity-50">QRIS Contoh</span></td>
              <td className={`${td} text-right`}><Spot {...s('expected')} className="px-1 tabular-nums">{rp(EXPECTED)}</Spot></td>
              <td className={td}><Spot {...s('place')} className="px-1">Rekening BRI Contoh</Spot></td>
              <td className={td}><Spot {...s('status')} className="px-1 text-amber-700">Menunggu</Spot></td>
              <td className={`${td} text-right`}><span className="opacity-50">-</span></td>
              <td className={`${td} text-right`}><Spot {...s('open')} className="px-1 text-primary underline">Verifikasi</Spot></td>
            </tr>
            <tr className="border-b border-border bg-red-500/10">
              <td className={td}><span className="opacity-50">08/12/2026</span></td>
              <td className={td}><span className="opacity-50">Toko Contoh · #2</span></td>
              <td className={td}><span className="opacity-50">EDC Contoh</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-50">{rp(1_150_000)}</span></td>
              <td className={td}><span className="opacity-50">Rekening BRI Contoh</span></td>
              <td className={td}>
                <Spot {...s('overdue')} className="px-1">
                  <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 text-blue-700">Dana belum cair</span>
                  <span className="ml-1 text-red-600">lewat 3 hari</span>
                </Spot>
              </td>
              <td className={`${td} text-right`}><span className="opacity-50">-</span></td>
              <td className={`${td} text-right`}><span className="text-primary opacity-50">Verifikasi</span></td>
            </tr>
            <tr>
              <td className={td}><span className="opacity-50">07/12/2026</span></td>
              <td className={td}><Spot {...s('bo')} className="px-1">Toko Contoh · <span className="text-blue-700">Pelunasan BO</span></Spot></td>
              <td className={td}><span className="opacity-50">Transfer Contoh</span></td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-50">{rp(500_000)}</span></td>
              <td className={td}><span className="opacity-50">Rekening BCA Contoh</span></td>
              <td className={td}>
                <Spot {...s('changed')} className="px-1">
                  <span className="rounded-md border border-green-500/20 bg-green-500/10 px-1.5 py-0.5 text-green-700">Terverifikasi</span>
                  <span className="block text-red-600">Angka sistem berubah sesudah diverifikasi (dulu {rp(450_000)})</span>
                </Spot>
              </td>
              <td className={`${td} text-right tabular-nums`}><span className="opacity-50">{rp(450_000)}</span></td>
              <td className={`${td} text-right`}><span className="opacity-50">Finance Contoh</span> <Spot {...s('correct')} className="px-1 text-primary underline">Koreksi</Spot></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-card p-3">
        <div className="text-xs font-semibold text-muted-foreground">Jendela: QRIS Contoh · Toko Contoh · Shift #1 11/12/2026</div>
        <Spot {...s('received')} as="div" className="p-1">
          <div className="mb-1 text-xs font-medium">Diterima (ketik dari mutasi rekening)</div>
          <div className={`${field} text-right tabular-nums`}>{RECEIVED.toLocaleString('id-ID')}</div>
        </Spot>
        <Spot {...s('variance')} as="div" className="space-y-1 p-1">
          <div className="font-medium text-red-600">Selisih {rp(VARIANCE)}</div>
          <div className={`${field} text-xs`}>Potongan bank (Biaya Bank)</div>
        </Spot>
        <div className="flex justify-end gap-2">
          <span className="rounded-md border border-border px-3 py-1.5 opacity-50">Batal</span>
          <Spot {...s('awaiting')} className="rounded-md border border-border px-3 py-1.5">Dana belum cair</Spot>
          <Spot {...s('save')} className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground">Verifikasi</Spot>
        </div>
      </div>

      <Spot {...s('links')} as="div" className="rounded-md border border-border bg-card p-2 text-xs">
        <div className="mb-1 font-semibold">Sesudah diverifikasi, otomatis tercatat di:</div>
        <div>Dana Perusahaan · QRIS &amp; Transfer Belum Masuk · Minus Kasir · Utang Antar Toko · Kenapa Setoran Beda dengan Untung</div>
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'row',
    title: 'Satu baris = satu shift × satu metode',
    body: (
      <>
        <p>Setiap pembayaran <strong>QRIS, transfer, EDC</strong> (bukan tunai dan bukan piutang) dikumpulkan per <strong>shift</strong> dan per <strong>metode bayar</strong>. Contoh: Shift #1 Toko Contoh tanggal 11 Des, semua pembayaran QRIS-nya = satu baris.</p>
        <p>Tanggal = <strong>tanggal shift</strong> (tanggal transaksi), bukan tanggal uangnya cair. Baris muncul mulai tanggal mulai Setoran.</p>
      </>
    ),
  },
  {
    focus: 'filter',
    title: 'Saring rentang, metode, status',
    body: (
      <>
        <p>Pilih rentang tanggal, metode (mis. hanya QRIS), dan status (<strong>Menunggu</strong>, <strong>Dana belum cair</strong>, <strong>Terverifikasi</strong>) supaya daftar tidak terlalu panjang.</p>
        <p>Cara kerja yang disarankan: pilih satu metode, lalu cocokkan baris demi baris dengan laporan aplikasi merchant / mutasi rekening untuk tanggal yang sama.</p>
      </>
    ),
  },
  {
    focus: 'expected',
    title: 'Angka sistem',
    body: (
      <>
        <p>Jumlah pembayaran metode itu di shift itu <strong>menurut catatan kasir</strong> (nota + pelunasan piutang di kasir).</p>
        <p>Ini angka yang <strong>seharusnya</strong> masuk ke rekening. Yang menambah saldo adalah angka yang Anda ketik dari mutasi.</p>
      </>
    ),
  },
  {
    focus: 'place',
    title: 'Rekening',
    body: (
      <>
        <p>Rekening tempat uang metode ini <strong>seharusnya masuk</strong>. Pasangan metode ↔ rekening per toko diatur di <Menu>Pengaturan › Tempat Uang</Menu> (Metode Bayar per Cabang).</p>
        <p>Tulisan merah <span className="text-destructive">belum ditautkan</span> = metode ini belum dipasangkan ke rekening di toko itu. Baris ini <strong>tidak bisa diverifikasi</strong> sampai dipasangkan.</p>
      </>
    ),
  },
  {
    focus: 'bo',
    title: 'Pelunasan BO',
    body: (
      <>
        <p>Baris bertanda <span className="text-blue-700">Pelunasan BO</span> = pelunasan piutang pelanggan yang dibayar non-tunai lewat <strong>Back Office</strong> (bukan di kasir), dikelompokkan per tanggal bayar. Cara memeriksanya sama.</p>
      </>
    ),
  },
  {
    focus: 'status',
    title: 'Status',
    body: (
      <>
        <ul className="ml-5 list-disc">
          <li><strong className="text-amber-700">Menunggu</strong> — belum diperiksa sama sekali.</li>
          <li><strong className="text-blue-700">Dana belum cair</strong> — sudah diperiksa, uangnya belum masuk semua.</li>
          <li><strong className="text-green-700">Terverifikasi</strong> — uang sudah masuk dan dicatat; nama pemeriksa tampil di kolom kanan.</li>
        </ul>
      </>
    ),
  },
  {
    focus: 'open',
    title: 'Buka Verifikasi',
    body: (
      <>
        <p>Klik <strong>Verifikasi</strong> di baris itu. Jendela terbuka berisi angka sistem dan rekening tujuan.</p>
        <p>Sebelum mengetik, cek <strong>laporan aplikasi merchant per tanggal transaksi</strong> (bukan hanya mutasi): QRIS cair bertahap, bisa beberapa kali sehari dan sebagian baru masuk besok paginya.</p>
      </>
    ),
  },
  {
    focus: 'awaiting',
    title: 'Dana belum cair — kalau uangnya belum masuk semua',
    body: (
      <>
        <p>Tekan <strong>Dana belum cair</strong> bila uang untuk transaksi tanggal itu <strong>belum masuk semua</strong>. Catatan boleh diisi (mis. &quot;baru cair 2 dari 3&quot;). Saldo <strong>tidak</strong> berubah.</p>
        <p>Sistem <strong>tidak bisa memverifikasi sebagian</strong>. Jadi jangan Verifikasi dengan angka setengah — tunggu sampai semuanya masuk, lalu buka lagi baris ini dan tekan Verifikasi.</p>
      </>
    ),
  },
  {
    focus: 'overdue',
    title: 'Merah: dana belum cair terlalu lama',
    body: (
      <>
        <p>Baris berwarna merah dengan tulisan <span className="text-red-600">lewat … hari</span> = sudah ditandai Dana belum cair lebih lama dari batas (diatur di <strong>Pengaturan</strong> › Batas dana belum cair).</p>
        <p>Periksa ke bank / penyedia QRIS: bisa jadi uangnya sudah masuk tapi belum dicatat, atau memang ada masalah pencairan.</p>
      </>
    ),
  },
  {
    focus: 'received',
    title: 'Diterima — ketik dari mutasi',
    body: (
      <>
        <p>Ketik jumlah yang <strong>benar-benar masuk</strong> ke rekening untuk shift dan metode ini. Kotaknya sengaja kosong — jangan menyalin angka sistem.</p>
      </>
    ),
  },
  {
    focus: 'variance',
    title: 'Selisih — pilih sebabnya',
    body: (
      <>
        <p>Selisih = Diterima − angka sistem. Contoh: {rp(RECEIVED)} − {rp(EXPECTED)} = <span className="text-red-600">{rp(VARIANCE)}</span>. Kalau ada selisih, sebab wajib dipilih:</p>
        <ul className="ml-5 list-disc">
          <li><strong>Potongan bank</strong> — biaya MDR/potongan bank (hanya bila uang yang masuk lebih sedikit).</li>
          <li><strong>Salah input kasir</strong> — kasir salah memilih metode / salah ketik nominal. Pilih nama kasirnya (kosong = dibagi menurut porsi kas); dicatat di <Menu>Shift › Minus Kasir</Menu>.</li>
          <li><strong>Lainnya</strong> — tidak dibebankan ke siapa pun; catatan wajib diisi.</li>
        </ul>
      </>
    ),
  },
  {
    focus: 'save',
    title: 'Verifikasi',
    body: (
      <>
        <p>Tekan <strong>Verifikasi</strong>. Status berubah jadi Terverifikasi atas nama Anda.</p>
        <p>Sesudah itu angka <strong>tidak bisa diubah</strong> — hanya bisa dibetulkan Owner/GM lewat <strong>Koreksi</strong> (langkah berikut).</p>
      </>
    ),
  },
  {
    focus: 'changed',
    title: 'Angka sistem berubah sesudah diverifikasi',
    body: (
      <>
        <p>Tulisan merah ini muncul bila sesudah diverifikasi ada transaksi shift itu yang dibatalkan/dikoreksi/ditambah, sehingga angka sistem sekarang berbeda dengan saat diverifikasi.</p>
        <p>Periksa apa yang berubah (mis. di <Menu>Shift › Riwayat Shift</Menu>), lalu minta Owner/GM melakukan <strong>Koreksi</strong> bila perlu.</p>
      </>
    ),
  },
  {
    focus: 'correct',
    title: 'Koreksi (Owner/GM)',
    body: (
      <>
        <p>Tombol <strong>Koreksi</strong> hanya terlihat oleh Owner/GM. Dipakai bila angka Diterima atau sebab selisih yang sudah disimpan ternyata salah. <strong>Alasan wajib diisi.</strong></p>
        <p>Catatan lama tidak dihapus: dibuat catatan baru, dan saldo/pelunasan ikut dibetulkan otomatis.</p>
      </>
    ),
  },
  {
    focus: 'links',
    title: 'Kaitannya ke menu lain',
    body: (
      <>
        <ul className="ml-5 list-disc">
          <li><strong>Saldo rekening bertambah</strong> sebesar angka Diterima, pada <strong>tanggal shift</strong> — terlihat di web Finance <Menu>Dana Perusahaan</Menu> dan <Menu>Uang Masuk &amp; Keluar</Menu>.</li>
          <li>Selama masih <strong>Menunggu</strong> atau <strong>Dana belum cair</strong>, angkanya tampil di web Finance <Menu>QRIS &amp; Transfer Belum Masuk</Menu> dan belum menambah saldo.</li>
          <li><strong>Salah input kasir</strong> masuk <Menu>Shift › Minus Kasir</Menu>.</li>
          <li><strong>Utang toko itu</strong> ke toko/gudang lain dilunasi otomatis dari uang ini (bila rekening dipegang Finance) — terlihat di web Finance <Menu>Utang Antar Toko</Menu>.</li>
          <li>Selisih ikut dijelaskan di web Finance <Menu>Kenapa Setoran Beda dengan Untung</Menu>.</li>
        </ul>
      </>
    ),
  },
]

export function NoncashGuide() {
  return <Guide title="Non-tunai (QRIS, transfer, EDC)" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
