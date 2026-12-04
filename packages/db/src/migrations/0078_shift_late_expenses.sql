-- Pengeluaran Susulan (multi laci Tahap 0, spec docs/work/specs/2026-12-04-multi-laci-design.md).
-- Pengeluaran yang lupa dicatat kasir boleh diajukan untuk shift yang sudah tutup. Disetujui OWNER/GM →
-- baris baru di shift_expenses (bertanda late_expense_id) dan kas sistem shift dikurangi; angka saat settle
-- disalin ke shifts.settled_cash_expected. Pengajuan tidak pernah dihapus (trigger), hanya berubah status.
CREATE TABLE IF NOT EXISTS "petshop"."shift_late_expenses" (
  "id" serial PRIMARY KEY,
  "shift_id" integer NOT NULL REFERENCES "petshop"."shifts"("id"),
  "cashier_id" integer NOT NULL REFERENCES "petshop"."users"("id"),
  "category_id" integer REFERENCES "petshop"."expense_categories"("id"),
  "category_custom" varchar(100),
  "amount" integer NOT NULL,
  "note" text NOT NULL,
  "proof_image" text,
  "status" varchar(12) DEFAULT 'PENDING' NOT NULL,
  "requested_by" integer NOT NULL REFERENCES "petshop"."users"("id"),
  "requested_at" timestamp DEFAULT now() NOT NULL,
  "decided_by" integer REFERENCES "petshop"."users"("id"),
  "decided_at" timestamp,
  "decision_reason" text,
  "shift_expense_id" integer REFERENCES "petshop"."shift_expenses"("id"),
  "cancelled_by" integer REFERENCES "petshop"."users"("id"),
  "cancelled_at" timestamp,
  "cancel_reason" text,
  CONSTRAINT "shift_late_expenses_status_valid" CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  CONSTRAINT "shift_late_expenses_amount_positive" CHECK ("amount" > 0),
  CONSTRAINT "shift_late_expenses_category_present" CHECK ("category_id" IS NOT NULL OR "category_custom" IS NOT NULL),
  CONSTRAINT "shift_late_expenses_decided" CHECK (("status" = 'PENDING' AND "decided_at" IS NULL) OR ("status" IN ('APPROVED', 'REJECTED') AND "decided_at" IS NOT NULL) OR "status" = 'CANCELLED'),
  -- Dibatalkan sesudah disetujui: baris shift_expenses-nya dihapus (kas sistem dikembalikan), tautan dikosongkan.
  CONSTRAINT "shift_late_expenses_approved_expense" CHECK (("status" = 'APPROVED') = ("shift_expense_id" IS NOT NULL)),
  CONSTRAINT "shift_late_expenses_rejected_reason" CHECK ("status" <> 'REJECTED' OR "decision_reason" IS NOT NULL),
  CONSTRAINT "shift_late_expenses_cancelled" CHECK (("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL AND "cancel_reason" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shift_late_expenses_shift" ON "petshop"."shift_late_expenses" ("shift_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shift_late_expenses_pending" ON "petshop"."shift_late_expenses" ("status") WHERE "status" = 'PENDING';
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "petshop"."reject_shift_late_expense_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Pengeluaran Susulan tidak boleh dihapus; batalkan dengan alasan';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "shift_late_expenses_no_delete" ON "petshop"."shift_late_expenses";
--> statement-breakpoint
CREATE TRIGGER "shift_late_expenses_no_delete" BEFORE DELETE ON "petshop"."shift_late_expenses"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."reject_shift_late_expense_delete"();
--> statement-breakpoint
ALTER TABLE "petshop"."shift_expenses" ADD COLUMN IF NOT EXISTS "late_expense_id" integer REFERENCES "petshop"."shift_late_expenses"("id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_shift_expenses_late_expense" ON "petshop"."shift_expenses" ("late_expense_id") WHERE "late_expense_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."shifts" ADD COLUMN IF NOT EXISTS "settled_cash_expected" integer;
--> statement-breakpoint
INSERT INTO "petshop"."permissions" ("code", "name", "description")
VALUES ('shift.late_expense.request', 'Ajukan Pengeluaran Susulan', 'Mengajukan pengeluaran kasir yang lupa dicatat untuk shift yang sudah tutup (diputuskan Owner/GM)')
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint
INSERT INTO "petshop"."role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "petshop"."roles" r
CROSS JOIN "petshop"."permissions" p
WHERE p."code" = 'shift.late_expense.request' AND r."name" IN ('OWNER', 'GM', 'MANAGER', 'FINANCE')
ON CONFLICT DO NOTHING;
