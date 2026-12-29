# Spec — Lima Perbaikan Bongkaran → PO

Tanggal: 2026-12-29 · Status: **disetujui owner 2026-12-29** (nomor 1–5, dijelaskan satu per satu). Staging saja; produksi menunggu izin baru.
Dasar: `2026-11-06-bongkaran-draft-po-design.md`. Tanpa migrasi. Branch: `feat/bo-po-bongkaran` (dari `main`) dan `feat/hris-perbaikan-bongkaran` (bertumpuk di atas `feat/hris-slip-bongkaran` karena Panduannya baru ada di sana).

| No | Perilaku baru | Tempat |
|---|---|---|
| 1 | "Barang datang dulu" menampilkan PO supplier yang masih menunggu barang (Disetujui, Dalam perjalanan, Diterima sebagian). Wajib memilih PO atau mencentang "Bukan dari PO di atas". Bila daftar gagal dimuat, ada Coba lagi dan laporan tetap bisa dilanjutkan | `unloading-form.tsx`, `purchaseOrdersForSupplier` |
| 2 | PO yang lahir dari bongkaran tidak bisa disetujui selama ada Harga Beli kosong; batas Owner Rp5 juta jadi memakai total yang benar. PO biasa tetap boleh harga menyusul | `purchase-orders/[id]/approve`, `unpricedUnloadingItems` |
| 3 | Angka menu Purchase Orders menghitung Draft; Pemilik/GM (selain pembuat) diberi tahu laporan tanpa surat jalan | `nav-badges`, `announceDraftWaiting` |
| 4 | Sambungan putus: dicoba 3 kali (jeda 0,5 dan 1,5 detik); penolakan dan kehabisan waktu tidak diulang. Gagal = pembuat + Pemilik/GM diberi tahu sekali; tanda di daftar | `unloading-sync.ts`, `posSyncFlag` |
| 5 | Per orang, Lebih bayar, dan unduhan memakai hak `unloading.pay` (Finance, Pemilik, GM), diperiksa di server. Laporan Bongkaran juga di menu Logistik | `canViewUnloadingRecap`, `menu-hubs.ts` |

**Kecepatan:** daftar PO supplier diambil dengan 3 query, tidak lagi 1 + 2 per PO. Angka menu tetap satu query. Tanda daftar memakai kolom yang sudah dibaca.

**Panduan yang diubah** (`unloading-guide.tsx`): Barang datang, Foto dan simpan, Periksa PO dan isi harga, Setujui PO, Kalau ada yang salah.
