'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';

/**
 * Panduan halaman Dana Perusahaan (Finance Tahap 3). Tabel contoh meniru tabel asli di page.tsx — bila kolom tabel
 * asli diubah, ubah juga contoh ini. Angka contoh saling cocok: awal + masuk − keluar ± pindah = uang yang ada.
 */
const ROWS = [
  { name: 'Brankas Kantor', kind: 'Tunai', held: 'Finance', opening: 50_000_000, inn: 80_000_000, out: 20_000_000, move: -30_000_000, count: '12 Des: Rp 80.000.000', check: 'cocok', pending: 0 },
  { name: 'Rekening BCA Contoh', kind: 'Rekening', held: 'Finance', opening: 100_000_000, inn: 45_000_000, out: 60_000_000, move: 0, count: null, check: null, pending: 3_500_000 },
] as const;
const TOKO = { name: 'Kas Tunai Toko Contoh', opening: 2_000_000, inn: 0, out: 7_000_000, move: 30_000_000 };
const bal = (r: { opening: number; inn: number; out: number; move: number }) => r.opening + r.inn - r.out + r.move;
const TOTAL = ROWS.reduce((a, r) => a + bal(r), 0) + bal(TOKO);

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const th = 'px-2 py-1.5 font-medium';
  const td = 'px-2 py-1.5';
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Spot {...s('total')} className="rounded-lg border border-border bg-card p-2">
          <div className="text-xs text-muted-foreground">Total semua Tunai & Rekening</div>
          <div className="text-lg font-semibold tabular-nums">{rp(TOTAL)}</div>
        </Spot>
        <Spot {...s('date')} className="rounded-md border border-border bg-card px-2 py-1 text-xs">
          Per tanggal <strong>12/12/2026</strong> <span className="ml-1 rounded bg-primary px-2 py-0.5 text-white">Tampilkan</span>
        </Spot>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <div className="border-b border-border px-2 py-1 text-xs font-semibold">Kantor</div>
        <table className="w-full min-w-[820px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Tempat Uang</th>
              <th className={`${th} text-left`}>Pemegang</th>
              <th className={`${th} text-right`}>Uang awal 5 Des</th>
              <th className={`${th} text-right`}>Masuk</th>
              <th className={`${th} text-right`}>Keluar</th>
              <th className={`${th} text-right`}>Pindah dana</th>
              <th className={`${th} text-right`}>Uang yang ada</th>
              <th className={`${th} text-left`}>Cek fisik terakhir</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r, k) => (
              <tr key={r.name} className="border-b border-border align-top last:border-0">
                <td className={td}>
                  {k === 0 ? <Spot {...s('name')}><span className="font-medium text-primary underline">{r.name}</span> <span className="text-muted-foreground">{r.kind}</span></Spot>
                    : <span className="opacity-50"><span className="font-medium">{r.name}</span> <span className="text-muted-foreground">{r.kind}</span></span>}
                  {r.pending > 0 && (
                    <Spot {...s('pending')} as="div" className="mt-0.5 text-muted-foreground">+ {rp(r.pending)} dana belum cair/belum diverifikasi (hari ini) →</Spot>
                  )}
                </td>
                <td className={`${td} text-muted-foreground`}><span className="opacity-50">{r.held}</span></td>
                <td className={`${td} text-right tabular-nums`}>{k === 0 ? <Spot {...s('opening')}>{rp(r.opening)}</Spot> : <span className="opacity-50">{rp(r.opening)}</span>}</td>
                <td className={`${td} text-right tabular-nums`}>{k === 0 ? <Spot {...s('in')}>{rp(r.inn)}</Spot> : <span className="opacity-50">{rp(r.inn)}</span>}</td>
                <td className={`${td} text-right tabular-nums`}>{k === 0 ? <Spot {...s('out')}>{rp(r.out)}</Spot> : <span className="opacity-50">{rp(r.out)}</span>}</td>
                <td className={`${td} text-right tabular-nums`}>{k === 0 ? <Spot {...s('move')}>{rp(r.move)}</Spot> : <span className="opacity-50">{r.move ? rp(r.move) : '—'}</span>}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{k === 0 ? <Spot {...s('balance')}>{rp(bal(r))}</Spot> : <span className="opacity-50">{rp(bal(r))}</span>}</td>
                <td className={td}>
                  {r.count ? <Spot {...s('count')}><span className="underline">{r.count}</span><span className="block text-muted-foreground">{r.check}</span></Spot>
                    : <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 opacity-50">belum pernah dihitung</span>}
                </td>
              </tr>
            ))}
            <tr className="border-y border-border bg-muted/40 opacity-50"><td colSpan={8} className="px-2 py-1 font-semibold">Toko Contoh</td></tr>
            <tr className="opacity-50">
              <td className={td}><span className="font-medium">{TOKO.name}</span> <span className="text-muted-foreground">Tunai</span></td>
              <td className={`${td} text-muted-foreground`}>Toko</td>
              <td className={`${td} text-right tabular-nums`}>{rp(TOKO.opening)}</td>
              <td className={`${td} text-right tabular-nums`}>{rp(TOKO.inn)}</td>
              <td className={`${td} text-right tabular-nums`}>{rp(TOKO.out)}</td>
              <td className={`${td} text-right tabular-nums`}>{rp(TOKO.move)}</td>
              <td className={`${td} text-right font-semibold tabular-nums`}>{rp(bal(TOKO))}</td>
              <td className={td}>12 Des: {rp(24_900_000)} <span className="block text-red-600">kurang {rp(100_000)}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <Spot {...s('unplaced')} as="div" className="rounded-lg border border-border bg-card p-2 text-xs">
        <div className="font-semibold">Belum jelas masuk ke uang mana</div>
        <div className="flex justify-between"><span>Bayar supplier tanpa &quot;Dibayar dari&quot; (2 catatan) <span className="text-primary">lihat →</span></span><span className="tabular-nums">{rp(1_250_000)}</span></div>
      </Spot>
    </div>
  );
}

const B = ROWS[0];

const STEPS: GuideStep[] = [
  {
    focus: 'total',
    title: 'Total semua Tunai & Rekening',
    body: (
      <>
        <p>Jumlah uang perusahaan di <strong>semua</strong> kas tunai dan rekening pada akhir hari tanggal yang dipilih — jumlah kolom &quot;Uang yang ada&quot; semua cabang.</p>
        <p>Uang di <strong>laci kasir tidak termasuk</strong>. Uang laci baru masuk ke sini saat disetor dan diterima di <Menu>Back Office › Shift › Setoran</Menu>.</p>
        <p>Memindahkan uang antar tempat (Pindah Dana) <strong>tidak mengubah</strong> total ini: satu tempat berkurang, tempat lain bertambah sama besar.</p>
      </>
    ),
  },
  {
    focus: 'date',
    title: 'Per tanggal',
    body: (
      <>
        <p>Pilih tanggal lalu tekan <strong>Tampilkan</strong> untuk melihat uang pada <strong>akhir hari</strong> tanggal itu. Kosongkan = hari ini.</p>
        <p>Paling awal <strong>5 Des 2026</strong>: hari mulai Finance, sesudah uang dihitung fisik 4 Des jam 17.00.</p>
      </>
    ),
  },
  {
    focus: 'name',
    title: 'Tempat Uang',
    body: (
      <>
        <p>Satu baris = satu tempat menyimpan uang (brankas, kas tunai toko, rekening bank), dikelompokkan per cabang. Daftarnya diatur di <Menu>Back Office › Pengaturan › Tempat Uang</Menu>.</p>
        <p><strong>Klik namanya</strong> untuk membuka <strong>Riwayat masuk-keluar</strong>: setiap uang masuk dan keluar tempat itu, baris demi baris, dengan saldo berjalan. Di sana ada Panduan sendiri.</p>
        <p>Tanda kuning <span className="rounded bg-amber-100 px-1 text-amber-800">uang awal belum diisi</span> berarti uang awal 5 Des belum dimasukkan, jadi dihitung 0.</p>
      </>
    ),
  },
  {
    focus: 'opening',
    title: 'Uang awal 5 Des',
    body: (
      <>
        <p>Uang yang ada saat hari mulai: hasil <strong>hitung fisik</strong> (tunai) atau <strong>saldo bank</strong> (rekening) pada 4 Des jam 17.00, ditambah uang QRIS/EDC/transfer bertanggal ≤ 4 Des yang baru masuk rekening sesudah jam 17.00.</p>
        <p>Diisi Owner/GM di <Menu>Back Office › Pengaturan › Tempat Uang</Menu> (kolom Saldo awal). Kalau kosong, dihitung 0 dan saldo bisa tampak minus.</p>
      </>
    ),
  },
  {
    focus: 'in',
    title: 'Masuk',
    body: (
      <>
        <p>Semua uang yang masuk ke tempat ini sejak 5 Des sampai tanggal yang dipilih. Asalnya:</p>
        <ul className="ml-5 list-disc">
          <li>setoran tunai yang sudah diterima dan non-tunai (QRIS, transfer, EDC) yang sudah diverifikasi — <Menu>Back Office › Shift › Setoran</Menu></li>
          <li>uang masuk lain yang dicatat — <Menu>Back Office › Keuangan › Pendapatan &amp; Pengeluaran</Menu></li>
          <li>pelunasan kasbon tunai dan uang kembali bongkaran — <Menu>HRIS</Menu></li>
        </ul>
        <p>Pindah dana <strong>tidak</strong> dihitung di sini (punya kolom sendiri).</p>
      </>
    ),
  },
  {
    focus: 'out',
    title: 'Keluar',
    body: (
      <>
        <p>Semua uang yang keluar dari tempat ini sejak 5 Des sampai tanggal yang dipilih. Asalnya:</p>
        <ul className="ml-5 list-disc">
          <li>bayar supplier yang memilih tempat ini di &quot;Dibayar dari&quot; — <Menu>Back Office › Pembelian › Hutang Supplier</Menu></li>
          <li>uang keluar lain termasuk Biaya Rutin — <Menu>Back Office › Keuangan › Pendapatan &amp; Pengeluaran</Menu></li>
          <li>gaji, kasbon, bongkaran — <Menu>HRIS</Menu>; sewa mobil dan bensin mobil — <Menu>Logistik</Menu></li>
          <li><strong>Baru (14 Des 2026)</strong>: dulu bensin dari Logistik tidak mengurangi saldo, sekarang mengurangi tempat uang yang dipilih Finance di &quot;Dibayar dari&quot; (<Menu>Logistik › Mobil › Bensin &amp; Mobil</Menu>).</li>
        </ul>
      </>
    ),
  },
  {
    focus: 'move',
    title: 'Pindah dana',
    body: (
      <>
        <p>Uang yang dipindah antar Tempat Uang lewat <Menu>Back Office › Keuangan › Pindah Dana</Menu>. Angka plus = menerima pindahan, minus = mengirim.</p>
        <p>Contoh: Brankas Kantor mengirim {rp(30_000_000)} ke Kas Tunai Toko → di Brankas tertulis {rp(-30_000_000)}, di Kas Tunai Toko {rp(30_000_000)}. Total semua tidak berubah.</p>
      </>
    ),
  },
  {
    focus: 'balance',
    title: 'Uang yang ada (saldo)',
    body: (
      <>
        <p>Uang yang <strong>semestinya</strong> ada di tempat ini pada akhir hari tanggal yang dipilih. Hitungannya dari kiri ke kanan:</p>
        <p className="rounded bg-muted px-2 py-1 tabular-nums">Uang awal {rp(B.opening)} + Masuk {rp(B.inn)} − Keluar {rp(B.out)} + Pindah dana ({rp(B.move)}) = <strong>{rp(bal(B))}</strong></p>
        <p>Angka <span className="text-red-600">merah</span> = minus. Uang nyata tidak mungkin minus, jadi biasanya ada catatan yang salah pilih Tempat Uang, atau uang masuk yang belum dicatat/diverifikasi.</p>
      </>
    ),
  },
  {
    focus: 'pending',
    title: 'Dana belum cair / belum diverifikasi',
    body: (
      <>
        <p>QRIS, transfer, atau EDC yang sudah terjadi di kasir tetapi <strong>belum diverifikasi</strong> atau ditandai <strong>Dana belum cair</strong> di <Menu>Back Office › Shift › Setoran</Menu> (bagian Non-tunai).</p>
        <p>Hanya keterangan: angka ini <strong>belum</strong> ditambahkan ke &quot;Uang yang ada&quot;. Masuk ke saldo setelah diverifikasi. Klik untuk membuka halaman QRIS &amp; Transfer Belum Masuk. Merah = sudah terlalu lama.</p>
      </>
    ),
  },
  {
    focus: 'count',
    title: 'Cek fisik terakhir',
    body: (
      <>
        <p>Hasil hitung uang nyata terakhir dari <Menu>Back Office › Keuangan › Hitung Kas</Menu>, dibandingkan dengan saldo catatan pada hari hitung itu: <strong>cocok</strong>, <span className="text-red-600">kurang</span>, atau <span className="text-blue-700">lebih</span>.</p>
        <p>Hanya pembanding — tidak mengubah saldo. Tanda kuning muncul bila belum dihitung 7 hari atau belum pernah dihitung. Saran: hitung tiap minggu, dan cocokkan rekening dengan mutasi bank.</p>
      </>
    ),
  },
  {
    focus: 'unplaced',
    title: 'Belum jelas masuk ke uang mana',
    body: (
      <>
        <p>Catatan uang sejak 5 Des yang <strong>tidak menyebut Tempat Uang</strong> (mis. bayar supplier atau bensin lama tanpa &quot;Dibayar dari&quot;), jadi tidak ikut saldo mana pun. Klik <strong>lihat →</strong> untuk membuka layar asalnya.</p>
        <p>Perlu diketahui: gaji, kasbon, bongkaran, sewa mobil, dan bensin mobil baru ikut saldo bila sudah dicatat dibayar di HRIS/Logistik. Bulan yang belum dikunci (Kunci Bulan) masih bisa berubah bila ada pembatalan.</p>
      </>
    ),
  },
];

export function BalancesGuide() {
  return <Guide title="Dana Perusahaan" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />;
}
