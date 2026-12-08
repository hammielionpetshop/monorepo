-- Posisi Akhir Bulan, lanjutan uji owner 2026-12-09 (spec docs/work/specs/2026-12-08-posisi-akhir-bulan-design.md §Lanjutan).
-- 1) Jumlah stok ditulis dalam satuan besar saat dicatat (mis. "66 BAL"), supaya catatan lama tetap benar
--    walau isi per satuan produk diganti kemudian. Kosong = catatan sebelum kolom ini ada.
ALTER TABLE "petshop"."month_end_position_stocks" ADD COLUMN IF NOT EXISTS "qty_display" varchar(160);
--> statement-breakpoint
-- 2) Pembatalan catatan MANUAL (salah tekan/coba-coba). Catatan aslinya tetap ada & terlihat (dicoret);
--    pembatalan dicatat di tabel sendiri, juga tidak bisa diubah/dihapus. Catatan otomatis tidak bisa dibatalkan.
CREATE TABLE IF NOT EXISTS "petshop"."month_end_position_cancellations" (
  "id" serial PRIMARY KEY,
  "position_id" integer NOT NULL REFERENCES "petshop"."month_end_positions"("id"),
  "cancelled_at" timestamp NOT NULL DEFAULT now(),
  "cancelled_by" integer NOT NULL REFERENCES "petshop"."users"("id"),
  "reason" text NOT NULL,
  CONSTRAINT "month_end_position_cancellations_reason" CHECK (btrim("reason") <> ''),
  CONSTRAINT "month_end_position_cancellations_unique" UNIQUE ("position_id")
);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "petshop"."guard_month_end_position_cancel"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT "kind" FROM "petshop"."month_end_positions" WHERE "id" = NEW."position_id") IS DISTINCT FROM 'MANUAL' THEN
    RAISE EXCEPTION 'Hanya catatan Posisi manual yang bisa dibatalkan';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "month_end_position_cancellations_manual" ON "petshop"."month_end_position_cancellations";
--> statement-breakpoint
CREATE TRIGGER "month_end_position_cancellations_manual" BEFORE INSERT ON "petshop"."month_end_position_cancellations"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_month_end_position_cancel"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "month_end_position_cancellations_guard" ON "petshop"."month_end_position_cancellations";
--> statement-breakpoint
CREATE TRIGGER "month_end_position_cancellations_guard" BEFORE UPDATE OR DELETE ON "petshop"."month_end_position_cancellations"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_month_end_position"();
