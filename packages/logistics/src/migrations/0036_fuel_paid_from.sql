-- Bensin "Dibayar dari" (owner 2026-12-14, spec docs/work/specs/2026-12-14-bensin-dibayar-dari-design.md): pengisian bensin
-- menyebut Tempat Uang Back Office (petshop.money_places), sehingga Finance mengurangi saldonya. Catatan lama tetap kosong
-- ("belum jelas masuk ke uang mana"); catatan baru diwajibkan di layanan HRIS. `filled_on` = tanggal bayar.
ALTER TABLE "logistics"."fuel_fills" ADD COLUMN IF NOT EXISTS "money_place_id" integer;
--> statement-breakpoint
-- Kolom view = kontrak: hanya menambah di ujung.
CREATE OR REPLACE VIEW logistics.fuel_expenses AS
  SELECT f.id, f.filled_on, f.vehicle_id, v.name AS vehicle_name, v.plate AS vehicle_plate, f.driver_employee_id, f.amount,
    f.receipt_file_id, f.charge_branch_id, (f.request_id IS NOT NULL) AS with_request, f.request_id, f.no_request_reason,
    f.correction_of_id, f.recorded_by_account_id, f.recorded_at, f.money_place_id
  FROM logistics.fuel_fills f JOIN logistics.vehicles v ON v.id = f.vehicle_id
  WHERE f.replaced_at IS NULL AND f.voided_at IS NULL;
--> statement-breakpoint
-- Bulan yang sudah dikunci di Finance (Kunci Bulan): HRIS menolak mencatat, mengubah, atau membatalkan bensin di bulan itu.
CREATE OR REPLACE VIEW logistics.pos_closed_months AS SELECT c.month FROM petshop.month_closings c;
