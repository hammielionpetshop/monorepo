export type ActionOption = { value: string; label: string }

export const AUDIT_ACTION_GROUPS: { group: string; actions: ActionOption[] }[] = [
  {
    group: 'Transaksi',
    actions: [
      { value: 'EDIT_TRANSACTION', label: 'Edit transaksi' },
      { value: 'OVERSELL', label: 'Jual melebihi stok (oversell)' },
      { value: 'BELOW_COST_SALE', label: 'Jual di bawah modal' },
      { value: 'VOID_TRANSACTION', label: 'Void transaksi' },
      { value: 'VOID_REQUEST_APPROVED', label: 'Permintaan void disetujui' },
      { value: 'VOID_REQUEST_REJECTED', label: 'Permintaan void ditolak' },
      { value: 'VOID_REQUEST_AUTO_REJECTED', label: 'Permintaan void ditolak otomatis' },
      { value: 'IBT_CANCELLED', label: 'PO Internal dibatalkan' },
      { value: 'IBT_REPROCESS', label: 'PO Internal diproses ulang' },
      { value: 'IBT_SHIPPED_BY_DRIVER', label: 'PO Internal dibawa driver (otomatis)' },
      { value: 'IBT_SHIPPED_MANUAL', label: 'PO Internal dikirim manual (driver lupa)' },
    ],
  },
  {
    group: 'Retur',
    actions: [
      { value: 'RETURN_PROCESSED', label: 'Retur diproses' },
      { value: 'RETURN_CANCELLED', label: 'Retur dibatalkan' },
    ],
  },
  {
    group: 'Stok',
    actions: [
      { value: 'MANUAL_STOCK_ADJUSTMENT', label: 'Penyesuaian stok manual' },
      { value: 'STOCK_BATCH_CORRECT_COST', label: 'Koreksi modal batch' },
      { value: 'STOCK_UOM_MOVE', label: 'Pindah satuan stok' },
      { value: 'STOCK_UOM_ROW_DELETE', label: 'Hapus baris satuan stok' },
      { value: 'STOCK_SHORTFALL_WRITE_OFF', label: 'Hapus buku kekurangan stok' },
      { value: 'DAMAGED_GOODS_APPROVE', label: 'Barang rusak disetujui' },
      { value: 'DAMAGED_GOODS_REJECT', label: 'Barang rusak ditolak' },
      { value: 'INTERNAL_TRANSFER_SHIP_STOCK_BYPASS', label: 'Kirim IBT melewati cek stok' },
    ],
  },
  {
    group: 'Stock Opname',
    actions: [
      { value: 'STOCK_OPNAME_ADJUSTMENT', label: 'Penyesuaian dari stock opname' },
      { value: 'STOCK_OPNAME_ITEM_EDIT', label: 'Edit item SO' },
      { value: 'STOCK_OPNAME_ITEM_DELETE', label: 'Hapus item SO' },
      { value: 'STOCK_OPNAME_ITEM_RECOUNT', label: 'Hitung ulang item SO' },
      { value: 'STOCK_OPNAME_ITEM_APPROVE', label: 'Item SO disetujui' },
      { value: 'STOCK_OPNAME_ITEM_REJECT', label: 'Item SO ditolak' },
      { value: 'SO_VARIANCE_RESOLUTION_CREATE', label: 'Resolusi selisih SO dibuat' },
      { value: 'SO_VARIANCE_RESOLUTION_VOID', label: 'Resolusi selisih SO dibatalkan' },
    ],
  },
  {
    group: 'Pembelian',
    actions: [
      { value: 'PO_RECEIVING', label: 'Penerimaan barang PO' },
      { value: 'PO_RECEIVING_REVERSED', label: 'Penerimaan PO dibatalkan' },
      { value: 'PO_CANCELLED', label: 'PO dibatalkan' },
      { value: 'PO_ITEMS_UPDATED', label: 'Isi PO diubah' },
      { value: 'PO_COST_RESTORED', label: 'Modal dikembalikan dari PO' },
      { value: 'PO_RESTORE_BATCH_COST', label: 'HPP sisa stok PO disamakan dengan modal' },
      { value: 'SUPPLIER_PAYABLE_WAIVED', label: 'Hutang supplier dibebaskan' },
    ],
  },
  {
    group: 'Satuan Produk',
    actions: [
      { value: 'UOM_CONVERSION_ADD', label: 'Satuan produk ditambah' },
      { value: 'UOM_CONVERSION_UPDATE', label: 'Isi/berat satuan produk diubah' },
      { value: 'UOM_CONVERSION_DELETE', label: 'Satuan produk dihapus' },
      { value: 'BASE_UOM_CHANGE', label: 'Satuan dasar produk diganti' },
      { value: 'UOM_MASTER_UPDATE', label: 'Master Satuan Ukur diubah' },
    ],
  },
  {
    group: 'Harga',
    actions: [
      { value: 'PRICE_BULK_UPDATE', label: 'Ubah harga (grid)' },
      { value: 'PRICE_IMPORT', label: 'Impor harga' },
      { value: 'PRICE_COST_SYNC', label: 'Modal diperbarui dari barang masuk' },
      { value: 'COST_REVIEW_REJECT', label: 'Usulan modal ditolak' },
    ],
  },
  {
    group: 'Keuangan & Shift',
    actions: [
      { value: 'VOID_DEBT_PAYMENT', label: 'Batal pembayaran hutang' },
      { value: 'SHIFT_EXPENSE_UPDATED', label: 'Ubah pengeluaran shift' },
      { value: 'SHIFT_EXPENSE_DELETED', label: 'Hapus pengeluaran shift' },
    ],
  },
  {
    group: 'Setoran',
    actions: [
      { value: 'CASH_DEPOSIT_REPORT', label: 'Setoran tunai dilaporkan (POS)' },
      { value: 'CASH_DEPOSIT_VERIFY', label: 'Setoran tunai diverifikasi' },
      { value: 'CASH_DEPOSIT_RECEIVE', label: 'Terima Setoran (langsung terverifikasi)' },
      { value: 'CASH_DEPOSIT_CANCEL', label: 'Setoran tunai dibatalkan' },
      { value: 'CASH_DEPOSIT_CORRECT', label: 'Setoran tunai dikoreksi' },
      { value: 'DRIVER_MONEY_RECEIVE', label: 'Uang Driver diterima (tunai trip truk)' },
      { value: 'DRIVER_MONEY_CANCEL', label: 'Penerimaan Uang Driver dibatalkan' },
      { value: 'DRIVER_MONEY_CANCEL_NOTE', label: 'Uang Driver: satu nota/toko dibatalkan' },
      { value: 'DRIVER_MONEY_HANDOVER_ACCEPT', label: 'Uang Driver dari Finance diterima kasir' },
      { value: 'DRIVER_MONEY_HANDOVER_REPORT', label: 'Uang Driver dari Finance dilaporkan belum diterima' },
      { value: 'DRIVER_MONEY_START_DATE', label: 'Tanggal mulai Uang Driver diubah' },
      { value: 'DRIVER_MONEY_ANSWER', label: 'Pelunasan: uang dari konsumen / driver' },
      { value: 'DRIVER_MONEY_DECIDE', label: 'Uang Driver: uang yang sama / uang lain' },
      { value: 'DRIVER_MONEY_CORRECT', label: 'Uang Driver: catatan driver dikoreksi' },
      { value: 'DRIVER_MONEY_MARK_CANCEL', label: 'Uang Driver: penutupan catatan dibatalkan' },
      { value: 'NONCASH_AWAITING_FUNDS', label: 'Non-tunai: dana belum cair' },
      { value: 'NONCASH_VERIFY', label: 'Non-tunai diverifikasi' },
      { value: 'NONCASH_CORRECT', label: 'Verifikasi non-tunai dikoreksi' },
    ],
  },
  {
    group: 'Pengguna & Pengaturan',
    actions: [
      { value: 'USER_PIN_RESET', label: 'Reset PIN pengguna' },
      { value: 'OWNER_ASSIGNMENT_SET', label: 'Tetapkan owner cabang' },
      { value: 'OWNER_ASSIGNMENT_CLEARED', label: 'Hapus owner cabang' },
      { value: 'MONEY_PLACE_CREATE', label: 'Tempat Uang ditambah' },
      { value: 'MONEY_PLACE_UPDATE', label: 'Tempat Uang diubah' },
      { value: 'MONEY_PLACE_ACTIVATE', label: 'Tempat Uang diaktifkan' },
      { value: 'MONEY_PLACE_DEACTIVATE', label: 'Tempat Uang dinonaktifkan' },
      { value: 'MONEY_PLACE_LINK_SET', label: 'Metode bayar ditautkan ke Tempat Uang' },
      { value: 'MONEY_PLACE_LINK_REMOVE', label: 'Tautan metode bayar dilepas' },
      { value: 'CASH_DEPOSIT_DEFAULT_SET', label: 'Tujuan setoran tunai cabang diatur' },
      { value: 'CASH_DEPOSIT_DEFAULT_REMOVE', label: 'Tujuan setoran tunai cabang dilepas' },
      { value: 'DEPOSIT_SETTINGS_UPDATE', label: 'Pengaturan Setoran diubah' },
    ],
  },
]

const KNOWN_LABELS = new Map(
  AUDIT_ACTION_GROUPS.flatMap((g) => g.actions.map((a) => [a.value, a.label] as const)),
)

export function actionLabel(action: string): string {
  return KNOWN_LABELS.get(action) ?? action
}

// Aksi lama yang masih ada di DB tapi tidak lagi ditulis kode tetap harus bisa difilter.
export function otherActions(dbActions: string[]): ActionOption[] {
  return dbActions
    .filter((a) => !KNOWN_LABELS.has(a))
    .sort()
    .map((a) => ({ value: a, label: a }))
}
