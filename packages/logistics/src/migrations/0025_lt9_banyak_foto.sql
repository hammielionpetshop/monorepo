CREATE TABLE "logistics"."trip_photos" (
	"id" serial PRIMARY KEY NOT NULL,
	"trip_id" integer NOT NULL,
	"kind" text NOT NULL,
	"visit_id" integer,
	"shopping_id" integer,
	"pickup_id" integer,
	"note_id" integer,
	"position" integer NOT NULL,
	"file_id" uuid NOT NULL,
	"taken_by_employee_id" integer NOT NULL,
	"taken_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_photos_kind" CHECK ("logistics"."trip_photos"."kind" in ('VISIT', 'SHOPPING_GOODS', 'PICKUP_NOTE')),
	CONSTRAINT "trip_photos_owner" CHECK (("logistics"."trip_photos"."kind" = 'VISIT') = ("logistics"."trip_photos"."visit_id" is not null) and ("logistics"."trip_photos"."kind" = 'SHOPPING_GOODS') = ("logistics"."trip_photos"."shopping_id" is not null)
      and ("logistics"."trip_photos"."kind" = 'PICKUP_NOTE') = ("logistics"."trip_photos"."pickup_id" is not null and "logistics"."trip_photos"."note_id" is not null)),
	CONSTRAINT "trip_photos_position" CHECK ("logistics"."trip_photos"."position" between 1 and 10)
);
--> statement-breakpoint
ALTER TABLE "logistics"."trip_photos" ADD CONSTRAINT "trip_photos_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "logistics"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics"."trip_photos" ADD CONSTRAINT "trip_photos_visit_id_trip_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "logistics"."trip_visits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics"."trip_photos" ADD CONSTRAINT "trip_photos_shopping_id_trip_shopping_id_fk" FOREIGN KEY ("shopping_id") REFERENCES "logistics"."trip_shopping"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics"."trip_photos" ADD CONSTRAINT "trip_photos_pickup_id_trip_pickups_id_fk" FOREIGN KEY ("pickup_id") REFERENCES "logistics"."trip_pickups"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics"."trip_photos" ADD CONSTRAINT "trip_photos_note_id_delivery_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "logistics"."delivery_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trip_photos_trip_idx" ON "logistics"."trip_photos" USING btree ("trip_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trip_photos_file_unique" ON "logistics"."trip_photos" USING btree ("file_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trip_photos_pickup_note_unique" ON "logistics"."trip_photos" USING btree ("pickup_id","note_id") WHERE "logistics"."trip_photos"."kind" = 'PICKUP_NOTE';--> statement-breakpoint
-- Perbaikan Logistik Tahap 3 (owner 2026-12-09): foto bongkar 1–10, foto barang belanja 1–5, foto ambil barang per nota. Tidak dihapus.
CREATE TRIGGER trip_photos_no_delete BEFORE DELETE ON logistics.trip_photos FOR EACH ROW EXECUTE FUNCTION logistics.forbid_delete();
