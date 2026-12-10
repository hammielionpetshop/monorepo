CREATE TABLE "logistics"."way_outs" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"trip_id" integer,
	"employee_id" integer NOT NULL,
	"account_id" integer NOT NULL,
	"step" text NOT NULL,
	"problem" text,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_at" timestamp with time zone,
	"checked_by_account_id" integer,
	"check_note" text,
	CONSTRAINT "way_outs_kind" CHECK ("logistics"."way_outs"."kind" in ('GALLERY', 'NO_GPS', 'OFFLINE')),
	CONSTRAINT "way_outs_step" CHECK (length(btrim("logistics"."way_outs"."step")) between 1 and 120),
	CONSTRAINT "way_outs_note" CHECK (length(btrim("logistics"."way_outs"."note")) between 5 and 500),
	CONSTRAINT "way_outs_checked" CHECK (("logistics"."way_outs"."checked_at" is null) = ("logistics"."way_outs"."checked_by_account_id" is null))
);
--> statement-breakpoint
ALTER TABLE "logistics"."config" ADD COLUMN "trial_until" date;--> statement-breakpoint
ALTER TABLE "logistics"."config" ADD COLUMN "trial_reason" text;--> statement-breakpoint
ALTER TABLE "logistics"."config" ADD COLUMN "trial_by_account_id" integer;--> statement-breakpoint
ALTER TABLE "logistics"."config" ADD COLUMN "trial_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "logistics"."way_outs" ADD CONSTRAINT "way_outs_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "logistics"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "way_outs_open_idx" ON "logistics"."way_outs" USING btree ("checked_at");--> statement-breakpoint
CREATE INDEX "way_outs_trip_idx" ON "logistics"."way_outs" USING btree ("trip_id");--> statement-breakpoint
-- Perbaikan Logistik Tahap 7 (owner 9 Des 2026): jalan keluar driver. Tidak dihapus; dicek kantor dengan tanda.
CREATE TRIGGER way_outs_no_delete BEFORE DELETE ON logistics.way_outs FOR EACH ROW EXECUTE FUNCTION logistics.forbid_delete();
