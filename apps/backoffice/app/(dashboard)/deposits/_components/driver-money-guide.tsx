'use client'

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide'

/**
 * Panduan tab Uang Driver (tahap 1, baca-saja). Tampilan contoh meniru TripCard di driver-money-panel.tsx —
 * bila susunannya diubah, ubah juga contoh ini. Merah = lebih dari 3 hari (DRIVER_MONEY_RED_DAYS).
 */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n })
  const th = 'px-2 py-1.5 font-medium text-left'
  const td = 'px-2 py-1.5 align-top'
  return (
    <div className="space-y-3 text-sm">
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
                <td className={td}><Spot {...s('notes')} as="div" className="px-1"><b>TRX-001</b> · Gudang · {rp(1_500_000)}<br /><b>TRX-002</b> · Gudang · {rp(500_000)}</Spot></td>
                <td className={`${td} text-right`}><Spot {...s('amount')} className="px-1 font-semibold">{rp(1_750_000)}</Spot><div className="text-muted-foreground">dari {rp(2_000_000)}</div></td>
                <td className={td}><Spot {...s('age')} className="px-1 font-semibold text-red-600">07 Des 10.15 (4 hari)</Spot></td>
              </tr>
              <tr>
                <td className={`${td} font-medium`}>Toko Contoh B</td>
                <td className={td}>Lunas transfer <Spot {...s('proof')} className="px-1 text-primary underline">foto bukti</Spot></td>
                <td className={td}><b>TRX-003</b> · Gudang · {rp(900_000)}</td>
                <td className={`${td} text-right font-semibold`}>{rp(900_000)}</td>
                <td className={`${td} text-muted-foreground`}>11 Des 13.40 (0 hari)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <Spot {...s('locked')} as="div" className="rounded-lg border border-dashed border-border bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
        <b>Trip belum selesai — terkunci (1)</b> · TR-261211-2 · 🔒 Trip belum Selesai — uang belum bisa diterima.
      </Spot>
      <Spot {...s('links')} as="div" className="rounded-md border border-border bg-card p-2 text-xs">
        <div className="mb-1 font-semibold">Angka di tab ini berasal dari:</div>
        <div>Logistik › Trip Saya (driver) · Logistik › Antar Sendiri (PJ toko)</div>
      </Spot>
    </div>
  )
}

const STEPS: GuideStep[] = [
  {
    focus: 'section',
    title: 'Uang yang dibawa pulang driver',
    body: (
      <>
        <p>Tab ini menampilkan uang dari toko pelanggan yang <strong>dibawa driver truk</strong> atau <strong>pengantar antar sendiri</strong>, beserta transfer toko yang dilaporkan driver. Yang mengerjakan: <strong>Finance</strong>, Owner, atau GM.</p>
        <p>Untuk sekarang tab ini <strong>hanya untuk dibaca</strong>: belum ada tombol Terima, belum ada uang yang berpindah. Gunakan untuk mengecek uang apa saja yang harus diserahkan driver.</p>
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
    body: <p>Nota kasir yang diantar ke toko itu, cabang kasir pembuat nota, dan sisa piutang nota saat Terkirim. Satu kunjungan bisa membawa beberapa nota.</p>,
  },
  {
    focus: 'amount',
    title: 'Dibawa / ditransfer',
    body: <p>Uang yang <strong>dilaporkan driver</strong> diterima dari toko. Untuk Bayar sebagian tertulis juga total tagihannya (&quot;dari …&quot;). Angka ini laporan driver, belum dihitung Finance.</p>,
  },
  {
    focus: 'proof',
    title: 'Foto bukti transfer',
    body: <p>Untuk Lunas transfer, klik <strong>foto bukti</strong> untuk melihat foto yang dipotret driver. Foto dibuka di web Logistik/HRIS, jadi perlu masuk dengan akun HRIS.</p>,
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
    focus: 'links',
    title: 'Kaitannya ke menu lain',
    body: (
      <ul className="ml-5 list-disc">
        <li>Data dicatat driver di <Menu>Logistik › Trip Saya</Menu> dan pengantar di <Menu>Logistik › Antar Sendiri</Menu>. Bila cara bayar salah, dikoreksi di sana (bukan di Back Office).</li>
        <li>Membaca tab ini <strong>tidak mengubah</strong> piutang toko, saldo Tempat Uang, maupun laporan Finance.</li>
      </ul>
    ),
  },
]

export function DriverMoneyGuide() {
  return <Guide title="Uang Driver" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />
}
