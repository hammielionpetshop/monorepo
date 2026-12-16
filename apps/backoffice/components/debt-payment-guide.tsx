'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan layar pelunasan piutang. PosDebtGuide meniru app/pos/(authenticated)/piutang; BoDebtGuide meniru Laporan Piutang dan
 * Pelunasan Piutang per pelanggan (reports/receivables) — bila susunannya diubah, ubah juga contoh ini.
 * Angka contoh: dua nota 300.000 + 200.000 = 500.000; uang 400.000 melunasi nota tertua dan menyisakan 100.000.
 */
type ExampleProps = { f: string; n: number }
const box = 'rounded-md border border-border bg-background px-2 py-1'
const primary = 'rounded-md bg-primary px-2 py-1 text-center font-medium text-primary-foreground'

function Question({ f, n }: ExampleProps) {
  return (
    <Spot id="question" focus={f} n={n} as="div" className="rounded-lg border border-border bg-card p-3">
      <div className="mb-1 font-semibold">Uang ini dari siapa?</div>
      <div className="mb-2">Driver mencatat menerima <b>{rp(300_000)}</b> untuk nota ini. Uang yang Anda terima sekarang dari siapa?</div>
      <div className="flex flex-wrap gap-2">
        <span className={primary}>Dari konsumen langsung</span><span className={primary}>Dari driver</span><span className={box}>Kembali, jangan simpan</span>
      </div>
    </Spot>
  )
}

function Deposit({ f, n }: ExampleProps) {
  return (
    <Spot id="deposit" focus={f} n={n} as="div" className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-amber-900">
      <b>Toko ini menitip uang untuk nota lama lewat driver</b><br />{rp(250_000)} · Driver Contoh · TR-261211-1
    </Spot>
  )
}

function PosExample({ f, n }: ExampleProps) {
  const s = (id: string) => ({ id, focus: f, n })
  return (
    <div className="grid gap-3 text-xs md:grid-cols-[180px_1fr]">
      <Spot {...s('find')} as="div" className="rounded-lg border border-border bg-card p-2">
        <div className="font-semibold">Piutang &amp; Deposit Pelanggan</div>
        <div className={`${box} my-1 text-muted-foreground`}>Cari nama atau nomor HP...</div>
        <div className="rounded bg-primary/10 px-2 py-1"><b>Toko Contoh A</b><br />{rp(500_000)}</div>
      </Spot>
      <div className="space-y-3">
        <Spot {...s('notes')} as="div" className="rounded-lg border border-border bg-card p-2">
          <div className="flex justify-between"><b>Toko Contoh A</b><span>Total piutang <b className="text-red-600">{rp(500_000)}</b></span></div>
          <div className="flex justify-between"><span>TRX-001 · 02 Des</span><span>{rp(300_000)}</span></div>
          <div className="flex justify-between"><span>TRX-002 · 09 Des</span><span>{rp(200_000)}</span></div>
        </Spot>
        <div className="rounded-lg border border-border bg-card p-2">
          <div className="mb-1 font-semibold">Terima Pembayaran</div>
          <div className="mb-2"><Deposit f={f} n={n} /></div>
          <Spot {...s('amount')} as="div" className="mb-2 flex gap-2 p-1"><span className={`${box} flex-1 text-right`}>400.000</span><span className={box}>Lunasi semua</span></Spot>
          <Spot {...s('method')} as="div" className="mb-2 flex gap-2 p-1"><span className="rounded-md border border-primary bg-primary/10 px-2 py-1">Tunai</span><span className={box}>BCA</span><span className={box}>QRIS</span></Spot>
          <Spot {...s('save')} as="div" className={primary}>Konfirmasi terima {rp(400_000)} (Tunai)</Spot>
        </div>
        <Question f={f} n={n} />
        <Spot {...s('history')} as="div" className="rounded-lg border border-border bg-card p-2">
          <div className="font-semibold">Riwayat pembayaran terakhir</div>
          <div>11 Des 15.20 · Tunai · {rp(400_000)}</div>
        </Spot>
      </div>
    </div>
  )
}

function BoExample({ f, n }: ExampleProps) {
  const s = (id: string) => ({ id, focus: f, n })
  return (
    <div className="space-y-3 text-xs">
      <Spot {...s('find')} as="div" className="rounded-lg border border-border bg-card p-2">
        <div className="mb-1 flex gap-2"><span className="rounded border border-border bg-background px-2 py-0.5 font-medium">Per pelanggan</span><span className="px-2 py-0.5 text-muted-foreground">Per nota</span></div>
        <div className="flex items-center justify-between"><span><b>Toko Contoh A</b> · Gudang · 2 nota · {rp(500_000)}</span><span className={primary}>Buka</span></div>
      </Spot>
      <Deposit f={f} n={n} />
      <Spot {...s('notes')} as="div" className="rounded-lg border border-border bg-card p-2">
        <div className="flex justify-between"><span>☑ <b>TRX-001</b> · 02 Des · sisa {rp(300_000)}</span><span className="text-green-700">Lunas</span></div>
        <div className="flex justify-between"><span>☑ <b>TRX-002</b> · 09 Des · sisa {rp(200_000)}</span><span className="text-amber-700">Sisa {rp(100_000)}</span></div>
      </Spot>
      <div className="grid gap-2 rounded-lg border border-border bg-card p-2 sm:grid-cols-2">
        <Spot {...s('amount')} as="div" className="p-1"><div className="mb-1 font-medium">Uang Diterima *</div><div className={`${box} text-right`}>400.000</div></Spot>
        <Spot {...s('method')} as="div" className="p-1"><div className="mb-1 font-medium">Metode Pembayaran *</div><div className={box}>Tunai</div></Spot>
        <Spot {...s('save')} as="div" className={primary}>Simpan Pembayaran</Spot>
      </div>
      <Question f={f} n={n} />
      <Spot {...s('history')} as="div" className="rounded-lg border border-border bg-card p-2">
        <div className="font-semibold">Laporan › Riwayat Pelunasan</div>
        <div className="flex justify-between"><span>11 Des 15.20 · Toko Contoh A · TRX-001 · Tunai · {rp(300_000)}</span><span className="text-red-600 underline">Batalkan</span></div>
      </Spot>
    </div>
  )
}

const question: GuideStep = {
  focus: 'question',
  title: 'Muncul pertanyaan "Uang ini dari siapa?"',
  body: (
    <>
      <p><strong>Baru (16 Des 2026):</strong> dulu tidak ada tanda bahwa driver sudah menerima uang nota itu, sekarang sistem bertanya sebelum menyimpan.</p>
      <p>Pertanyaan hanya muncul bila driver mencatat sudah menerima uang nota itu. Pelunasan tidak ditolak; jawab sesuai kenyataan:</p>
      <ul className="ml-5 list-disc">
        <li><strong>Dari konsumen langsung</strong>: konsumen sendiri yang membayar kepada Anda. Finance akan memeriksa uang yang dicatat driver.</li>
        <li><strong>Dari driver</strong>: driver menyerahkan uang itu kepada Anda. Catatan driver ditutup supaya uangnya tidak ditagih dua kali.</li>
        <li><strong>Kembali, jangan simpan</strong>: belum yakin. Tidak ada yang tersimpan; tanyakan dulu.</li>
      </ul>
      <p>Salah jawab? Beri tahu Finance. Finance membetulkannya di <Menu>Back Office › Shift › Setoran › tab Uang Driver</Menu>.</p>
    </>
  ),
}

const deposit: GuideStep = {
  focus: 'deposit',
  title: 'Kotak kuning: toko menitip uang lewat driver',
  body: (
    <>
      <p><strong>Baru (16 Des 2026):</strong> dulu titipan toko lewat driver tidak terlihat di layar ini, sekarang tampil peringatan.</p>
      <p>Kotak ini muncul bila toko menitip uang untuk nota lama kepada driver dan <strong>Finance</strong> belum menerimanya. Karena itu sisa piutang di layar belum berkurang.</p>
      <p>Konsumen membayar lagi kepada Anda? Catat seperti biasa. Bila yang Anda pegang justru uang titipan dari driver, <strong>jangan disimpan di sini</strong>: serahkan ke Finance, yang menerimanya di <Menu>Back Office › Shift › Setoran › tab Uang Driver</Menu>.</p>
    </>
  ),
}

const POS_STEPS: GuideStep[] = [
  {
    focus: 'find',
    title: 'Cari pelanggannya',
    body: (
      <>
        <p>Piutang adalah nota yang belum lunas. Layar ini dipakai <strong>Kasir</strong>, Kepala Toko, GM, atau Owner untuk menerima pembayarannya.</p>
        <ol className="ml-5 list-decimal">
          <li>Buka <Menu>POS Kasir › Piutang</Menu>. Shift harus sudah dibuka.</li>
          <li>Ketik nama atau nomor HP pelanggan, lalu tekan namanya.</li>
        </ol>
        <p>Yang tampil hanya piutang cabang ini.</p>
      </>
    ),
  },
  { focus: 'notes', title: 'Cocokkan notanya', body: <p>Periksa nomor nota, tanggal, dan sisanya bersama pelanggan. Uang yang masuk membayar nota <strong>paling lama</strong> dulu.</p> },
  {
    focus: 'amount',
    title: 'Ketik uang yang diterima',
    body: <p>Hitung uangnya, lalu ketik di <strong>Nominal</strong>. Pelanggan membayar semuanya? Tekan <strong>Lunasi semua</strong>. Bila uangnya kurang, sisanya tetap piutang. Bila lebih, kelebihannya menjadi <strong>deposit</strong> (uang titipan untuk belanja berikutnya).</p>,
  },
  { focus: 'method', title: 'Pilih metode pembayaran', body: <p>Pilih cara pelanggan membayar <strong>kepada Anda</strong>. Tunai masuk laci shift Anda; selain tunai dicek Finance di rekening.</p> },
  {
    focus: 'save',
    title: 'Simpan',
    body: <ol className="ml-5 list-decimal"><li>Tekan <strong>Terima Pembayaran</strong>.</li><li>Baca jumlah dan metodenya di tombol, lalu tekan sekali lagi untuk <strong>Konfirmasi</strong>.</li></ol>,
  },
  deposit,
  question,
  {
    focus: 'history',
    title: 'Sesudah tersimpan',
    body: (
      <>
        <p>Pembayaran tampil di <strong>Riwayat pembayaran terakhir</strong> dan sisa piutang berkurang. Uang tunainya ikut dihitung saat Anda menutup shift, lalu ikut setoran.</p>
        <p>Salah nominal atau salah pelanggan? Kasir tidak bisa membatalkannya sendiri. Minta <strong>Owner/GM</strong> membatalkan di <Menu>Back Office › Laporan › Riwayat Pelunasan</Menu>, lalu catat lagi yang benar.</p>
      </>
    ),
  },
]

const BO_STEPS: GuideStep[] = [
  {
    focus: 'find',
    title: 'Cari pelanggannya',
    body: (
      <>
        <p>Dipakai <strong>Admin, Finance, GM, atau Owner</strong> untuk mencatat pembayaran piutang. Owner/GM melihat semua cabang; yang lain hanya cabangnya sendiri.</p>
        <ol className="ml-5 list-decimal">
          <li>Buka <Menu>Back Office › Laporan › Piutang</Menu>, tampilan <strong>Per pelanggan</strong>.</li>
          <li>Cari pelanggannya, lalu tekan <strong>Buka</strong>.</li>
        </ol>
        <p>Pelunasan juga bisa dicatat di halaman <Menu>Pelanggan</Menu>: tombol Bayar di satu nota, atau Bayar Semua Hutang.</p>
      </>
    ),
  },
  { focus: 'notes', title: 'Centang nota yang dibayar', body: <p>Centang nota yang dibayar pelanggan. Uang dibagi mulai dari nota <strong>paling lama</strong>. Kolom <strong>Sesudah Dibayar</strong> menunjukkan nota mana yang lunas dan mana yang masih bersisa.</p> },
  { focus: 'amount', title: 'Isi uang yang diterima', body: <p>Ketik uang yang benar-benar diterima. Bila kurang, sisanya tetap piutang. Bila lebih, kelebihannya membayar nota lain di cabang itu, lalu sisanya menjadi <strong>deposit</strong> pelanggan.</p> },
  { focus: 'method', title: 'Pilih metode pembayaran', body: <p><strong>Tunai</strong> masuk laci cabang pemilik nota, jadi uang fisiknya harus ada di laci itu. <strong>Transfer dan lainnya</strong> dicek Finance di <Menu>Shift › Setoran › tab Non-tunai</Menu>.</p> },
  { focus: 'save', title: 'Simpan Pembayaran', body: <p>Tekan <strong>Simpan Pembayaran</strong>. Bila uangnya kurang atau lebih dari nota yang dicentang, baca dulu penjelasan di jendela yang muncul.</p> },
  deposit,
  question,
  {
    focus: 'history',
    title: 'Melihat dan membetulkan',
    body: (
      <>
        <p>Semua pembayaran tampil di <Menu>Back Office › Laporan › Riwayat Pelunasan</Menu>.</p>
        <p>Salah catat? <strong>Owner/GM</strong> membatalkannya di sana dengan alasan, lalu pembayaran yang benar dicatat lagi. Nota kembali menjadi piutang dan catatan driver yang ikut tertutup terbuka lagi.</p>
        <p>Pembayaran bertanda <strong>Uang Driver UD-…</strong> hanya bisa dibatalkan di <Menu>Shift › Setoran › tab Uang Driver</Menu>.</p>
      </>
    ),
  },
]

export function PosDebtGuide() {
  return <Guide title="Menerima pembayaran piutang di kasir" steps={POS_STEPS} example={(f, n) => <PosExample f={f} n={n} />} />
}

export function BoDebtGuide() {
  return <Guide title="Pelunasan piutang di Back Office" steps={BO_STEPS} example={(f, n) => <BoExample f={f} n={n} />} />
}
