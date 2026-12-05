'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Menunggu Verifikasi (kasir lapor setor tunai ke bank lewat POS › Setor Tunai). Tampilan contoh
 * meniru kartu di deposits-client.tsx dan jendela VerifyCashModal di deposit-forms.tsx — bila salah satunya
 * diubah, ubah juga contoh ini. Angka contoh: kas 2 shift 4.800.000, masuk di mutasi 4.795.000 → biaya bank −5.000.
 */
const SHIFT_TOTAL = 4_800_000
const REPORTED = 4_800_000
const RECEIVED = 4_795_000
const VARIANCE = RECEIVED - SHIFT_TOTAL

const field = 'rounded-md border border-border bg-background px-2 py-1.5'

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  return (
    <div className="grid gap-3 text-sm lg:grid-cols-2">
      <div className="space-y-2 rounded-lg border border-border bg-card p-3">
        <div className="text-xs font-semibold text-muted-foreground">Kartu di tab Menunggu Verifikasi</div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Spot {...s('card')} as="div" className="p-1">
            <div className="font-semibold">STN-TC-261212-01 <span className="font-normal text-muted-foreground">· Toko Contoh</span></div>
            <div className="text-xs text-muted-foreground">Setor 12/12/2026 ke Rekening BRI Contoh · dilaporkan Kasir Contoh 12/12 15.10</div>
          </Spot>
          <Spot {...s('amounts')} as="div" className="p-1 text-right">
            <div className="text-xs text-muted-foreground">Kas shift / menurut pelapor</div>
            <div className="font-semibold tabular-nums">{rp(SHIFT_TOTAL)} / {rp(REPORTED)}</div>
          </Spot>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded border border-border px-2 py-0.5 opacity-50">11/12 #1 · {rp(2_000_000)}</span>
          <span className="rounded border border-border px-2 py-0.5 opacity-50">11/12 #2 · {rp(2_800_000)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Spot {...s('slip')} className="px-1 text-xs text-primary underline">📷 Lihat bukti</Spot>
          <div className="ml-auto flex gap-2">
            <Spot {...s('cancel')} className="rounded-md border border-border px-3 py-1.5">Batalkan</Spot>
            <Spot {...s('verify')} className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground">Verifikasi</Spot>
          </div>
        </div>
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-card p-3">
        <div className="text-xs font-semibold text-muted-foreground">Jendela Verifikasi STN-TC-261212-01</div>
        <div className="space-y-1 rounded-md bg-muted/50 p-2 text-xs opacity-50">
          <div className="flex justify-between"><span>Kas 2 shift</span><span className="tabular-nums">{rp(SHIFT_TOTAL)}</span></div>
          <div className="flex justify-between"><span>Nominal menurut pelapor</span><span className="tabular-nums">{rp(REPORTED)}</span></div>
        </div>
        <Spot {...s('received')} as="div" className="p-1">
          <div className="mb-1 text-xs font-medium">Diterima (ketik dari mutasi / hitungan uang)</div>
          <div className={`${field} text-right tabular-nums`}>{RECEIVED.toLocaleString('id-ID')}</div>
        </Spot>
        <Spot {...s('dest')} as="div" className="p-1">
          <div className="mb-1 text-xs font-medium">Tujuan</div>
          <div className={field}>Rekening BRI Contoh (Rekening BRI)</div>
        </Spot>
        <Spot {...s('variance')} as="div" className="space-y-1 p-1">
          <div className="font-medium text-red-600">Selisih {rp(VARIANCE)} — rinci sebabnya:</div>
          <div className="flex gap-2 text-xs">
            <span className={`${field} flex-1`}>Biaya setor bank (Biaya Bank)</span>
            <span className={`${field} w-24 text-right tabular-nums`}>{Math.abs(VARIANCE).toLocaleString('id-ID')}</span>
          </div>
        </Spot>
        <div className="flex justify-end gap-2">
          <span className="rounded-md border border-border px-3 py-1.5 opacity-50">Batal</span>
          <Spot {...s('save')} className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground">Verifikasi</Spot>
        </div>
      </div>

      <Spot {...s('links')} as="div" className="rounded-md border border-border bg-card p-2 text-xs lg:col-span-2">
        <div className="mb-1 font-semibold">Sesudah diverifikasi, otomatis tercatat di:</div>
        <div>Dana Perusahaan · Minus Kasir · Utang Antar Toko · Kenapa Setoran Beda dengan Untung · Riwayat Shift · POS › Setor Tunai</div>
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'card',
    title: 'Dari mana kartu ini datang',
    body: (
      <>
        <p>Satu kartu = satu laporan dari kasir yang sudah <strong>menyetor uang tunai toko ke bank</strong> lewat <Menu>POS › Setor Tunai</Menu>. Uangnya belum dianggap masuk sampai Finance menekan Verifikasi.</p>
        <p>Isinya: nomor setoran, toko, tanggal setor, rekening yang dipilih kasir, dan siapa yang melapor.</p>
        <p>Uang yang <strong>diantar ke kantor</strong> tidak muncul di sini — itu dicatat lewat tombol <strong>Terima Setoran</strong>.</p>
      </>
    ),
  },
  {
    focus: 'amounts',
    title: 'Kas shift / menurut pelapor',
    body: (
      <>
        <p><strong>Kas shift</strong> = uang tunai shift-shift itu menurut sistem (hasil hitung kasir saat tutup shift). <strong>Menurut pelapor</strong> = angka yang diketik kasir saat melapor.</p>
        <p>Keduanya <strong>belum tentu</strong> sama dengan uang yang sampai di bank. Yang dipakai untuk saldo adalah angka yang Anda ketik dari mutasi (langkah 6).</p>
        <p>Kotak kecil di bawahnya = shift yang ikut disetor (tanggal, nomor shift, uangnya).</p>
      </>
    ),
  },
  {
    focus: 'slip',
    title: 'Periksa bukti',
    body: (
      <>
        <p>Klik <strong>Lihat bukti</strong> untuk membuka foto slip setoran yang dikirim kasir (kalau ada).</p>
        <p>Lalu buka <strong>mutasi rekening</strong> tujuan dan cari uang masuk pada tanggal itu. <strong>Mutasi adalah patokan</strong>, bukan slip dan bukan angka pelapor.</p>
      </>
    ),
  },
  {
    focus: 'cancel',
    title: 'Batalkan — kalau laporannya salah',
    body: (
      <>
        <p>Tekan <strong>Batalkan</strong> bila uangnya <strong>tidak ada di mutasi</strong>, kasir salah memilih shift, atau laporannya dobel. Alasan wajib diisi.</p>
        <p>Shift-shiftnya <strong>kembali ke tab Tunai belum disetor</strong>, jadi kasir bisa melapor ulang dengan benar. Kasir sendiri juga bisa membatalkan dari POS selama belum diverifikasi.</p>
        <p>Setoran yang sudah diverifikasi tidak bisa dibatalkan, hanya dikoreksi Owner/GM.</p>
      </>
    ),
  },
  {
    focus: 'verify',
    title: 'Verifikasi — kalau uangnya sudah masuk',
    body: (
      <>
        <p>Tekan <strong>Verifikasi</strong> setelah uangnya terlihat di mutasi. Jendela verifikasi terbuka (kanan).</p>
        <p>Kalau uangnya belum terlihat, <strong>biarkan dulu</strong> di daftar ini — jangan diverifikasi dengan angka kira-kira.</p>
      </>
    ),
  },
  {
    focus: 'received',
    title: 'Diterima — ketik dari mutasi',
    body: (
      <>
        <p>Ketik jumlah yang <strong>benar-benar masuk di mutasi</strong>. Kotak ini sengaja kosong: jangan menyalin angka sistem atau angka pelapor.</p>
        <p>Angka inilah yang menambah saldo rekening.</p>
      </>
    ),
  },
  {
    focus: 'dest',
    title: 'Tujuan — periksa rekeningnya',
    body: (
      <>
        <p>Terisi rekening yang dipilih kasir. <strong>Cocokkan dengan rekening tempat uang itu muncul di mutasi.</strong></p>
        <p>Kalau kasir salah pilih rekening, <strong>ganti di sini</strong> sebelum menyimpan — supaya saldo yang bertambah adalah rekening yang benar.</p>
      </>
    ),
  },
  {
    focus: 'variance',
    title: 'Selisih — rinci sebabnya',
    body: (
      <>
        <p>Selisih = Diterima − Kas shift. Contoh: {rp(RECEIVED)} − {rp(SHIFT_TOTAL)} = <span className="text-red-600">{rp(VARIANCE)}</span>. Kalau sama persis, tertulis <span className="text-green-700">Cocok</span>.</p>
        <p>Pilih sebabnya (jumlah semua baris harus <strong>sama persis</strong> dengan selisih):</p>
        <ul className="ml-5 list-disc">
          <li><strong>Biaya setor bank</strong> — potongan bank saat setor (sering terjadi di setor tunai bank).</li>
          <li><strong>Kurang dari kasir</strong> / <strong>Lebih dari kasir</strong> — wajib pilih shift dan kasir; dicatat atas nama kasir di <Menu>Shift › Minus Kasir</Menu>.</li>
          <li><strong>Lainnya</strong> — tidak dibebankan ke siapa pun; catatan wajib diisi.</li>
        </ul>
      </>
    ),
  },
  {
    focus: 'save',
    title: 'Simpan Verifikasi',
    body: (
      <>
        <p>Tekan <strong>Verifikasi</strong>. Kartu hilang dari daftar ini, pindah ke tab <strong>Riwayat</strong> dengan status Terverifikasi atas nama Anda. Di POS, kasir melihat statusnya berubah jadi Terverifikasi.</p>
        <p>Sesudah itu angka <strong>tidak bisa diubah</strong> — salah angka hanya bisa dibetulkan Owner/GM lewat <strong>Koreksi</strong> di tab Riwayat (alasan wajib, nomor setoran baru).</p>
      </>
    ),
  },
  {
    focus: 'links',
    title: 'Kaitannya ke menu lain',
    body: (
      <>
        <p>Begitu diverifikasi, sistem otomatis mencatat:</p>
        <ul className="ml-5 list-disc">
          <li><strong>Saldo rekening tujuan bertambah</strong> sebesar angka Diterima, pada <strong>tanggal setor</strong> yang dilaporkan kasir — terlihat di web Finance <Menu>Dana Perusahaan</Menu> dan <Menu>Uang Masuk &amp; Keluar</Menu>.</li>
          <li><strong>Selisih kasir</strong> masuk <Menu>Shift › Minus Kasir</Menu> atas nama kasirnya.</li>
          <li><strong>Utang toko itu</strong> ke toko/gudang lain dilunasi otomatis dari uang setoran ini (bila rekening tujuan dipegang Finance); sisanya &quot;setoran bebas&quot; — terlihat di web Finance <Menu>Utang Antar Toko</Menu>.</li>
          <li>Semua selisih ikut dijelaskan di web Finance <Menu>Kenapa Setoran Beda dengan Untung</Menu>.</li>
          <li>Kolom Setoran di <Menu>Shift › Riwayat Shift</Menu> berubah dari &quot;Menunggu verifikasi&quot; menjadi ✓ nomor setoran.</li>
        </ul>
      </>
    ),
  },
]

export function VerifyGuide() {
  return <Guide title="Menunggu Verifikasi (kasir setor tunai ke bank)" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
