-- Batalkan pembayaran Hutang Supplier (spec docs/work/specs/2026-12-30-batal-bayar-supplier-design.md).
-- Pembayaran tidak dihapus: ditandai Batal dan tidak dihitung lagi (pola Arus Kas F2-4). Hanya menambah kolom.
ALTER TABLE "petshop"."supplier_payable_payments"
  ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp,
  ADD COLUMN IF NOT EXISTS "cancelled_by_id" integer REFERENCES "petshop"."users"("id"),
  ADD COLUMN IF NOT EXISTS "cancel_reason" text;
--> statement-breakpoint
ALTER TABLE "petshop"."supplier_payable_payments" DROP CONSTRAINT IF EXISTS "supplier_payable_payments_cancel";
--> statement-breakpoint
ALTER TABLE "petshop"."supplier_payable_payments" ADD CONSTRAINT "supplier_payable_payments_cancel" CHECK (
  ("cancelled_at" IS NULL AND "cancelled_by_id" IS NULL AND "cancel_reason" IS NULL)
  OR ("cancelled_at" IS NOT NULL AND "cancelled_by_id" IS NOT NULL AND btrim(coalesce("cancel_reason", '')) <> '')
);
--> statement-breakpoint
-- Pembatalan tidak bisa dicabut; uang yang keluar di bulan yang sudah ditutup Finance tidak bisa dibatalkan (HM001).
CREATE OR REPLACE FUNCTION "petshop"."guard_supplier_payment_cancel"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  paid_on date := (OLD."paid_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  IF OLD."cancelled_at" IS NOT NULL THEN
    RAISE EXCEPTION 'Pembayaran supplier yang sudah dibatalkan tidak boleh diubah';
  END IF;
  IF NEW."cancelled_at" IS NOT NULL AND OLD."money_place_id" IS NOT NULL AND "petshop"."month_is_closed"(paid_on) THEN
    PERFORM "petshop"."raise_month_closed"(paid_on);
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "supplier_payable_payments_cancel_guard" ON "petshop"."supplier_payable_payments";
--> statement-breakpoint
CREATE TRIGGER "supplier_payable_payments_cancel_guard" BEFORE UPDATE ON "petshop"."supplier_payable_payments"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_supplier_payment_cancel"();
--> statement-breakpoint
INSERT INTO "petshop"."permissions" ("code", "name", "description")
VALUES ('payable.supplier_payment_cancel', 'Batalkan Pembayaran Supplier', 'Membatalkan pembayaran hutang supplier yang salah catat, dengan alasan')
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint
INSERT INTO "petshop"."role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "petshop"."roles" r
CROSS JOIN "petshop"."permissions" p
WHERE p."code" = 'payable.supplier_payment_cancel' AND r."name" IN ('OWNER', 'GM')
ON CONFLICT DO NOTHING;
