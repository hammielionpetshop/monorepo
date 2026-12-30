import * as dotenv from 'dotenv';
import path from 'path';
import { createDb } from '../index';
import { roles, permissions, rolePermissions } from '../schema/users';

/**
 * Seed katalog permission + peta role -> permission (Fase Plumbing RBAC, item R2).
 *
 * PRINSIP: PARITY. Peta `roles` di tiap entri meniru konstanta `_ROLES` yang dipakai
 * route saat ini (verifikasi 2026-07-08) — TIDAK mengubah siapa boleh apa. Perubahan
 * kebijakan (bila ada) diputuskan saat migrasi domain (fase R6), bukan di sini.
 *
 * IDEMPOTENT: `permissions.code` unique & `role_permissions` PK (roleId, permissionId),
 * jadi `onConflictDoNothing()` membuat seed aman dijalankan berulang.
 *
 * ANOMALI — KEPUTUSAN FINAL (Owner, 2026-07-09; ditegakkan di R6, lihat backlog domain-migration):
 * - A1 `stock_opname.approve`: aktual approve/reject = ['OWNER','MANAGER'] (GM tak bisa). KEPUTUSAN:
 *   TAMBAH GM → OWNER/GM/MANAGER (GM di atas MANAGER secara hierarki; eksklusi lama dianggap bug).
 *   Perubahan perilaku → ditegakkan + dicatat CHANGELOG saat M4.
 * - A2 `return.cancel`: hanya OWNER (retur/[id]/cancel: `payload.role !== 'OWNER'`). KEPUTUSAN:
 *   PERTAHANKAN OWNER-only (aksi sensitif). Tanpa perubahan perilaku.
 * - A3 `inventory.adjustment.manage`: route `inventory/stock-adjustment` saat ini TIDAK punya gate
 *   role — hanya scope cabang (role apa pun boleh untuk cabang sendiri). KEPUTUSAN: KETATKAN ke
 *   matriks OWNER/GM/MANAGER (tutup celah). Perubahan perilaku → ditegakkan + CHANGELOG saat M4.
 */

type RoleName = 'OWNER' | 'GM' | 'MANAGER' | 'KASIR' | 'GUDANG' | 'FINANCE';

interface PermissionSeed {
  code: string;
  name: string;
  description: string;
  roles: RoleName[];
}

// Satu sumber kebenaran: katalog (§4) + matriks role (§5) rencana RBAC.
export const PERMISSION_CATALOG: PermissionSeed[] = [
  // --- Master Data (route asal: ['OWNER','GM']) ---
  { code: 'master.category.manage', name: 'Kelola Kategori', description: 'CRUD kategori', roles: ['OWNER', 'GM'] },
  { code: 'master.brand.manage', name: 'Kelola Brand', description: 'CRUD brand', roles: ['OWNER', 'GM'] },
  { code: 'master.supplier.manage', name: 'Kelola Supplier', description: 'CRUD supplier', roles: ['OWNER', 'GM'] },
  { code: 'master.uom.manage', name: 'Kelola Satuan', description: 'CRUD satuan (UOM)', roles: ['OWNER', 'GM'] },
  { code: 'master.payment_method.manage', name: 'Kelola Metode Bayar', description: 'CRUD metode pembayaran', roles: ['OWNER', 'GM'] },
  { code: 'master.product.manage', name: 'Kelola Produk', description: 'Ubah produk, konversi UOM, barcode', roles: ['OWNER', 'GM'] },
  { code: 'master.price.manage', name: 'Kelola Harga', description: 'Ubah harga jual/beli, salin harga', roles: ['OWNER', 'GM'] },

  // --- Inventory ---
  { code: 'inventory.adjustment.manage', name: 'Stock Adjustment', description: 'Penyesuaian stok manual', roles: ['OWNER', 'GM', 'MANAGER'] },
  { code: 'stock_opname.create', name: 'Buat Stock Opname', description: 'Membuat sesi stock opname', roles: ['OWNER', 'GM', 'MANAGER'] },
  { code: 'stock_opname.read', name: 'Lihat Stock Opname', description: 'Lihat riwayat stock opname', roles: ['OWNER', 'GM', 'MANAGER'] },
  { code: 'stock_opname.approve', name: 'Approve Stock Opname', description: 'Approve/reject stock opname', roles: ['OWNER', 'GM', 'MANAGER'] },
  // Menimpa hasil hitung kasir memutus jejak blind count, jadi sengaja dipisah dari
  // `approve`: MANAGER boleh menyetujui apa adanya, hanya OWNER/GM boleh mengoreksi angka.
  { code: 'stock_opname.edit_item', name: 'Koreksi Item Stock Opname', description: 'Ubah qty fisik & alasan selisih item SO sebelum disetujui', roles: ['OWNER', 'GM'] },
  // Melihat & menutup manual (write-off) utang stok akibat oversell — keputusan final atas
  // selisih stok, setara sensitivitasnya dengan `stock_opname.edit_item`, OWNER/GM saja.
  { code: 'inventory.stock_shortfall.manage', name: 'Kelola Utang Stok (Shortfall)', description: 'Lihat daftar utang stok akibat oversell & tutup manual (write-off) dengan alasan', roles: ['OWNER', 'GM'] },
  { code: 'damaged_goods.read_global', name: 'Barang Rusak Lintas Cabang', description: 'Lihat barang rusak semua cabang', roles: ['OWNER', 'GM'] },
  // Approve/reject laporan barang rusak kasir. Approve baru memotong stok (nilai FIFO nyata) —
  // sebelum itu laporan PENDING, stok belum tersentuh sama sekali. OWNER/GM saja karena ini
  // keputusan final yang langsung mengubah stok & mencatat kerugian.
  { code: 'damaged_goods.approve', name: 'Approve Barang Rusak', description: 'Approve/reject laporan barang rusak; approve memotong stok, reject tidak', roles: ['OWNER', 'GM'] },
  // Ringkasan stok per produk lintas cabang + drill-down batch — read-only, tapi MANAGER ikut
  // diberi akses (beda dari stock_shortfall.manage yang OWNER/GM saja) karena ini murni laporan
  // tanpa aksi mutasi.
  { code: 'report.stock_overview.view', name: 'Lihat Ringkasan Stok per Produk', description: 'Lihat agregat stok & nilai per produk lintas cabang, termasuk detail batch', roles: ['OWNER', 'GM', 'MANAGER'] },
  // Koreksi modal/unit satu batch secara langsung (bukan lewat FIFO adjustment) — dipakai untuk
  // membetulkan cost_price batch yang tercemar tanpa raw SQL manual ke produksi. Sengaja tidak
  // menyentuh qty sisa — itu tetap lewat Stock Adjustment (FIFO) supaya aggregate `product_stocks`
  // tidak drift. Setara sensitivitasnya dengan stock_opname.edit_item: menimpa angka mentah, OWNER/GM saja.
  { code: 'inventory.stock_batch.correct_cost', name: 'Koreksi Modal Batch Stok', description: 'Ubah modal/unit satu batch stok secara langsung untuk membetulkan data', roles: ['OWNER', 'GM'] },

  // --- Purchase Order & Internal Transfer ---
  { code: 'po.manage', name: 'Kelola PO', description: 'Buat/ubah/hapus purchase order', roles: ['OWNER', 'GM', 'MANAGER'] },
  { code: 'po.approve', name: 'Approve PO', description: 'Approve PO & penerimaan barang', roles: ['OWNER', 'GM'] },
  // Dipakai pintu internal HRIS (Laporan Bongkaran → Draft PO, ubah berat produk), spec 2026-11-06.
  { code: 'po.unloading_sync', name: 'Draft PO dari Bongkaran', description: 'Membuat Draft PO dan mengubah berat produk dari Laporan Bongkaran HRIS (lewat pintu internal)', roles: ['OWNER', 'GM', 'GUDANG'] },
  { code: 'po.financial', name: 'Finansial PO', description: 'Ubah invoice/nilai finansial PO', roles: ['OWNER', 'GM'] },
  { code: 'internal_transfer.manage', name: 'Kelola Transfer Internal', description: 'Buat/ubah IBT', roles: ['OWNER', 'GM'] },
  { code: 'internal_transfer.approve', name: 'Approve Transfer Internal', description: 'Approve/batalkan IBT', roles: ['OWNER', 'GM', 'MANAGER'] },
  { code: 'internal_transfer.stock_check', name: 'Cek Stok Transfer', description: 'Cek & potong stok IBT', roles: ['OWNER', 'GM', 'MANAGER', 'GUDANG'] },
  { code: 'internal_transfer.receive', name: 'Terima Transfer', description: 'Terima barang IBT', roles: ['OWNER', 'GM', 'MANAGER', 'FINANCE', 'GUDANG', 'KASIR'] },
  // Kasir cabang pengirim memproses PO Internal masuk langsung dari /pos (impor ke keranjang
  // sebagai bulk sale + batalkan). Setara `transaction.bulk_sale` + `internal_transfer.approve`
  // tapi dipersempit ke jalur kasir; KASIR tidak punya dua permission itu.
  { code: 'internal_transfer.process_pos', name: 'Proses PO Internal di Kasir', description: 'Proses & batalkan PO Internal masuk dari halaman kasir (/pos)', roles: ['OWNER', 'GM', 'MANAGER', 'KASIR'] },

  // --- Jasa grooming (J2) — groomer menentukan bonus, jadi hanya OWNER/GM yang mengelolanya;
  //     data kucing diisi kasir saat menerima kucing, jadi KASIR ikut boleh.
  { code: 'grooming.groomer.manage', name: 'Kelola Groomer', description: 'Tambah, ubah nama, dan nonaktifkan groomer', roles: ['OWNER', 'GM'] },
  { code: 'grooming.pet.manage', name: 'Kelola Data Kucing', description: 'Lihat, tambah, dan ubah data kucing serta pemiliknya', roles: ['OWNER', 'GM', 'MANAGER', 'KASIR'] },
  { code: 'grooming.order.manage', name: 'Terima & Serahkan Kucing Grooming', description: 'Menerima kucing untuk grooming di kasir, melihat daftar grooming, dan menandai kucing sudah diambil', roles: ['OWNER', 'GM', 'MANAGER', 'KASIR'] },

  // --- Transaksi & Keuangan ---
  { code: 'transaction.bulk_sale', name: 'Bulk Sale', description: 'Buat transaksi bulk sale', roles: ['OWNER', 'GM', 'MANAGER'] },
  { code: 'void.approve', name: 'Approve Void', description: 'Approve/reject permintaan void', roles: ['OWNER', 'GM'] },
  { code: 'return.cancel', name: 'Batalkan Retur', description: 'Batalkan retur', roles: ['OWNER'] },
  // Pelunasan piutang dari halaman kasir (/pos/piutang). Uangnya masuk laci shift yang sedang
  // berjalan, jadi dibatasi ke orang yang memang memegang laci.
  { code: 'debt.pay', name: 'Terima Pelunasan Piutang', description: 'Lihat & catat pelunasan piutang customer dari halaman kasir', roles: ['OWNER', 'GM', 'MANAGER', 'KASIR'] },
  { code: 'debt.payment_void', name: 'Void Pembayaran Hutang', description: 'Void pembayaran hutang customer', roles: ['OWNER', 'GM'] },
  { code: 'payable.pay', name: 'Bayar Hutang', description: 'Bayar hutang supplier/antar-cabang', roles: ['OWNER', 'GM', 'MANAGER', 'FINANCE'] },
  { code: 'payable.waive', name: 'Hapus Hutang Antar-Cabang', description: 'Waive hutang antar-cabang', roles: ['OWNER', 'GM'] },
  { code: 'po.returned_goods', name: 'PO Barang Kembali', description: 'Membuat PO yang tidak mengubah modal (HPP memakai modal cabang)', roles: ['OWNER', 'GM'] },
  { code: 'payable.supplier_waive', name: 'Bebaskan Hutang Supplier', description: 'Membebaskan hutang supplier yang belum dibayar (tanpa uang keluar), dengan alasan', roles: ['OWNER', 'GM'] },
  { code: 'payable.reconcile', name: 'Cocokkan Hutang Supplier', description: 'Mencocokkan sisa hutang supplier dengan rekap dari supplier, membatalkan catatan cocok, dan menyalakan/mematikan fitur ini', roles: ['OWNER', 'GM'] },
  { code: 'payable.supplier_payment_cancel', name: 'Batalkan Pembayaran Supplier', description: 'Membatalkan pembayaran hutang supplier yang salah catat, dengan alasan', roles: ['OWNER', 'GM'] },
  { code: 'payable.payment_cancel', name: 'Batalkan Pembayaran Utang Internal', description: 'Membatalkan pembayaran manual utang antar cabang, dengan alasan', roles: ['OWNER', 'GM'] },
  { code: 'cashflow.category.manage', name: 'Kelola Kategori Kas', description: 'CRUD kategori cash flow', roles: ['OWNER', 'GM', 'MANAGER'] },
  { code: 'cashflow.record', name: 'Catat Arus Kas', description: 'Mencatat uang masuk/keluar di Arus Kas dan Pindah Dana (semua cabang)', roles: ['OWNER', 'GM', 'FINANCE'] },
  { code: 'cashflow.cancel', name: 'Batalkan Catatan Arus Kas', description: 'Membatalkan catatan Arus Kas orang lain atau hari sebelumnya, dengan alasan', roles: ['OWNER', 'GM'] },
  // Pengeluaran shift dicatat kasir dari POS, tapi yang memeriksanya lintas shift/cabang adalah
  // atasan. `read` karena itu lebih longgar dari `manage`: FINANCE perlu melihat, tidak mengubah.
  { code: 'shift_expense.read', name: 'Lihat Pengeluaran Shift', description: 'Lihat daftar pengeluaran shift', roles: ['OWNER', 'GM', 'MANAGER', 'FINANCE'] },
  // Mengubah/menghapus pengeluaran menggeser kas yang diharapkan saat settlement, jadi hanya
  // boleh selama shift-nya masih OPEN — ditegakkan di route, bukan di sini.
  { code: 'shift_expense.manage', name: 'Kelola Pengeluaran Shift', description: 'Ubah/hapus pengeluaran shift yang masih berjalan', roles: ['OWNER', 'GM', 'MANAGER'] },

  // --- Sistem ---
  { code: 'user.manage', name: 'Kelola User', description: 'CRUD user', roles: ['OWNER'] },
  { code: 'branch.manage', name: 'Kelola Cabang', description: 'CRUD cabang', roles: ['OWNER', 'GM'] },
  { code: 'shift.read', name: 'Lihat Shift', description: 'Lihat shift lintas cabang', roles: ['OWNER', 'GM'] },
  // FINANCE yang menerima setoran fisik dari kasir. Ikut memberi akses baca Riwayat Shift,
  // tapi dibatasi cabang sendiri lewat branchScope (lihat api/bo/shifts).
  { code: 'shift.deposit.verify', name: 'Verifikasi Setoran Shift', description: 'Catat kas setoran shift yang diterima finance', roles: ['OWNER', 'GM', 'FINANCE'] },
  // Pengeluaran Susulan (migrasi 0078): ajuan untuk shift tutup; keputusannya OWNER/GM (dijaga di service).
  { code: 'shift.late_expense.request', name: 'Ajukan Pengeluaran Susulan', description: 'Mengajukan pengeluaran kasir yang lupa dicatat untuk shift yang sudah tutup (diputuskan Owner/GM)', roles: ['OWNER', 'GM', 'MANAGER', 'FINANCE'] },
  { code: 'deposit.report', name: 'Laporkan Setoran Tunai', description: 'Melaporkan setoran tunai ke bank dari POS (cabang sendiri)', roles: ['OWNER', 'GM', 'MANAGER', 'KASIR'] },
  // F2-1 Tempat Uang (migrasi 0055). Finance ikut mengelola atas keputusan owner 2026-11-08.
  { code: 'money_place.read', name: 'Lihat Tempat Uang', description: 'Melihat daftar Tempat Uang dan tautan metode bayar per cabang', roles: ['OWNER', 'GM', 'FINANCE'] },
  { code: 'money_place.manage', name: 'Kelola Tempat Uang', description: 'Menambah, mengubah, menonaktifkan Tempat Uang dan menautkan metode bayar per cabang', roles: ['OWNER', 'GM', 'FINANCE'] },
];

/**
 * Seed idempotent. Menerima instance `db` (drizzle) agar bisa dipanggil dari script lain
 * maupun dijalankan standalone (lihat blok main di bawah).
 */
export async function seedPermissions(db: ReturnType<typeof createDb>) {
  // 1. Upsert katalog permission (conflict pada `code` unique → skip).
  await db
    .insert(permissions)
    .values(PERMISSION_CATALOG.map(({ code, name, description }) => ({ code, name, description })))
    .onConflictDoNothing();

  // 2. Ambil id role & permission aktual dari DB (seed tak berasumsi id tetap).
  const [roleRows, permRows] = await Promise.all([
    db.select({ id: roles.id, name: roles.name }).from(roles),
    db.select({ id: permissions.id, code: permissions.code }).from(permissions),
  ]);
  const roleId = new Map(roleRows.map((r) => [r.name, r.id]));
  const permId = new Map(permRows.map((p) => [p.code, p.id]));

  // 3. Bangun baris role_permissions sesuai matriks.
  const rows: { roleId: number; permissionId: number }[] = [];
  for (const perm of PERMISSION_CATALOG) {
    const pid = permId.get(perm.code);
    if (pid === undefined) continue;
    for (const role of perm.roles) {
      const rid = roleId.get(role);
      if (rid === undefined) continue;
      rows.push({ roleId: rid, permissionId: pid });
    }
  }

  if (rows.length > 0) {
    await db.insert(rolePermissions).values(rows).onConflictDoNothing();
  }

  return { permissions: PERMISSION_CATALOG.length, rolePermissions: rows.length };
}

// Runnable standalone: `pnpm --filter @petshop/db db:seed-permissions`
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('seed/permissions.ts')) {
  dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not defined in .env');
  }
  const db = createDb(connectionString);
  seedPermissions(db)
    .then((res) => {
      console.log(`✅ Seed permissions selesai: ${res.permissions} permission, ${res.rolePermissions} baris role_permissions.`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Seed permissions gagal:');
      console.error(err);
      process.exit(1);
    });
}
