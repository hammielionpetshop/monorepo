CREATE TABLE "hris"."stock_recounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"count_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"lines" jsonb NOT NULL,
	"qty_base" integer NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "stock_recounts_status" CHECK ("hris"."stock_recounts"."status" in ('SENDING', 'SENT', 'FAILED')),
	CONSTRAINT "stock_recounts_qty" CHECK ("hris"."stock_recounts"."qty_base" >= 0),
	CONSTRAINT "stock_recounts_sent" CHECK (("hris"."stock_recounts"."status" = 'SENT') = ("hris"."stock_recounts"."sent_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "hris"."stock_recounts" ADD CONSTRAINT "stock_recounts_count_id_stock_counts_id_fk" FOREIGN KEY ("count_id") REFERENCES "hris"."stock_counts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_recounts" ADD CONSTRAINT "stock_recounts_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_recounts_count_uq" ON "hris"."stock_recounts" USING btree ("count_id");--> statement-breakpoint
-- Hitungan ke-2 tidak dihapus; terkirim = final; sedang dikirim terkunci; gagal kirim boleh diisi ulang (sama dengan stock_counts).
CREATE TRIGGER "stock_recounts_no_delete" BEFORE DELETE ON "hris"."stock_recounts" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE TRIGGER "stock_recounts_no_truncate" BEFORE TRUNCATE ON "hris"."stock_recounts" FOR EACH STATEMENT EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "hris"."guard_stock_recount_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'SENT'
    OR (OLD.status = 'SENDING' AND (to_jsonb(NEW) - 'status' - 'error' - 'sent_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'error' - 'sent_at'))
    OR NEW.count_id IS DISTINCT FROM OLD.count_id THEN
    RAISE EXCEPTION 'Hitungan ulang yang sudah dicatat tidak boleh diubah.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "stock_recounts_guard" BEFORE UPDATE ON "hris"."stock_recounts" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_stock_recount_change"();
