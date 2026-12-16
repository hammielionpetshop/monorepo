-- Role aplikasi & hak aksesnya (spec HRIS L0 §5).
--
-- Idempoten: dijalankan apply-roles.mjs di SETIAP deploy, sesudah keempat aliran migrasi,
-- supaya tabel yang baru dibuat migrasi langsung ikut ter-GRANT.
--
-- Role bersifat se-cluster, hak CONNECT per database. Database berakhiran `_staging`
-- mendapat role `stg_*`, selain itu role produksi. Karena CONNECT dicabut dari PUBLIC,
-- role staging tidak bisa membuka database produksi, dan sebaliknya.
--
-- View HRIS yang membaca petshop dimiliki pemilik migrasi, jadi hris_app sengaja tidak
-- diberi akses apa pun ke schema petshop.
DO $$
DECLARE
  prefix text := CASE WHEN current_database() LIKE '%\_staging' THEN 'stg_' ELSE '' END;
  role_name text;
  schema_name text;
  rel_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['bo_app', 'order_app', 'hris_app', 'finance_app'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = prefix || role_name) THEN
      EXECUTE format('CREATE ROLE %I LOGIN', prefix || role_name);
    END IF;
  END LOOP;

  EXECUTE format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', current_database());
  REVOKE CREATE ON SCHEMA public FROM PUBLIC;

  FOR role_name, schema_name IN
    SELECT * FROM (VALUES
      ('bo_app', 'petshop'),
      ('bo_app', 'auth'),
      ('order_app', 'petshop'),
      ('hris_app', 'hris'),
      ('hris_app', 'logistics'),
      ('hris_app', 'auth')
    ) AS access(role_name, schema_name)
  LOOP
    role_name := prefix || role_name;
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', schema_name, role_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO %I', schema_name, role_name);
    EXECUTE format('GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA %I TO %I', schema_name, role_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', schema_name, role_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO %I', schema_name, role_name);
  END LOOP;

  -- Finance (spec F2-6 §3.1) hanya membaca: SELECT pada daftar pintu baca di bawah, tanpa hak tulis apa pun.
  -- Daftar = tabel yang dibaca apps/finance/modules; tabel yang belum ada di DB ini (mis. aliran belum dimigrasi) dilewati.
  role_name := prefix || 'finance_app';
  FOREACH schema_name IN ARRAY ARRAY['petshop', 'hris', 'logistics', 'auth'] LOOP
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', schema_name, role_name);
  END LOOP;
  FOREACH rel_name IN ARRAY ARRAY[
    'petshop.branches', 'petshop.users', 'petshop.roles', 'petshop.payment_methods',
    'petshop.money_places', 'petshop.money_place_opening_balances', 'petshop.money_movements',
    'petshop.cash_deposits', 'petshop.noncash_verifications',
    'petshop.cash_flow_entries', 'petshop.cash_flow_categories',
    'petshop.supplier_payable_payments', 'petshop.supplier_payables', 'petshop.suppliers', 'petshop.purchase_orders',
    'hris.payslip_payments', 'hris.advance_handovers', 'hris.advance_movements', 'hris.advances', 'hris.employees',
    'hris.unloading_payments', 'hris.unloading_overpayment_uses', 'hris.unloading_overpayments',
    -- Uang mingguan staf (HRIS gaji 2 jenis tahap 2): uang keluar Tempat Uang.
    'hris.weekly_pay_payments',
    -- Pelunasan gaji s.d. tanggal (HRIS penggajian tahap 2): uang keluar Tempat Uang.
    'hris.salary_settlements',
    'logistics.vehicle_rental_payments', 'logistics.vehicles', 'logistics.fuel_expenses',
    -- Laba Rugi F2-6b: penjualan/retur/HPP setara BO, barang rusak, revisi harga internal, Pengeluaran Kasir,
    -- Biaya Rutin, slip gaji, bongkaran, garasi & trip Logistik.
    'petshop.transactions', 'petshop.transaction_items', 'petshop.returns', 'petshop.return_items',
    'petshop.products', 'petshop.product_uom_costs', 'petshop.product_uom_conversions', 'petshop.customers',
    'petshop.damaged_goods', 'petshop.internal_returns', 'petshop.internal_return_items', 'petshop.inter_branch_transfer_items',
    'petshop.shifts', 'petshop.shift_expenses', 'petshop.expense_categories',
    'petshop.recurring_costs', 'petshop.recurring_cost_amounts', 'petshop.recurring_cost_payments',
    'hris.payslips', 'hris.branches', 'hris.unloading_reports', 'logistics.config', 'logistics.trips',
    -- Utang Antar Cabang & Dana Belum Cair F2-6c: utang internal, pelunasan otomatis, angka non-tunai per shift.
    -- app_settings sengaja TIDAK dibuka (menyimpan rahasia); batas & tanggal mulai disalin di modul Finance.
    'petshop.inter_branch_payables', 'petshop.inter_branch_payments', 'petshop.inter_branch_transfers',
    'petshop.deposit_settlements', 'petshop.legacy_settlement_runs', 'petshop.transaction_payments',
    'petshop.debt_payments', 'petshop.customer_debts', 'petshop.payment_method_money_places',
    -- Piutang diputihkan (Tahap 3 piutang, migrasi 0081): beban di Laba Rugi.
    'petshop.customer_debt_write_offs',
    -- Deposit Pelanggan (Tahap 4a, migrasi 0082): uang isi deposit ikut setoran & dana belum cair.
    'petshop.customer_deposit_entries',
    -- Setoran bebas vs laba F2-6c-2: shift di dalam setoran tunai (kas shift belum/sudah disetor).
    'petshop.cash_deposit_shifts',
    -- Aset & Penyusutan F2-6d-2: penyusutan & kerugian aset di Laba Rugi.
    'petshop.fixed_assets',
    -- Hitung Kas F2-6e-2: uang nyata Tunai/Rekening untuk selisih terhadap saldo.
    'petshop.cash_counts',
    -- Tutup Bulan F2-6f-2: penutupan & salinan laporan (INSERT-nya di bawah).
    'petshop.month_closings',
    -- Posisi Akhir Bulan (migrasi 0086): catatan stok & ringkasan tutup bulan, dibaca Cek Akhir Bulan.
    'petshop.month_end_positions', 'petshop.month_end_position_stocks', 'petshop.month_end_position_cancellations',
    'petshop.month_end_position_stock_sources',
    -- Uang Driver tahap 2 (migrasi 0091): tunai trip truk langsung ke Tempat Uang Finance + kurang serah driver.
    'petshop.driver_money_receipts', 'petshop.driver_money_receipt_lines',
    'auth.sessions', 'auth.session_app_access', 'auth.account_links'
  ] LOOP
    IF to_regclass(rel_name) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON %s TO %I', rel_name, role_name);
    END IF;
  END LOOP;
  -- Satu-satunya tulisan Finance (spec F2-6f §0 butir 1): menambah baris Tutup Bulan. Tanpa UPDATE/DELETE; trigger
  -- migrasi 0070 menjaga urutan bulan dan menolak ubah/hapus.
  IF to_regclass('petshop.month_closings') IS NOT NULL THEN
    EXECUTE format('GRANT INSERT ON petshop.month_closings TO %I', role_name);
    EXECUTE format('GRANT USAGE ON SEQUENCE petshop.month_closings_id_seq TO %I', role_name);
  END IF;
  -- Akun: hanya kolom yang perlu untuk memeriksa sesi (bukan hash kata sandi).
  EXECUTE format('GRANT SELECT (id, is_active) ON auth.accounts TO %I', role_name);

  -- Uang Driver di Back Office › Setoran (logistics 0031): bo_app hanya membaca satu view logistics, ditambah
  -- nama karyawan HRIS (kolom id, name saja) untuk pembawa uang. Tanpa tabel logistics lain, tanpa data karyawan lain.
  IF to_regclass('logistics.bo_driver_money') IS NOT NULL THEN
    EXECUTE format('GRANT USAGE ON SCHEMA logistics TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT ON logistics.bo_driver_money TO %I', prefix || 'bo_app');
  END IF;
  -- Uang driver tahap 2 (logistics 0038): titipan toko untuk bayar nota lama, diterima di Setoran › Uang Driver.
  IF to_regclass('logistics.bo_store_deposits') IS NOT NULL THEN
    EXECUTE format('GRANT USAGE ON SCHEMA logistics TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT ON logistics.bo_store_deposits TO %I', prefix || 'bo_app');
  END IF;
  -- Kurir tahap 3 (logistics 0032): siapa yang benar-benar mengantar nota kurir cabang, untuk laporan ongkir kasir.
  IF to_regclass('logistics.bo_courier_deliverers') IS NOT NULL THEN
    EXECUTE format('GRANT USAGE ON SCHEMA logistics TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT ON logistics.bo_courier_deliverers TO %I', prefix || 'bo_app');
  END IF;
  -- Alur internal tahap 2 (logistics 0035): bukti PO Internal sudah dibawa truk, sebelum statusnya jadi Dalam perjalanan.
  IF to_regclass('logistics.bo_transfer_departures') IS NOT NULL THEN
    EXECUTE format('GRANT USAGE ON SCHEMA logistics TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT ON logistics.bo_transfer_departures TO %I', prefix || 'bo_app');
  END IF;
  IF to_regclass('hris.employees') IS NOT NULL THEN
    EXECUTE format('GRANT USAGE ON SCHEMA hris TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT (id, name) ON hris.employees TO %I', prefix || 'bo_app');
  END IF;
  -- Kurir tahap 4 (hris groomer_permit): daftar groomer kasir = karyawan ber-Izin Groomer (nama + cabang saja).
  IF to_regclass('hris.bo_groomers') IS NOT NULL THEN
    EXECUTE format('GRANT USAGE ON SCHEMA hris TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT ON hris.bo_groomers TO %I', prefix || 'bo_app');
  END IF;
  -- Uang Driver tahap 4: Batalkan penerimaan ditolak bila kurang serahnya sudah ditindaklanjuti di HRIS. bo_app hanya
  -- membaca kolom penanda (sumber, cara bayar, status), tanpa nominal / nama / alasan.
  IF to_regclass('hris.other_deductions') IS NOT NULL THEN
    EXECUTE format('GRANT SELECT (money_check_source, money_check_payment_id, status) ON hris.other_deductions TO %I', prefix || 'bo_app');
  END IF;
  IF to_regclass('hris.short_handover_settlements') IS NOT NULL THEN
    EXECUTE format('GRANT SELECT (source, payment_id, voided_at) ON hris.short_handover_settlements TO %I', prefix || 'bo_app');
  END IF;
  -- Blokir settle grooming (2026-12-12): jam tutup toko = jam pulang shift terakhir cabang di HRIS. bo_app hanya
  -- membaca kolom jadwal (cabang, urutan, jam pulang, masa berlaku), tanpa nama/alasan/pembuat.
  IF to_regclass('hris.work_shift_versions') IS NOT NULL THEN
    EXECUTE format('GRANT SELECT (id, kasir_branch_id, merged_into_branch_id, active) ON hris.branches TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT (id, branch_id, position, active) ON hris.work_shifts TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT (shift_id, end_time, effective_from, effective_until, cancelled_at) ON hris.work_shift_versions TO %I', prefix || 'bo_app');
  END IF;
  -- Kunci absen 7 hari tidak masuk tahap 2 (2026-12-12): login & sesi kasir ditolak selama absen HRIS dikunci. bo_app hanya
  -- membaca penanda kunci (siapa, sejak kapan) dan ada-tidaknya pembukaan, tanpa catatan/pembuka.
  IF to_regclass('hris.attendance_locks') IS NOT NULL THEN
    EXECUTE format('GRANT USAGE ON SCHEMA hris TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT (id, employee_id, start_date) ON hris.attendance_locks TO %I', prefix || 'bo_app');
    EXECUTE format('GRANT SELECT (lock_id) ON hris.attendance_lock_openings TO %I', prefix || 'bo_app');
  END IF;

  FOREACH role_name IN ARRAY ARRAY['bo_app', 'order_app', 'hris_app', 'finance_app'] LOOP
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), prefix || role_name);
  END LOOP;
END $$;
