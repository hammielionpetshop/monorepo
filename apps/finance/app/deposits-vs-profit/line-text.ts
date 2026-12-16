import type { BridgeLineKey } from '@/modules/deposit-bridge/rules';
import { NONCASH_START } from '@/modules/pending-funds/rules';

/** Asal angka & penjelasan tiap baris (spec F2-6c-2 §3). */
export const ORIGIN: Record<BridgeLineKey, { meaning: string; origin: string }> = {
  goods: {
    meaning: 'harga pokok barang terjual, barang rusak, dan penyesuaian modal mengurangi laba, tetapi tidak mengambil uang dari setoran bulan ini. Belanja barangnya dibayar Finance dari tempat lain (bayar supplier) atau lewat utang internal di baris berikutnya.',
    origin: 'Untung / Rugi bulan ini (baris Modal barang yang terjual, Barang rusak, Koreksi modal barang kiriman antar toko) — angka yang sama, tidak dihitung ulang.',
  },
  settled: {
    meaning: 'sebagian setoran cabang ini otomatis dipakai melunasi utang belanja ke cabang lain (Gudang/Toko Pusat), jadi tidak menjadi setoran bebas.',
    origin: 'Back Office › Setoran: rincian Pelunasan setoran terverifikasi bulan ini (pelunasan otomatis F2-3), termasuk pelunasan dari uang yang diteruskan rantai.',
  },
  'costs-elsewhere': {
    meaning: 'biaya yang mengurangi laba cabang ini tetapi uangnya keluar dari tempat lain, bukan dari laci kasir: gaji, bongkaran, bensin, sewa mobil, Arus Kas, Biaya Rutin. Untuk Semua toko termasuk biaya Kantor.',
    origin: 'Laba Rugi bulan ini: semua baris biaya kecuali Pengeluaran Kasir.',
  },
  'cashier-costs': {
    meaning: 'Pengeluaran Kasir yang sudah dihitung sebagai biaya di Laba Rugi dikembalikan dulu di sini, lalu seluruh Pengeluaran Kasir dikurangkan sekali di baris C, supaya tidak terhitung dua kali.',
    origin: 'Laba Rugi bulan ini: Pengeluaran Kasir yang kategorinya dipasangkan ke kategori Arus Kas jenis Biaya.',
  },
  'other-income': {
    meaning: 'pendapatan lain menambah laba, tetapi uangnya dicatat lewat Arus Kas, bukan lewat setoran kasir.',
    origin: 'Laba Rugi bulan ini: Arus Kas jenis Pendapatan lain. Untuk Semua toko termasuk pendapatan Kantor.',
  },
  assets: {
    meaning: 'penyusutan aset dan kerugian aset rusak/hilang/dijual mengurangi laba, tetapi tidak mengeluarkan uang bulan ini (uangnya keluar saat aset dibeli, dicatat "Beli aset" yang bukan biaya). Untung jual aset mengurangi baris ini.',
    origin: 'Laba Rugi bulan ini: baris Penyusutan aset, Kerugian aset, dan Untung jual aset (Back Office › Keuangan › Aset).',
  },
  'internal-sales': {
    meaning: 'penjualan ke cabang lain (Bulk Sale / PO Internal) masuk laba penjual, tetapi dibayar lewat utang internal, bukan uang ke laci. Uangnya baru datang lewat baris "diteruskan" saat cabang pembeli menyetor.',
    origin: 'nota Selesai bulan ini ke pelanggan "cabang internal", dikurangi returnya dan koreksi Revisi Harga Beli.',
  },
  receivables: {
    meaning: 'nota kredit menambah laba tanpa uang masuk; pelunasan piutang (termasuk nota bulan lalu) membawa uang tanpa menambah laba. Minus = piutang bertambah, plus = piutang turun.',
    origin: 'piutang pelanggan non-internal: nota kredit Selesai bulan ini (−) dan pelunasan piutang yang tidak dibatalkan bulan ini (+), Back Office › Laporan Piutang & Riwayat Pelunasan.',
  },
  'cashier-expenses': {
    meaning: 'uang yang diambil dari laci untuk Pengeluaran Kasir tidak ikut disetor. Termasuk yang kategorinya belum dipasangkan (tidak dihitung di Laba Rugi).',
    origin: 'semua Pengeluaran Kasir bulan ini (Back Office › Riwayat Shift).',
  },
  variances: {
    meaning: 'kas laci yang lebih/kurang dari seharusnya saat tutup shift, dan uang setoran yang diterima Finance lebih/kurang dari kas shift atau dari angka non-tunai (biaya setor bank, salah input, dll.). Minus = kurang.',
    origin: 'tutup shift (kas nyata − kas seharusnya), Setoran tunai terverifikasi bulan ini (diterima − kas shift), verifikasi non-tunai bulan ini (diterima − angka sistem).',
  },
  'cash-undeposited': {
    meaning: 'tunai shift yang ditutup bulan ini tetapi belum menjadi setoran terverifikasi bulan ini: belum disetor, setorannya menunggu verifikasi, disetor bulan depan, atau diverifikasi cara lama. Termasuk uang driver yang diserahkan Finance ke toko tetapi belum diterima kasirnya sampai akhir bulan.',
    origin: 'shift Tutup/Tutup Paksa bulan ini (kas sama dengan Back Office › Setoran) yang tidak masuk setoran tunai terverifikasi bertanggal bulan ini, dan Back Office › Setoran › Uang Driver (Menunggu diterima kasir).',
  },
  'cash-prior': {
    meaning: 'tunai shift bulan lalu yang baru disetor bulan ini: masuk setoran bulan ini, padahal penjualannya ada di laba bulan lalu. Termasuk uang driver yang diserahkan Finance bulan lalu dan baru diterima kasir bulan ini.',
    origin: 'shift yang ditutup sebelum bulan ini di dalam setoran tunai terverifikasi bertanggal bulan ini.',
  },
  'noncash-pending': {
    meaning: 'non-tunai (QRIS, transfer, debit) bulan ini yang belum diverifikasi Finance atau ditandai dana belum cair, jadi belum menjadi setoran.',
    origin: 'rumus Dana Belum Cair (angka sistem per shift × metode), dibatasi tanggal shift bulan ini.',
  },
  'noncash-before-start': {
    meaning: `non-tunai sebelum Setoran non-tunai berlaku (${NONCASH_START}) tidak pernah diverifikasi lewat Setoran, jadi tidak menjadi setoran bebas kecuali lewat pelunasan susulan.`,
    origin: `angka sistem non-tunai per shift × metode dengan tanggal shift bulan ini sebelum ${NONCASH_START}.`,
  },
  'non-finance': {
    meaning: 'setoran yang diterima di Tempat Uang yang tidak dipegang Finance (mis. dipegang toko) tidak melunasi utang dan tidak menjadi setoran bebas.',
    origin: 'Setoran tunai & verifikasi non-tunai terverifikasi bulan ini dengan tujuan dipegang bukan Finance.',
  },
  received: {
    meaning: 'uang setoran cabang lain yang melunasi utangnya ke cabang ini, lalu diteruskan untuk cabang ini (rantai Toko → Toko Pusat → Gudang). Menambah setoran bebas tanpa penjualan cabang ini.',
    origin: 'Back Office › Setoran: rincian Pelunasan tingkat 2 ke atas bulan ini.',
  },
  legacy: {
    meaning: 'pelunasan susulan utang lama memakai setoran bulan-bulan lalu, tetapi dicatat di bulan pelunasan itu dijalankan.',
    origin: 'Back Office › Utang Internal › Pelunasan susulan: potongan tingkat 1 bulan ini.',
  },
};
