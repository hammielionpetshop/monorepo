-- Uang driver Tahap 2: titip bayar nota lama (spec docs/work/specs/2026-12-16-kunci-piutang-lewat-driver-design.md §Tahap 2).
-- 1) Titipan toko yang dibawa awak truk untuk Back Office › Setoran › Uang Driver. Titipan yang sudah diperiksa lewat cara lama
--    (Logistik › Titipan Toko) tidak ikut: pencatatannya di kasir tetap diselesaikan di Perlu dicatat di kasir.
CREATE VIEW logistics.bo_store_deposits AS
  SELECT d.id AS deposit_id, d.customer_id, d.amount, d.created_at AS recorded_at, t.id AS trip_id, t.number AS trip_number,
    (t.status = 'DONE') AS trip_done, t.finished_at AS trip_finished_at, v.destination_name AS store,
    (SELECT c.employee_id FROM logistics.trip_crew c
      WHERE c.trip_id = t.id AND c.role = 'DRIVER' AND c.removed_at IS NULL ORDER BY c.id LIMIT 1) AS carrier_employee_id,
    COALESCE((SELECT array_agg(DISTINCT n.origin_branch_id) FROM logistics.trip_visit_notes l
      JOIN logistics.delivery_notes n ON n.id = l.note_id WHERE l.visit_id = d.visit_id), '{}'::integer[]) AS branch_ids
  FROM logistics.store_deposits d
  JOIN logistics.trips t ON t.id = d.trip_id
  JOIN logistics.trip_visits v ON v.id = d.visit_id
  WHERE d.kind = 'IN' AND d.checked_at IS NULL AND t.status IN ('RUNNING', 'DONE');
--> statement-breakpoint
CREATE TRIGGER bo_store_deposits_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON logistics.bo_store_deposits
  FOR EACH ROW EXECUTE FUNCTION logistics.reject_pos_view_write();
--> statement-breakpoint
-- 2) Penerimaan titipan yang berlaku di Back Office, untuk halaman Titipan Toko. Titipan salah catat terbaca di
--    pos_driver_money_closures (source DEPOSIT), kurang serahnya di pos_driver_money_lines (source DEPOSIT).
CREATE VIEW logistics.pos_store_deposit_receipts AS
  SELECT r.payment_id AS deposit_id, r.receipt_number, r.expected_amount, r.received_amount, (r.created_at AT TIME ZONE 'UTC') AS created_at
  FROM petshop.driver_money_receipts r
  WHERE r.source = 'DEPOSIT' AND r.status = 'ACTIVE';
--> statement-breakpoint
CREATE TRIGGER pos_store_deposit_receipts_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON logistics.pos_store_deposit_receipts
  FOR EACH ROW EXECUTE FUNCTION logistics.reject_pos_view_write();
