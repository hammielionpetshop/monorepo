-- Putihkan sisa piutang pelanggan jadi beban (Tahap 3, spec docs/work/specs/2026-12-04-putihkan-piutang-design.md).
-- customer_debts.written_off_amount menyimpan bagian yang diputihkan; invarian baru:
-- remaining_amount = total_amount - paid_amount - written_off_amount. Nota yang tertutup karena diputihkan tetap
-- berstatus 'PAID' supaya semua pembaca lama (laporan, kasir, view HRIS logistics) memperlakukannya tertutup.
-- Buku customer_debt_write_offs tidak boleh dihapus; pembatalan lewat voided_* beralasan.
ALTER TABLE "petshop"."customer_debts" ADD COLUMN IF NOT EXISTS "written_off_amount" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."customer_debts" ADD CONSTRAINT "customer_debts_written_off_nonnegative" CHECK ("written_off_amount" >= 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "petshop"."customer_debt_write_offs" (
  "id" serial PRIMARY KEY,
  "debt_id" integer NOT NULL REFERENCES "petshop"."customer_debts"("id"),
  "customer_id" integer NOT NULL REFERENCES "petshop"."customers"("id"),
  "branch_id" integer REFERENCES "petshop"."branches"("id"),
  "kind" varchar(12) NOT NULL,
  "amount" integer NOT NULL,
  "reason" text NOT NULL,
  "return_id" uuid REFERENCES "petshop"."returns"("id"),
  "created_by" integer REFERENCES "petshop"."users"("id"),
  "created_at" timestamp DEFAULT now() NOT NULL,
  "voided_at" timestamp,
  "voided_by" integer REFERENCES "petshop"."users"("id"),
  "void_reason" text,
  CONSTRAINT "customer_debt_write_offs_kind_valid" CHECK ("kind" IN ('WRITE_OFF', 'RETURN')),
  CONSTRAINT "customer_debt_write_offs_amount_sign" CHECK (("kind" = 'WRITE_OFF' AND "amount" > 0) OR ("kind" = 'RETURN' AND "amount" < 0)),
  CONSTRAINT "customer_debt_write_offs_return_ref" CHECK (("kind" = 'RETURN') = ("return_id" IS NOT NULL)),
  CONSTRAINT "customer_debt_write_offs_reason" CHECK (btrim("reason") <> ''),
  CONSTRAINT "customer_debt_write_offs_voided" CHECK (("voided_at" IS NULL) = ("void_reason" IS NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_debt_write_offs_debt" ON "petshop"."customer_debt_write_offs" ("debt_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_debt_write_offs_customer_branch" ON "petshop"."customer_debt_write_offs" ("customer_id", "branch_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_debt_write_offs_return" ON "petshop"."customer_debt_write_offs" ("return_id");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "petshop"."reject_customer_debt_write_off_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Catatan pemutihan piutang tidak boleh dihapus; batalkan dengan alasan';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "customer_debt_write_offs_no_delete" ON "petshop"."customer_debt_write_offs";
--> statement-breakpoint
CREATE TRIGGER "customer_debt_write_offs_no_delete" BEFORE DELETE ON "petshop"."customer_debt_write_offs"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."reject_customer_debt_write_off_delete"();
