-- Penjaga Produk + SO Bulanan tahap SO-5 (spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md §11):
-- Tugas Hitung Bantuan gudang + Bonus Hitung SO (jenis Buku Bonus SO_HELP). Hanya menambah tabel/kolom; data lama tidak diubah.
CREATE TABLE "hris"."stock_help_task_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"period_id" integer NOT NULL,
	"pos_product_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."stock_help_task_moves" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"from_employee_id" integer NOT NULL,
	"to_employee_id" integer NOT NULL,
	"by_role" text NOT NULL,
	"reason" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_help_task_moves_role" CHECK ("hris"."stock_help_task_moves"."by_role" in ('GUARD', 'OFFICE')),
	CONSTRAINT "stock_help_task_moves_reason" CHECK (btrim("hris"."stock_help_task_moves"."reason") <> '')
);
--> statement-breakpoint
CREATE TABLE "hris"."stock_help_tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"period_id" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"guard_employee_id" integer NOT NULL,
	"helper_employee_id" integer NOT NULL,
	"bonus_amount" integer NOT NULL,
	"status" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"done_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	CONSTRAINT "stock_help_tasks_status" CHECK ("hris"."stock_help_tasks"."status" in ('OPEN', 'DONE', 'CANCELLED')),
	CONSTRAINT "stock_help_tasks_amount" CHECK ("hris"."stock_help_tasks"."bonus_amount" >= 0),
	CONSTRAINT "stock_help_tasks_not_self" CHECK ("hris"."stock_help_tasks"."helper_employee_id" <> "hris"."stock_help_tasks"."guard_employee_id"),
	CONSTRAINT "stock_help_tasks_done" CHECK (("hris"."stock_help_tasks"."status" = 'DONE') = ("hris"."stock_help_tasks"."done_at" is not null)),
	CONSTRAINT "stock_help_tasks_cancelled" CHECK (("hris"."stock_help_tasks"."status" = 'CANCELLED') = ("hris"."stock_help_tasks"."cancelled_at" is not null and btrim(coalesce("hris"."stock_help_tasks"."cancel_reason", '')) <> ''))
);
--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" DROP CONSTRAINT "bonus_entries_kind";--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD COLUMN "stock_help_task_id" integer;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_task_items" ADD CONSTRAINT "stock_help_task_items_task_id_stock_help_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."stock_help_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_task_items" ADD CONSTRAINT "stock_help_task_items_period_id_stock_count_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "hris"."stock_count_periods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_task_moves" ADD CONSTRAINT "stock_help_task_moves_task_id_stock_help_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."stock_help_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_task_moves" ADD CONSTRAINT "stock_help_task_moves_from_employee_id_employees_id_fk" FOREIGN KEY ("from_employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_task_moves" ADD CONSTRAINT "stock_help_task_moves_to_employee_id_employees_id_fk" FOREIGN KEY ("to_employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_tasks" ADD CONSTRAINT "stock_help_tasks_period_id_stock_count_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "hris"."stock_count_periods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_tasks" ADD CONSTRAINT "stock_help_tasks_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_tasks" ADD CONSTRAINT "stock_help_tasks_guard_employee_id_employees_id_fk" FOREIGN KEY ("guard_employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_help_tasks" ADD CONSTRAINT "stock_help_tasks_helper_employee_id_employees_id_fk" FOREIGN KEY ("helper_employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_help_task_items_task_product_uq" ON "hris"."stock_help_task_items" USING btree ("task_id","pos_product_id");--> statement-breakpoint
CREATE INDEX "stock_help_task_items_period_idx" ON "hris"."stock_help_task_items" USING btree ("period_id","pos_product_id");--> statement-breakpoint
CREATE INDEX "stock_help_task_moves_task_idx" ON "hris"."stock_help_task_moves" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "stock_help_tasks_period_idx" ON "hris"."stock_help_tasks" USING btree ("period_id","status");--> statement-breakpoint
CREATE INDEX "stock_help_tasks_helper_idx" ON "hris"."stock_help_tasks" USING btree ("helper_employee_id","status");--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_stock_help_task_id_stock_help_tasks_id_fk" FOREIGN KEY ("stock_help_task_id") REFERENCES "hris"."stock_help_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_stock_help_task" CHECK (("hris"."bonus_entries"."kind" = 'SO_HELP') = ("hris"."bonus_entries"."stock_help_task_id" is not null));--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_kind" CHECK ("hris"."bonus_entries"."kind" in ('GROOMING', 'DELIVERY', 'TYPED', 'MEASURED', 'PROMO', 'SO_HELP'));
--> statement-breakpoint
-- Ditulis tangan: riwayat ganti helper hanya bertambah.
CREATE TRIGGER "stock_help_task_moves_no_delete" BEFORE DELETE ON "hris"."stock_help_task_moves" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE TRIGGER "stock_help_task_moves_no_update" BEFORE UPDATE ON "hris"."stock_help_task_moves" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE TRIGGER "stock_help_tasks_no_delete" BEFORE DELETE ON "hris"."stock_help_tasks" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE TRIGGER "stock_help_task_items_no_delete" BEFORE DELETE ON "hris"."stock_help_task_items" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
-- Isi awal (owner 2026-12-03, G2 & K13): bonus per tugas Rp0 = mati sampai owner mengisi; minimal 20 barang per tugas.
INSERT INTO hris.setting_values (key, value, effective_from, status, reason) VALUES
  ('payroll.so_help_bonus', '0'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal SO Bulanan SO-5 (K13, Rp0 = mati sampai diisi)'),
  ('payroll.so_help_min_items', '20'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal SO Bulanan SO-5 (keputusan owner G2)');
