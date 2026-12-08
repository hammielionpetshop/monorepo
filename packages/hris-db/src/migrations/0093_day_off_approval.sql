-- Libur Menunggu ACC (spec docs/work/specs/2026-12-08-hris-libur-acc-design.md): ACC kantor per libur.
-- Hanya menambah kolom; libur lama tetap berlaku dan berstatus Menunggu ACC (kolom kosong).
ALTER TABLE "hris"."day_off_picks" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hris"."day_off_picks" ADD COLUMN "approved_by_account_id" integer;--> statement-breakpoint
ALTER TABLE "hris"."day_off_picks" ADD CONSTRAINT "day_off_picks_approved_pair" CHECK (("approved_at" is null) = ("approved_by_account_id" is null));
