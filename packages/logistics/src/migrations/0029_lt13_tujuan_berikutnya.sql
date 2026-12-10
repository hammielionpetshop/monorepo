CREATE TABLE "logistics"."trip_headings" (
	"id" serial PRIMARY KEY NOT NULL,
	"trip_id" integer NOT NULL,
	"kind" text NOT NULL,
	"target_id" integer NOT NULL,
	"target_name" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_by_employee_id" integer NOT NULL,
	"ended_at" timestamp with time zone,
	"end_kind" text,
	CONSTRAINT "trip_headings_kind" CHECK ("logistics"."trip_headings"."kind" in ('VISIT', 'PICKUP', 'RETURN', 'SHOPPING')),
	CONSTRAINT "trip_headings_ended" CHECK (("logistics"."trip_headings"."ended_at" is null) = ("logistics"."trip_headings"."end_kind" is null) and ("logistics"."trip_headings"."end_kind" is null or "logistics"."trip_headings"."end_kind" in ('SWITCHED', 'NEXT')))
);
--> statement-breakpoint
ALTER TABLE "logistics"."trip_headings" ADD CONSTRAINT "trip_headings_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "logistics"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "trip_headings_one_open" ON "logistics"."trip_headings" USING btree ("trip_id") WHERE "logistics"."trip_headings"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "trip_headings_trip_idx" ON "logistics"."trip_headings" USING btree ("trip_id");--> statement-breakpoint
-- Logistik Tahap B "Tujuan berikutnya" (owner 10 Des 2026): riwayat tujuan awak trip. Tidak dihapus; pindah tujuan ditutup dengan tanda.
CREATE TRIGGER trip_headings_no_delete BEFORE DELETE ON logistics.trip_headings FOR EACH ROW EXECUTE FUNCTION logistics.forbid_delete();
