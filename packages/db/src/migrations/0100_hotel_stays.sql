-- Hotel Kucing Tahap 2 (docs/work/specs/2026-12-22-hotel-kucing-design.md): catatan menginap per
-- kucing dan grooming yang dikerjakan selama menginap. Uangnya tetap di nota. Hanya menambah tabel.
CREATE TABLE IF NOT EXISTS "petshop"."hotel_stays" (
  "id" serial PRIMARY KEY NOT NULL,
  "branch_id" integer NOT NULL REFERENCES "petshop"."branches"("id"),
  "customer_id" integer NOT NULL REFERENCES "petshop"."customers"("id"),
  "pet_id" integer NOT NULL REFERENCES "petshop"."pets"("id"),
  "product_id" integer NOT NULL REFERENCES "petshop"."products"("id"),
  "status" varchar(20) DEFAULT 'MENGINAP' NOT NULL,
  "checked_in_at" timestamp DEFAULT now() NOT NULL,
  "checked_in_by_id" integer REFERENCES "petshop"."users"("id"),
  "backdate_reason" text,
  "planned_out_on" date NOT NULL,
  "condition" text NOT NULL,
  "food_source" varchar(10) NOT NULL,
  "food_note" text,
  "grooming_requested" boolean DEFAULT false NOT NULL,
  "grooming_product_id" integer REFERENCES "petshop"."products"("id"),
  "checked_out_at" timestamp,
  "checked_out_by_id" integer REFERENCES "petshop"."users"("id"),
  "billed_days" integer,
  "transaction_id" integer REFERENCES "petshop"."transactions"("id"),
  "transaction_item_id" integer REFERENCES "petshop"."transaction_items"("id"),
  "cancelled_at" timestamp,
  "cancelled_by_id" integer REFERENCES "petshop"."users"("id"),
  "cancel_reason" text,
  "ticket_print_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_hotel_stays_branch_status" ON "petshop"."hotel_stays" ("branch_id", "status", "checked_in_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_hotel_stays_transaction" ON "petshop"."hotel_stays" ("transaction_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_hotel_stays_transaction_item" ON "petshop"."hotel_stays" ("transaction_item_id");
--> statement-breakpoint
-- Satu kucing hanya bisa menginap di satu tempat pada satu waktu.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_hotel_stays_pet_active" ON "petshop"."hotel_stays" ("pet_id") WHERE "status" = 'MENGINAP';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "petshop"."hotel_stay_groomings" (
  "id" serial PRIMARY KEY NOT NULL,
  "hotel_stay_id" integer NOT NULL REFERENCES "petshop"."hotel_stays"("id"),
  "product_id" integer NOT NULL REFERENCES "petshop"."products"("id"),
  "groomer_id" integer NOT NULL REFERENCES "petshop"."groomers"("id"),
  "condition" text NOT NULL,
  "status" varchar(20) DEFAULT 'TERCATAT' NOT NULL,
  "recorded_at" timestamp DEFAULT now() NOT NULL,
  "recorded_by_id" integer REFERENCES "petshop"."users"("id"),
  "ticket_print_count" integer DEFAULT 0 NOT NULL,
  "cancelled_at" timestamp,
  "cancelled_by_id" integer REFERENCES "petshop"."users"("id"),
  "cancel_reason" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_hotel_stay_groomings_stay" ON "petshop"."hotel_stay_groomings" ("hotel_stay_id");
