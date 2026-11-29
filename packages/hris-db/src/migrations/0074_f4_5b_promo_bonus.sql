CREATE TABLE "hris"."promo_achievements" (
	"id" serial PRIMARY KEY NOT NULL,
	"promo_product_id" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"period_start" date NOT NULL,
	"target_pcs" integer NOT NULL,
	"approved_pcs" integer NOT NULL,
	"met" boolean NOT NULL,
	"rate_met" integer NOT NULL,
	"rate_unmet" integer NOT NULL,
	"rate_used" integer NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_achievements_period" CHECK (extract(day from "hris"."promo_achievements"."period_start") = 26),
	CONSTRAINT "promo_achievements_pcs" CHECK ("hris"."promo_achievements"."target_pcs" > 0 and "hris"."promo_achievements"."approved_pcs" >= 0),
	CONSTRAINT "promo_achievements_met" CHECK ("hris"."promo_achievements"."met" = ("hris"."promo_achievements"."approved_pcs" >= "hris"."promo_achievements"."target_pcs")),
	CONSTRAINT "promo_achievements_rate" CHECK ("hris"."promo_achievements"."rate_used" = (case when "hris"."promo_achievements"."met" then "hris"."promo_achievements"."rate_met" else "hris"."promo_achievements"."rate_unmet" end))
);
--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" DROP CONSTRAINT "bonus_entries_kind";--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD COLUMN "promo_report_id" integer;--> statement-breakpoint
ALTER TABLE "hris"."promo_achievements" ADD CONSTRAINT "promo_achievements_promo_product_id_promo_products_id_fk" FOREIGN KEY ("promo_product_id") REFERENCES "hris"."promo_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_achievements" ADD CONSTRAINT "promo_achievements_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "promo_achievements_uq" ON "hris"."promo_achievements" USING btree ("promo_product_id","branch_id","period_start");--> statement-breakpoint
CREATE INDEX "promo_achievements_period_idx" ON "hris"."promo_achievements" USING btree ("period_start","branch_id");--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_promo_report_id_promo_sales_reports_id_fk" FOREIGN KEY ("promo_report_id") REFERENCES "hris"."promo_sales_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_promo_report" CHECK (("hris"."bonus_entries"."kind" = 'PROMO') = ("hris"."bonus_entries"."promo_report_id" is not null));--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_kind" CHECK ("hris"."bonus_entries"."kind" in ('GROOMING', 'DELIVERY', 'TYPED', 'MEASURED', 'PROMO'));--> statement-breakpoint
-- Ditulis tangan (spec F4-5 §7, KIN-70): capaian promo yang dipastikan tidak dihapus dan tidak diubah.
CREATE TRIGGER "promo_achievements_no_delete" BEFORE DELETE ON "hris"."promo_achievements" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE TRIGGER "promo_achievements_no_truncate" BEFORE TRUNCATE ON "hris"."promo_achievements" FOR EACH STATEMENT EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE TRIGGER "promo_achievements_no_update" BEFORE UPDATE ON "hris"."promo_achievements" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
-- Ukuran rapor Penjualan promo menyala (spec F4-5 §7 "Rapor & perkiraan").
UPDATE "hris"."performance_measures" SET "state" = 'ACTIVE', "waiting_note" = NULL WHERE "code" = 'PROMO';
