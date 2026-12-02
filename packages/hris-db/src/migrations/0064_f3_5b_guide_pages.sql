CREATE TABLE "hris"."guide_images" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"uploaded_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."guide_page_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"page_id" integer NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"audience_position_ids" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"blocks" jsonb NOT NULL,
	"note" text,
	"created_by_account_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guide_page_versions_title_not_blank" CHECK (btrim("hris"."guide_page_versions"."title") <> ''),
	CONSTRAINT "guide_page_versions_blocks_array" CHECK (jsonb_typeof("hris"."guide_page_versions"."blocks") = 'array')
);
--> statement-breakpoint
CREATE TABLE "hris"."guide_pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"sort_order" integer NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"builtin" text,
	"current_version" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guide_pages_version_or_builtin" CHECK (("hris"."guide_pages"."builtin" is null) = ("hris"."guide_pages"."current_version" is not null))
);
--> statement-breakpoint
ALTER TABLE "hris"."guide_images" ADD CONSTRAINT "guide_images_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "hris"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."guide_page_versions" ADD CONSTRAINT "guide_page_versions_page_id_guide_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "hris"."guide_pages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "guide_page_versions_page_version_uq" ON "hris"."guide_page_versions" USING btree ("page_id","version");--> statement-breakpoint
CREATE INDEX "guide_pages_sort_idx" ON "hris"."guide_pages" USING btree ("sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "guide_pages_builtin_uq" ON "hris"."guide_pages" USING btree ("builtin") WHERE "hris"."guide_pages"."builtin" is not null;--> statement-breakpoint
-- Ditulis tangan: versi panduan tidak pernah diubah atau dihapus (spec F3-5 §3.1); "Kembalikan" membuat versi baru.
CREATE OR REPLACE FUNCTION "hris"."guard_guide_page_version_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Versi panduan tidak boleh diubah atau dihapus; simpan sebagai versi baru.';
END $$;
--> statement-breakpoint
CREATE TRIGGER "guide_page_versions_guard" BEFORE UPDATE OR DELETE ON "hris"."guide_page_versions"
  FOR EACH ROW EXECUTE FUNCTION "hris"."guard_guide_page_version_change"();
--> statement-breakpoint
-- Halaman tetap Aturan Potongan dan Bonus masuk daftar Panduan Karyawan (spec F3-5 §3.2); isinya tetap dihitung dari Pengaturan.
INSERT INTO "hris"."guide_pages" ("sort_order", "hidden", "builtin", "current_version") VALUES (1, false, 'deduction_rules', NULL);
--> statement-breakpoint
-- Isi awal hak (spec F3-5 §3.1): HR dan Admin HR ubah panduan. Pemilik/GM dari full_access.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'guide.manage', 'ALL'::hris.access_scope
FROM hris.positions p
WHERE lower(p.name) IN ('hr', 'admin hr') AND NOT p.full_access
ON CONFLICT DO NOTHING;
