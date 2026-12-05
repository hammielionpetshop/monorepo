# Putihkan Sisa Piutang Pelanggan (Tahap 3 temuan piutang)

Tanggal: 2026-12-04 · Branch `feat/putihkan-piutang` (ditumpuk di atas `feat/piutang-per-pelanggan`, karena layar
kerjanya ada di sana) · Migrasi petshop `0081` · Status: dikerjakan, menunggu uji owner di staging.

## Latar

Temuan owner 4 Des butir 3: sisa kecil piutang boleh "menggantung" (Tahap 2) atau **dijadikan beban usaha**. Laba Rugi
Finance mengakui penjualan kredit saat nota, jadi sisa yang tidak ditagih lagi adalah beban, bukan pengurang penjualan;
tidak ada uang bergerak sehingga tidak dicatat di Arus Kas.

## Keputusan owner

- Putihkan hanya **Owner & GM**. Batasnya = **seluruh sisa nota itu** (tanpa nominal batas tetap).
- Tombol di **dua tempat** di layar Pelunasan Piutang: pilihan ke-3 "Simpan & putihkan sisanya" pada jendela uang
  kurang, dan tombol "Putihkan nota dicentang" tanpa uang masuk.
- **Alasan wajib**.
- Ada **Batalkan pemutihan** (Owner/GM, beralasan) — sesuai prinsip tidak ada edit/hapus.
- **Retur** atas nota yang diputihkan memotong bagian yang diputihkan dulu (beban berkurang); uang tunai hanya
  sebesar yang pernah dibayar pelanggan.
- Kolom **Akumulasi Diputihkan** di daftar Laporan Piutang (keputusan Tahap 2 butir b).

## Rancangan data

- `customer_debts.written_off_amount` (default 0, ≥ 0). Invarian baru: `remaining = total − paid − written_off`.
  Rumus di rute bayar satu nota dan batal pembayaran ikut memperhitungkannya.
- Nota yang sisanya diputihkan berstatus **`PAID`** (tertutup). Status baru sengaja tidak dibuat: banyak pembaca
  (laporan, kasir, `pos-debt-service`, view HRIS `logistics.pos_customer_debts` dengan `status <> 'PAID'`) sudah
  memperlakukan `PAID` sebagai tertutup. Bedakan dari lunas lewat `written_off_amount > 0`.
- Buku `customer_debt_write_offs`: `kind` WRITE_OFF (amount > 0, alasan, bisa dibatalkan `voided_*`) atau RETURN
  (amount < 0, `return_id`, dibuat retur yang memotong bagian diputihkan; ikut batal bila returnya dibatalkan).
  Trigger menolak DELETE. Grant baca untuk role Finance di `packages/db-roles/src/roles.sql`.

## Alur

- **Putihkan** (`POST /api/bo/customers/[id]/debts/write-off`, `debtIds` + `reason`): kunci baris, setiap nota
  terpilih yang masih bersisa → baris WRITE_OFF sebesar sisa, `written_off += sisa`, sisa 0, status PAID.
- **Bayar & putihkan** (`pay-bulk` + `writeOffRemainder.reason`, wajib dengan `debtIds`): pembayaran dibagi dari
  nota tertua seperti Tahap 2, lalu sisa semua nota dicentang diputihkan dalam transaksi DB yang sama.
- **Batalkan** (`POST /api/bo/customers/[id]/debts/write-offs/[writeOffId]/void`, `reason`): sisa kembali,
  status UNPAID/PARTIAL. Ditolak bila sebagian sudah terpotong retur (batalkan returnya dulu).
- **Retur** (`hitungPemotonganPiutang`): potong sisa tagihan dulu, lalu bagian diputihkan; potongan dari bagian
  diputihkan dicatat sebagai baris RETURN. **Batal retur** mengembalikan bagian itu ke `written_off` dan membatalkan
  baris RETURN-nya.
- **Void / koreksi nota** ditolak (`DEBT_WRITTEN_OFF`) bila notanya punya pemutihan — beban tidak boleh yatim.
- Pembatalan pembayaran sesudah diputihkan: hanya uang yang dibatalkan yang kembali jadi tagihan.

## Laba Rugi (web Finance)

Grup biaya baru `BAD_DEBT` "Piutang diputihkan" per cabang (tanpa cabang = Kantor). Menurut tanggal kejadian agar
bulan lalu tidak berubah: WRITE_OFF/RETURN di bulan dibuat (RETURN bernilai negatif), pembatalan sebagai nilai negatif
di bulan dibatalkan.

## Tampilan

- Layar Pelunasan Piutang: tombol "Putihkan nota dicentang" (Owner/GM, Uang Diterima harus kosong), pilihan
  "Simpan & putihkan sisanya" di jendela uang kurang, jendela wajib berisi daftar nota + nominal yang diputihkan +
  alasan; tabel **Riwayat Pemutihan** (tanggal, nota, jumlah, alasan, oleh, status) dengan tombol Batalkan.
- Laporan Piutang per pelanggan: kolom Akumulasi Diputihkan (pemutihan aktif − potongan retur aktif). Pelanggan
  tanpa piutang terbuka tetapi pernah diputihkan hanya muncul saat dicari.

## Uji

- Unit `lib/retur-debt.test.ts` (retur & batal retur atas nota diputihkan).
- Integrasi DB lokal `lib/services/debt-write-off.integration.test.ts` (putihkan, izin, bayar+putihkan, batalkan,
  batal pembayaran sesudah diputihkan, tolak hapus) — didaftarkan di `vitest.stock-integration.config.ts` bersama
  `debt-pay-selected.integration.test.ts` Tahap 2.

## Di luar lingkup / berikutnya

- Detail pelanggan (Master Data) masih menampilkan nota diputihkan sebagai "Lunas" (path di luar klaim).
- Migrasi 0081 membutuhkan 0078–0080 (staging) di kandidat rilis: `migrations:check` hanya lulus pada kandidat yang
  memuat ketiganya. Rilis produksi bersama/sesudah Tahap 2 dan migrasi 0078–0080.
- Tahap 4 deposit pelanggan (kata kunci "lanjut deposit pelanggan").
