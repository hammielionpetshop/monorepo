CREATE TABLE "hris"."criteria_groups" (
	"id" serial PRIMARY KEY NOT NULL,
	"position_id" integer NOT NULL,
	"branch_id" integer,
	"from_period" date NOT NULL,
	"reason" text,
	"announcement_draft_id" integer,
	"stopped_from_period" date,
	"stopped_by_account_id" integer,
	"stop_reason" text,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "criteria_groups_from_26" CHECK (extract(day from "hris"."criteria_groups"."from_period") = 26),
	CONSTRAINT "criteria_groups_stop_26" CHECK ("hris"."criteria_groups"."stopped_from_period" is null or extract(day from "hris"."criteria_groups"."stopped_from_period") = 26),
	CONSTRAINT "criteria_groups_stop_after" CHECK ("hris"."criteria_groups"."stopped_from_period" is null or "hris"."criteria_groups"."stopped_from_period" > "hris"."criteria_groups"."from_period"),
	CONSTRAINT "criteria_groups_stop_complete" CHECK (("hris"."criteria_groups"."stopped_from_period" is null) = ("hris"."criteria_groups"."stopped_by_account_id" is null))
);
--> statement-breakpoint
CREATE TABLE "hris"."criteria_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_id" integer NOT NULL,
	"measure_code" text NOT NULL,
	"weight" smallint NOT NULL,
	CONSTRAINT "criteria_items_weight" CHECK ("hris"."criteria_items"."weight" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "hris"."performance_measures" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"formula" text NOT NULL,
	"raw_fields" text NOT NULL,
	"source" text NOT NULL,
	"state" text NOT NULL,
	"waiting_note" text,
	"sort_order" smallint NOT NULL,
	CONSTRAINT "performance_measures_state" CHECK ("hris"."performance_measures"."state" in ('ACTIVE', 'WAITING'))
);
--> statement-breakpoint
CREATE TABLE "hris"."sales_targets" (
	"id" serial PRIMARY KEY NOT NULL,
	"branch_id" integer NOT NULL,
	"period_start" date NOT NULL,
	"amount" bigint NOT NULL,
	"reason" text,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_targets_amount" CHECK ("hris"."sales_targets"."amount" > 0),
	CONSTRAINT "sales_targets_period_26" CHECK (extract(day from "hris"."sales_targets"."period_start") = 26)
);
--> statement-breakpoint
CREATE TABLE "hris"."task_report_marks" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"in_report" boolean NOT NULL,
	"from_period" date NOT NULL,
	"reason" text,
	"by_account_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_report_marks_period_26" CHECK (extract(day from "hris"."task_report_marks"."from_period") = 26)
);
--> statement-breakpoint
ALTER TABLE "hris"."criteria_groups" ADD CONSTRAINT "criteria_groups_position_id_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "hris"."positions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."criteria_groups" ADD CONSTRAINT "criteria_groups_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."criteria_items" ADD CONSTRAINT "criteria_items_group_id_criteria_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "hris"."criteria_groups"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."criteria_items" ADD CONSTRAINT "criteria_items_measure_code_performance_measures_code_fk" FOREIGN KEY ("measure_code") REFERENCES "hris"."performance_measures"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."sales_targets" ADD CONSTRAINT "sales_targets_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_report_marks" ADD CONSTRAINT "task_report_marks_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "criteria_groups_position_idx" ON "hris"."criteria_groups" USING btree ("position_id","branch_id","from_period");--> statement-breakpoint
CREATE UNIQUE INDEX "criteria_items_group_measure_uq" ON "hris"."criteria_items" USING btree ("group_id","measure_code");--> statement-breakpoint
CREATE INDEX "sales_targets_branch_period_idx" ON "hris"."sales_targets" USING btree ("branch_id","period_start");--> statement-breakpoint
CREATE INDEX "task_report_marks_task_idx" ON "hris"."task_report_marks" USING btree ("task_id","from_period");
--> statement-breakpoint
-- Ditulis tangan (spec F4-3 §2): tidak ada yang dihapus; isi kriteria, target, dan tanda masuk rapor tidak diubah.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['performance_measures', 'criteria_groups', 'criteria_items', 'sales_targets', 'task_report_marks'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['criteria_items', 'sales_targets', 'task_report_marks'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Kelompok kriteria hanya boleh dihentikan sekali (atau ditautkan ke draf Papan); identitasnya tidak berubah.
CREATE OR REPLACE FUNCTION "hris"."guard_criteria_group_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.position_id, NEW.branch_id, NEW.from_period, NEW.reason, NEW.created_by_account_id, NEW.created_at)
     IS DISTINCT FROM (OLD.position_id, OLD.branch_id, OLD.from_period, OLD.reason, OLD.created_by_account_id, OLD.created_at) THEN
    RAISE EXCEPTION 'Isi kelompok kriteria tidak boleh diubah; buat kelompok baru.';
  END IF;
  IF OLD.stopped_from_period IS NOT NULL AND (NEW.stopped_from_period, NEW.stopped_by_account_id, NEW.stop_reason)
     IS DISTINCT FROM (OLD.stopped_from_period, OLD.stopped_by_account_id, OLD.stop_reason) THEN
    RAISE EXCEPTION 'Kelompok kriteria yang sudah dinonaktifkan tidak bisa diubah.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "criteria_groups_guard" BEFORE UPDATE ON "hris"."criteria_groups" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_criteria_group_change"();
--> statement-breakpoint
-- Jumlah bobot satu kelompok harus 100 (KIN-06), diperiksa di akhir transaksi.
CREATE OR REPLACE FUNCTION "hris"."check_criteria_weights"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  total integer;
BEGIN
  SELECT coalesce(sum(weight), 0) INTO total FROM hris.criteria_items WHERE group_id = NEW.group_id;
  IF total <> 100 THEN
    RAISE EXCEPTION 'Jumlah bobot kelompok kriteria harus 100 (sekarang %).', total;
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "criteria_items_weight_sum" AFTER INSERT ON "hris"."criteria_items"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "hris"."check_criteria_weights"();
--> statement-breakpoint
-- Daftar Ukuran (KIN-04, 52; spec F4-3 §3).
INSERT INTO hris.performance_measures (code, name, formula, raw_fields, source, state, waiting_note, sort_order) VALUES
  ('ATTENDANCE', 'Kehadiran', 'Hari hadir dibagi hari kerja wajib. Hari kerja wajib = hari hadir, izin, sakit, cuti, dan alpha, dikurangi cuti, sakit bersurat dokter, dan izin duka. Izin, sakit tanpa surat, dan alpha mengurangi nilai.', 'hadir, izin, sakit bersurat dan tanpa surat, cuti, izin duka, alpha, belum ditentukan, hari kerja wajib', 'Kehadiran (status hari, sama dengan slip)', 'ACTIVE', NULL, 1),
  ('PUNCTUAL', 'Tepat waktu', 'Hari hadir tanpa telat dibagi hari hadir. Telat = masuk melewati toleransi telat Kehadiran; telat yang dimaafkan lewat penjelasan dihitung tepat waktu.', 'hari telat, menit telat, telat dimaafkan', 'Kehadiran (toleransi telat, KEH-22)', 'ACTIVE', NULL, 2),
  ('ROUTINE_TASKS', 'Tugas rutin dikerjakan', 'Jatah tugas rutin yang dikerjakan dibagi seluruh jatah, hanya tugas yang masuk rapor pada periode itu. Laporan tidak sah tidak dihitung.', 'jatah, dikerjakan, gugur, per tugas', 'Tugas (fungsi jatah, KIN-42)', 'ACTIVE', NULL, 3),
  ('DISPLAY', 'Kerapian display', 'Jatah rak yang dirapikan sesuai jadwal dibagi seluruh jatah rak orang itu sebagai penanggung jawab. Laporan tidak sah tidak dihitung.', 'jatah rak, dirapikan, gugur, per rak', 'Tugas › Daftar Rak (KIN-43)', 'ACTIVE', NULL, 4),
  ('CASHIER_ACCURACY', 'Ketelitian kasir', 'Shift tanpa selisih dibagi shift yang orang itu ikut tutup (bagian kasnya lebih dari nol). Minus maupun lebih = berselisih; Ditiadakan dan dalam toleransi = tanpa selisih; shift tak wajar tidak dihitung.', 'shift, shift berselisih, jumlah minus, jumlah lebih, shift tak wajar', 'Gaji › Minus Kas (dari shift kasir POS)', 'ACTIVE', NULL, 5),
  ('SALES_TARGET', 'Target omzet', 'Omzet bersih cabang (penjualan nota selesai dikurangi retur dan revisi harga beli internal, sama dengan Laporan Laba Rugi Back Office) dibagi target cabang periode itu, paling tinggi 100%.', 'omzet, target', 'Kasir POS (dibaca langsung) + Target Omzet Cabang', 'ACTIVE', NULL, 6),
  ('PROMO', 'Penjualan promo', 'Pcs penjualan promo yang disetujui dibagi target cabang, rata-rata per produk.', 'pcs per produk, target per produk', 'Penjualan Promo', 'WAITING', 'Menyala di langkah F4-5 Penjualan Promo.', 7);
--> statement-breakpoint
-- Tanda masuk rapor yang sudah ada menjadi baris awal, berlaku mulai periode tugas itu mulai.
INSERT INTO hris.task_report_marks (task_id, in_report, from_period, reason, by_account_id)
SELECT t.id, true,
  (CASE WHEN extract(day from t.starts_on) >= 26 THEN date_trunc('month', t.starts_on) ELSE date_trunc('month', t.starts_on) - interval '1 month' END + interval '25 days')::date,
  'Tanda masuk rapor sebelum F4-3', NULL
FROM hris.tasks t WHERE t.in_report AND t.kind <> 'ONCE';
--> statement-breakpoint
-- Omzet harian per cabang kasir (spec F4-3 §2): rumus sama dengan BO › Laporan Laba Rugi (getProfitLossReport),
-- seperti salinan web Finance (loadSales). Jam kasir `timestamp` UTC tanpa zona.
CREATE VIEW hris.pos_branch_daily_sales AS
  SELECT kasir_branch_id, sale_on, sum(sales)::bigint AS sales, sum(returns)::bigint AS returns, sum(revision)::bigint AS revision
  FROM (
    SELECT t.branch_id AS kasir_branch_id, (t.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date AS sale_on,
      t.payable_amount::bigint AS sales, 0::bigint AS returns, 0::bigint AS revision
    FROM petshop.transactions t WHERE t.status = 'COMPLETED'
    UNION ALL
    SELECT t.branch_id, (r.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date, 0, ri.refund_amount::bigint, 0
    FROM petshop.return_items ri
    JOIN petshop.returns r ON r.id = ri.return_id
    JOIN petshop.transactions t ON t.id = r.transaction_id
    WHERE r.cancelled_at IS NULL AND t.status = 'COMPLETED'
    UNION ALL
    SELECT ir.sender_branch_id, (ir.resolved_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date, 0, 0, ir.total_value::bigint
    FROM petshop.internal_returns ir
    WHERE ir.kind = 'REVISI_HARGA' AND ir.status = 'APPROVED'
    UNION ALL
    SELECT ir.sender_branch_id, (ir.resolved_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date, 0, 0,
      (iri.line_value - iri.qty * ibti.cost_price_at_transfer)::bigint
    FROM petshop.internal_return_items iri
    JOIN petshop.internal_returns ir ON ir.id = iri.internal_return_id
    JOIN petshop.inter_branch_transfer_items ibti ON ibti.id = iri.transfer_item_id
    WHERE ir.kind = 'BARANG_DIKEMBALIKAN' AND ir.status = 'APPROVED' AND iri.line_value <> iri.qty * ibti.cost_price_at_transfer
  ) x
  GROUP BY kasir_branch_id, sale_on;
--> statement-breakpoint
-- Isi awal hak (spec F4-3 §2, KIN-48). Pemilik/GM dari full_access; Finance tidak diberi apa pun.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'performance.self.view', 'SELF'::hris.access_scope
FROM hris.positions p WHERE NOT p.full_access AND lower(p.name) <> 'finance'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, g.action, g.scope::hris.access_scope
FROM hris.positions p
JOIN (VALUES
  ('hr', 'performance.report.view', 'ALL'), ('hr', 'performance.criteria.manage', 'ALL'),
  ('kepala toko', 'performance.report.view', 'BRANCH'), ('kepala gudang', 'performance.report.view', 'BRANCH')
) AS g(position_name, action, scope) ON lower(p.name) = g.position_name
WHERE NOT p.full_access
ON CONFLICT DO NOTHING;
