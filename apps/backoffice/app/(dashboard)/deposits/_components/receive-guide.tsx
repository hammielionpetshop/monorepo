'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan jendela Terima Setoran (uang tunai diantar ke kantor). Tampilan contoh meniru ReceiveModal di
 * deposit-forms.tsx — bila isian jendela asli diubah, ubah juga contoh ini. Angka contoh saling cocok:
 * shift dicentang 2.500.000 + 3.100.000 = 5.600.000; dihitung 5.550.000 → selisih −50.000.
 */
const SHIFTS = [
  { label: '10 Des · Shift #1', age: 2, cash: 2_500_000, on: true },
  { label: '10 Des · Shift #2', age: 2, cash: 3_100_000, on: true },
  { label: '11 Des · Shift #1', age: 1, cash: 1_900_000, on: false },
]
const TOTAL = SHIFTS.filter((s) => s.on).reduce((a, s) => a + s.cash, 0)
const RECEIVED = 5_550_000
const VARIANCE = RECEIVED - TOTAL

const field = 'rounded-md border border-border bg-background px-2 py-1.5'

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  return (
    <div className="space-y-3 text-sm">
      <div className="font-semibold">Terima Setoran</div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Spot {...s('branch')} as="div" className="p-1">
          <div className="mb-1 text-xs font-medium">Cabang</div>
          <div className={field}>Toko Contoh</div>
        </Spot>
        <Spot {...s('date')} as="div" className="p-1">
          <div className="mb-1 text-xs font-medium">Tanggal diterima</div>
          <div className={field}>12/12/2026</div>
        </Spot>
      </div>
      <Spot {...s('shifts')} as="div" className="p-1">
        <div className="rounded-md border border-border bg-card">
          {SHIFTS.map((x) => (
            <div key={x.label} className="flex items-center gap-3 border-b border-border px-3 py-1.5 last:border-0">
              <span className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] ${x.on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background'}`}>{x.on ? '✓' : ''}</span>
              <span className="flex-1">{x.label}</span>
              <span className="text-xs text-muted-foreground">{x.age} hari</span>
              <span className="tabular-nums">{rp(x.cash)}</span>
            </div>
          ))}
        </div>
      </Spot>
      <Spot {...s('total')} as="div" className="flex justify-between p-1 font-medium">
        <span>Kas 2 shift</span><span className="tabular-nums">{rp(TOTAL)}</span>
      </Spot>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Spot {...s('dest')} as="div" className="p-1">
          <div className="mb-1 text-xs font-medium">Tujuan</div>
          <div className={field}>Brankas Kantor (Tunai)</div>
        </Spot>
        <Spot {...s('received')} as="div" className="p-1">
          <div className="mb-1 text-xs font-medium">Diterima (hitung uangnya)</div>
          <div className={`${field} text-right tabular-nums`}>{RECEIVED.toLocaleString('id-ID')}</div>
        </Spot>
      </div>
      <Spot {...s('variance')} as="div" className="space-y-1 p-1">
        <div className="font-medium text-red-600">Selisih {rp(VARIANCE)} — rinci sebabnya:</div>
        <div className="space-y-1 rounded-md border border-border bg-card p-2 text-xs">
          <div className="flex gap-2">
            <span className={`${field} flex-1`}>Kurang dari kasir (Minus Kasir)</span>
            <span className={`${field} w-28 text-right tabular-nums`}>{Math.abs(VARIANCE).toLocaleString('id-ID')}</span>
          </div>
          <div className="flex gap-2">
            <span className={`${field} flex-1`}>10 Des · Shift #2</span>
            <span className={`${field} flex-1`}>Kasir Contoh</span>
          </div>
        </div>
      </Spot>
      <div className="flex justify-end gap-2">
        <span className="rounded-md border border-border px-3 py-1.5 opacity-50">Batal</span>
        <Spot {...s('submit')} className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground">Terima &amp; Verifikasi</Spot>
      </div>
      <Spot {...s('links')} as="div" className="rounded-md border border-border bg-card p-2 text-xs">
        <div className="mb-1 font-semibold">Sesudah disimpan, otomatis tercatat di:</div>
        <div>Dana Perusahaan · Minus Kasir · Utang Antar Toko · Kenapa Setoran Beda dengan Untung · Riwayat Shift</div>
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'branch',
    title: 'Kapan dipakai & pilih Cabang',
    body: (
      <>
        <p>Jendela ini dipakai saat <strong>uang tunai toko diantar ke kantor</strong> (amplop setoran), termasuk tunai Bulk Sale Gudang. Uang yang disetor kasir <strong>ke bank</strong> tidak dicatat di sini — itu dilaporkan kasir di <Menu>POS › Setor Tunai</Menu> lalu diperiksa di tab <strong>Menunggu Verifikasi</strong>.</p>
        <p>Pilih <strong>toko asal amplop</strong>. Daftar shift di bawahnya langsung berisi shift toko itu yang uang tunainya belum disetor.</p>
        <p>Kalau toko punya 2 laci, muncul pilihan laci: <strong>satu setoran untuk satu laci</strong>. Amplop dari 2 laci dicatat 2 kali.</p>
      </>
    ),
  },
  {
    focus: 'date',
    title: 'Tanggal diterima',
    body: (
      <>
        <p>Tanggal uangnya <strong>benar-benar sampai</strong> di tangan Finance/kantor — bukan tanggal shift dan bukan tanggal mencatat.</p>
        <p>Tanggal ini menentukan <strong>kapan uang bertambah</strong> di Tempat Uang tujuan. Kalau salah, hasil <Menu>Keuangan › Hitung Kas</Menu> dan saldo per tanggal di web Finance tidak akan cocok.</p>
        <p>Tidak bisa memilih tanggal besok.</p>
      </>
    ),
  },
  {
    focus: 'shifts',
    title: 'Centang shift sesuai isi amplop',
    body: (
      <>
        <p>Saat dibuka, <strong>semua shift sudah tercentang sendiri</strong>. Cocokkan dengan isi amplop / catatan setoran toko.</p>
        <p><strong>Hilangkan centang</strong> shift yang uangnya <strong>tidak ada</strong> di amplop (contoh: shift 11 Des belum dikirim). Kalau tetap dicentang, sistem menganggap uangnya kurang dan selisihnya jadi besar.</p>
        <p>Shift yang tidak dicentang tetap tinggal di tab <strong>Tunai belum disetor</strong> sampai uangnya diterima.</p>
        <p>Tanda <strong>(lama)</strong> = shift sebelum tanggal mulai Setoran; <span className="text-blue-700">Bulk Sale</span> = tunai penjualan Bulk Sale dari Back Office.</p>
      </>
    ),
  },
  {
    focus: 'total',
    title: 'Kas … shift (angka sistem)',
    body: (
      <>
        <p>Jumlah uang tunai shift yang dicentang <strong>menurut sistem</strong>: hasil hitung kasir saat tutup shift (atau angka kas sistem bila kasir lupa dan shift ditutup sistem jam 23.59; pelunasan piutang tunai dan Deposit Pelanggan tunai ikut dihitung).</p>
        <p>Angka ini <strong>tidak diketik</strong> dan hanya jadi pembanding. Yang masuk ke saldo adalah angka <strong>Diterima</strong> (langkah 6).</p>
        <p>Contoh: {rp(2_500_000)} + {rp(3_100_000)} = <strong>{rp(TOTAL)}</strong>.</p>
      </>
    ),
  },
  {
    focus: 'dest',
    title: 'Tujuan — uang disimpan di mana',
    body: (
      <>
        <p>Tempat Uang yang <strong>menerima</strong> uang ini: brankas tunai, atau rekening bila uangnya langsung disetor ke bank oleh kantor.</p>
        <p><strong>Isian ini terisi sendiri</strong> (tujuan bawaan toko itu, kalau tidak ada: Brankas). Daftarnya memuat semua Tempat Uang semua cabang — <strong>periksa lagi sebelum menyimpan</strong>. Salah pilih = uang tercatat di tempat yang salah dan dua saldo keliru sekaligus.</p>
        <p>Daftar Tempat Uang diatur di <Menu>Pengaturan › Tempat Uang</Menu>.</p>
      </>
    ),
  },
  {
    focus: 'received',
    title: 'Diterima — ketik hasil hitung uang',
    body: (
      <>
        <p>Ketik jumlah uang yang <strong>benar-benar dihitung</strong> dari amplop. <strong>Jangan menyalin</strong> angka sistem di atas: gunanya justru untuk menemukan uang yang kurang atau lebih.</p>
        <p>Angka inilah yang masuk ke saldo Tempat Uang tujuan.</p>
      </>
    ),
  },
  {
    focus: 'variance',
    title: 'Selisih — rinci sebabnya',
    body: (
      <>
        <p>Selisih = Diterima − angka sistem. Contoh: {rp(RECEIVED)} − {rp(TOTAL)} = <span className="text-red-600">{rp(VARIANCE)}</span>. Kalau sama persis, tertulis <span className="text-green-700">Cocok</span> dan tidak perlu diisi apa-apa.</p>
        <p>Kalau ada selisih, pilih sebabnya (boleh lebih dari satu baris, jumlahnya harus <strong>sama persis</strong> dengan selisih):</p>
        <ul className="ml-5 list-disc">
          <li><strong>Kurang dari kasir</strong> — uang kurang karena kasir. Wajib pilih shift dan nama kasir; <strong>dicatat atas nama kasir itu</strong> di <Menu>Shift › Minus Kasir</Menu>.</li>
          <li><strong>Lebih dari kasir</strong> — uang lebih; juga dicatat di Minus Kasir.</li>
          <li><strong>Biaya setor bank</strong> — potongan bank saat menyetor.</li>
          <li><strong>Lainnya</strong> — tidak dibebankan ke siapa pun; catatan wajib diisi.</li>
        </ul>
        <p>Jangan memilih &quot;Kurang dari kasir&quot; sebelum yakin — itu menjadi catatan kekurangan kasir tersebut.</p>
      </>
    ),
  },
  {
    focus: 'submit',
    title: 'Terima & Verifikasi',
    body: (
      <>
        <p>Tombol baru bisa ditekan bila shift sudah dicentang, Tujuan dipilih, Diterima diisi, dan rincian selisih lengkap.</p>
        <p>Setoran langsung <strong>terverifikasi atas nama Anda</strong> dan mendapat nomor setoran. Sesudah itu <strong>tidak bisa diubah atau dibatalkan</strong> dari sini — salah angka hanya bisa dibetulkan Owner/GM lewat <strong>Koreksi</strong> di tab Riwayat (alasan wajib, nomor setoran baru).</p>
        <p>Karena itu: hitung uang dulu sampai yakin, baru simpan.</p>
      </>
    ),
  },
  {
    focus: 'links',
    title: 'Kaitannya ke menu lain',
    body: (
      <>
        <p>Begitu disimpan, sistem otomatis mencatat:</p>
        <ul className="ml-5 list-disc">
          <li><strong>Saldo Tempat Uang tujuan bertambah</strong> sebesar angka Diterima, pada Tanggal diterima — terlihat di web Finance <Menu>Dana Perusahaan</Menu> dan <Menu>Uang Masuk &amp; Keluar</Menu>.</li>
          <li><strong>Selisih kasir</strong> (kurang/lebih) masuk <Menu>Shift › Minus Kasir</Menu> atas nama kasirnya.</li>
          <li><strong>Utang toko itu</strong> ke toko/gudang lain dilunasi otomatis dari uang setoran ini (bila Tujuan dipegang Finance); sisanya disebut &quot;setoran bebas&quot; — terlihat di web Finance <Menu>Utang Antar Toko</Menu>.</li>
          <li>Semua selisih ikut dijelaskan di web Finance <Menu>Kenapa Setoran Beda dengan Untung</Menu>.</li>
          <li>Kolom Setoran di <Menu>Shift › Riwayat Shift</Menu> berubah jadi ✓ nomor setoran.</li>
        </ul>
      </>
    ),
  },
]

export function ReceiveGuide() {
  return <Guide title="Terima Setoran (uang diantar ke kantor)" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
