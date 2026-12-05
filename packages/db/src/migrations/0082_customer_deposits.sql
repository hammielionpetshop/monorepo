-- Deposit Pelanggan Tahap 4a (spec docs/work/specs/2026-12-05-deposit-pelanggan-design.md).
-- Buku saldo titipan pelanggan per cabang. Nama tabel sengaja bukan "deposit" saja karena kata itu sudah
-- dipakai untuk setoran kasir (cash_deposits, noncash_verifications).
-- Saldo = SUM(amount) baris yang tidak dibatalkan, per (customer_id, branch_id).
-- TOPUP (amount > 0) = uang nyata masuk (lebih bayar / isi deposit) — ikut laci shift, verifikasi non-tunai, Finance.
-- Jenis pemakaian (Tahap 4b) dan pengembalian (4c) ditambah di migrasi berikutnya.
-- Buku tidak boleh dihapus; pembatalan lewat voided_* beralasan.
CREATE TABLE IF NOT EXISTS "petshop"."customer_deposit_entries" (
  "id" serial PRIMARY KEY,
  "customer_id" integer NOT NULL REFERENCES "petshop"."customers"("id"),
  "branch_id" integer NOT NULL REFERENCES "petshop"."branches"("id"),
  "kind" varchar(12) NOT NULL,
  "amount" integer NOT NULL,
  "payment_method_id" integer REFERENCES "petshop"."payment_methods"("id"),
  "shift_id" integer REFERENCES "petshop"."shifts"("id"),
  "proof_photo_url" text,
  "note" varchar(255),
  "created_by" integer REFERENCES "petshop"."users"("id"),
  "created_at" timestamp DEFAULT now() NOT NULL,
  "voided_at" timestamp,
  "voided_by" integer REFERENCES "petshop"."users"("id"),
  "void_reason" text,
  CONSTRAINT "customer_deposit_entries_kind_valid" CHECK ("kind" IN ('TOPUP')),
  CONSTRAINT "customer_deposit_entries_topup" CHECK ("kind" <> 'TOPUP' OR ("amount" > 0 AND "payment_method_id" IS NOT NULL)),
  CONSTRAINT "customer_deposit_entries_voided" CHECK (("voided_at" IS NULL) = ("void_reason" IS NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_deposit_entries_customer_branch" ON "petshop"."customer_deposit_entries" ("customer_id", "branch_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_deposit_entries_shift" ON "petshop"."customer_deposit_entries" ("shift_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_deposit_entries_branch_created" ON "petshop"."customer_deposit_entries" ("branch_id", "created_at");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "petshop"."reject_customer_deposit_entry_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Catatan deposit pelanggan tidak boleh dihapus; batalkan dengan alasan';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "customer_deposit_entries_no_delete" ON "petshop"."customer_deposit_entries";
--> statement-breakpoint
CREATE TRIGGER "customer_deposit_entries_no_delete" BEFORE DELETE ON "petshop"."customer_deposit_entries"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."reject_customer_deposit_entry_delete"();
