# Promo berbasis slot + Paket Harga Spesial — rancangan

Status: **rancangan, belum dikoding** (2026-12-02). Lanjutan dari
[2026-10-12-promo-otomatis-design.md](2026-10-12-promo-otomatis-design.md) (P1–P4 sudah tayang).

## Masalah dari toko

Program bundling Markotop: **Markotop Dry rasa apa saja (4 varian) + Markotop Pouch rasa apa saja
→ harga khusus per paket.** Form promo sekarang:

- sisi **syarat** sudah bisa "kelompok campur" (banyak rasa dihitung bersama, `promo_conditions.group_no`);
- sisi **barang yang dipotong / hadiah** belum: tiap barang di daftar dihitung **sendiri-sendiri**
  (`promo_rewards` tanpa kelompok). Memasukkan 4 rasa Pouch masing-masing "1 pcs" berarti beli
  1 Dry + 4 Pouch → **keempat** Pouch terpotong (seharusnya 1). Toko bisa rugi, jadi tidak bisa dipakai.

## Keputusan owner 2026-12-02 (jangan tanya ulang)

1. **Harga per paket.** Bila keranjang memenuhi isi paket (mis. 1 Dry + 1 Pouch), harganya khusus.
2. **Kelipatan = saklar nyala/mati** per promo (2 Dry + 2 Pouch = 2 paket bila nyala). "Maksimal per
   nota" tetap ada.
3. **Sefleksibel mungkin:** jumlah slot tidak dibatasi 2; isi slot barang apa saja, satuan apa saja,
   berapa varian saja; tidak terikat ukuran.
4. **Pembagian potongan ditentukan manajemen langsung per slot**, bukan disebar otomatis oleh
   sistem. Tiap slot memilih cara potong:
   - **Harga jadi** (bawaan) — mis. Dry jadi Rp 40.000, Pouch jadi Rp 10.000 → paket selalu Rp 50.000
     apa pun rasanya;
   - **Potong Rp** — mis. Dry −Rp 5.000 → harga paket ikut harga rasa yang dipilih.
   Bila harga normal suatu rasa sudah di bawah "harga jadi", barang itu **tidak dipotong** (harga
   tidak pernah dinaikkan).
5. **Hanya tier harga Retail.** Reseller/Grosir (termasuk yang harganya jatuh ke Retail) tidak kena
   promo — aturan lama tetap (keputusan 13 Okt).
6. **Pengelompokan "slot" berlaku untuk SEMUA jenis promo**, supaya form tidak membingungkan
   (satu cara mengisi untuk semua bentuk).

## Konsep: slot

Satu promo = satu atau lebih **slot**. Satu slot berisi:

| Isian | Arti |
|---|---|
| Barang | satu atau banyak barang+satuan (mis. 4 rasa Dry). Semua anggota dihitung **bersama**. |
| Jumlah | berapa pcs dari slot ini untuk **satu kali pakai** promo (satu paket). |
| Peran / cara potong | **Syarat saja** (harga normal), **Harga jadi**, **Potong Rp**, atau **Gratis**. |

Promo terpakai satu kali bila **semua slot** terpenuhi jumlahnya. Kelipatan (bila nyala) = berapa kali
semua slot terpenuhi sekaligus, dibatasi "maksimal per nota" dan kuota.

Pemetaan bentuk yang ada ke slot (bentuk tetap dipilih di atas form, isiannya seragam):

| Bentuk | Slot |
|---|---|
| Potongan per barang / Flash sale | 1 slot (Harga jadi / Potong Rp), jumlah 1, semua pcs dipotong |
| Harga khusus mulai N pcs | 1 slot jumlah N; begitu tercapai **semua pcs** dipotong (perilaku lama) |
| Beli A, B lebih murah | slot A "Syarat saja" + slot B "Harga jadi/Potong Rp" |
| Beli X gratis Y | slot X "Syarat saja" + slot Y "Gratis" |
| **Paket Harga Spesial (bundling)** | 2+ slot, masing-masing cara potong sendiri; semua slot wajib ada |

Bundling lama (syarat + barang dipotong yang boleh ada boleh tidak) menjadi kasus khusus "Paket"
dan tetap jalan untuk promo yang sudah dibuat.

## Aturan hitung di kasir

- **Barang lebih dari isi paket:** sisanya harga normal (2 Dry + 1 Pouch → 1 paket + 1 Dry normal).
- **Pilihan rasa yang masuk paket** bila ada kelebihan dan harga rasanya berbeda: bawaan
  **paling menguntungkan pelanggan** (rasa dengan potongan terbesar masuk paket dulu) — sejalan
  dengan aturan lama "satu barang cocok dua promo → yang termurah untuk pelanggan". *(Disetujui owner.)*
- **Satu barang satu promo** (tetap): barang yang sudah dipakai di satu paket tidak dipakai promo lain.
- **Hadiah gratis:** barangnya (rasa) dipilih manajemen saat membuat promo — slot Gratis = barang
  tetap; baris gratis ditambahkan otomatis seperti sekarang.
- Nota: baris dalam satu paket diberi `promo_package_no` yang sama (sudah ada sejak P4) →
  **retur satu paket utuh** dan Koreksi mengunci baris promo tetap berlaku tanpa perubahan.

## Layar Promo (Back Office)

- Form diganti menjadi **kartu slot**: tiap kartu = cari & tambah banyak barang, jumlah, cara potong
  + nilai. Tombol "+ Tambah slot" untuk bentuk yang boleh banyak slot.
- **Pratinjau wajib sebelum simpan:** tabel harga akhir **per rasa** dan contoh harga paket
  (termurah–termahal), tanda "tidak dipotong" untuk rasa yang harga normalnya di bawah harga jadi,
  dan peringatan **jual rugi** (di bawah modal) seperti sekarang. Tujuan: manajemen melihat
  kesalahan sebelum promo berjalan.

## Rancangan teknis (ringkas)

- **Migrasi petshop (nomor berikutnya saat dikoding):** kolom `group_no` (integer, null) di
  `promo_rewards`, sama seperti `promo_conditions.group_no`. Null = barang berdiri sendiri (perilaku
  lama) → promo yang sudah ada tidak berubah. Kemungkinan juga penanda "slot wajib ada" untuk
  barang potong (bundling lama: tidak wajib; Paket: wajib) — dipastikan saat analisa mesin.
- **Mesin promo** (`lib/promo/promo-engine.ts`): hadiah berkelompok berbagi satu jatah
  `qty × kali pakai`; pemilihan anggota mengikuti aturan "paling menguntungkan pelanggan";
  `checkPromoRule` memeriksa slot (≥2 anggota per kelompok, jumlah > 0, cara potong sah).
- **Server hakim** (`promo-judge.ts`, `promo-sale-service.ts`): cocokkan hadiah berkelompok +
  nomor paket. Seperti P2c/P4c: server baru + layar kasir lama = nota ditolak → **semua tahap satu
  rilis**.
- **Layar kasir & struk:** hitungan lewat mesin yang sama; struk menampilkan nama promo per baris
  (sudah ada).
- **Laporan Promo & Riwayat Diskon:** membaca `transaction_item_discounts` — diperkirakan tanpa
  perubahan, dibuktikan dengan tes DB.

## Tahap (usulan, satu rilis lewat staging)

| Tahap | Isi | Risiko |
|---|---|---|
| S0 | dokumen ini + jawaban owner | — |
| S1 | migrasi + mesin slot + tes mesin (tanpa perubahan perilaku untuk promo lama) | sedang |
| S2 | server hakim + nomor paket + tes DB | tinggi (uang kasir) |
| S3 | layar Promo: kartu slot + pratinjau harga per rasa | sedang |
| S4 | layar kasir + struk | tinggi |
| S5 | pemeriksaan menyeluruh, typecheck, integrasi staging → **uji owner di staging** → PR rilis | — |

Klaim path + kunci migrasi `petshop` dipublikasikan lewat batch koordinasi staging sebelum S1.
Backup DB sebelum rilis. Pembatalan: kembalikan kode ke rilis sebelumnya; kolom baru hanya
tambahan; saklar darurat promo tetap ada.

## Jawaban owner 2026-12-02 (lanjutan; jangan tanya ulang)

7. Kelebihan barang dengan harga rasa berbeda → rasa yang **paling menguntungkan pelanggan** masuk
   paket. **Setuju.**
8. Hadiah **gratis**: **manajemen memilih rasanya saat membuat promo.** Slot "Gratis" berisi barang
   tetap (bukan kelompok "rasa apa saja"); kasir tidak memilih dan sistem tidak menebak. Bila
   manajemen mengisi lebih dari satu barang gratis, masing-masing ditambahkan sesuai jumlahnya
   (perilaku P4). Kelompok campur hanya untuk slot syarat dan slot potong (Harga jadi / Potong Rp).
9. Promo yang sudah berjalan **dibiarkan** dengan bentuk lama sampai habis; tidak dipindah.

Tidak ada pertanyaan terbuka. Berikutnya: batch koordinasi (klaim path + kunci migrasi `petshop`)
ke staging, lalu S1.
