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

## Pelaksanaan S1 — migrasi + mesin slot (2026-12-02)

Branch `feat/promo-slot-mesin` (dari origin/main 3378a01a). Klaim + kunci migrasi `petshop` terbit di
origin/staging (fade73d7).

- **Migrasi petshop 0074** `promo_rewards.group_no` (integer, null). Ternyata cukup satu kolom: satu
  slot Paket = syarat berkelompok (`promo_conditions.group_no`, sudah ada) + hadiah berkelompok dengan
  nomor yang sama. Slot "Syarat saja" = hanya syarat. Tidak perlu penanda "slot wajib".
- **Mesin** (`lib/promo/promo-engine.ts`): `PromoReward.groupNo` + `rewardUnits()`; di `buildCandidate`
  anggota satu kelompok berbagi jatah `qty × kali pakai` (qty kosong = semua pcs semua anggota),
  pcs diurut potongan terbesar dulu (urutan keranjang bila seri), syarat stok per anggota.
  `checkPromoRule`: nomor kelompok > 0, ≥ 2 anggota, cara potong/nilai/qty/satuan sama, **GRATIS tidak
  boleh berkelompok** (keputusan owner butir 8). Hadiah tanpa kelompok = perilaku lama persis.
- **Layanan promo**: `createPromo` menyimpan `group_no` hadiah; `loadPromoRules` dan daftar promo
  membacanya. Server hakim (`promo-judge`) otomatis memakai mesin yang sama.
- Belum ada perubahan layar; belum ada promo berkelompok yang bisa dibuat → **nol perubahan perilaku**.

**Tes:** unit mesin +10 (paket 1+1, 1 Dry + 3 Pouch = 1 Pouch terpotong, kelipatan nyala/mati/maks per
nota, rasa berpotongan terbesar masuk paket, harga jadi di atas harga normal tidak dipotong, syarat stok,
qty kosong, Reseller/Grosir, pemeriksaan bentuk) — 100 tes `lib/promo` lulus; tes DB baru
`promo-slot.integration.test.ts` (4: simpan/baca, server terima paket + satu nomor paket, klaim dua
Pouch terpotong ditolak, satu Pouch terpotong diterima) + tes DB promo lama (gratis, kelompok campur,
sale, promo) — 32 lulus di DB worktree. `pnpm typecheck` ✓, `migrations:check` ✓, `changelog:check` ✓.

**Catatan untuk tahap berikut:**
- S2: skema kiriman `newPromoSchema` (`lib/promo/promo-http.ts`) belum menerima `groupNo` pada
  `rewards` → tambahkan (batas `.max` sama dengan syarat).
- S3: "Salin jadi promo baru" (`promo-form.ts` `formFromRule`, baris `form.rewards = ...`) belum
  membawa kelompok hadiah; `describePromo` perlu ringkasan "1 PCS dari Pouch Tuna/Ayam/…".

## Pelaksanaan S2 — server hakim + nomor paket (2026-12-02)

Branch `feat/promo-slot-server` (dari `feat/promo-slot-mesin`). Tanpa migrasi baru.

- **Kiriman layar** (`lib/promo/promo-http.ts` `newPromoSchema`): `rewards[].groupNo` (bilangan bulat
  > 0, boleh kosong). Penting: zod membuang kolom yang tidak dikenal — tanpa ini kelompok dari layar
  S3 akan terbuang dan tiap rasa terpotong sendiri. Batas barang yang dipotong 20 → **100** (sama
  dengan barang syarat), karena satu slot bisa berisi puluhan rasa.
- **Server hakim** (`promo-judge.ts`, `promo-sale-service.ts`): tidak perlu diubah — memakai mesin S1,
  jadi hadiah berkelompok otomatis ikut dihitung ulang. Salinan aturan di `transaction_item_discounts`
  ikut membawa `groupNo`.
- **Nomor paket** (`promo_package_no`): perilaku P4c dipertahankan — satu promo paket (BUNDLING /
  BELI_GRATIS) = satu nomor per nota, termasuk saat dipakai berkali-kali (kelipatan), dan **semua**
  baris anggota promo (termasuk rasa lebih yang harga normal) masuk grup. Akibatnya retur harus satu
  grup utuh. Sengaja tidak diubah: aman untuk uang toko (pelanggan tidak bisa meretur barang syarat
  sambil menyimpan barang yang sudah dipotong), sama dengan bundling lama.

**Tes:** unit `promo-http` +1 (groupNo ikut, 0/pecahan ditolak, batas 100) — 101 tes `lib/promo`
lulus. Tes DB `promo-slot.integration.test.ts` +4 (kelipatan 2 paket diterima + catatan potongan
membawa kelompok; layar memotong 1 paket padahal 2 berlaku → ditolak; Dry tanpa Pouch → klaim
ditolak, tanpa klaim harga normal tanpa nomor paket; retur Pouch saja ditolak, paket utuh diterima)
— seluruh 8 berkas tes DB promo (53 tes) lulus. `pnpm typecheck` ✓, `pnpm lint` ✓,
`migrations:check` ✓, `changelog:check` ✓.

**Catatan untuk S3 (layar Promo):** kirim `groupNo` hadiah; `formFromRule` (Salin jadi promo baru)
membawa kelompok hadiah; `describePromo` meringkas "1 PCS dari Pouch Tuna/Ayam/…".

## Pelaksanaan S3 — layar Promo: kartu slot + pratinjau (2026-12-02)

Branch `feat/promo-slot-layar-bo` (dari `feat/promo-slot-server`). Tanpa migrasi.

- **Form** (`lib/promo/promo-form.ts`): isian `target/minQty/conditions/conditionGroups/rewards/cutType/
  cutValue` diganti satu daftar `slots` (`role` SYARAT / HARGA_JADI / POTONG_PER_PCS / GRATIS, `members`,
  `qty`, `value`). Bentuk menentukan peran yang boleh (`slotRolesFor`) dan ke daftar mana slot masuk
  (`slotLists`): bentuk satu slot (Potongan / Mulai N / Flash sale) = syarat sekaligus dipotong semua pcs;
  Beli A-B & Beli-Gratis = slot syarat → `promo_conditions`, slot potong/gratis → `promo_rewards`;
  **Paket** (kind `BUNDLING`) = slot potong masuk ke DUA-duanya dengan nomor kelompok yang sama, slot
  "Syarat saja" hanya syarat. Slot ≥ 2 barang mendapat nomor kelompok berurutan.
- **Bentuk "Bundling" di form diganti "Paket Harga Spesial (bundling)"**. Bundling lama tetap berjalan
  (keputusan owner butir 9); `describePromo` membacanya dengan cara lama. "Salin jadi promo baru" dari
  bundling lama → bentuk Paket, barang dipotongnya menjadi slot wajib, layar memberi tahu
  (`copiedFromOldBundling`).
- **Pratinjau wajib** (`previewPromoForm`): popup wajib pilih sebelum kirim — harga akhir per rasa,
  "tidak dipotong" bila harga normal ≤ harga jadi, contoh harga satu paket termurah–termahal (harga
  Retail cabang yang dibuka). Peringatan jual rugi dari server tetap sesudahnya.
- Slot Gratis hanya satu barang (butir 8); barang tidak boleh ada di dua slot yang masuk daftar sama.
- Komponen `slot-card.tsx` menggantikan `condition-group-editor.tsx`. Tanda Baru `fitur/promo-paket`.

**Tes:** `promo-form.test.ts` ditulis ulang ke model slot (33 tes: semua bentuk lama tetap menghasilkan
kiriman yang sama, Paket, pratinjau, ganti bentuk, salin bolak-balik, bundling lama). 110 tes `lib/promo`
lulus; typecheck ✓, eslint ✓.

## Pelaksanaan S4 — layar kasir + struk (2026-12-02)

Branch `feat/promo-slot-layar-kasir` (dari `feat/promo-slot-layar-bo`, worktree yang sama
`D:/wt-promo-slot-layar`). Tanpa migrasi.

- **Layar kasir** sudah memakai mesin promo yang sama (`components/pos/promo-cart.ts` →
  `applyPromos`), dan `/api/pos/promos` sudah mengirim `groupNo` (S1) → hitungan paket otomatis benar.
  Tambahan satu-satunya: `promoPartialNote` — label promo di keranjang menyebut " · 1 dari 2 PCS" bila
  hanya sebagian pcs baris yang masuk paket.
- **Struk sengaja tidak diubah**: sudah mencetak nama promo + potongan per baris. Jumlah pcs yang masuk
  paket TIDAK dicetak karena cetak ulang membaca baris nota dari database (tanpa jumlah pcs promo) dan
  aturan struk: struk pertama = cetak ulang.

**Tes:** `promo-cart.test.ts` +3 (1 Dry + 3 Pouch = 1 Pouch terpotong + catatan "1 dari 2 PCS",
kelipatan 2 paket, rasa berpotongan terbesar masuk paket & Reseller tidak kena); `receipt-lines.test.ts`
+1 (baris paket sebagian bukan hadiah gratis, label nama promo); tes DB `promo-slot.integration.test.ts`
+1 ujung-ke-ujung (isian form Paket → `createPromo` → hitungan layar kasir → server menerima, satu nomor
paket). Seluruh 8 berkas tes DB promo (54 tes) lulus di DB worktree.
