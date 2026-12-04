-- Multi laci Tahap 1 (spec docs/work/specs/2026-12-04-multi-laci-design.md).
-- Satu cabang boleh punya dua laci kasir (slot 1 & 2) di Tempat Uang; tiap shift menempel ke satu laci.
-- Selama cabang masih 1 laci, perilaku sama seperti sebelumnya: semua shift (lama & baru) ada di laci slot 1.

-- 1) Laci punya nomor slot. Laci yang sudah ada = slot 1.
ALTER TABLE "petshop"."money_places" ADD COLUMN IF NOT EXISTS "drawer_slot" smallint;
--> statement-breakpoint
UPDATE "petshop"."money_places" SET "drawer_slot" = 1 WHERE "kind" = 'DRAWER' AND "drawer_slot" IS NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."money_places" ADD CONSTRAINT "money_places_drawer_slot" CHECK (
  ("kind" = 'DRAWER' AND "drawer_slot" IN (1, 2)) OR ("kind" <> 'DRAWER' AND "drawer_slot" IS NULL)
);
--> statement-breakpoint
-- Laci yang dibuat tanpa nomor slot (kode/tes lama) dianggap laci 1 — sama seperti aturan "satu laci per cabang" sebelumnya.
CREATE OR REPLACE FUNCTION "petshop"."money_place_default_drawer_slot"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."kind" = 'DRAWER' AND NEW."drawer_slot" IS NULL THEN
    NEW."drawer_slot" := 1;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "money_places_default_drawer_slot" BEFORE INSERT ON "petshop"."money_places"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."money_place_default_drawer_slot"();
--> statement-breakpoint
DROP INDEX IF EXISTS "petshop"."uq_money_places_drawer_branch";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_money_places_drawer_branch_slot" ON "petshop"."money_places" ("branch_id", "drawer_slot") WHERE "kind" = 'DRAWER';
--> statement-breakpoint

-- 2) Pengaturan laci per cabang. Laci uang Backoffice (pelunasan & penjualan grosir dari Backoffice)
--    tidak boleh menunjuk laci yang tidak dipakai.
ALTER TABLE "petshop"."branches" ADD COLUMN IF NOT EXISTS "drawer_count" smallint DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."branches" ADD COLUMN IF NOT EXISTS "backoffice_drawer_slot" smallint DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."branches" ADD CONSTRAINT "branches_drawer_count" CHECK ("drawer_count" IN (1, 2));
--> statement-breakpoint
ALTER TABLE "petshop"."branches" ADD CONSTRAINT "branches_backoffice_drawer_slot" CHECK ("backoffice_drawer_slot" BETWEEN 1 AND "drawer_count");
--> statement-breakpoint

-- 3) Laci otomatis: cabang baru dapat laci slot 1. Saat cabang diganti nama, laci yang masih memakai
--    nama bawaan (Laci Kasir/Retail/Reseller <cabang>) ikut berganti; nama buatan sendiri tidak disentuh.
CREATE OR REPLACE FUNCTION "petshop"."sync_branch_drawer"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO "petshop"."money_places" ("name", "kind", "branch_id", "held_by", "drawer_slot")
    VALUES ('Laci Kasir ' || NEW."name", 'DRAWER', NEW."id", 'STORE', 1)
    ON CONFLICT DO NOTHING;
  ELSIF NEW."name" IS DISTINCT FROM OLD."name" THEN
    UPDATE "petshop"."money_places"
    SET "name" = split_part("name", ' ', 1) || ' ' || split_part("name", ' ', 2) || ' ' || NEW."name", "updated_at" = now()
    WHERE "branch_id" = NEW."id" AND "kind" = 'DRAWER'
      AND "name" IN ('Laci Kasir ' || OLD."name", 'Laci Retail ' || OLD."name", 'Laci Reseller ' || OLD."name");
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint

-- 4) Shift menempel ke laci. Shift lama diisi laci slot 1 cabangnya.
ALTER TABLE "petshop"."shifts" ADD COLUMN IF NOT EXISTS "money_place_id" integer REFERENCES "petshop"."money_places"("id");
--> statement-breakpoint
UPDATE "petshop"."shifts" s SET "money_place_id" = m."id"
FROM "petshop"."money_places" m
WHERE s."money_place_id" IS NULL AND m."branch_id" = s."branch_id" AND m."kind" = 'DRAWER' AND m."drawer_slot" = 1;
--> statement-breakpoint
-- Penjaga: shift tanpa laci (kode lama saat pergantian versi) → laci slot 1 cabangnya;
-- laci harus laci kasir milik cabang shift itu.
CREATE OR REPLACE FUNCTION "petshop"."shift_drawer_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."money_place_id" IS NULL THEN
    SELECT m."id" INTO NEW."money_place_id" FROM "petshop"."money_places" m
    WHERE m."branch_id" = NEW."branch_id" AND m."kind" = 'DRAWER' AND m."drawer_slot" = 1;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "petshop"."money_places" m
    WHERE m."id" = NEW."money_place_id" AND m."kind" = 'DRAWER' AND m."branch_id" = NEW."branch_id"
  ) THEN
    RAISE EXCEPTION 'Laci shift harus laci kasir cabang yang sama';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "shifts_drawer_guard" BEFORE INSERT OR UPDATE OF "money_place_id", "branch_id" ON "petshop"."shifts"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."shift_drawer_guard"();
--> statement-breakpoint
ALTER TABLE "petshop"."shifts" ALTER COLUMN "money_place_id" SET NOT NULL;
--> statement-breakpoint
-- Satu shift berjalan per laci (dulu "satu per cabang" hanya dijaga kode).
CREATE UNIQUE INDEX IF NOT EXISTS "uq_shifts_open_per_drawer" ON "petshop"."shifts" ("money_place_id") WHERE "status" = 'OPEN';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_shifts_money_place" ON "petshop"."shifts" ("money_place_id", "opened_at");
