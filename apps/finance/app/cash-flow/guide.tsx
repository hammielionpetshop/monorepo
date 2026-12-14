'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';

/**
 * Panduan halaman Uang Masuk & Keluar (Finance Tahap 4b). Contoh meniru tampilan page.tsx — bila tampilan asli diubah,
 * ubah juga contoh ini. Angka contoh saling cocok: awal + masuk − keluar + pindah masuk − pindah keluar = akhir.
 */
const OPENING = 50_000_000;
const IN = [
  { name: 'Setoran tunai', count: 28, amount: 84_000_000 },
  { name: 'Non-tunai cair', count: 30, amount: 36_000_000 },
  { name: 'Arus Kas masuk — Sewa lahan', count: 1, amount: 1_000_000 },
];
const OUT = [
  { name: 'Bayar supplier', count: 12, amount: 70_000_000 },
  { name: 'Gaji', count: 15, amount: 28_000_000 },
  { name: 'Arus Kas keluar — Listrik', count: 4, amount: 3_000_000 },
];
const T_IN = 5_000_000;
const T_OUT = 2_000_000;
const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
const IN_T = sum(IN);
const OUT_T = sum(OUT);
const CLOSING = OPENING + IN_T - OUT_T + T_IN - T_OUT;

function List({ id, title, items, total, s }: { id: string; title: string; items: typeof IN; total: number; s: (id: string) => { id: string; focus: string; n: number } }) {
  return (
    <Spot {...s(id)} as="div" className="rounded-lg border border-border bg-card">
      <div className="flex justify-between border-b border-border px-2 py-1 font-semibold"><span>{title}</span><span className="tabular-nums">{rp(total)}</span></div>
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i.name} className="flex justify-between px-2 py-1">
            <span><span className="text-primary underline decoration-dotted">{i.name}</span> <span className="text-muted-foreground">({i.count} catatan)</span></span>
            <span className="tabular-nums">{rp(i.amount)}</span>
          </li>
        ))}
      </ul>
    </Spot>
  );
}

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const box = 'px-2 py-1';
  return (
    <div className="space-y-3 text-xs">
      <div className="flex justify-end">
        <Spot {...s('filters')} className="rounded-md border border-border bg-card px-2 py-1">
          Bulan <strong>Desember 2026</strong> · Lihat untuk <strong>Semua toko</strong> <span className="ml-1 rounded bg-primary px-2 py-0.5 text-white">Tampilkan</span>
        </Spot>
      </div>
      <div className="grid gap-2 rounded-lg border border-border bg-card p-2 sm:grid-cols-5">
        <Spot {...s('opening')} as="div" className={box}><div className="text-muted-foreground">Uang di awal bulan</div><div className="font-semibold tabular-nums">{rp(OPENING)}</div></Spot>
        <Spot {...s('in')} as="div" className={box}><div className="text-muted-foreground">Uang masuk</div><div className="font-semibold tabular-nums text-emerald-600">{rp(IN_T)}</div></Spot>
        <Spot {...s('out')} as="div" className={box}>
          <div className="text-muted-foreground">Uang keluar</div><div className="font-semibold tabular-nums text-red-600">{rp(OUT_T)}</div>
          <div className="text-muted-foreground">Selisih masuk − keluar: {rp(IN_T - OUT_T)}</div>
        </Spot>
        <Spot {...s('transfer')} as="div" className={box}><div className="text-muted-foreground">Pindah Dana masuk / keluar</div><div className="font-semibold tabular-nums">{rp(T_IN)} / {rp(T_OUT)}</div></Spot>
        <Spot {...s('closing')} as="div" className={box}>
          <div className="text-muted-foreground">Uang yang ada akhir hari ini</div><div className="font-semibold tabular-nums">{rp(CLOSING)}</div>
          <div className="text-primary">Lihat di Dana Perusahaan →</div>
        </Spot>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <List id="inList" title="Uang masuk" items={IN} total={IN_T} s={s} />
        <List id="outList" title="Uang keluar" items={OUT} total={OUT_T} s={s} />
      </div>
    </div>
  );
}

const STEPS: GuideStep[] = [
  {
    focus: 'filters',
    title: 'Pilih bulan dan lingkup',
    body: (
      <>
        <p>Halaman ini menjawab: <strong>bulan ini uang masuk berapa, keluar berapa, dan sisanya berapa?</strong> Ini uang sungguhan di brankas dan rekening — <strong>bukan</strong> untung.</p>
        <p><strong>Lihat untuk</strong>: Semua toko, satu cabang (semua brankas/rekening milik cabang itu), atau satu Tempat Uang saja. Laci kasir tidak dihitung di sini; uang laci baru masuk saat disetor.</p>
      </>
    ),
  },
  {
    focus: 'opening',
    title: 'Uang di awal bulan',
    body: <p>Uang di brankas &amp; rekening lingkup ini pada awal tanggal 1. Untuk bulan pertama, angka ini adalah <strong>Saldo awal 5 Des 2026</strong> yang diisi di <Menu>Back Office › Pengaturan › Tempat Uang</Menu>; bulan berikutnya = uang akhir bulan sebelumnya.</p>,
  },
  {
    focus: 'in',
    title: 'Uang masuk',
    body: <p>Semua uang yang masuk brankas/rekening di bulan ini, menurut <strong>tanggal uang</strong> (bukan tanggal nota). Rinciannya di daftar Uang masuk di bawah.</p>,
  },
  {
    focus: 'out',
    title: 'Uang keluar',
    body: <p>Semua uang yang keluar dari brankas/rekening di bulan ini. <strong>Selisih masuk − keluar</strong> di bawahnya: plus = uang bertambah, minus = uang berkurang. Bulan dengan banyak belanja barang biasanya minus — itu belum tentu rugi.</p>,
  },
  {
    focus: 'transfer',
    title: 'Pindah Dana',
    body: (
      <>
        <p>Uang yang dipindah dari satu tempat ke tempat lain (mis. brankas kantor disetor ke rekening). Dicatat di <Menu>Back Office › Keuangan › Pindah Dana</Menu>.</p>
        <p>Bila lingkupnya Semua toko, pindahan antar tempat sendiri saling meniadakan. Angka di sini hanya pindahan dari/ke tempat <strong>di luar</strong> lingkup yang dipilih.</p>
      </>
    ),
  },
  {
    focus: 'closing',
    title: 'Uang yang ada di akhir',
    body: (
      <>
        <p>Akhir bulan (atau hari ini untuk bulan berjalan). Angkanya sama dengan halaman <strong>Dana Perusahaan</strong> pada tanggal itu. Hitungannya:</p>
        <p className="rounded bg-muted px-2 py-1 tabular-nums">{rp(OPENING)} + {rp(IN_T)} − {rp(OUT_T)} + {rp(T_IN)} − {rp(T_OUT)} = <strong>{rp(CLOSING)}</strong></p>
        <p>Merah = minus: biasanya ada uang masuk yang belum dicatat (setoran/QRIS belum diverifikasi) atau saldo awal belum diisi.</p>
      </>
    ),
  },
  {
    focus: 'inList',
    title: 'Daftar uang masuk dan asalnya',
    body: (
      <>
        <ul className="ml-4 list-disc space-y-0.5">
          <li><strong>Setoran tunai</strong>: setoran yang diterima Finance di <Menu>Back Office › Shift › Setoran</Menu>.</li>
          <li><strong>Non-tunai cair</strong>: QRIS/transfer/debit yang diverifikasi di <Menu>Shift › Setoran</Menu> tab Non-tunai.</li>
          <li><strong>Arus Kas masuk — kategori</strong>: uang masuk lain yang dicatat di <Menu>Keuangan › Pendapatan &amp; Pengeluaran</Menu>.</li>
          <li>Pelunasan kasbon tunai dan uang kembali bongkaran: dari HRIS.</li>
        </ul>
        <p>Klik nama baris untuk membuka layar asalnya. Pembatalan tidak dihitung; koreksi setoran mengurangi.</p>
      </>
    ),
  },
  {
    focus: 'outList',
    title: 'Daftar uang keluar dan asalnya',
    body: (
      <ul className="ml-4 list-disc space-y-0.5">
        <li><strong>Bayar supplier</strong>: <Menu>Back Office › Pembelian › Hutang Supplier</Menu>, menurut isian &quot;Dibayar dari&quot;.</li>
        <li><strong>Arus Kas keluar — kategori</strong>: <Menu>Keuangan › Pendapatan &amp; Pengeluaran</Menu> dan pembayaran <Menu>Keuangan › Biaya Rutin</Menu>.</li>
        <li><strong>Gaji, Kasbon, Bongkaran</strong>: pembayaran di HRIS. <strong>Sewa mobil</strong>: Logistik di HRIS.</li>
        <li><strong>Bensin mobil</strong>: <Menu>Logistik › Mobil › Bensin &amp; Mobil</Menu>, menurut isian &quot;Dibayar dari&quot;. <strong>Baru (14 Des 2026)</strong>: dulu bensin mobil diketik di Pendapatan &amp; Pengeluaran, sekarang cukup sekali di Logistik.</li>
        <li>Beli barang dengan uang laci kasir (Pengeluaran Shift) tidak muncul di sini — uangnya keluar dari laci sebelum disetor.</li>
      </ul>
    ),
  },
];

export function CashFlowGuide() {
  return <Guide title="Uang Masuk & Keluar" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />;
}
