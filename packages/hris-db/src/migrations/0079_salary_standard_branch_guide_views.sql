-- Gaji Standar per cabang + Buku Panduan Pengaturan (owner 3 Des 2026). Baris Gaji Standar lama tetap = bawaan semua
-- cabang (branch_id kosong); tidak ada data diubah. guide_views = tanda pop-up panduan sudah dibaca per akun.
CREATE TABLE "hris"."guide_views" (
	"account_id" integer NOT NULL,
	"guide_key" text NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "hris"."salary_standards_one_per_date";--> statement-breakpoint
ALTER TABLE "hris"."salary_standards" ADD COLUMN "branch_id" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "guide_views_account_key" ON "hris"."guide_views" USING btree ("account_id","guide_key");--> statement-breakpoint
ALTER TABLE "hris"."salary_standards" ADD CONSTRAINT "salary_standards_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "salary_standards_branch_one_per_date" ON "hris"."salary_standards" USING btree ("kind","branch_id","effective_from") WHERE "hris"."salary_standards"."cancelled_at" is null and "hris"."salary_standards"."branch_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "salary_standards_one_per_date" ON "hris"."salary_standards" USING btree ("kind","effective_from") WHERE "hris"."salary_standards"."cancelled_at" is null and "hris"."salary_standards"."branch_id" is null;