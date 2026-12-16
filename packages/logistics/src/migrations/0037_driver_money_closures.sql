-- Cegah pelunasan dobel uang driver (spec docs/work/specs/2026-12-16-kunci-piutang-lewat-driver-design.md).
-- 1) bo_driver_money + first_recorded_at: koreksi cara bayar membuat baris baru dengan jam baru, sedangkan Back Office harus tahu
--    pembayaran kasir mana yang dibuat sesudah driver PERTAMA kali mencatat uang toko itu. Kolom lain tidak berubah.
CREATE OR REPLACE VIEW logistics.bo_driver_money AS
  SELECT 'TRUCK'::text AS source, p.id AS payment_id, t.id AS trip_id, t.number AS trip_number, t.status AS trip_status,
    (t.status = 'DONE') AS trip_done, t.finished_at AS trip_finished_at, v.destination_name AS store,
    NULL::integer AS kasir_branch_id, p.customer_id, p.method, p.bill_amount, p.received_amount,
    p.proof_photo_file_id AS proof_file_id, NULL::integer AS stop_id, p.recorded_at,
    (SELECT c.employee_id FROM logistics.trip_crew c
      WHERE c.trip_id = t.id AND c.role = 'DRIVER' AND c.removed_at IS NULL ORDER BY c.id LIMIT 1) AS carrier_employee_id,
    COALESCE((SELECT array_agg(c.employee_id ORDER BY c.role DESC, c.id) FROM logistics.trip_crew c
      WHERE c.trip_id = t.id AND c.removed_at IS NULL), '{}'::integer[]) AS crew_employee_ids,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('transactionId', b.transaction_id, 'number', n.number, 'bill', b.bill_amount,
        'branchId', n.origin_branch_id) ORDER BY b.transaction_id)
      FROM logistics.visit_note_bills b JOIN logistics.delivery_notes n ON n.id = b.note_id
      WHERE b.visit_id = p.visit_id AND b.bill_amount > 0), '[]'::jsonb) AS notes,
    NULL::timestamptz AS branch_cash_received_at, NULL::integer AS branch_cash_receiver_employee_id,
    (SELECT min(f.recorded_at) FROM logistics.visit_payments f WHERE f.visit_id = p.visit_id) AS first_recorded_at
  FROM logistics.visit_payments p
  JOIN logistics.trips t ON t.id = p.trip_id
  JOIN logistics.trip_visits v ON v.id = p.visit_id
  WHERE p.replaced_at IS NULL AND p.method IN ('CASH', 'TRANSFER', 'PARTIAL') AND t.status IN ('RUNNING', 'DONE')
    AND (p.recorded_at AT TIME ZONE 'Asia/Jakarta')::date
      >= COALESCE((SELECT g.go_live_on FROM logistics.config g WHERE g.id = 1), DATE '2000-01-01')
  UNION ALL
  SELECT 'SELF'::text, p.id, t.id, t.number, t.status, (t.status IN ('DONE', 'CLOSED')), COALESCE(t.returned_at, t.closed_at),
    x.destination_name, t.kasir_branch_id, p.customer_id, p.method, p.bill_amount, p.received_amount,
    p.proof_photo_file_id, p.stop_id, p.recorded_at, t.employee_id, ARRAY[t.employee_id],
    jsonb_build_array(jsonb_build_object('transactionId', p.transaction_id, 'number', x.trx_number, 'bill', p.bill_amount,
      'branchId', t.kasir_branch_id)),
    t.cash_received_at, t.cash_received_by_employee_id,
    (SELECT min(f.recorded_at) FROM logistics.self_trip_payments f WHERE f.stop_id = p.stop_id)
  FROM logistics.self_trip_payments p
  JOIN logistics.self_trips t ON t.id = p.trip_id
  JOIN logistics.self_trip_stops x ON x.id = p.stop_id
  WHERE p.replaced_at IS NULL AND p.method IN ('CASH', 'TRANSFER', 'PARTIAL')
    AND (p.recorded_at AT TIME ZONE 'Asia/Jakarta')::date
      >= COALESCE((SELECT g.go_live_on FROM logistics.config g WHERE g.id = 1), DATE '2000-01-01');
--> statement-breakpoint
-- 2) Bagian catatan driver yang ditutup di Back Office tanpa baris penerimaan sejenis (dibayar lewat kasir, transfer tidak masuk, cara
--    bayar salah). HRIS memakainya untuk mengunci koreksi cara bayar dan menghitung "Belum diterima Finance". TO_OLD_NOTE tidak
--    ikut: uangnya tetap tunai dan sudah terbaca di pos_driver_money_lines.
CREATE VIEW logistics.pos_driver_money_closures AS
  SELECT m.id, m.source, m.payment_id, m.transaction_id, m.kind, m.amount
  FROM petshop.driver_money_active_marks m
  WHERE m.amount > 0 AND m.kind <> 'TO_OLD_NOTE';
--> statement-breakpoint
CREATE TRIGGER pos_driver_money_closures_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON logistics.pos_driver_money_closures
  FOR EACH ROW EXECUTE FUNCTION logistics.reject_pos_view_write();
