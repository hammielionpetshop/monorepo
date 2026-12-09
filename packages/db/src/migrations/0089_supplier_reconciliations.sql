-- Cocokkan Hutang Supplier (Tahap 2 Cek Akhir Bulan, spec docs/work/specs/2026-12-09-cocokkan-hutang-design.md).
-- Hanya MENAMBAH tabel: hutang (supplier_payables) dan pembayarannya tidak diubah oleh fitur ini.
-- Catatan pencocokan tidak bisa diubah/dihapus; salah = Batalkan beralasan (tabel pembatalan sendiri).
CREATE TABLE IF NOT EXISTS "petshop"."supplier_reconciliations" (
  "id" serial PRIMARY KEY,
  "supplier_id" integer NOT NULL REFERENCES "petshop"."suppliers"("id"),
  "branch_id" integer NOT NULL REFERENCES "petshop"."branches"("id"),
  "as_of_date" date NOT NULL,
  "supplier_balance" bigint NOT NULL,
  "system_balance" bigint NOT NULL,
  "difference" bigint NOT NULL,
  "status" varchar(10) NOT NULL,
  "note" text,
  "proof_photo_url" text,
  "checklist_used" boolean NOT NULL DEFAULT false,
  "created_by" integer NOT NULL REFERENCES "petshop"."users"("id"),
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "supplier_reconciliations_difference" CHECK ("difference" = "system_balance" - "supplier_balance"),
  CONSTRAINT "supplier_reconciliations_status" CHECK (
    ("status" = 'MATCHED' AND "difference" = 0) OR ("status" = 'DIFFERENT' AND "difference" <> 0)
  ),
  CONSTRAINT "supplier_reconciliations_note" CHECK ("status" = 'MATCHED' OR btrim(coalesce("note", '')) <> '')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "supplier_reconciliations_pair_idx"
  ON "petshop"."supplier_reconciliations" ("supplier_id", "branch_id", "as_of_date");
--> statement-breakpoint
-- Nota yang masih terbuka per tanggal pencocokan (salinan saat dicatat) + centang "ada di rekap supplier".
CREATE TABLE IF NOT EXISTS "petshop"."supplier_reconciliation_items" (
  "id" serial PRIMARY KEY,
  "reconciliation_id" integer NOT NULL REFERENCES "petshop"."supplier_reconciliations"("id"),
  "payable_id" integer NOT NULL REFERENCES "petshop"."supplier_payables"("id"),
  "po_number" varchar(100) NOT NULL,
  "invoice_number" varchar(100),
  "outstanding" bigint NOT NULL,
  "in_supplier_recap" boolean NOT NULL DEFAULT false,
  CONSTRAINT "supplier_reconciliation_items_unique" UNIQUE ("reconciliation_id", "payable_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "petshop"."supplier_reconciliation_cancellations" (
  "id" serial PRIMARY KEY,
  "reconciliation_id" integer NOT NULL REFERENCES "petshop"."supplier_reconciliations"("id"),
  "cancelled_at" timestamp NOT NULL DEFAULT now(),
  "cancelled_by" integer NOT NULL REFERENCES "petshop"."users"("id"),
  "reason" text NOT NULL,
  CONSTRAINT "supplier_reconciliation_cancellations_reason" CHECK (length(btrim("reason")) >= 5),
  CONSTRAINT "supplier_reconciliation_cancellations_unique" UNIQUE ("reconciliation_id")
);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "petshop"."guard_supplier_reconciliation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Catatan Cocokkan Hutang tidak bisa diubah atau dihapus — gunakan Batalkan';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "supplier_reconciliations_guard" ON "petshop"."supplier_reconciliations";
--> statement-breakpoint
CREATE TRIGGER "supplier_reconciliations_guard" BEFORE UPDATE OR DELETE ON "petshop"."supplier_reconciliations"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_supplier_reconciliation"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "supplier_reconciliation_items_guard" ON "petshop"."supplier_reconciliation_items";
--> statement-breakpoint
CREATE TRIGGER "supplier_reconciliation_items_guard" BEFORE UPDATE OR DELETE ON "petshop"."supplier_reconciliation_items"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_supplier_reconciliation"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "supplier_reconciliation_cancellations_guard" ON "petshop"."supplier_reconciliation_cancellations";
--> statement-breakpoint
CREATE TRIGGER "supplier_reconciliation_cancellations_guard" BEFORE UPDATE OR DELETE ON "petshop"."supplier_reconciliation_cancellations"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_supplier_reconciliation"();
--> statement-breakpoint
-- Hak baru: Cocokkan Hutang Supplier (Owner & GM). Dipakai juga untuk saklar matikan/nyalakan fitur.
INSERT INTO "petshop"."permissions" ("code", "name", "description")
VALUES ('payable.reconcile', 'Cocokkan Hutang Supplier', 'Mencocokkan sisa hutang supplier dengan rekap dari supplier, membatalkan catatan cocok, dan menyalakan/mematikan fitur ini')
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint
INSERT INTO "petshop"."role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "petshop"."roles" r
CROSS JOIN "petshop"."permissions" p
WHERE p."code" = 'payable.reconcile' AND r."name" IN ('OWNER', 'GM')
ON CONFLICT DO NOTHING;
