# HRIS: tombol keputusan Perlu Dijelaskan yang jelas + tolak final untuk Telat

Tanggal: 2026-12-04 · Branch `fix/hris-tombol-penjelasan` · tanpa migrasi

## Masalah (owner 4 Des 2026)
1. Menyetujui penjelasan Telat selalu meniadakan potongan telat; tidak ada jalan "alasan diterima tapi potongan tetap".
2. Menolak membuka lagi kejadian di Perlu Dijelaskan (aturan lama KEH-155) sehingga karyawan diminta menjelaskan ulang terus.

## Keputusan owner
- Tidak ada tombol ketiga. Tombol kedua diganti kalimatnya agar admin baru tidak bingung (tabel di bawah, disetujui owner).
- Tombol kedua FINAL hanya untuk Telat (saran Claude 2b, diikuti owner). Alpha dan lupa absen tetap boleh dijelaskan ulang
  selama belum lewat batas 3 hari, karena salah ketik jam / lupa lampiran berakibat besar (alpha). Pulang cepat ikut final
  karena tidak punya potongan uang dan kalimatnya "alasan diterima".

| Jenis | Tombol 1 | Tombol 2 | Tombol 2 final? |
|---|---|---|---|
| Telat | Setujui & hapus potongan | Alasan diterima, potongan tetap | Ya |
| Pulang cepat | Setujui | Alasan diterima, tetap tercatat pulang cepat | Ya |
| Alpha | Setujui | Tolak, tetap alpha | Tidak (KEH-155 tetap) |
| Lupa absen pulang / Selesai Istirahat | Setujui | Tolak, tetap tercatat lupa | Tidak (KEH-155 tetap) |

## Perubahan
- `RequestHandler.decisionLabels` (opsional) → `RequestDetail.decisionLabels` → tombol, judul jendela, tombol kirim, dan
  keterangan jendela tolak di `request-detail-screen.tsx`; pemberitahuan penolakan memakai kalimat tombol 2.
- `RequestHandler.resubmitBlocked` (opsional) → `canResubmit` false untuk keputusan final.
- `clarificationHandler.close`: status REJECTED + jenis final → kejadian EXPIRED (tidak OPEN). Batal oleh karyawan / Cabut
  tetap seperti dulu.
- Kartu Perlu Dijelaskan karyawan: status "Alasan diterima, potongan tetap", catatan "Keputusan akhir atasan…", tanpa tombol.
- Kotak "Ada kendala?" di layar Absen tidak muncul lagi sesudah keputusan final.
- Potongan: tidak ada perubahan hitungan; ditolak = tautan tidak APPROVED = `lateExplained` tidak memuat tanggalnya.

## Backlog (owner: "nanti saja")
Pulang cepat dikonversi per jam: upah sehari ÷ jam kerja shift × jam benar-benar bekerja, dijelaskan di slip gaji.

## Uji
`clarification.integration.test.ts` 11/11 (tes KEH-155 Telat diganti menjadi tes keputusan final). Catatan:
`requests.integration.test.ts` gagal 13/13 juga TANPA perubahan ini (setup tes basi: kolom `emergency_contact_relation`).
