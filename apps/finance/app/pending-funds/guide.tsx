'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';

/**
 * Panduan halaman QRIS & Transfer Belum Masuk (Finance Tahap 4b). Contoh meniru tampilan page.tsx — bila tampilan asli
 * diubah, ubah juga contoh ini. Angka contoh: total = jumlah tiap rekening; rekening = sudah dicek + belum dicek.
 */
const ROWS = [
  { date: '1 Des 2026', age: 4, shop: 'Toko A', shift: 'shift 1', method: 'QRIS', awaiting: true, amount: 1_250_000 },
  { date: '4 Des 2026', age: 1, shop: 'Toko A', shift: 'shift 2', method: 'QRIS', awaiting: false, amount: 900_000 },
  { date: '4 Des 2026', age: 1, shop: 'Toko B', shift: 'pelunasan piutang BO', method: 'Transfer', awaiting: false, amount: 600_000 },
];
const AWAIT = ROWS.filter((r) => r.awaiting).reduce((s, r) => s + r.amount, 0);
const UNVER = ROWS.filter((r) => !r.awaiting).reduce((s, r) => s + r.amount, 0);
const BANK = AWAIT + UNVER;
const NONE = 150_000;

function Example({ f, n, limit }: { f: string; n: number; limit: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const td = 'px-2 py-1.5';
  return (
    <div className="space-y-3 text-xs">
      <Spot {...s('total')} as="div" className="rounded-lg border border-border bg-card p-2">
        <div className="text-muted-foreground">Total dana non-tunai belum masuk saldo</div>
        <div className="text-lg font-semibold tabular-nums">{rp(BANK + NONE)}</div>
        <div className="text-primary">Buka Setoran › Non-tunai di Back Office →</div>
      </Spot>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-2 py-1.5">
          <Spot {...s('header')} as="div">
            <div className="font-semibold">Rekening BCA Toko</div>
            <div className="text-red-600">
              Sudah dicek, belum masuk rekening {rp(AWAIT)} (1) · Belum dicek Finance {rp(UNVER)} (2) · tertua 1 Des 2026 (4 hari)
            </div>
          </Spot>
          <span className="font-semibold tabular-nums">{rp(BANK)}</span>
        </div>
        <table className="w-full min-w-[560px]">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${td} text-left`}><Spot {...s('date')}>Tanggal</Spot></th>
              <th className={`${td} text-left`}>Toko / shift</th>
              <th className={`${td} text-left`}>Metode</th>
              <th className={`${td} text-left`}><Spot {...s('status')}>Status</Spot></th>
              <th className={`${td} text-right`}><Spot {...s('amount')}>Angka di kasir</Spot></th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r, k) => (
              <tr key={k} className="border-b border-border">
                <td className={`${td} ${r.age > limit ? 'font-semibold text-red-600' : ''}`}>{r.date} ({r.age} hari)</td>
                <td className={td}>{r.shop} <span className="text-muted-foreground">{r.shift}</span></td>
                <td className={td}>{r.method}</td>
                <td className={td}>
                  {r.awaiting
                    ? <span className="rounded bg-amber-100 px-1 text-amber-800">Sudah dicek, belum masuk rekening</span>
                    : <span className="rounded bg-slate-100 px-1 text-slate-700">Belum dicek Finance</span>}
                </td>
                <td className={`${td} text-right tabular-nums`}>{rp(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Spot {...s('none')} as="div" className="rounded-lg border border-border bg-card px-2 py-1.5">
        <span className="font-semibold text-amber-800">Belum ditautkan ke rekening</span> · Toko C · Transfer · <span className="tabular-nums">{rp(NONE)}</span>
      </Spot>
    </div>
  );
}

export function PendingFundsGuide({ limitDays, startLabel }: { limitDays: number; startLabel: string }) {
  const steps: GuideStep[] = [
    {
      focus: 'total',
      title: 'Total uang QRIS & transfer yang belum masuk',
      body: (
        <>
          <p>Penjualan yang dibayar <strong>QRIS, transfer, atau debit</strong> belum langsung menjadi uang di rekening. Halaman ini mendaftar semua yang <strong>belum dipastikan masuk rekening</strong> oleh Finance, per hari ini.</p>
          <p>Angka ini <strong>belum</strong> ikut saldo di Dana Perusahaan. Saldo rekening baru bertambah sesudah Finance memverifikasinya di <Menu>Back Office › Shift › Setoran</Menu> tab Non-tunai.</p>
        </>
      ),
    },
    {
      focus: 'header',
      title: 'Satu kotak = satu rekening tujuan',
      body: (
        <>
          <p>Uang dikelompokkan menurut rekening yang semestinya menerima. Baris kecil di bawah nama rekening merangkum: berapa yang <strong>sudah dicek tapi belum masuk</strong>, berapa yang <strong>belum dicek sama sekali</strong>, dan tanggal yang paling lama.</p>
          <p>Angka di kanan = jumlah keduanya. Contoh: <span className="tabular-nums">{rp(AWAIT)} + {rp(UNVER)} = <strong>{rp(BANK)}</strong></span>.</p>
        </>
      ),
    },
    {
      focus: 'date',
      title: 'Tanggal dan umur',
      body: (
        <>
          <p>Tanggal shift (hari penjualan), bukan tanggal uang cair. Angka dalam kurung = sudah berapa hari sejak itu.</p>
          <p>Tulisan <span className="font-semibold text-red-600">merah</span> = sudah lebih dari {limitDays} hari. Biasanya dana tertahan di bank/penyedia QRIS, atau Finance lupa memverifikasi. QRIS biasanya cair besok paginya (H+1).</p>
        </>
      ),
    },
    {
      focus: 'status',
      title: 'Dua macam status',
      body: (
        <>
          <p><span className="rounded bg-slate-100 px-1 text-slate-700">Belum dicek Finance</span> = belum disentuh sama sekali.</p>
          <p><span className="rounded bg-amber-100 px-1 text-amber-800">Sudah dicek, belum masuk rekening</span> = Finance sudah menandai <strong>Dana belum cair</strong>. Tanda ini dipakai bila sebagian transaksi tanggal itu belum cair. Verifikasi penuh baru dilakukan sesudah semua transaksi tanggal itu cair — cek di laporan aplikasi merchant per tanggal transaksi, bukan di mutasi bank.</p>
        </>
      ),
    },
    {
      focus: 'amount',
      title: 'Angka di kasir',
      body: (
        <>
          <p>Jumlah menurut catatan kasir untuk shift dan metode itu: nota Selesai ditambah pelunasan piutang lewat non-tunai. Asal: <Menu>Back Office › Shift › Riwayat Shift</Menu>.</p>
          <p>Saat verifikasi, Finance mengisi jumlah yang <strong>benar-benar diterima</strong>. Bila berbeda, pilih sebabnya: Potongan bank, Salah input kasir, atau Lainnya.</p>
        </>
      ),
    },
    {
      focus: 'none',
      title: 'Belum ditautkan ke rekening',
      body: <p>Metode bayar di toko itu belum dipasangkan ke rekening mana pun, jadi tidak jelas uangnya masuk ke mana dan belum bisa diverifikasi. Pasangkan di <Menu>Back Office › Pengaturan › Tempat Uang</Menu>.</p>,
    },
    {
      focus: 'total',
      title: 'Yang harus dikerjakan',
      body: (
        <>
          <p>Tiap pagi: buka <Menu>Back Office › Shift › Setoran</Menu> tab Non-tunai, cocokkan dengan laporan aplikasi merchant/bank, lalu verifikasi. Baris di halaman ini hilang sendiri sesudah diverifikasi penuh.</p>
          <p>Daftar dihitung mulai {startLabel}; penjualan sebelum tanggal itu tidak masuk daftar.</p>
        </>
      ),
    },
  ];
  return <Guide title="QRIS & Transfer Belum Masuk" steps={steps} example={(f, n) => <Example f={f} n={n} limit={limitDays} />} />;
}
