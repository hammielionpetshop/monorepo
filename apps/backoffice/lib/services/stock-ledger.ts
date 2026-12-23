import { db, sql } from '@/lib/db'

export const STOCK_LEDGER_MOVEMENT_TYPES = [
  'SALE_OUT', 'SALE_VOID', 'EDIT_IN', 'EDIT_OUT', 'PO_IN', 'ADJUSTMENT',
  'OPNAME', 'BREAK_OUT', 'BREAK_IN', 'RETURN_IN', 'RETURN_CANCEL_OUT',
  'TRANSFER_OUT', 'TRANSFER_IN', 'DAMAGED_OUT', 'SUPPLIER_RETURN_OUT', 'SUPPLIER_RETURN_CANCEL_IN',
  'INTERNAL_RETURN_OUT', 'INTERNAL_RETURN_IN', 'INTERNAL_RETURN_CANCEL_IN', 'INTERNAL_RETURN_CANCEL_OUT',
] as const

export type StockLedgerMovementType = (typeof STOCK_LEDGER_MOVEMENT_TYPES)[number]

export interface StockLogEntry {
  id: string
  createdAt: string
  movementType: string
  qtyChange: number
  referenceNumber: string
  unitPrice: number | null
  cogs: number | null
  notes: string | null
  productName: string
  productSku: string | null
  branchName: string
  uomCode: string
  actorName: string
  /** Pelanggan nota / cabang tujuan-asal transfer / supplier PO; null = tak ada pihak lawan. */
  counterparty: string | null
  link: StockLedgerLink | null
}

export type StockLedgerLinkKind = 'TRANSACTION' | 'PURCHASE_ORDER' | 'INTERNAL_TRANSFER' | 'STOCK_OPNAME'
export interface StockLedgerLink { kind: StockLedgerLinkKind; id: string; number: string }

const LINK_KIND_BY_PREFIX: Record<string, StockLedgerLinkKind> = {
  SALE: 'TRANSACTION',
  TRXEDIT: 'TRANSACTION',
  SALEVOID: 'TRANSACTION',
  PO: 'PURCHASE_ORDER',
  IBTOUT: 'INTERNAL_TRANSFER',
  IBTIN: 'INTERNAL_TRANSFER',
  SO: 'STOCK_OPNAME',
}

function rowPrefix(rowId: string): string {
  return rowId.slice(0, rowId.indexOf('_'))
}

/**
 * Tautan dipilih dari prefiks id baris buku besar, bukan dari movement_type: Bulk Sale PO
 * Internal ber-movement TRANSFER_OUT tapi sumbernya transaksi, bukan IBT.
 */
export function resolveLedgerLink(
  rowId: string,
  referenceId: string | null,
  referenceNumber: string,
): StockLedgerLink | null {
  if (referenceId == null) return null
  const kind = LINK_KIND_BY_PREFIX[rowPrefix(rowId)]
  return kind ? { kind, id: referenceId, number: referenceNumber } : null
}

const SALE_PREFIXES = new Set(['SALE', 'TRXEDIT', 'SALEVOID', 'RET', 'RETC'])
const PARTY_PREFIXES = new Set(['PO', 'IBTOUT', 'IBTIN', 'SRT', 'SRC', 'IRO', 'IRI', 'IRCI', 'IRCO'])

/**
 * Pihak lawan mutasi untuk penelusuran barang: pelanggan nota (penjualan, void, koreksi,
 * retur — nota tanpa pelanggan = "Umum"), supplier/cabang asal PO, supplier Retur Supplier, dan
 * cabang tujuan/asal transfer & Retur Internal. Opname, penyesuaian, rusak, dan pecah satuan tidak punya pihak lawan → null.
 */
export function resolveCounterparty(rowId: string, name: string | null): string | null {
  const prefix = rowPrefix(rowId)
  if (SALE_PREFIXES.has(prefix)) return name ?? 'Umum'
  if (PARTY_PREFIXES.has(prefix)) return name
  return null
}

/**
 * Nama pihak lawan per baris buku besar (`alias` = baris hasil stockLedgerUnion, butuh kolom
 * id & reference_id). Subquery per cabang CASE, jadi cast reference_id ke int/uuid hanya
 * terjadi pada jenis baris yang memang ber-id itu. Hasilnya dirapikan resolveCounterparty.
 */
export function counterpartyNameSql(alias: ReturnType<typeof sql>) {
  return sql`CASE split_part(${alias}.id, '_', 1)
    WHEN 'SALE' THEN (SELECT c.name FROM petshop.transactions t
      JOIN petshop.customers c ON c.id = t.customer_id WHERE t.id = ${alias}.reference_id::int)
    WHEN 'TRXEDIT' THEN (SELECT c.name FROM petshop.transactions t
      JOIN petshop.customers c ON c.id = t.customer_id WHERE t.id = ${alias}.reference_id::int)
    WHEN 'SALEVOID' THEN (SELECT c.name FROM petshop.transactions t
      JOIN petshop.customers c ON c.id = t.customer_id WHERE t.id = ${alias}.reference_id::int)
    WHEN 'RET' THEN (SELECT c.name FROM petshop.returns r
      JOIN petshop.transactions t ON t.id = r.transaction_id
      JOIN petshop.customers c ON c.id = t.customer_id
      WHERE r.id = ${alias}.reference_id::uuid)
    WHEN 'RETC' THEN (SELECT c.name FROM petshop.returns r
      JOIN petshop.transactions t ON t.id = r.transaction_id
      JOIN petshop.customers c ON c.id = t.customer_id
      WHERE r.id = ${alias}.reference_id::uuid)
    WHEN 'SRT' THEN (SELECT s.name FROM petshop.supplier_returns sr
      JOIN petshop.suppliers s ON s.id = sr.supplier_id WHERE sr.id = ${alias}.reference_id::int)
    WHEN 'SRC' THEN (SELECT s.name FROM petshop.supplier_returns sr
      JOIN petshop.suppliers s ON s.id = sr.supplier_id WHERE sr.id = ${alias}.reference_id::int)
    WHEN 'IRO' THEN (SELECT b.name FROM petshop.internal_returns ir
      JOIN petshop.branches b ON b.id = ir.sender_branch_id WHERE ir.id = ${alias}.reference_id::int)
    WHEN 'IRCI' THEN (SELECT b.name FROM petshop.internal_returns ir
      JOIN petshop.branches b ON b.id = ir.sender_branch_id WHERE ir.id = ${alias}.reference_id::int)
    WHEN 'IRI' THEN (SELECT b.name FROM petshop.internal_returns ir
      JOIN petshop.branches b ON b.id = ir.receiver_branch_id WHERE ir.id = ${alias}.reference_id::int)
    WHEN 'IRCO' THEN (SELECT b.name FROM petshop.internal_returns ir
      JOIN petshop.branches b ON b.id = ir.receiver_branch_id WHERE ir.id = ${alias}.reference_id::int)
    WHEN 'PO' THEN (SELECT COALESCE(s.name, sb.name) FROM petshop.purchase_orders po
      LEFT JOIN petshop.suppliers s ON s.id = po.supplier_id
      LEFT JOIN petshop.branches sb ON sb.id = po.source_branch_id
      WHERE po.id = ${alias}.reference_id::int)
    WHEN 'IBTOUT' THEN (SELECT b.name FROM petshop.inter_branch_transfers ibt
      JOIN petshop.branches b ON b.id = ibt.destination_branch_id
      WHERE ibt.id = ${alias}.reference_id::int)
    WHEN 'IBTIN' THEN (SELECT b.name FROM petshop.inter_branch_transfers ibt
      JOIN petshop.branches b ON b.id = ibt.source_branch_id
      WHERE ibt.id = ${alias}.reference_id::int)
  END`
}

/**
 * Nama pengaju Retur Internal / Retur Supplier. Pelaku barisnya adalah penyetuju (stok baru
 * bergerak saat disetujui), jadi orang yang meminta retur harus diambil terpisah.
 */
export function requesterNameSql(alias: ReturnType<typeof sql>) {
  return sql`CASE
    WHEN split_part(${alias}.id, '_', 1) IN ('IRO', 'IRI', 'IRCI', 'IRCO') THEN (SELECT ru.name
      FROM petshop.internal_returns ir JOIN petshop.users ru ON ru.id = ir.requested_by_id
      WHERE ir.id = ${alias}.reference_id::int)
    WHEN split_part(${alias}.id, '_', 1) IN ('SRT', 'SRC') THEN (SELECT ru.name
      FROM petshop.supplier_returns sr JOIN petshop.users ru ON ru.id = sr.requested_by_id
      WHERE sr.id = ${alias}.reference_id::int)
  END`
}

// Alasan retur tersimpan sebagai kode (TIDAK_DATANG, ...); catatan mutasi menampilkannya sebagai kalimat.
const returnReasonText = (reason: ReturnType<typeof sql>) => sql`CASE ${reason}
    WHEN 'TIDAK_DATANG' THEN 'Barang tidak datang'
    WHEN 'SALAH_KIRIM' THEN 'Salah kirim'
    WHEN 'EXPIRED' THEN 'Kadaluarsa'
    WHEN 'RUSAK' THEN 'Rusak'
    WHEN 'LAINNYA' THEN 'Lainnya'
    ELSE ${reason}
  END`

export const STOCK_LEDGER_LIMIT = 300

// Jam & pelaku void. DISTINCT ON menjamin maksimal satu baris per transaksi,
// sehingga join ini tidak pernah menggandakan baris mutasi.
const voidAudit = sql`
  SELECT DISTINCT ON (al.record_id)
    al.record_id,
    al.user_id    AS actor_id,
    al.created_at AS voided_at
  FROM petshop.audit_logs al
  WHERE al.table_name = 'transactions'
    AND al.action IN ('VOID_TRANSACTION', 'VOID_REQUEST_APPROVED')
  ORDER BY al.record_id, al.created_at DESC
`

// Jam, pelaku & alasan koreksi terakhir per transaksi. DISTINCT ON menjaga satu baris
// per transaksi supaya join tidak menggandakan baris mutasi.
const editAudit = sql`
  SELECT DISTINCT ON (te.transaction_id)
    te.transaction_id,
    te.edited_by_id AS actor_id,
    te.created_at   AS edited_at,
    te.reason
  FROM petshop.transaction_edits te
  ORDER BY te.transaction_id, te.created_at DESC
`

// Sumber tunggal buku besar mutasi stok. Dipakai halaman Mutasi Stok (render awal),
// endpoint filternya, dan Ringkasan Mutasi per produk — jangan disalin ulang, dua
// salinan dijamin menyimpang. qty_change dalam satuan kolom uom_id, BUKAN satuan dasar.
// reference_id = id baris sumber sesuai jenisnya (transaksi, PO, IBT, SO, ...) untuk tautan.
export const stockLedgerUnion = sql`
  -- SALE_OUT — setiap penjualan yang stoknya benar-benar dipotong.
  -- VOIDED ikut: void tidak menghapus penjualannya, hanya menambah baris
  -- pengembalian di cabang SALE_VOID. PENDING_VOID juga ikut karena
  -- pengajuan void baru mengubah status, stok masih terpotong.
  --
  -- Bulk Sale hasil PO Internal (source_ibt_id terisi) dicatat sebagai TRANSFER_OUT:
  -- barangnya pindah ke cabang sendiri, bukan terjual ke pelanggan. Stok pengirim
  -- dipotong di transaksi ini, bukan saat IBT-nya dikirim — lihat cabang TRANSFER_OUT.
  --
  -- Qty & HPP diambil dari snapshot saat nota terbit (original_qty/original_cogs),
  -- bukan dari nilai berjalan: transaksi yang dikoreksi mengubah ti.qty, dan tanpa
  -- snapshot ini mutasi jam jual ikut berubah surut sehingga selisihnya dihitung
  -- dua kali bersama baris EDIT_IN/EDIT_OUT di bawah. NULL = belum pernah dikoreksi.
  -- Item yang baru ditambahkan lewat koreksi ber-original_qty 0 → tidak pernah terjual
  -- di jam nota terbit, jadi disaring keluar di sini.
  SELECT
    'SALE_' || ti.id::text  AS id,
    t.created_at,
    ti.product_id,
    t.branch_id,
    ti.uom_id,
    CASE WHEN t.source_ibt_id IS NULL THEN 'SALE_OUT' ELSE 'TRANSFER_OUT' END AS movement_type,
    -COALESCE(ti.original_qty, ti.qty)   AS qty_change,
    t.trx_number            AS reference_number,
    t.id::text AS reference_id,
    t.cashier_id            AS actor_id,
    ti.unit_price,
    COALESCE(ti.original_cogs, ti.cogs)  AS cogs,
    CASE WHEN t.source_ibt_id IS NULL THEN NULL ELSE 'Bulk Sale PO Internal' END::text AS notes,
    ti.product_name         AS product_name_snapshot,
    ti.product_sku          AS product_sku_snapshot
  FROM petshop.transaction_items ti
  JOIN petshop.transactions t ON t.id = ti.transaction_id
  WHERE t.status IN ('COMPLETED', 'VOIDED', 'PENDING_VOID')
    AND COALESCE(ti.original_qty, ti.qty) > 0
    -- Baris jasa (grooming) tidak pernah memotong stok → bukan mutasi stok. Berlaku juga untuk
    -- cabang EDIT_*, SALE_VOID, RETURN_IN, dan RETURN_CANCEL_OUT di bawah.
    AND ti.is_service = false

  UNION ALL

  -- EDIT_IN / EDIT_OUT — selisih koreksi transaksi, dicatat pada jam koreksi atas nama
  -- pelakunya. qty turun/item dihapus → stok kembali (EDIT_IN, positif); qty naik/item
  -- ditambah → stok terpotong lagi (EDIT_OUT, negatif). Dijumlahkan dengan SALE_OUT di
  -- atas hasilnya selalu sama dengan stok yang benar-benar berpindah.
  SELECT
    'TRXEDIT_' || ti.id::text                AS id,
    COALESCE(tea.edited_at, t.updated_at)    AS created_at,
    ti.product_id,
    t.branch_id,
    ti.uom_id,
    CASE WHEN ti.original_qty > ti.qty THEN 'EDIT_IN' ELSE 'EDIT_OUT' END AS movement_type,
    (ti.original_qty - ti.qty)               AS qty_change,
    t.trx_number                             AS reference_number,
    t.id::text AS reference_id,
    COALESCE(tea.actor_id, t.cashier_id)     AS actor_id,
    ti.unit_price,
    ti.cogs,
    COALESCE('Koreksi: ' || tea.reason, 'Koreksi transaksi')::text AS notes,
    ti.product_name                          AS product_name_snapshot,
    ti.product_sku                           AS product_sku_snapshot
  FROM petshop.transaction_items ti
  JOIN petshop.transactions t ON t.id = ti.transaction_id
  LEFT JOIN (${editAudit}) tea ON tea.transaction_id = t.id
  WHERE t.status IN ('COMPLETED', 'VOIDED', 'PENDING_VOID')
    AND ti.original_qty IS NOT NULL
    AND ti.original_qty <> ti.qty
    AND ti.is_service = false

  UNION ALL

  -- SALE_VOID — pengembalian stok saat void, dicatat pada jam void (bukan jam jual)
  -- dan atas nama pelaku void (bukan kasir yang menjual).
  -- Memakai qty berjalan, bukan snapshot: void mengembalikan isi transaksi apa adanya
  -- saat itu, jadi transaksi yang sempat dikoreksi lalu di-void tetap berjumlah nol
  -- (SALE_OUT asli + EDIT_* koreksi + SALE_VOID sisa). Item yang sudah dihapus lewat
  -- koreksi ber-qty 0 dan stoknya sudah dikembalikan → disaring keluar.
  -- Void Bulk Sale PO Internal membatalkan TRANSFER_OUT-nya, jadi tetap TRANSFER_OUT
  -- (qty positif) supaya kolom transfer keluar bersih dan penjualan tidak tercemar.
  SELECT
    'SALEVOID_' || ti.id::text            AS id,
    COALESCE(va.voided_at, t.updated_at)  AS created_at,
    ti.product_id,
    t.branch_id,
    ti.uom_id,
    CASE WHEN t.source_ibt_id IS NULL THEN 'SALE_VOID' ELSE 'TRANSFER_OUT' END AS movement_type,
    ti.qty                                AS qty_change,
    t.trx_number                          AS reference_number,
    t.id::text AS reference_id,
    COALESCE(va.actor_id, t.cashier_id)   AS actor_id,
    ti.unit_price,
    ti.cogs,
    CASE WHEN t.source_ibt_id IS NULL THEN NULL ELSE 'Void Bulk Sale PO Internal' END::text AS notes,
    ti.product_name                       AS product_name_snapshot,
    ti.product_sku                        AS product_sku_snapshot
  FROM petshop.transaction_items ti
  JOIN petshop.transactions t ON t.id = ti.transaction_id
  LEFT JOIN (${voidAudit}) va ON va.record_id = t.id::text
  WHERE t.status = 'VOIDED'
    AND ti.qty > 0
    AND ti.is_service = false

  UNION ALL

  -- DAMAGED_OUT — barang rusak/expired/hilang. Stoknya dipotong FIFO saat laporan
  -- DISETUJUI (PATCH /api/bo/damaged-goods/[id]/approve), bukan saat dilaporkan — laporan
  -- yang masih menunggu atau ditolak tidak pernah menyentuh stok, jadi tidak boleh tampil.
  SELECT
    'DMG_' || dgi.id::text                            AS id,
    COALESCE(dg.resolved_at, dg.reported_at)          AS created_at,
    dgi.product_id,
    dg.branch_id,
    dgi.uom_id,
    'DAMAGED_OUT'                                     AS movement_type,
    -dgi.qty                                          AS qty_change,
    'RUSAK-' || dg.id::text                           AS reference_number,
    dg.id::text AS reference_id,
    dg.reported_by_id                                 AS actor_id,
    dgi.cost_price                                    AS unit_price,
    dgi.loss_value                                    AS cogs,
    dg.reason || COALESCE(' — ' || dg.notes, '')      AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.damaged_goods_items dgi
  JOIN petshop.damaged_goods dg ON dg.id = dgi.damaged_goods_id
  WHERE dg.status = 'APPROVED'

  UNION ALL

  -- SUPPLIER_RETURN_OUT — retur ke supplier. Stok dipotong FIFO saat disetujui OWNER/GM.
  -- CANCELLED ikut: pembatalan tidak menghapus keluarnya, hanya menambah baris
  -- SUPPLIER_RETURN_CANCEL_IN di bawah.
  SELECT
    'SRT_' || sri.id::text                            AS id,
    sr.resolved_at                                    AS created_at,
    sri.product_id,
    sr.branch_id,
    sri.uom_id,
    'SUPPLIER_RETURN_OUT'                             AS movement_type,
    -sri.qty                                          AS qty_change,
    sr.return_number                                  AS reference_number,
    sr.id::text AS reference_id,
    sr.resolved_by_id                                 AS actor_id,
    CASE WHEN sri.qty > 0 THEN ROUND(sri.cogs::numeric / sri.qty)::integer END AS unit_price,
    sri.cogs                                          AS cogs,
    ${returnReasonText(sql`sr.reason`)} || ': ' || sr.notes                    AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.supplier_return_items sri
  JOIN petshop.supplier_returns sr ON sr.id = sri.supplier_return_id
  WHERE sr.status IN ('APPROVED', 'CANCELLED')

  UNION ALL

  -- SUPPLIER_RETURN_CANCEL_IN — retur supplier yang dibatalkan OWNER/GM: stok masuk lagi
  -- dengan modal = HPP saat retur keluar.
  SELECT
    'SRC_' || sri.id::text                            AS id,
    sr.cancelled_at                                   AS created_at,
    sri.product_id,
    sr.branch_id,
    sri.uom_id,
    'SUPPLIER_RETURN_CANCEL_IN'                       AS movement_type,
    sri.qty                                           AS qty_change,
    sr.return_number                                  AS reference_number,
    sr.id::text AS reference_id,
    sr.cancelled_by_id                                AS actor_id,
    CASE WHEN sri.qty > 0 THEN ROUND(sri.cogs::numeric / sri.qty)::integer END AS unit_price,
    sri.cogs                                          AS cogs,
    'Batal retur — ' || COALESCE(sr.cancellation_reason, '') AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.supplier_return_items sri
  JOIN petshop.supplier_returns sr ON sr.id = sri.supplier_return_id
  WHERE sr.status = 'CANCELLED'

  UNION ALL

  -- INTERNAL_RETURN_OUT — Retur Internal "Barang Dikembalikan" (RI5): stok cabang PENERIMA
  -- dipotong FIFO saat disetujui OWNER/GM. CANCELLED ikut, pembaliknya INTERNAL_RETURN_CANCEL_IN.
  SELECT
    'IRO_' || iri.id::text                            AS id,
    ir.resolved_at                                    AS created_at,
    iri.product_id,
    ir.receiver_branch_id                             AS branch_id,
    iri.uom_id,
    'INTERNAL_RETURN_OUT'                             AS movement_type,
    -iri.qty                                          AS qty_change,
    ir.return_number                                  AS reference_number,
    ir.id::text AS reference_id,
    ir.resolved_by_id                                 AS actor_id,
    CASE WHEN iri.qty > 0 THEN ROUND(iri.cogs::numeric / iri.qty)::integer END AS unit_price,
    iri.cogs                                          AS cogs,
    ${returnReasonText(sql`ir.reason`)} || ': ' || ir.notes                    AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.internal_return_items iri
  JOIN petshop.internal_returns ir ON ir.id = iri.internal_return_id
  WHERE ir.kind = 'BARANG_DIKEMBALIKAN' AND ir.status IN ('APPROVED', 'CANCELLED')

  UNION ALL

  -- INTERNAL_RETURN_IN — sisi cabang PENGIRIM: stok masuk lewat retur nota Bulk Sale
  -- (ir.sale_return_id), dalam satuan & modal baris nota. Retur nota itu disaring dari RETURN_IN
  -- supaya tidak tercatat dua kali.
  SELECT
    'IRI_' || ri.id::text                             AS id,
    r.created_at,
    ri.product_id,
    r.branch_id,
    ri.uom_id,
    'INTERNAL_RETURN_IN'                              AS movement_type,
    ri.qty                                            AS qty_change,
    ir.return_number                                  AS reference_number,
    ir.id::text AS reference_id,
    r.processed_by_id                                 AS actor_id,
    ri.unit_price,
    ri.cogs,
    ${returnReasonText(sql`ir.reason`)} || ': ' || ir.notes || ' (nota retur ' || r.return_number || ')' AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.return_items ri
  JOIN petshop.returns r ON r.id = ri.return_id
  JOIN petshop.internal_returns ir ON ir.sale_return_id = r.id

  UNION ALL

  -- INTERNAL_RETURN_CANCEL_IN — Retur Internal dibatalkan: stok penerima masuk lagi dengan
  -- modal = HPP saat keluar.
  SELECT
    'IRCI_' || iri.id::text                           AS id,
    ir.cancelled_at                                   AS created_at,
    iri.product_id,
    ir.receiver_branch_id                             AS branch_id,
    iri.uom_id,
    'INTERNAL_RETURN_CANCEL_IN'                       AS movement_type,
    iri.qty                                           AS qty_change,
    ir.return_number                                  AS reference_number,
    ir.id::text AS reference_id,
    ir.cancelled_by_id                                AS actor_id,
    CASE WHEN iri.qty > 0 THEN ROUND(iri.cogs::numeric / iri.qty)::integer END AS unit_price,
    iri.cogs                                          AS cogs,
    'Batal retur internal — ' || COALESCE(ir.cancellation_reason, '') AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.internal_return_items iri
  JOIN petshop.internal_returns ir ON ir.id = iri.internal_return_id
  WHERE ir.kind = 'BARANG_DIKEMBALIKAN' AND ir.status = 'CANCELLED'

  UNION ALL

  -- INTERNAL_RETURN_CANCEL_OUT — sisi pengirim saat Retur Internal dibatalkan: retur notanya
  -- dibatalkan sehingga stok pengirim keluar lagi (satuan & modal baris nota).
  SELECT
    'IRCO_' || ri.id::text                            AS id,
    ir.cancelled_at                                   AS created_at,
    ri.product_id,
    r.branch_id,
    ri.uom_id,
    'INTERNAL_RETURN_CANCEL_OUT'                      AS movement_type,
    -ri.qty                                           AS qty_change,
    ir.return_number                                  AS reference_number,
    ir.id::text AS reference_id,
    ir.cancelled_by_id                                AS actor_id,
    ri.unit_price,
    ri.cogs,
    'Batal retur internal — ' || COALESCE(ir.cancellation_reason, '') AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.return_items ri
  JOIN petshop.returns r ON r.id = ri.return_id
  JOIN petshop.internal_returns ir ON ir.sale_return_id = r.id
  WHERE ir.status = 'CANCELLED'

  UNION ALL

  -- PO_IN
  SELECT
    'PO_' || pri.id::text  AS id,
    prl.received_at        AS created_at,
    poi.product_id,
    po.branch_id,
    poi.uom_id,
    'PO_IN'                AS movement_type,
    pri.qty_received       AS qty_change,
    po.po_number           AS reference_number,
    po.id::text AS reference_id,
    prl.received_by_id     AS actor_id,
    poi.unit_cost          AS unit_price,
    poi.unit_cost          AS cogs,
    prl.note               AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.po_receiving_items pri
  JOIN petshop.po_receiving_logs prl ON prl.id = pri.log_id
  JOIN petshop.purchase_order_items poi ON poi.id = pri.po_item_id
  JOIN petshop.purchase_orders po ON po.id = prl.po_id

  UNION ALL

  -- PO_IN minus: Batalkan PO Selesai menarik stok dari batch milik PO itu (lihat
  -- po-cancel-service). Sengaja memakai jenis PO_IN supaya Pembelian di laporan ikut bersih.
  SELECT
    'PO_C' || b.id::text   AS id,
    al.created_at,
    b.product_id,
    b.branch_id,
    p_poc.base_uom_id      AS uom_id,
    'PO_IN'                AS movement_type,
    -b.qty_received        AS qty_change,
    po.po_number           AS reference_number,
    po.id::text AS reference_id,
    al.user_id             AS actor_id,
    b.cost_price           AS unit_price,
    b.cost_price           AS cogs,
    ('Batal PO: ' || COALESCE(al.new_data::jsonb->>'reason', '-'))::text AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.product_stock_batches b
  JOIN petshop.purchase_orders po ON po.id = b.purchase_order_id AND po.status = 'CANCELLED'
  JOIN petshop.audit_logs al ON al.table_name = 'purchase_orders' AND al.action = 'PO_CANCELLED'
    AND al.record_id = po.id::text
  JOIN petshop.products p_poc ON p_poc.id = b.product_id

  UNION ALL

  -- ADJUSTMENT
  SELECT
    'ADJ_' || sa.id::text          AS id,
    sa.created_at,
    sa.product_id,
    sa.branch_id,
    p_adj.base_uom_id              AS uom_id,
    'ADJUSTMENT'                   AS movement_type,
    (sa.new_qty - sa.previous_qty) AS qty_change,
    'ADJ-' || sa.id::text          AS reference_number,
    sa.id::text AS reference_id,
    sa.adjusted_by_id              AS actor_id,
    NULL::integer                  AS unit_price,
    NULL::integer                  AS cogs,
    sa.reason                      AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.stock_adjustments sa
  JOIN petshop.products p_adj ON p_adj.id = sa.product_id

  UNION ALL

  -- OPNAME (hanya yang sudah APPROVED dan ada selisih)
  -- SO Besar disetujui per item dan header-nya tetap ditutup APPROVED walau ada item
  -- yang ditolak — item REJECTED tidak pernah menyentuh stok, jadi wajib disaring.
  -- Item yang dihitung ulang disesuaikan memakai selisih hitung ulang, bukan hitungan
  -- pertama (lihat items/decide), dan stoknya berubah di jam keputusan per item.
  SELECT
    'SO_' || soi.id::text                                     AS id,
    COALESCE(soi.decided_at, so.approved_at, so.completed_at, so.created_at) AS created_at,
    soi.product_id,
    so.branch_id,
    soi.uom_id,
    'OPNAME'                                                  AS movement_type,
    CASE WHEN soi.is_recounted THEN soi.recount_variance_qty ELSE soi.variance_qty END AS qty_change,
    so.so_number                                              AS reference_number,
    so.id::text AS reference_id,
    COALESCE(soi.decided_by_id, so.approved_by_id, so.created_by_id) AS actor_id,
    NULL::integer                                             AS unit_price,
    NULL::integer                                             AS cogs,
    soi.variance_reason                                       AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.stock_opname_items soi
  JOIN petshop.stock_opnames so ON so.id = soi.so_id
  WHERE so.status = 'APPROVED'
    AND soi.item_status IS DISTINCT FROM 'REJECTED'
    AND CASE WHEN soi.is_recounted THEN soi.recount_variance_qty ELSE soi.variance_qty END != 0

  UNION ALL

  -- BREAK_OUT (satuan besar berkurang)
  SELECT
    'BRKOUT_' || sab.id::text AS id,
    sab.created_at,
    sab.product_id,
    sab.branch_id,
    sab.from_uom_id           AS uom_id,
    'BREAK_OUT'               AS movement_type,
    -sab.qty_broken           AS qty_change,
    'BREAK-' || sab.id::text  AS reference_number,
    sab.id::text AS reference_id,
    NULL::integer             AS actor_id,
    NULL::integer             AS unit_price,
    NULL::integer             AS cogs,
    NULL::text                AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.stock_auto_breaks sab

  UNION ALL

  -- BREAK_IN (satuan kecil bertambah)
  SELECT
    'BRKIN_' || sab.id::text AS id,
    sab.created_at,
    sab.product_id,
    sab.branch_id,
    sab.to_uom_id            AS uom_id,
    'BREAK_IN'               AS movement_type,
    sab.qty_gained           AS qty_change,
    'BREAK-' || sab.id::text AS reference_number,
    sab.id::text AS reference_id,
    NULL::integer            AS actor_id,
    NULL::integer            AS unit_price,
    NULL::integer            AS cogs,
    NULL::text               AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.stock_auto_breaks sab

  UNION ALL

  -- RETURN_IN
  SELECT
    'RET_' || ri.id::text AS id,
    r.created_at,
    ri.product_id,
    r.branch_id,
    ri.uom_id,
    'RETURN_IN'           AS movement_type,
    ri.qty                AS qty_change,
    r.return_number       AS reference_number,
    r.id::text AS reference_id,
    r.processed_by_id     AS actor_id,
    ri.unit_price,
    ri.cogs,
    r.reason              AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.return_items ri
  JOIN petshop.returns r ON r.id = ri.return_id
  WHERE NOT EXISTS (SELECT 1 FROM petshop.internal_returns ir WHERE ir.sale_return_id = r.id)
    AND NOT EXISTS (SELECT 1 FROM petshop.transaction_items sti WHERE sti.id = ri.transaction_item_id AND sti.is_service)

  UNION ALL

  -- RETURN_CANCEL_OUT — retur pelanggan yang dibatalkan: stok yang dulu masuk dipotong lagi
  -- (ReturService.cancelReturn). Baris RETURN_IN-nya tetap ada, ini pembaliknya pada jam batal.
  -- Retur nota milik Retur Internal disaring: pembaliknya sudah INTERNAL_RETURN_CANCEL_OUT.
  SELECT
    'RETC_' || ri.id::text AS id,
    r.cancelled_at        AS created_at,
    ri.product_id,
    r.branch_id,
    ri.uom_id,
    'RETURN_CANCEL_OUT'   AS movement_type,
    -ri.qty               AS qty_change,
    r.return_number       AS reference_number,
    r.id::text AS reference_id,
    r.cancelled_by_id     AS actor_id,
    ri.unit_price,
    ri.cogs,
    'Batal retur — ' || COALESCE(r.cancel_reason, '') AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.return_items ri
  JOIN petshop.returns r ON r.id = ri.return_id
  WHERE r.cancelled_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM petshop.internal_returns ir WHERE ir.sale_return_id = r.id)
    AND NOT EXISTS (SELECT 1 FROM petshop.transaction_items sti WHERE sti.id = ri.transaction_item_id AND sti.is_service)

  UNION ALL

  -- TRANSFER_OUT (stok keluar dari cabang pengirim saat dikirim).
  -- Jam masih perkiraan: tidak ada kolom shipped_at, updated_at ikut berubah
  -- saat IBT diterima. Lihat SO13 di backlog.
  -- IBT yang dijual via Bulk Sale (converted_transaction_id) disaring: stoknya sudah
  -- dipotong & dicatat di cabang SALE_OUT di atas, pengiriman cuma menandai qty_shipped
  -- tanpa memotong stok lagi (guard di internal-transfers/[id]/status). Tanpa saringan
  -- ini barang yang sama tercatat keluar dua kali.
  SELECT
    'IBTOUT_' || iti.id::text                          AS id,
    ibt.updated_at                                     AS created_at,
    iti.product_id,
    ibt.source_branch_id                               AS branch_id,
    iti.uom_id,
    'TRANSFER_OUT'                                     AS movement_type,
    -iti.qty_shipped                                   AS qty_change,
    ibt.ibt_number                                     AS reference_number,
    ibt.id::text AS reference_id,
    COALESCE(ibt.approved_by_id, ibt.requested_by_id)  AS actor_id,
    iti.cost_price_at_transfer                         AS unit_price,
    iti.cost_price_at_transfer                         AS cogs,
    concat_ws(' | ', ibt.notes,
      (SELECT 'Defisit bypass: ' || SUM(sf.qty_short)::text || ' satuan dasar'
       FROM petshop.stock_shortfalls sf WHERE sf.source_type = 'TRANSFER' AND sf.source_transfer_item_id = iti.id HAVING SUM(sf.qty_short) > 0)) AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.inter_branch_transfer_items iti
  JOIN petshop.inter_branch_transfers ibt ON ibt.id = iti.transfer_id
  WHERE iti.qty_shipped > 0
    AND ibt.converted_transaction_id IS NULL

  UNION ALL

  -- TRANSFER_IN (stok masuk ke cabang penerima saat diterima)
  SELECT
    'IBTIN_' || iti.id::text                            AS id,
    COALESCE(ibt.received_at, ibt.updated_at)           AS created_at,
    iti.product_id,
    ibt.destination_branch_id                           AS branch_id,
    iti.uom_id,
    'TRANSFER_IN'                                       AS movement_type,
    iti.qty_received                                    AS qty_change,
    ibt.ibt_number                                      AS reference_number,
    ibt.id::text AS reference_id,
    COALESCE(ibt.received_by_id, ibt.approved_by_id, ibt.requested_by_id) AS actor_id,
    iti.cost_price_at_transfer                          AS unit_price,
    iti.cost_price_at_transfer                          AS cogs,
    iti.receive_notes                                   AS notes,
    NULL::varchar AS product_name_snapshot,
    NULL::varchar AS product_sku_snapshot
  FROM petshop.inter_branch_transfer_items iti
  JOIN petshop.inter_branch_transfers ibt ON ibt.id = iti.transfer_id
  WHERE iti.qty_received > 0
`

// Produk boleh dihapus: `transaction_items.product_id` ber-`onDelete: 'set null'`, dan
// baris itu menyimpan snapshot nama/SKU justru untuk kasus ini. Tanpa fallback ke snapshot
// (dan dengan INNER JOIN ke products), mutasi produk terhapus lenyap dari Mutasi Stok
// padahal stoknya benar-benar terpotong.
const PRODUCT_NAME_EXPR = sql`COALESCE(p.name, sm.product_name_snapshot, 'Produk Dihapus')`
const PRODUCT_SKU_EXPR = sql`COALESCE(p.sku, sm.product_sku_snapshot)`

/**
 * Filter pencarian produk. Disediakan di sini — bukan dirakit pemanggil — supaya
 * pencarian ikut menemukan produk yang sudah dihapus lewat snapshot-nya.
 */
export function productSearchFilter(q: string) {
  const like = `%${q}%`
  return sql`(${PRODUCT_NAME_EXPR} ILIKE ${like} OR ${PRODUCT_SKU_EXPR} ILIKE ${like})`
}

/**
 * Filter rentang tanggal WIB (inklusif). Kolom waktu bertipe `timestamp` tanpa zona dan
 * berisi UTC; string ber-offset seperti '2026-09-01T00:00:00+07:00' dibuang offset-nya
 * saat di-cast ke `timestamp`, sehingga batas harinya diam-diam jadi hari UTC
 * (07:00–06:59 WIB). Batasnya dihitung di Postgres dan kolomnya dibiarkan polos
 * supaya indeks waktu tetap terpakai.
 */
export function wibDateRangeFilters(startDate?: string, endDate?: string) {
  const filters: ReturnType<typeof sql>[] = []
  if (startDate) {
    filters.push(sql`sm.created_at >= ((${startDate}::date)::timestamp AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'UTC'`)
  }
  if (endDate) {
    filters.push(sql`sm.created_at < ((${endDate}::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'UTC'`)
  }
  return filters
}

export function buildStockLedgerQuery(filters: ReturnType<typeof sql>[]) {
  const whereSQL =
    filters.length > 0 ? sql`WHERE ${sql.join(filters, sql` AND `)}` : sql``

  // Nama pihak lawan dicari di luar halaman (≤ LIMIT baris) supaya subquery-nya tidak
  // dijalankan untuk seluruh buku besar sebelum diurutkan.
  return sql`
    WITH sm AS (${stockLedgerUnion}),
    pg AS (
    SELECT
      sm.id,
      sm.reference_id,
      sm.created_at,
      sm.movement_type,
      sm.qty_change,
      sm.reference_number,
      sm.unit_price,
      sm.cogs,
      sm.notes,
      ${PRODUCT_NAME_EXPR}  AS product_name,
      ${PRODUCT_SKU_EXPR}   AS product_sku,
      b.name        AS branch_name,
      u.code        AS uom_code,
      COALESCE(usr.name, 'Sistem') AS actor_name
    FROM sm
    LEFT JOIN petshop.products p ON p.id = sm.product_id
    JOIN petshop.branches b ON b.id = sm.branch_id
    JOIN petshop.units_of_measure u ON u.id = sm.uom_id
    LEFT JOIN petshop.users usr ON usr.id = sm.actor_id
    ${whereSQL}
    ORDER BY sm.created_at DESC
    LIMIT ${STOCK_LEDGER_LIMIT}
    )
    SELECT pg.*, ${counterpartyNameSql(sql`pg`)} AS counterparty_name
    FROM pg
    ORDER BY pg.created_at DESC
  `
}

export function mapStockLogRow(row: Record<string, unknown>): StockLogEntry {
  return {
    id: String(row.id),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
    movementType: String(row.movement_type),
    qtyChange: Number(row.qty_change),
    referenceNumber: String(row.reference_number ?? '-'),
    unitPrice: row.unit_price != null ? Number(row.unit_price) : null,
    cogs: row.cogs != null ? Number(row.cogs) : null,
    notes: row.notes != null ? String(row.notes) : null,
    productName: String(row.product_name),
    productSku: row.product_sku != null ? String(row.product_sku) : null,
    branchName: String(row.branch_name),
    uomCode: String(row.uom_code),
    actorName: String(row.actor_name),
    counterparty: resolveCounterparty(
      String(row.id),
      row.counterparty_name != null ? String(row.counterparty_name) : null,
    ),
    link: resolveLedgerLink(
      String(row.id),
      row.reference_id != null ? String(row.reference_id) : null,
      String(row.reference_number ?? '-'),
    ),
  }
}

export async function fetchStockLedger(
  filters: ReturnType<typeof sql>[],
): Promise<StockLogEntry[]> {
  const rows = (await db.execute(
    buildStockLedgerQuery(filters),
  )) as Record<string, unknown>[]
  return rows.map(mapStockLogRow)
}
