import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowLeft } from 'lucide-react'
import { KalauMaka, Klik, Kotak, LabelPeran, Langkah, Menu, Tombol, Urutan, type Peran } from '../_components/panduan-ui'

export const metadata: Metadata = {
  title: 'Uang Shift Harian — Panduan Hammielion',
}

/*
 * Bab alur "Uang Shift Harian" (Alur 1, docs/work/specs/2026-12-05-panduan-alur-uang-shift-design.md).
 * Peta satu rantai lintas aplikasi: POS Buka Shift → Pengeluaran → Tutup Shift → Setor → BO Setoran (verifikasi)
 * → BO Minus Kasir → HRIS Minus Kas → web Finance. Isi dicek ke kode 5 Des 2026; perubahan menu di rantai ini
 * wajib ikut memperbarui bab ini (AGENTS.md "Panduan menu"). Halaman publik: jangan tulis angka atau rekening asli.
 */

type Aplikasi = 'POS' | 'Back Office' | 'HRIS' | 'Finance'

const WARNA_APLIKASI: Record<Aplikasi, string> = {
  POS: 'border-emerald-300 dark:border-emerald-800',
  'Back Office': 'border-sky-300 dark:border-sky-800',
  HRIS: 'border-violet-300 dark:border-violet-800',
  Finance: 'border-amber-300 dark:border-amber-800',
}

const PETA: { aplikasi: Aplikasi; teks: string; siapa: Peran[] }[] = [
  { aplikasi: 'POS', teks: 'Buka shift dan isi modal awal', siapa: ['kasir'] },
  { aplikasi: 'POS', teks: 'Jualan. Catat setiap pengeluaran saat itu juga', siapa: ['kasir'] },
  { aplikasi: 'POS', teks: 'Tutup shift: hitung uang, cetak settlement', siapa: ['kasir'] },
  { aplikasi: 'POS', teks: 'Setor uang ke bank, lalu lapor di Setor Tunai', siapa: ['kasir', 'manager'] },
  { aplikasi: 'Back Office', teks: 'Cocokkan dengan mutasi bank, lalu Verifikasi', siapa: ['finance', 'gm', 'owner'] },
  { aplikasi: 'Back Office', teks: 'Selisih masuk laporan Minus Kasir (otomatis)', siapa: ['finance', 'gm', 'owner'] },
  { aplikasi: 'HRIS', teks: 'Minus ditinjau, disahkan, lalu dipotong dari gaji', siapa: ['hr', 'gm', 'owner'] },
  { aplikasi: 'Finance', teks: 'Uang tercatat di Dana Perusahaan', siapa: ['gm', 'owner'] },
]

/** Nomor bulat di atas tampilan contoh — sama dengan nomor yang disebut di teks. */
function Titik({ n }: { n: number }) {
  return (
    <span
      className="inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-black text-white shadow"
      aria-label={`nomor ${n}`}
    >
      {n}
    </span>
  )
}

/** Bingkai layar tiruan. Bukan foto layar asli: susunannya sama, angkanya contoh. */
function ContohLayar({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <figure className="overflow-hidden rounded-xl border-2 border-dashed border-foreground/30 bg-background">
      <figcaption className="flex items-center justify-between gap-2 border-b border-border bg-muted/60 px-3 py-1.5 text-xs font-bold text-muted-foreground">
        <span>{judul}</span>
        <span className="rounded bg-foreground/10 px-1.5 py-0.5 tracking-widest">CONTOH</span>
      </figcaption>
      <div className="space-y-2 p-3 text-sm">{children}</div>
    </figure>
  )
}

function Baris({ kiri, kanan, tebal }: { kiri: string; kanan: string; tebal?: boolean }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted-foreground">{kiri}</span>
      <span className={tebal ? 'font-bold text-foreground' : 'text-foreground'}>{kanan}</span>
    </div>
  )
}

function TombolTiruan({ children, merah }: { children: ReactNode; merah?: boolean }) {
  return (
    <div
      className={`flex min-h-[40px] flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold ${
        merah ? 'bg-destructive text-destructive-foreground' : 'border border-border bg-card text-foreground'
      }`}
    >
      {children}
    </div>
  )
}

export default function PanduanUangShiftPage() {
  return (
    <article className="space-y-10">
      <div>
        <Link href="/panduan" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Semua panduan
        </Link>
        <h1 className="mt-3 text-3xl font-black leading-tight text-foreground sm:text-4xl">Uang Shift Harian</h1>
        <p className="mt-1 text-lg font-semibold text-muted-foreground">
          Dari Buka Shift sampai uangnya diperiksa Finance dan minus dipotong dari gaji
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-foreground">Untuk:</span>
          <LabelPeran peran="kasir" />
          <LabelPeran peran="manager" />
          <LabelPeran peran="finance" />
          <LabelPeran peran="hr" />
          <LabelPeran peran="gm" />
          <LabelPeran peran="owner" />
        </div>
      </div>

      <div className="rounded-2xl bg-primary/10 p-5 text-lg leading-relaxed text-foreground">
        <p>
          <strong>Contoh:</strong> Pagi ini kasir membuka shift dengan modal Rp 500.000. Siang ia membeli air galon Rp 20.000
          dari laci. Malam ia menutup shift, lalu besok paginya uangnya disetor ke bank.
        </p>
        <p className="mt-2">
          Panduan ini menjelaskan setiap langkah uang itu: siapa yang mengerjakan, di aplikasi mana, dan ke mana uangnya
          tercatat sesudahnya.
        </p>
      </div>

      <Kotak jenis="penting" judul="TIGA ATURAN PALING PENTING">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Modal awal selalu dipisah.</strong> Modal tidak ikut disetor dan tidak ikut dihitung sebagai uang
            penjualan.
          </li>
          <li>
            <strong>Setiap uang yang keluar dari laci dicatat di POS saat itu juga.</strong> Pengeluaran yang tidak dicatat
            akan terlihat sebagai minus kasir.
          </li>
          <li>
            <strong>Hitung uang fisik dengan jujur.</strong> Saat tutup shift, angka menurut sistem sengaja disembunyikan.
            Selisihnya baru muncul sesudah shift ditutup.
          </li>
        </ul>
      </Kotak>

      <section aria-labelledby="peta">
        <h2 id="peta" className="text-2xl font-black text-foreground">Alurnya singkat</h2>
        <p className="mt-1 text-base text-muted-foreground">Warna garis menunjukkan aplikasinya.</p>
        <ol className="mt-4 space-y-1">
          {PETA.map((p, i) => (
            <li key={i}>
              <div className={`flex items-center gap-3 rounded-xl border-2 bg-card p-3 ${WARNA_APLIKASI[p.aplikasi]}`}>
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary text-lg font-black text-primary-foreground">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-muted-foreground">{p.aplikasi}</p>
                  <p className="text-base font-semibold text-foreground">{p.teks}</p>
                </div>
                <span className="hidden flex-wrap justify-end gap-1 sm:flex">
                  {p.siapa.map((s) => (
                    <LabelPeran key={s} peran={s} />
                  ))}
                </span>
              </div>
              {i < PETA.length - 1 && <ArrowDown className="mx-auto my-1 h-5 w-5 text-muted-foreground" aria-hidden />}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="langkah" className="space-y-5">
        <h2 id="langkah" className="text-2xl font-black text-foreground">Langkah demi langkah</h2>

        <Langkah
          nomor={1}
          judul="Buka shift"
          peran={{ label: 'Dikerjakan oleh', daftar: ['kasir'] }}
          tempat="POS Kasir · muncul sendiri sesudah login"
        >
          <Urutan>
            <Klik>Login ke POS. Kalau belum ada shift, muncul layar &quot;Belum Ada Shift Aktif&quot;.</Klik>
            <Klik>
              Klik <Tombol>Buka Shift Baru</Tombol>.
            </Klik>
            <Klik>
              Isi <strong>Modal Awal</strong>: uang kecil di laci untuk kembalian. Hitung dulu uangnya, jangan menebak.
            </Klik>
            <Klik>
              Centang nama kasir yang bertugas di <strong>Kasir yang Bertugas</strong>. <strong>Target Selesai</strong> boleh
              dikosongkan.
            </Klik>
            <Klik>
              Klik <Tombol>Konfirmasi Buka Shift</Tombol>.
            </Klik>
          </Urutan>
          <Kotak jenis="tips" judul="SUDAH ADA SHIFT YANG BUKA?">
            <p>
              Kasir kedua tidak membuka shift baru. Cukup klik <Tombol>Mulai Kerja / Gabung Shift</Tombol>, lalu langsung
              bekerja di shift yang sama.
            </p>
            <p>
              Ada kasir sebelumnya yang <strong>serah terima</strong>? Modal yang ia tinggalkan di laci otomatis terisi sebagai
              modal awal. Hitung lagi uangnya. Kalau jumlahnya berbeda, ubah angkanya.
            </p>
          </Kotak>
          <Kotak jenis="tips" judul="TOKO DENGAN DUA LACI">
            <p>
              Muncul layar <strong>Pilih Laci</strong>. Klik laci tempat Anda bekerja. Uang yang Anda terima masuk ke laci itu.
              Mau pindah laci? Keluar (logout) dulu, lalu login lagi.
            </p>
          </Kotak>
        </Langkah>

        <Langkah
          nomor={2}
          judul="Jualan, dan catat setiap pengeluaran"
          peran={{ label: 'Dikerjakan oleh', daftar: ['kasir'] }}
          tempat="POS Kasir › Shift › Catat Expense"
        >
          <p>
            Uang tunai dari penjualan masuk laci. Uang tunai dari <strong>pelunasan piutang</strong> dan{' '}
            <strong>isi deposit pelanggan</strong> juga masuk laci, dan ikut dihitung sistem.
          </p>
          <p>Setiap kali uang keluar dari laci (galon, parkir, plastik, dan lain-lain), langsung catat:</p>
          <ContohLayar judul="POS › Shift">
            <p className="font-bold text-foreground">Info Shift</p>
            <div className="space-y-1 rounded-lg border border-border bg-card p-2">
              <Baris kiri="Shift" kanan="#12" />
              <Baris kiri="Jam Buka" kanan="08.00" />
              <Baris kiri="Modal Awal" kanan="Rp 500.000" />
            </div>
            <div className="flex items-center gap-2">
              <Titik n={1} />
              <TombolTiruan>💸 Catat Expense</TombolTiruan>
            </div>
            <div className="flex items-center gap-2">
              <Titik n={5} />
              <TombolTiruan merah>🔒 Settlement / Tutup Shift</TombolTiruan>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-2">
              <Titik n={4} />
              <span className="flex-1 text-foreground">Air galon — Beli air galon 2 buah</span>
              <span className="font-semibold text-foreground">Rp 20.000</span>
            </div>
          </ContohLayar>
          <Urutan>
            <Klik>
              Buka menu <Menu>Shift</Menu>, lalu klik <Tombol>💸 Catat Expense</Tombol> (nomor 1 di contoh).
            </Klik>
            <Klik>
              Pilih <strong>Kategori</strong>.
            </Klik>
            <Klik>
              Tulis <strong>keterangan</strong> yang jelas, misalnya &quot;Beli air galon 2 buah&quot;, lalu isi{' '}
              <strong>nominal</strong>. Simpan.
            </Klik>
            <Klik>
              Pengeluaran muncul di daftar di bawah tombol (nomor 4). Selama shift belum ditutup, masih bisa diubah atau dihapus.
            </Klik>
          </Urutan>
          <Kotak jenis="tips" judul="KATEGORI TIDAK ADA?">
            <p>
              Minta Owner/GM menambahkannya di <Menu>Back Office › Keuangan › Kategori Kas</Menu> (bagian Pengeluaran Kasir).
            </p>
          </Kotak>
        </Langkah>

        <Langkah
          nomor={3}
          judul="Tutup shift"
          peran={{ label: 'Dikerjakan oleh', daftar: ['kasir'] }}
          tempat="POS Kasir › Shift › Settlement / Tutup Shift"
        >
          <Kotak jenis="penting" judul="SEBELUM MENUTUP">
            <p>
              Ada <strong>void</strong> atau <strong>koreksi</strong> yang belum diputuskan atasan? Shift belum bisa ditutup.
              Kotak kuning di menu Shift menampilkan daftarnya. Minta atasan memutuskannya sebelum jam tutup.
            </p>
          </Kotak>
          <Urutan>
            <Klik>
              Klik <Tombol>🔒 Settlement / Tutup Shift</Tombol> (nomor 5 di contoh atas).
            </Klik>
            <Klik>
              <strong>Pisahkan modal awal</strong> dari uang lain. Modal dikembalikan utuh, tidak dihitung.
            </Klik>
            <Klik>
              Hitung semua uang tunai di laci <strong>di luar modal</strong>. Klik <Tombol>Lanjut Input Uang Fisik →</Tombol>,
              lalu ketik jumlahnya.
            </Klik>
            <Klik>
              Klik <Tombol>Lanjut Verifikasi →</Tombol>. <strong>Ketik ulang</strong> angka yang sama. Kalau berbeda, Anda
              diminta menghitung lagi dari awal.
            </Klik>
            <Klik>
              Klik <Tombol>Review Final →</Tombol>. Isi catatan bila perlu, lalu klik <Tombol>Konfirmasi Tutup Shift</Tombol>.
            </Klik>
            <Klik>
              Muncul <strong>Shift Ditutup!</strong> berisi selisih. Klik <Tombol>🖨️ Cetak Settlement</Tombol>. Tombol lain
              baru bisa diklik sesudah struk tercetak.
            </Klik>
            <Klik>
              Klik <Tombol>Selesai</Tombol>. Atau, kalau ada kasir yang melanjutkan, tinggalkan modal di laci dan klik{' '}
              <Tombol>🔁 Serah Terima ke Kasir Berikutnya</Tombol>.
            </Klik>
          </Urutan>
          <ContohLayar judul="POS › Shift Ditutup!">
            <div className="space-y-1 rounded-lg bg-muted/40 p-2">
              <Baris kiri="Kas Disetor" kanan="Rp 1.180.000" tebal />
              <Baris kiri="Kas Harus Ada" kanan="Rp 1.200.000" />
              <div className="flex items-center justify-between border-t border-border pt-1">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Titik n={6} /> Selisih
                </span>
                <span className="font-bold text-destructive">-Rp 20.000</span>
              </div>
            </div>
          </ContohLayar>
          <p>
            <strong>Kas Harus Ada</strong> = uang tunai penjualan (sesudah kembalian) − pengeluaran yang dicatat + pelunasan
            piutang dan isi deposit tunai. Modal tidak termasuk.
          </p>
          <p>
            Di contoh, selisihnya <strong>-Rp 20.000</strong> (nomor 6). Bisa jadi uang galon di langkah 2 lupa dicatat. Angka
            ini <strong>belum</strong> menjadi minus resmi. Minus resmi baru dihitung sesudah uangnya diperiksa Finance (langkah
            5).
          </p>
          <Kotak jenis="jangan">
            <p>
              Sesudah dikonfirmasi, jumlah uang tidak bisa diubah. Jangan menekan Konfirmasi sebelum yakin hitungannya benar.
            </p>
          </Kotak>
        </Langkah>

        <Langkah
          nomor={4}
          judul="Setor uangnya"
          peran={{ label: 'Dikerjakan oleh', daftar: ['kasir', 'manager'] }}
          tempat="POS Kasir › tombol Setor Tunai (di atas layar Kasir)"
        >
          <p>Ada dua cara. Pakai sesuai kebiasaan toko Anda.</p>
          <div className="rounded-xl border border-border p-4">
            <p className="text-lg font-black">Cara A: disetor ke bank</p>
            <div className="mt-3">
              <Urutan>
                <Klik>Setor uangnya di bank. Simpan slip setorannya.</Klik>
                <Klik>
                  Di POS, buka layar <Menu>Kasir</Menu>, lalu klik tombol <Tombol>Setor Tunai</Tombol>.
                </Klik>
                <Klik>
                  Di <strong>Tunai belum disetor</strong>, centang shift yang uangnya Anda setor. Toko dua laci: satu setoran
                  untuk satu laci.
                </Klik>
                <Klik>
                  <strong>Rekening tujuan</strong> sudah terisi sendiri dan tidak bisa diganti.
                </Klik>
                <Klik>
                  Isi <strong>Nominal disetor</strong> sesuai slip, <strong>Tanggal setor</strong>, dan foto{' '}
                  <strong>slip setoran</strong>.
                </Klik>
                <Klik>
                  Klik <Tombol>Kirim ke Finance</Tombol>. Laporan masuk ke Finance untuk diperiksa.
                </Klik>
              </Urutan>
            </div>
          </div>
          <div className="rounded-xl border border-border p-4">
            <p className="flex flex-wrap items-center gap-2 text-lg font-black">
              Cara B: diantar ke kantor <LabelPeran peran="finance" />
            </p>
            <p className="mt-2">
              Kasir <strong>tidak</strong> melapor di POS. Finance yang mencatat saat menerima amplop, lewat{' '}
              <Menu>Back Office › Shift › Setoran</Menu>, tombol <Tombol>Terima Setoran</Tombol>.
            </p>
          </div>
          <Kotak jenis="tips" judul="SALAH LAPOR?">
            <p>
              Selama belum diverifikasi Finance, laporan bisa dibatalkan dari daftar <strong>Setoran cabang ini</strong> di layar
              Setor Tunai. Shift-nya kembali ke daftar &quot;Tunai belum disetor&quot;, lalu laporkan ulang.
            </p>
          </Kotak>
        </Langkah>

        <Langkah
          nomor={5}
          judul="Periksa dengan mutasi bank, lalu Verifikasi"
          peran={{ label: 'Dikerjakan oleh', daftar: ['finance', 'gm', 'owner'] }}
          tempat="Back Office › Shift › Setoran › tab Menunggu Verifikasi"
        >
          <Urutan>
            <Klik>Buka mutasi rekening tujuan. Cari uang masuk pada tanggal setor.</Klik>
            <Klik>
              Kalau uangnya ada, klik <Tombol>Verifikasi</Tombol>. Ketik jumlah yang <strong>benar-benar masuk di mutasi</strong>
              , bukan angka kasir.
            </Klik>
            <Klik>
              Kalau uangnya tidak ada, atau laporannya salah, klik <Tombol>Batalkan</Tombol> dan tulis alasannya.
            </Klik>
          </Urutan>
          <p>
            Cara mengisi layar ini dijelaskan lengkap di tombol <Tombol>Panduan</Tombol> di setiap tab menu Setoran.
          </p>
          <p>
            Sesudah diverifikasi: uangnya tercatat masuk ke rekening itu pada <strong>tanggal setor</strong>. Selisih antara
            uang yang diterima dan kas menurut sistem menjadi <strong>selisih resmi</strong> shift itu.
          </p>
        </Langkah>

        <Langkah
          nomor={6}
          judul="Selisih masuk laporan Minus Kasir"
          peran={{ label: 'Dibaca oleh', daftar: ['finance', 'gm', 'owner'] }}
          tempat="Back Office › Shift › Minus Kasir"
        >
          <p>
            Ini <strong>otomatis</strong>. Tidak ada yang perlu diisi.
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Selisih resmi = uang yang diterima dan diverifikasi Finance − kas menurut sistem.
            </li>
            <li>
              Kalau satu shift dijaga beberapa kasir, selisihnya <strong>dibagi menurut porsi uang tunai</strong> yang
              diterima masing-masing kasir di shift itu.
            </li>
            <li>
              Selisih kecil di bawah <strong>batas toleransi</strong> tidak dibebankan. Selisih yang sangat besar ditandai
              &quot;tak wajar&quot; (mungkin salah ketik) dan tidak dipotong. Kedua batas ini diatur Owner/GM lewat tombol
              Pengaturan di menu ini.
            </li>
          </ul>
        </Langkah>

        <Langkah
          nomor={7}
          judul="Minus ditinjau, disahkan, lalu dipotong dari gaji"
          peran={{ label: 'Dikerjakan oleh', daftar: ['hr', 'gm', 'owner'] }}
          tempat="HRIS › Minus Kas"
        >
          <Urutan>
            <Klik>Setiap malam, HRIS menyalin minus dan lebih kas dari laporan Minus Kasir.</Klik>
            <Klik>
              <strong>HR</strong> meninjau. Status berubah dari &quot;Menunggu tinjauan HR&quot; menjadi &quot;Ditinjau HR,
              menunggu Pemilik/GM&quot;.
            </Klik>
            <Klik>
              <strong>Owner atau GM</strong> mengesahkan. Status menjadi &quot;Disahkan&quot;.
            </Klik>
            <Klik>
              Kasir diberi tahu nominalnya dan bisa mengajukan <strong>keberatan dalam 3 hari</strong>.
            </Klik>
          </Urutan>
          <p>
            Yang dipotong dari gaji = jumlah minus yang disahkan <strong>dikurangi</strong> lebih kas orang itu di periode gaji
            yang sama. Hasilnya paling kecil Rp 0.
          </p>
          <Kotak jenis="tips" judul="NAMA KASIR TIDAK MUNCUL DI HRIS?">
            <p>
              Akun POS kasir itu belum ditautkan ke data karyawannya. Minusnya tetap tersimpan dan menunggu. HR menautkannya di{' '}
              <Menu>HRIS › Minus Kas › Tautan Akun Kasir</Menu>.
            </p>
          </Kotak>
        </Langkah>

        <Langkah
          nomor={8}
          judul="Uang tercatat di Dana Perusahaan"
          peran={{ label: 'Dibaca oleh', daftar: ['gm', 'owner'] }}
          tempat="web Finance › Dana Perusahaan"
        >
          <p>
            Setoran yang sudah diverifikasi menambah saldo rekening tujuannya di <Menu>Dana Perusahaan</Menu>, pada tanggal
            setor.
          </p>
          <p>
            Mau tahu kenapa jumlah setoran sebulan tidak sama dengan untung toko? Buka{' '}
            <Menu>Kenapa Setoran Beda dengan Untung</Menu>. Selisih kas shift dan pengeluaran kasir ikut dijelaskan di sana.
          </p>
        </Langkah>
      </section>

      <section aria-labelledby="jangan" className="space-y-3">
        <h2 id="jangan" className="text-2xl font-black text-foreground">Yang tidak boleh dilakukan</h2>
        <Kotak jenis="jangan">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Mengambil uang dari laci tanpa mencatatnya di Catat Expense.</strong>
            </li>
            <li>Mencampur modal awal dengan uang penjualan saat menghitung.</li>
            <li>Menutup shift dengan angka kira-kira, atau menyamakan angka dengan perkiraan sendiri.</li>
            <li>Melapor di Setor Tunai sebelum uangnya benar-benar disetor ke bank.</li>
            <li>(Finance) Memverifikasi setoran yang belum terlihat di mutasi, atau mengetik angka kasir, bukan angka mutasi.</li>
          </ul>
        </Kotak>
      </section>

      <section aria-labelledby="kalau" className="space-y-3">
        <h2 id="kalau" className="text-2xl font-black text-foreground">Kalau ada masalah</h2>
        <KalauMaka kalau="Kasir lupa mencatat pengeluaran, padahal shift sudah ditutup.">
          <p>
            Lapor ke Kepala Toko atau Finance. Mereka mengajukan <strong>Pengeluaran Susulan</strong> di{' '}
            <Menu>Back Office › Shift › Riwayat Shift</Menu>: pilih shift itu, lalu klik{' '}
            <Tombol>Ajukan Pengeluaran Susulan</Tombol>.
          </p>
          <p>
            Yang boleh mengajukan: Manager, Finance, GM, Owner. Yang memutuskan: <strong>Owner atau GM</strong>.
          </p>
          <p>
            Sesudah disetujui, kas sistem shift itu berkurang dan minus dihitung ulang (Minus Kasir dan HRIS ikut). Batasnya:
            sampai slip gaji periode itu ditutup.
          </p>
        </KalauMaka>
        <KalauMaka kalau="Tombol Konfirmasi Tutup Shift menolak menutup shift.">
          <p>
            Biasanya ada void atau koreksi nota yang belum diputuskan atasan. Lihat kotak kuning di menu <Menu>Shift</Menu>,
            lalu minta atasan menyetujui atau menolaknya.
          </p>
        </KalauMaka>
        <KalauMaka kalau="Saya salah mengetik jumlah uang saat tutup shift.">
          <p>
            Angka tutup shift tidak bisa diubah. Tulis kejadiannya di grup dan kabari Finance. Yang dipakai untuk minus resmi
            adalah uang yang <strong>benar-benar diterima</strong> Finance (langkah 5), bukan angka ketikan kasir.
          </p>
        </KalauMaka>
        <KalauMaka kalau="Shift saya tidak muncul di daftar Tunai belum disetor.">
          <p>
            Shift baru masuk daftar itu sesudah <strong>ditutup</strong>. Shift yang sudah dilaporkan pindah ke tab Menunggu
            Verifikasi di Back Office.
          </p>
        </KalauMaka>
        <KalauMaka kalau="Minus saya terasa salah.">
          <p>
            Ajukan keberatan dalam 3 hari sesudah diberi tahu HRIS. Finance bisa memeriksa rinciannya di{' '}
            <Menu>Back Office › Shift › Riwayat Shift</Menu> (pengeluaran, pelunasan piutang, transaksi per kasir).
          </p>
        </KalauMaka>
      </section>

      <p className="border-t border-border pt-6 text-sm text-muted-foreground">Terakhir diperbarui: 5 Desember 2026</p>
    </article>
  )
}
