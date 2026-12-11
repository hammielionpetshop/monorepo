-- Uang Driver di Back Office › Setoran (spec 2026-12-11-uang-driver-setoran, tahap 1 baca-saja).
-- Satu baris per cara bayar beruang yang berlaku (Lunas cash / Transfer / Bayar sebagian) dari trip truk dan
-- antar sendiri, sejak tanggal mulai pakai Logistik (`logistics.config.go_live_on`; kosong = semua).
-- Foto bukti transfer dibuka di web Logistik/HRIS (proof_file_id; antar sendiri juga stop_id).
-- Nota & tagihan per nota ada di `notes` (jsonb: transactionId, number, bill, branchId = cabang kasir nota).
-- Pembawa uang: driver trip truk (kenek tidak) atau PJ antar sendiri. Trip belum Selesai ikut tampil (`trip_done`
-- false) supaya Finance melihatnya terkunci. Orang hanya sebagai id karyawan HRIS: view ini sengaja tidak membaca
-- schema hris, karena di database baru migrasi logistics berjalan sebelum hris. Back Office membaca nama lewat
-- izin kolom (id, name) di roles.sql. Kolom view = kontrak Back Office; ubah hanya lewat migrasi baru.
-- Dimiliki pemilik migrasi, jadi bo_app cukup diberi SELECT pada view ini, tanpa akses tabel logistics.
CREATE VIEW logistics.bo_driver_money AS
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
    NULL::timestamptz AS branch_cash_received_at, NULL::integer AS branch_cash_receiver_employee_id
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
    t.cash_received_at, t.cash_received_by_employee_id
  FROM logistics.self_trip_payments p
  JOIN logistics.self_trips t ON t.id = p.trip_id
  JOIN logistics.self_trip_stops x ON x.id = p.stop_id
  WHERE p.replaced_at IS NULL AND p.method IN ('CASH', 'TRANSFER', 'PARTIAL')
    AND (p.recorded_at AT TIME ZONE 'Asia/Jakarta')::date
      >= COALESCE((SELECT g.go_live_on FROM logistics.config g WHERE g.id = 1), DATE '2000-01-01');
--> statement-breakpoint
CREATE TRIGGER bo_driver_money_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON logistics.bo_driver_money
  FOR EACH ROW EXECUTE FUNCTION logistics.reject_pos_view_write();
--> statement-breakpoint
-- Uang Driver tahap 4: HRIS membaca penerimaan BO yang berlaku per nota (kurang serah tunai atas nama pembawa, kunci koreksi
-- cara bayar, Laporan Logistik). Hanya baris yang belum dilepas dari penerimaan ACTIVE; kurang serah = paid_amount - cash_amount
-- (kind CASH); transfer dibaca per penerimaan (receipt_expected = dicatat driver, receipt_received = masuk rekening).
CREATE VIEW logistics.pos_driver_money_lines AS
  SELECT l.id, l.receipt_id, r.receipt_number, r.kind, l.source, l.payment_id, l.transaction_id, l.trx_number, l.store,
    l.paid_amount, l.cash_amount, r.carrier_employee_id, r.trip_number, (r.created_at AT TIME ZONE 'UTC') AS created_at,
    r.expected_amount AS receipt_expected, r.received_amount AS receipt_received
  FROM petshop.driver_money_receipt_lines l
  JOIN petshop.driver_money_receipts r ON r.id = l.receipt_id
  WHERE r.status = 'ACTIVE' AND l.released_at IS NULL;
--> statement-breakpoint
CREATE TRIGGER pos_driver_money_lines_read_only INSTEAD OF INSERT OR UPDATE OR DELETE ON logistics.pos_driver_money_lines
  FOR EACH ROW EXECUTE FUNCTION logistics.reject_pos_view_write();
