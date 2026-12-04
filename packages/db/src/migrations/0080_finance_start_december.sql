-- Finance mulai Desember (keputusan owner 2026-12-04): data uang November tidak valid; uang dihitung fisik
-- 4 Des 17.00 WIB, jadi saldo awal Tempat Uang = awal hari 5 Des 2026 dan Tutup Bulan mulai Desember 2026.
-- Spec docs/work/specs/2026-12-04-finance-start-december-design.md. Di produksi & staging kedua tabel masih kosong
-- (diperiksa 2026-12-04). NOT VALID: baris lama (mis. sisa tes di DB lokal) tidak diperiksa ulang dan tidak boleh
-- diubah/dihapus; batasan tetap berlaku untuk setiap baris baru.
ALTER TABLE "petshop"."money_place_opening_balances" DROP CONSTRAINT IF EXISTS "money_place_opening_balances_as_of";
--> statement-breakpoint
ALTER TABLE "petshop"."money_place_opening_balances" ALTER COLUMN "as_of" SET DEFAULT '2026-12-05';
--> statement-breakpoint
ALTER TABLE "petshop"."money_place_opening_balances"
  ADD CONSTRAINT "money_place_opening_balances_as_of" CHECK ("as_of" = DATE '2026-12-05') NOT VALID;
--> statement-breakpoint
ALTER TABLE "petshop"."month_closings" DROP CONSTRAINT IF EXISTS "month_closings_month";
--> statement-breakpoint
ALTER TABLE "petshop"."month_closings"
  ADD CONSTRAINT "month_closings_month" CHECK (extract(day FROM "month") = 1 AND "month" >= DATE '2026-12-01') NOT VALID;
--> statement-breakpoint
-- Sama dengan 0070, hanya bulan pertama yang boleh ditutup tanpa bulan sebelumnya berganti ke Desember 2026.
CREATE OR REPLACE FUNCTION "petshop"."guard_month_closing"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  this_month date := date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Tutup bulan tidak boleh diubah atau dihapus (tidak ada buka kembali)';
  END IF;
  IF NEW."month" >= this_month THEN
    RAISE EXCEPTION 'Bulan berjalan belum bisa ditutup; tunggu sampai bulannya lewat';
  END IF;
  IF NEW."month" > DATE '2026-12-01'
     AND NOT "petshop"."month_is_closed"((NEW."month" - interval '1 month')::date) THEN
    RAISE EXCEPTION 'Tutup bulan harus berurutan; tutup dulu bulan sebelumnya';
  END IF;
  RETURN NEW;
END;
$$;
