-- Tabel petshop paling kecil yang dibaca view HRIS (migrasi hris 0018, spec L4c §2), untuk tes integrasi yang
-- membuat schema petshop palsu. Kolomnya bagian dari kontrak view (PRD 01 §4): ubah bersama view dan tesnya.
CREATE TABLE IF NOT EXISTS petshop.users (id serial PRIMARY KEY, name varchar(100) NOT NULL, username varchar(50), is_active boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS petshop.shifts (
  id serial PRIMARY KEY, shift_number integer NOT NULL DEFAULT 1, branch_id integer NOT NULL, origin varchar(20) NOT NULL DEFAULT 'POS',
  status varchar(20) NOT NULL DEFAULT 'OPEN', opened_at timestamp NOT NULL DEFAULT now(), closed_at timestamp, force_closed_at timestamp,
  total_closing_cash_expected integer, deposit_received_cash integer, deposit_verified_at timestamp
);
CREATE TABLE IF NOT EXISTS petshop.shift_cashier_breakdown (id serial PRIMARY KEY, shift_id integer NOT NULL, cashier_id integer NOT NULL, total_sales_cash integer NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS petshop.payment_methods (id serial PRIMARY KEY, name varchar(50) NOT NULL, type varchar(20) NOT NULL);
CREATE TABLE IF NOT EXISTS petshop.debt_payments (
  id serial PRIMARY KEY, shift_id integer, amount integer NOT NULL, payment_method_id integer NOT NULL, created_by integer, voided_at timestamp
);
CREATE TABLE IF NOT EXISTS petshop.app_settings (key varchar(100) PRIMARY KEY, value text NOT NULL);
-- L4d-1 (migrasi hris 0020): jasa grooming dan ongkir untuk view pos_grooming_services, pos_deliveries, pos_groomers.
CREATE TABLE IF NOT EXISTS petshop.groomers (id serial PRIMARY KEY, name varchar(100) NOT NULL, is_active boolean NOT NULL DEFAULT true, is_groomer boolean NOT NULL DEFAULT true, is_courier boolean NOT NULL DEFAULT false, employee_id integer, updated_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS petshop.transactions (id serial PRIMARY KEY, trx_number varchar(50) NOT NULL, payable_amount integer NOT NULL, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS petshop.transaction_items (id serial PRIMARY KEY, transaction_id integer NOT NULL, product_name varchar(255), total_price integer NOT NULL);
CREATE TABLE IF NOT EXISTS petshop.grooming_orders (
  id serial PRIMARY KEY, branch_id integer NOT NULL, transaction_id integer NOT NULL, transaction_item_id integer NOT NULL, groomer_id integer NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'DIKERJAKAN', picked_up_at timestamp
);
CREATE TABLE IF NOT EXISTS petshop.grooming_groomer_changes (id serial PRIMARY KEY, grooming_order_id integer NOT NULL);
CREATE TABLE IF NOT EXISTS petshop.service_deliveries (
  id serial PRIMARY KEY, branch_id integer NOT NULL, transaction_id integer NOT NULL, transaction_item_id integer NOT NULL, courier_id integer,
  address text, is_free_shipping boolean NOT NULL DEFAULT false, status varchar(20) NOT NULL DEFAULT 'DIPROSES'
);
-- L8a (migrasi hris 0036): produk, satuan, dan supplier untuk view pos_products, pos_product_units, pos_suppliers.
CREATE TABLE IF NOT EXISTS petshop.units_of_measure (id serial PRIMARY KEY, code varchar(10) NOT NULL, name varchar(50) NOT NULL, is_base boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS petshop.products (
  id serial PRIMARY KEY, sku varchar(50), name varchar(255) NOT NULL, base_uom_id integer NOT NULL, weight_gram integer,
  is_active boolean NOT NULL DEFAULT true, product_kind varchar(20) NOT NULL DEFAULT 'BARANG'
);
CREATE TABLE IF NOT EXISTS petshop.product_uom_conversions (id serial PRIMARY KEY, product_id integer NOT NULL, uom_id integer NOT NULL, ratio integer NOT NULL DEFAULT 1, weight_gram integer);
CREATE TABLE IF NOT EXISTS petshop.suppliers (id serial PRIMARY KEY, name varchar(100) NOT NULL, is_active boolean NOT NULL DEFAULT true);
-- SO verifikasi kantor Tahap 1 (migrasi hris 0087): barcode utama + tambahan untuk view hris.pos_product_barcodes.
ALTER TABLE petshop.products ADD COLUMN IF NOT EXISTS barcode varchar(50);
CREATE TABLE IF NOT EXISTS petshop.product_barcodes (id serial PRIMARY KEY, product_id integer NOT NULL, barcode varchar(50) NOT NULL UNIQUE);
-- LT1a (migrasi logistics 0003): pelanggan, cara kirim nota, dan PO Internal untuk view logistics.pos_customers,
-- pos_truck_sales, pos_truck_transfers. Jam kasir `timestamp` UTC tanpa zona, seperti aslinya.
CREATE TABLE IF NOT EXISTS petshop.customers (
  id serial PRIMARY KEY, code varchar(20), name varchar(100) NOT NULL, phone varchar(20), address text, is_active boolean NOT NULL DEFAULT true,
  is_internal_branch boolean NOT NULL DEFAULT false, linked_branch_id integer
);
ALTER TABLE petshop.transactions ADD COLUMN IF NOT EXISTS branch_id integer NOT NULL DEFAULT 1;
ALTER TABLE petshop.transactions ADD COLUMN IF NOT EXISTS customer_id integer;
ALTER TABLE petshop.transactions ADD COLUMN IF NOT EXISTS status varchar(20) NOT NULL DEFAULT 'COMPLETED';
ALTER TABLE petshop.transactions ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;
ALTER TABLE petshop.transactions ADD COLUMN IF NOT EXISTS delivery_method varchar(20);
CREATE TABLE IF NOT EXISTS petshop.inter_branch_transfers (
  id serial PRIMARY KEY, ibt_number varchar(50) NOT NULL, source_branch_id integer NOT NULL, destination_branch_id integer NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'DRAFT', delivery_method varchar(20), created_at timestamp NOT NULL DEFAULT now()
);
-- LT1b-3 (migrasi logistics 0007): sisa piutang per nota untuk view logistics.pos_customer_debts.
CREATE TABLE IF NOT EXISTS petshop.customer_debts (
  id serial PRIMARY KEY, customer_id integer NOT NULL, transaction_id integer, total_amount integer NOT NULL, paid_amount integer NOT NULL DEFAULT 0,
  remaining_amount integer NOT NULL, status varchar(20) NOT NULL DEFAULT 'UNPAID'
);
-- Bongkaran → Draft PO (migrasi hris 0053): PO supplier untuk view pos_purchase_orders, pos_purchase_order_items.
CREATE TABLE IF NOT EXISTS petshop.purchase_orders (
  id serial PRIMARY KEY, po_number varchar(50) NOT NULL, po_type varchar(20) NOT NULL DEFAULT 'EXTERNAL', supplier_id integer,
  status varchar(30) NOT NULL DEFAULT 'PENDING_APPROVAL', created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS petshop.purchase_order_items (
  id serial PRIMARY KEY, po_id integer NOT NULL, product_id integer NOT NULL, uom_id integer NOT NULL, qty_ordered integer NOT NULL, qty_received integer NOT NULL DEFAULT 0
);
-- B1+B2 (migrasi logistics 0019): retur penjualan untuk view logistics.pos_sale_returns.
CREATE TABLE IF NOT EXISTS petshop.returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), return_number varchar(50) NOT NULL UNIQUE, transaction_id integer NOT NULL,
  total_refund_amount integer NOT NULL, debt_reduction_amount integer NOT NULL DEFAULT 0, created_at timestamp NOT NULL DEFAULT now(),
  cancelled_at timestamp
);
-- F2-1b (migrasi hris 0056): Tempat Uang Back Office untuk view hris.pos_money_places. Tes membuat Tempat Uang sendiri
-- (petshop.branches tes kosong saat migrasi, jadi pemetaan Sumber Uang lama tidak membuat apa-apa).
CREATE TABLE IF NOT EXISTS petshop.money_places (
  id serial PRIMARY KEY, name varchar(100) NOT NULL, kind varchar(10) NOT NULL, branch_id integer NOT NULL, bank_name varchar(50),
  account_number varchar(50), account_holder varchar(100), held_by varchar(10) NOT NULL DEFAULT 'FINANCE', holder_note varchar(100),
  is_active boolean NOT NULL DEFAULT true, sort_order integer NOT NULL DEFAULT 0
);
-- Bensin "Dibayar dari" (migrasi logistics 0036): bulan yang sudah dikunci di Finance.
CREATE TABLE IF NOT EXISTS petshop.month_closings (id serial PRIMARY KEY, month date NOT NULL UNIQUE);
-- F4-3a (migrasi hris 0069): retur dan retur internal untuk view hris.pos_branch_daily_sales.
CREATE TABLE IF NOT EXISTS petshop.return_items (
  id serial PRIMARY KEY, return_id uuid NOT NULL, transaction_item_id integer, qty integer NOT NULL DEFAULT 1, refund_amount integer NOT NULL
);
CREATE TABLE IF NOT EXISTS petshop.inter_branch_transfer_items (id serial PRIMARY KEY, cost_price_at_transfer integer NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS petshop.internal_returns (
  id serial PRIMARY KEY, kind varchar(30) NOT NULL, status varchar(20) NOT NULL, sender_branch_id integer NOT NULL,
  receiver_branch_id integer, total_value integer NOT NULL DEFAULT 0, resolved_at timestamp
);
CREATE TABLE IF NOT EXISTS petshop.internal_return_items (
  id serial PRIMARY KEY, internal_return_id integer NOT NULL, transfer_item_id integer NOT NULL, qty integer NOT NULL, line_value integer NOT NULL
);
-- F4-5a (migrasi hris 0073): baris nota + retur bersatuan dan promo diskon POS untuk view hris.pos_receipt_lines /
-- hris.pos_active_discount_promos.
ALTER TABLE petshop.transaction_items ADD COLUMN IF NOT EXISTS product_id integer;
ALTER TABLE petshop.transaction_items ADD COLUMN IF NOT EXISTS uom_id integer NOT NULL DEFAULT 1;
ALTER TABLE petshop.transaction_items ADD COLUMN IF NOT EXISTS qty integer NOT NULL DEFAULT 1;
ALTER TABLE petshop.transaction_items ADD COLUMN IF NOT EXISTS is_removed boolean NOT NULL DEFAULT false;
ALTER TABLE petshop.return_items ADD COLUMN IF NOT EXISTS product_id integer;
ALTER TABLE petshop.return_items ADD COLUMN IF NOT EXISTS uom_id integer NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS petshop.promos (id serial PRIMARY KEY, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS petshop.promo_conditions (id serial PRIMARY KEY, promo_id integer NOT NULL, product_id integer NOT NULL);
CREATE TABLE IF NOT EXISTS petshop.promo_rewards (id serial PRIMARY KEY, promo_id integer NOT NULL, product_id integer NOT NULL);
-- Penjaga Produk SO-1 (migrasi hris 0080): kategori, stok, dan batch untuk view hris.pos_branch_products.
CREATE TABLE IF NOT EXISTS petshop.categories (id serial PRIMARY KEY, name varchar(50) NOT NULL);
ALTER TABLE petshop.products ADD COLUMN IF NOT EXISTS category_id integer;
ALTER TABLE petshop.transaction_items ADD COLUMN IF NOT EXISTS discount_amount integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS petshop.product_stocks (id serial PRIMARY KEY, product_id integer NOT NULL, branch_id integer NOT NULL, uom_id integer NOT NULL DEFAULT 1, qty integer NOT NULL);
CREATE TABLE IF NOT EXISTS petshop.product_stock_batches (
  id serial PRIMARY KEY, product_id integer NOT NULL, branch_id integer NOT NULL, uom_id integer NOT NULL DEFAULT 1,
  qty_received integer NOT NULL DEFAULT 0, qty_remaining integer NOT NULL, cost_price integer NOT NULL
);
-- Penjaga Produk SO-4 (migrasi hris 0083): dokumen dan barang SO Bulanan untuk view hris.pos_so_monthly_items.
-- Waktu disimpan UTC tanpa zona, seperti kasir.
CREATE TABLE IF NOT EXISTS petshop.stock_opnames (
  id serial PRIMARY KEY, so_number varchar(50) NOT NULL, branch_id integer NOT NULL, period_start date
);
CREATE TABLE IF NOT EXISTS petshop.stock_opname_items (
  id serial PRIMARY KEY, so_id integer NOT NULL, product_id integer NOT NULL, uom_id integer NOT NULL DEFAULT 1,
  variance_qty integer NOT NULL DEFAULT 0, variance_cost_value integer, is_recounted boolean NOT NULL DEFAULT false,
  recount_variance_qty integer, item_status varchar(20), decided_at timestamp, recount_requested_at timestamp, recounted_at timestamp,
  -- SO verifikasi kantor Tahap 2a (petshop 0085): Hitung Kantor disaksikan + penghitung HRIS.
  office_counted_at timestamp, office_variance_qty integer, office_witnesses varchar(500), counted_by_hris_employee_id integer
);
-- Tahap 3a catat kasir otomatis (migrasi logistics 0022): Pelunasan & Putihkan Piutang untuk view logistics.pos_debt_payments,
-- logistics.pos_debt_write_offs.
ALTER TABLE petshop.debt_payments ADD COLUMN IF NOT EXISTS debt_id integer;
ALTER TABLE petshop.debt_payments ADD COLUMN IF NOT EXISTS created_at timestamp NOT NULL DEFAULT now();
CREATE TABLE IF NOT EXISTS petshop.customer_debt_write_offs (
  id serial PRIMARY KEY, debt_id integer NOT NULL, customer_id integer NOT NULL, kind varchar(12) NOT NULL, amount integer NOT NULL,
  reason text NOT NULL DEFAULT '-', created_at timestamp NOT NULL DEFAULT now(), voided_at timestamp
);
-- Tahap 3b catat kasir otomatis (migrasi logistics 0023): Deposit Pelanggan kasir untuk view logistics.pos_customer_deposits.
CREATE TABLE IF NOT EXISTS petshop.customer_deposit_entries (
  id serial PRIMARY KEY, customer_id integer NOT NULL, branch_id integer NOT NULL, kind varchar(12) NOT NULL, amount integer NOT NULL,
  created_by integer, created_at timestamp NOT NULL DEFAULT now(), voided_at timestamp
);
ALTER TABLE petshop.debt_payments ADD COLUMN IF NOT EXISTS note varchar(255);
-- Logistik Tahap 4 (migrasi logistics 0024): isi nota dan PO Internal untuk view logistics.pos_note_items.
ALTER TABLE petshop.transaction_items ADD COLUMN IF NOT EXISTS product_id integer;
ALTER TABLE petshop.transaction_items ADD COLUMN IF NOT EXISTS uom_id integer;
ALTER TABLE petshop.transaction_items ADD COLUMN IF NOT EXISTS qty integer NOT NULL DEFAULT 1;
ALTER TABLE petshop.inter_branch_transfer_items ADD COLUMN IF NOT EXISTS transfer_id integer;
ALTER TABLE petshop.inter_branch_transfer_items ADD COLUMN IF NOT EXISTS product_id integer;
ALTER TABLE petshop.inter_branch_transfer_items ADD COLUMN IF NOT EXISTS uom_id integer;
ALTER TABLE petshop.inter_branch_transfer_items ADD COLUMN IF NOT EXISTS qty_requested integer NOT NULL DEFAULT 0;
ALTER TABLE petshop.inter_branch_transfer_items ADD COLUMN IF NOT EXISTS qty_shipped integer NOT NULL DEFAULT 0;
-- Uang Driver tahap 4 (migrasi logistics 0031): penerimaan BO untuk view logistics.pos_driver_money_lines.
CREATE TABLE IF NOT EXISTS petshop.driver_money_receipts (
  id serial PRIMARY KEY, receipt_number varchar(40) NOT NULL, kind varchar(10) NOT NULL, trip_number varchar(40) NOT NULL,
  carrier_employee_id integer, status varchar(12) NOT NULL DEFAULT 'ACTIVE', created_at timestamp NOT NULL DEFAULT now(),
  expected_amount integer NOT NULL DEFAULT 0, received_amount integer NOT NULL DEFAULT 0
);
ALTER TABLE petshop.driver_money_receipts ADD COLUMN IF NOT EXISTS expected_amount integer NOT NULL DEFAULT 0;
ALTER TABLE petshop.driver_money_receipts ADD COLUMN IF NOT EXISTS received_amount integer NOT NULL DEFAULT 0;
-- Titipan toko (migrasi logistics 0038): source DEPOSIT, payment_id = store_deposits.id.
ALTER TABLE petshop.driver_money_receipts ADD COLUMN IF NOT EXISTS source varchar(10) NOT NULL DEFAULT 'TRUCK';
ALTER TABLE petshop.driver_money_receipts ADD COLUMN IF NOT EXISTS payment_id integer;
CREATE TABLE IF NOT EXISTS petshop.driver_money_receipt_lines (
  id serial PRIMARY KEY, receipt_id integer NOT NULL, source varchar(10) NOT NULL, payment_id integer NOT NULL, store varchar(200) NOT NULL,
  transaction_id integer, trx_number varchar(60) NOT NULL, paid_amount integer NOT NULL, cash_amount integer NOT NULL, released_at timestamp
);
-- Cegah dobel uang driver (migrasi logistics 0037): di petshop asli ini view (migrasi petshop 0097), di sini cukup tabel.
CREATE TABLE IF NOT EXISTS petshop.driver_money_active_marks (
  id serial PRIMARY KEY, source varchar(10) NOT NULL, payment_id integer NOT NULL, transaction_id integer,
  kind varchar(20) NOT NULL, amount integer NOT NULL
);
-- Alur internal tahap 1 (migrasi logistics 0034): tautan nota <-> PO Internal untuk view logistics.pos_branch_sales.
ALTER TABLE petshop.transactions ADD COLUMN IF NOT EXISTS source_ibt_id integer;
ALTER TABLE petshop.inter_branch_transfers ADD COLUMN IF NOT EXISTS converted_transaction_id integer;
