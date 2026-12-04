'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';

/**
 * Panduan halaman Riwayat masuk-keluar / Mutasi (Finance Tahap 3). Tabel contoh meniru tabel asli di page.tsx —
 * bila kolom tabel asli diubah, ubah juga contoh ini. Saldo berjalan contoh dihitung, bukan diketik.
 */
type Row =
  | { kind: 'line'; id: string; date: string; label: string; source: string; amount: number }
  | { kind: 'count'; id: string; date: string; counted: number };

const START = 2_000_000;
const ROWS: Row[] = [
  { kind: 'line', id: 'deposit', date: '5 Des', label: 'Setoran tunai Toko Contoh', source: 'Back Office', amount: 3_000_000 },
  { kind: 'line', id: 'supplier', date: '6 Des', label: 'Bayar supplier PT Contoh — PO-0001', source: 'Back Office', amount: -1_500_000 },
  { kind: 'line', id: 'move', date: '6 Des', label: 'Pindah dana ke Rekening BCA Contoh', source: 'Back Office', amount: -2_000_000 },
  { kind: 'count', id: 'count', date: '6 Des', counted: 1_450_000 },
  { kind: 'line', id: 'dep2', date: '7 Des', label: 'Setoran tunai Toko Contoh', source: 'Back Office', amount: 400_000 },
  { kind: 'line', id: 'reversal', date: '7 Des', label: 'Setoran tunai Toko Contoh (koreksi)', source: 'Back Office', amount: -400_000 },
  { kind: 'line', id: 'payroll', date: '7 Des', label: 'Gaji — 2 pembayaran', source: 'HRIS', amount: -1_000_000 },
];

/** Saldo berjalan per baris (penanda hitung tidak mengubah saldo). */
function withRunning() {
  let run = START;
  return ROWS.map((r) => {
    if (r.kind === 'line') run += r.amount;
    return { row: r, running: run };
  });
}
const LIST = withRunning();
const END = LIST[LIST.length - 1].running;
const IN = ROWS.reduce((a, r) => a + (r.kind === 'line' && r.amount > 0 ? r.amount : 0), 0);
const OUT = ROWS.reduce((a, r) => a + (r.kind === 'line' && r.amount < 0 ? -r.amount : 0), 0);
const AT_COUNT = LIST.find((x) => x.row.kind === 'count')!.running;

function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const td = 'px-2 py-1.5';
  const th = 'px-2 py-1.5 font-medium';
  /** Spot hanya pada baris/kolom pertama yang dijelaskan supaya nomor tidak muncul berkali-kali. */
  const cell = (id: string, on: boolean, children: React.ReactNode) => (on ? <Spot {...s(id)}>{children}</Spot> : <span className="opacity-50">{children}</span>);
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="font-semibold">Riwayat masuk-keluar — Kas Tunai Toko Contoh</div>
        <Spot {...s('range')} className="rounded-md border border-border bg-card px-2 py-1 text-xs">
          Dari <strong>05/12/2026</strong> Sampai <strong>07/12/2026</strong> <span className="ml-1 rounded bg-primary px-2 py-0.5 text-white">Tampilkan</span>
        </Spot>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className={`${th} text-left`}>Tanggal</th>
              <th className={`${th} text-left`}>Keterangan</th>
              <th className={`${th} text-left`}>Sumber</th>
              <th className={`${th} text-right`}>Masuk</th>
              <th className={`${th} text-right`}>Keluar</th>
              <th className={`${th} text-right`}>Uang yang ada</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border bg-muted/50">
              <td className={td}><span className="opacity-50">5 Des</span></td>
              <td className={`${td} font-medium`} colSpan={4}>{cell('start', f === 'start', 'Uang di awal 5 Desember 2026')}</td>
              <td className={`${td} text-right font-semibold tabular-nums`}>{cell('start2', false, rp(START))}</td>
            </tr>
            {LIST.map(({ row, running }) => {
              if (row.kind === 'count') {
                return (
                  <tr key={row.id} className="border-b border-border bg-sky-50">
                    <td className={td}><span className="opacity-50">{row.date}</span></td>
                    <td className={td} colSpan={4}>
                      {cell('count', true, <>Dihitung nyata (Cek Uang Fisik): {rp(row.counted)} · saldo menurut catatan akhir hari itu {rp(AT_COUNT)} · <span className="text-red-600">kurang {rp(AT_COUNT - row.counted)}</span> — penanda saja, tidak mengubah saldo</>)}
                    </td>
                    <td />
                  </tr>
                );
              }
              const first = row.id === 'deposit';
              const isMove = row.id === 'move';
              const isRev = row.id === 'reversal';
              return (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className={`${td} whitespace-nowrap`}>{cell('date', first && f === 'date', row.date)}</td>
                  <td className={td}>
                    {first && f === 'label' ? cell('label', true, row.label)
                      : isMove ? cell('move', true, row.label)
                        : isRev ? cell('reversal', true, row.label)
                          : <span className="opacity-50">{row.label}</span>}
                  </td>
                  <td className={`${td} text-muted-foreground`}>{cell('source', first, <span className="underline">{row.source}</span>)}</td>
                  <td className={`${td} text-right tabular-nums`}>{row.amount > 0 ? cell('inout', first, rp(row.amount)) : ''}</td>
                  <td className={`${td} text-right tabular-nums`}>{row.amount < 0 ? cell('inout2', false, rp(-row.amount)) : ''}</td>
                  <td className={`${td} text-right tabular-nums`}>{cell('running', first, rp(running))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Spot {...s('end')} as="div" className="rounded-lg border border-border bg-card p-2 text-xs">
        Uang yang ada akhir 7 Desember 2026: <strong className="tabular-nums">{rp(END)}</strong>
        <div className="text-muted-foreground tabular-nums">= uang di awal {rp(START)} + masuk {rp(IN)} − keluar {rp(OUT)}</div>
      </Spot>
    </div>
  );
}

const D = ROWS[0] as Extract<Row, { kind: 'line' }>;

const STEPS: GuideStep[] = [
  {
    focus: 'range',
    title: 'Dari – Sampai',
    body: (
      <>
        <p>Halaman ini memperlihatkan <strong>setiap</strong> uang masuk dan keluar satu Tempat Uang, baris demi baris, untuk rentang tanggal yang dipilih. Awalnya terisi dari tanggal 1 bulan ini sampai tanggal yang dipilih di Dana Perusahaan.</p>
        <p>Baris diurutkan menurut <strong>tanggal uang</strong> (hari uang itu benar-benar masuk/keluar), bukan hari catatan diketik. Paling awal 5 Des 2026.</p>
      </>
    ),
  },
  {
    focus: 'start',
    title: 'Uang di awal',
    body: (
      <>
        <p>Baris abu-abu paling atas = uang yang ada sebelum baris pertama.</p>
        <p>Kalau &quot;Dari&quot; = 5 Des: ini <strong>uang awal 5 Des</strong> yang diisi di <Menu>Back Office › Pengaturan › Tempat Uang</Menu>. Kalau &quot;Dari&quot; tanggal lain: uang pada akhir hari sebelumnya.</p>
      </>
    ),
  },
  {
    focus: 'date',
    title: 'Tanggal',
    body: <p>Tanggal uang. Untuk setoran = tanggal diterima; QRIS/transfer/EDC = tanggal shift transaksinya; bayar supplier = tanggal bayar yang dipilih saat mencatat.</p>,
  },
  {
    focus: 'label',
    title: 'Keterangan',
    body: <p>Uang apa ini: setoran dari toko mana, bayar supplier siapa (dengan nomor PO), pindah dana ke/dari tempat mana, gaji, dan seterusnya.</p>,
  },
  {
    focus: 'source',
    title: 'Sumber',
    body: (
      <>
        <p>Aplikasi tempat uang itu dicatat: <strong>Back Office</strong>, <strong>HRIS</strong>, atau <strong>Logistik</strong>. Klik untuk membuka layar asalnya (mis. <Menu>Back Office › Shift › Setoran</Menu>).</p>
        <p>Web Finance <strong>hanya membaca</strong>. Kalau ada yang salah, perbaiki di layar asal dengan membatalkan/koreksi — tidak ada hapus.</p>
      </>
    ),
  },
  {
    focus: 'inout',
    title: 'Masuk / Keluar',
    body: <p>Besar uang yang masuk atau keluar di baris itu. Contoh: {D.label} {rp(D.amount)} masuk. Pindah dana juga muncul di sini: &quot;ke …&quot; = keluar, &quot;dari …&quot; = masuk.</p>,
  },
  {
    focus: 'running',
    title: 'Uang yang ada (berjalan)',
    body: (
      <>
        <p>Uang sesudah baris itu = angka baris di atasnya + Masuk − Keluar. Contoh: {rp(START)} + {rp(D.amount)} = <strong>{rp(START + D.amount)}</strong>.</p>
        <p>Dengan ini bisa dicari <strong>kapan</strong> saldo mulai salah: cari baris pertama yang angkanya tidak masuk akal (mis. tiba-tiba <span className="text-red-600">merah</span>/minus).</p>
      </>
    ),
  },
  {
    focus: 'move',
    title: 'Pindah dana',
    body: <p>Uang dipindah ke/dari Tempat Uang lain lewat <Menu>Back Office › Keuangan › Pindah Dana</Menu>. Di tempat tujuan muncul baris pasangannya (&quot;Pindah dana dari …&quot;) dengan jumlah sama.</p>,
  },
  {
    focus: 'count',
    title: 'Baris biru: Cek Uang Fisik',
    body: (
      <>
        <p>Hasil hitung uang nyata dari <Menu>Back Office › Keuangan › Hitung Kas</Menu>, dibandingkan dengan saldo catatan pada akhir hari itu. Contoh: catatan {rp(AT_COUNT)}, dihitung {rp(1_450_000)} → kurang {rp(AT_COUNT - 1_450_000)}.</p>
        <p>Hanya penanda: <strong>tidak mengubah</strong> saldo. Selisihnya perlu dicari penyebabnya (catatan terlewat, salah Tempat Uang, uang hilang).</p>
      </>
    ),
  },
  {
    focus: 'reversal',
    title: 'Baris (koreksi) / (batal)',
    body: <p>Pembatalan dari layar asal. Baris ini kebalikan baris aslinya (masuk jadi keluar, atau sebaliknya), jadi keduanya saling meniadakan. Catatan lama tidak dihapus — supaya jejaknya tetap terlihat.</p>,
  },
  {
    focus: 'end',
    title: 'Uang yang ada di akhir',
    body: (
      <>
        <p>Uang pada akhir tanggal &quot;Sampai&quot; = uang di awal + semua Masuk − semua Keluar di tabel.</p>
        <p>Angka ini <strong>sama</strong> dengan &quot;Uang yang ada&quot; tempat ini di halaman Dana Perusahaan untuk tanggal yang sama.</p>
      </>
    ),
  },
];

export function MovementsGuide() {
  return <Guide title="Riwayat masuk-keluar" steps={STEPS} example={(f, n) => <Example f={f} n={n} />} />;
}
