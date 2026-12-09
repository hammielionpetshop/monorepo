ALTER TABLE "logistics"."visit_report_items" ADD COLUMN "note_kind" text;--> statement-breakpoint
ALTER TABLE "logistics"."visit_report_items" ADD COLUMN "note_item_id" integer;--> statement-breakpoint
ALTER TABLE "logistics"."visit_report_items" ADD COLUMN "product_id" integer;--> statement-breakpoint
ALTER TABLE "logistics"."visit_report_items" ADD CONSTRAINT "visit_report_items_source" CHECK (("logistics"."visit_report_items"."note_kind" is null) = ("logistics"."visit_report_items"."note_item_id" is null) and ("logistics"."visit_report_items"."note_kind" is null or "logistics"."visit_report_items"."note_kind" in ('SALE', 'TRANSFER')));--> statement-breakpoint
-- Logistik Tahap 4 (owner 2026-12-09): isi nota kasir / PO Internal untuk pilihan barang laporan kejadian driver. Baca saja;
-- kolom view = kontrak, ubah dengan migrasi baru. Hanya barang (produk BARANG), tanpa jasa/ongkir. Jumlah PO Internal =
-- jumlah dikirim bila sudah dikirim, selain itu jumlah diminta.
CREATE VIEW logistics.pos_note_items AS
  SELECT 'SALE'::text AS kind, ti.transaction_id AS doc_id, ti.id AS item_id, ti.product_id,
    COALESCE(NULLIF(btrim(ti.product_name), ''), p.name)::text AS name, ti.qty AS quantity, left(u.name, 20)::text AS unit
  FROM petshop.transaction_items ti
  JOIN petshop.products p ON p.id = ti.product_id
  JOIN petshop.units_of_measure u ON u.id = ti.uom_id
  WHERE p.product_kind = 'BARANG' AND ti.qty > 0
  UNION ALL
  SELECT 'TRANSFER'::text, it.transfer_id, it.id, it.product_id, p.name::text,
    CASE WHEN it.qty_shipped > 0 THEN it.qty_shipped ELSE it.qty_requested END, left(u.name, 20)::text
  FROM petshop.inter_branch_transfer_items it
  JOIN petshop.products p ON p.id = it.product_id
  JOIN petshop.units_of_measure u ON u.id = it.uom_id
  WHERE CASE WHEN it.qty_shipped > 0 THEN it.qty_shipped ELSE it.qty_requested END > 0;
--> statement-breakpoint
CREATE TRIGGER pos_note_items_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON logistics.pos_note_items
  FOR EACH ROW EXECUTE FUNCTION logistics.reject_pos_view_write();
