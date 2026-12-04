'use client';

import { Guide, Menu, rp, Spot, type GuideStep } from '@/components/guide';

/** Panduan halaman Kunci Bulan (Finance Tahap 4b). Contoh meniru tampilan page.tsx — bila tampilan asli diubah, ubah juga contoh ini. */
function Example({ f, n }: { f: string; n: number }) {
  const s = (id: string) => ({ id, focus: f, n });
  const months = [
    { m: 'Februari 2027', state: 'Bulan berjalan', cls: 'text-muted-foreground' },
    { m: 'Januari 2027', state: 'Bisa dikunci', cls: 'font-medium text-amber-700', on: true },
    { m: 'Desember 2026', state: 'Sudah dikunci', cls: 'text-emerald-700' },
  ];
  return (
    <div className="space-y-3 text-xs">
      <Spot {...s('overdue')} as="div" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-900">
        ⚠️ Belum dikunci padahal sudah lewat tanggal 10 bulan berikutnya: Januari 2027.
      </Spot>
      <div className="grid gap-3 sm:grid-cols-[11rem_1fr]">
        <Spot {...s('months')} as="div" className="space-y-1">
          {months.map((x) => (
            <div key={x.m} className={`flex justify-between rounded-md border px-2 py-1 ${x.on ? 'border-primary bg-card' : 'border-border'}`}>
              <span>{x.m}</span><span className={x.cls}>{x.state}</span>
            </div>
          ))}
        </Spot>
        <div className="space-y-2">
          <Spot {...s('net')} as="div" className="rounded-lg border border-border bg-card p-2">
            <div className="font-semibold">Januari 2027 — Bisa dikunci</div>
            <div>Untung bersih semua toko sekarang: <strong className="tabular-nums">{rp(18_350_000)}</strong> <span className="text-primary">Untung / Rugi →</span></div>
          </Spot>
          <Spot {...s('open')} as="div" className="rounded-lg border border-border bg-card p-2">
            <div className="mb-1 font-semibold">Yang belum beres</div>
            <div>⚠️ Slip gaji bulan ini belum ditutup — laba belum final: 2</div>
            <div>⚠️ Tunai/Rekening tidak dihitung pada hari terakhir bulan (Kas Tunai Toko): 1</div>
          </Spot>
          <Spot {...s('form')} as="div" className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-2">
            <div className="font-medium">Ketik &quot;Januari 2027&quot; untuk memastikan</div>
            <div className="h-5 w-40 rounded border border-border bg-background" />
            <div className="font-medium">Alasan menutup dengan catatan (wajib)</div>
            <div className="h-8 rounded border border-border bg-background" />
            <span className="inline-block rounded bg-red-600 px-2 py-0.5 text-white">Kunci Januari 2027</span>
          </Spot>
        </div>
      </div>
    </div>
  );
}

export function MonthCloseGuide({ noteMin, reminderDay }: { noteMin: number; reminderDay: number }) {
  const steps: GuideStep[] = [
    {
      focus: 'months',
      title: 'Apa itu Kunci Bulan',
      body: (
        <>
          <p>Mengunci bulan = <strong>membekukan angka bulan itu</strong>: Untung / Rugi dan uang yang ada di akhir bulan disimpan salinannya, sehingga tidak bisa berubah diam-diam sesudah dilaporkan.</p>
          <p>Daftar kiri menunjukkan keadaan tiap bulan: <span className="text-emerald-700">Sudah dikunci</span>, <span className="font-medium text-amber-700">Bisa dikunci</span>, Menunggu bulan sebelumnya, atau Bulan berjalan. Bulan dikunci <strong>berurutan</strong> — tidak bisa melompati bulan yang belum dikunci. Klik bulan untuk melihat isinya.</p>
        </>
      ),
    },
    {
      focus: 'overdue',
      title: `Pengingat tanggal ${reminderDay}`,
      body: <p>Bulan lalu sebaiknya dikunci paling lambat tanggal {reminderDay} bulan berikutnya, sesudah slip gaji ditutup dan semua setoran/QRIS diverifikasi. Lewat dari itu, peringatan ini muncul juga di Dana Perusahaan.</p>,
    },
    {
      focus: 'net',
      title: 'Untung bersih sekarang',
      body: <p>Untung bersih semua toko menurut catatan saat ini. Angka inilah yang akan dibekukan. Buka <strong>Untung / Rugi</strong> untuk memeriksanya sekali lagi sebelum mengunci.</p>,
    },
    {
      focus: 'open',
      title: 'Yang belum beres',
      body: (
        <>
          <p>Daftar hal yang membuat angka bulan itu belum final, misalnya:</p>
          <ul className="ml-4 list-disc space-y-0.5">
            <li>Slip gaji belum ditutup di HRIS, Biaya Rutin atau sewa mobil belum dibayar.</li>
            <li>Brankas/rekening <strong>tidak dihitung pada hari terakhir bulan</strong>, atau hitungannya masih berselisih (<Menu>Back Office › Keuangan › Hitung Kas</Menu>).</li>
            <li>Catatan uang yang belum jelas Tempat Uangnya (lihat kotak di Dana Perusahaan).</li>
          </ul>
          <p>Bereskan di layar asalnya. Bila tetap ingin mengunci, bulan dikunci sebagai <strong>dikunci dengan catatan</strong> dan alasannya wajib ditulis.</p>
        </>
      ),
    },
    {
      focus: 'form',
      title: 'Cara mengunci',
      body: (
        <>
          <p>Hanya Owner atau GM. Ketik nama bulan persis seperti yang diminta (mis. &quot;Januari 2027&quot;), isi alasan bila ada yang belum beres (paling sedikit {noteMin} huruf), lalu tekan tombol merah.</p>
          <p className="font-medium text-red-700">Bulan yang sudah dikunci TIDAK bisa dibuka kembali.</p>
        </>
      ),
    },
    {
      focus: 'form',
      title: 'Sesudah dikunci',
      body: (
        <>
          <p>Back Office <strong>menolak</strong> catatan uang baru yang bertanggal di bulan itu. Biaya atau pendapatan yang ternyata terlewat dicatat sebagai <strong>Koreksi bulan lalu</strong> di <Menu>Back Office › Keuangan › Pendapatan &amp; Pengeluaran</Menu>: uangnya tercatat di bulan sekarang, biayanya di bulan asal.</p>
          <p>Halaman Untung / Rugi bulan itu tetap menampilkan angka saat dikunci, ditambah kotak biru <strong>Angka berubah sesudah bulan dikunci</strong> yang menunjukkan koreksinya. Untung bulan berjalan tidak ikut berubah.</p>
        </>
      ),
    },
  ];
  return <Guide title="Kunci Bulan" steps={steps} example={(f, n) => <Example f={f} n={n} />} />;
}
