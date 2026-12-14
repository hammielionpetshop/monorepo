-- Alur internal Tahap 2 (spec docs/work/specs/2026-12-14-alur-internal-siapkan-kiriman-design.md): status PO Internal truk
-- mengikuti barangnya. Surat Jalan dan trip menerima PO Internal sejak notanya jadi, sebelum Dalam perjalanan.
-- `flow_status`: READY = nota sudah jadi, barang masih di cabang pengirim; NOT_READY = belum ada nota (baru dibuat, atau
-- notanya dibatalkan untuk diproses ulang); selain itu sama dengan status kasir. Kolom lama tidak berubah.
CREATE OR REPLACE VIEW logistics.pos_truck_transfers AS
  SELECT i.id, i.ibt_number, i.source_branch_id, s.name AS source_branch_name, i.destination_branch_id, d.name AS destination_branch_name,
    i.status, (i.created_at AT TIME ZONE 'UTC') AS created_at,
    (i.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date AS created_on,
    (CASE
      WHEN i.status IN ('APPROVED', 'PREPARING') AND i.converted_transaction_id IS NOT NULL THEN 'READY'
      WHEN i.status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PREPARING') THEN 'NOT_READY'
      ELSE i.status
    END)::varchar(20) AS flow_status
  FROM petshop.inter_branch_transfers i
  JOIN petshop.branches s ON s.id = i.source_branch_id
  JOIN petshop.branches d ON d.id = i.destination_branch_id
  WHERE i.delivery_method = 'TRUCK';
--> statement-breakpoint
-- PO Internal truk yang barangnya sudah dibawa tetapi belum Dalam perjalanan di kasir. Dibaca Back Office (bo_app, satu view
-- ini saja) sebagai bukti sebelum mengubah status, dan HRIS untuk tahu mana yang belum tercatat. Satu baris per PO, kejadian
-- paling awal: awak selesai Ambil barang (LOADED) atau Terkirim, atau trip Berangkat bila trip itu
-- tanpa langkah Ambil barang di cabang asalnya (barang dari cabang garasi dimuat sebelum berangkat).
-- Kejadian sebelum notanya dibuat tidak dihitung: itu milik nota lama yang sudah dibatalkan.
-- Kolom view = kontrak Back Office; ubah hanya lewat migrasi baru.
CREATE VIEW logistics.bo_transfer_departures AS
  SELECT DISTINCT ON (i.id) i.id AS transfer_id, x.at AS departed_at, x.trip_id, t.number AS trip_number, x.employee_id
  FROM petshop.inter_branch_transfers i
  JOIN petshop.transactions s ON s.id = i.converted_transaction_id
  JOIN logistics.delivery_notes dn ON dn.kind = 'TRANSFER' AND dn.doc_id = i.id
  JOIN LATERAL (
    SELECT e.at, e.trip_id, e.by_employee_id AS employee_id
    FROM logistics.delivery_note_events e
    WHERE e.note_id = dn.id AND e.kind IN ('LOADED', 'DELIVERED')
    UNION ALL
    SELECT greatest(g.departed_at, l.added_at), g.id, g.departed_by_employee_id
    FROM logistics.trip_visit_notes l
    JOIN logistics.trip_visits v ON v.id = l.visit_id
    JOIN logistics.trips g ON g.id = v.trip_id
    WHERE l.note_id = dn.id AND g.departed_at IS NOT NULL AND (l.ended_at IS NULL OR l.ended_at >= g.departed_at)
      AND NOT EXISTS (SELECT 1 FROM logistics.trip_pickups p WHERE p.trip_id = g.id AND p.origin_branch_id = dn.origin_branch_id)
  ) x ON x.at >= (s.created_at AT TIME ZONE 'UTC')
  LEFT JOIN logistics.trips t ON t.id = x.trip_id
  WHERE i.delivery_method = 'TRUCK' AND i.status IN ('APPROVED', 'PREPARING') AND s.status = 'COMPLETED'
  ORDER BY i.id, x.at;
