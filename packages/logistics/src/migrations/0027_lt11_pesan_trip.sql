CREATE TABLE "logistics"."trip_message_reads" (
	"id" serial PRIMARY KEY NOT NULL,
	"message_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logistics"."trip_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"trip_id" integer NOT NULL,
	"direction" text NOT NULL,
	"body" text NOT NULL,
	"sender_account_id" integer NOT NULL,
	"sender_employee_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"office_seen_at" timestamp with time zone,
	"office_seen_by_account_id" integer,
	CONSTRAINT "trip_messages_direction" CHECK ("logistics"."trip_messages"."direction" in ('OFFICE', 'CREW')),
	CONSTRAINT "trip_messages_body" CHECK (length(btrim("logistics"."trip_messages"."body")) between 2 and 500),
	CONSTRAINT "trip_messages_seen" CHECK (("logistics"."trip_messages"."office_seen_at" is null) = ("logistics"."trip_messages"."office_seen_by_account_id" is null) and ("logistics"."trip_messages"."office_seen_at" is null or "logistics"."trip_messages"."direction" = 'CREW'))
);
--> statement-breakpoint
ALTER TABLE "logistics"."trip_message_reads" ADD CONSTRAINT "trip_message_reads_message_id_trip_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "logistics"."trip_messages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics"."trip_messages" ADD CONSTRAINT "trip_messages_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "logistics"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "trip_message_reads_unique" ON "logistics"."trip_message_reads" USING btree ("message_id","employee_id");--> statement-breakpoint
CREATE INDEX "trip_message_reads_employee_idx" ON "logistics"."trip_message_reads" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "trip_messages_trip_idx" ON "logistics"."trip_messages" USING btree ("trip_id");--> statement-breakpoint
-- Perbaikan Logistik Tahap 5 (owner 9 Des 2026): pesan kantor <-> awak trip. Tidak dihapus.
CREATE TRIGGER trip_messages_no_delete BEFORE DELETE ON logistics.trip_messages FOR EACH ROW EXECUTE FUNCTION logistics.forbid_delete();
--> statement-breakpoint
CREATE TRIGGER trip_message_reads_no_delete BEFORE DELETE ON logistics.trip_message_reads FOR EACH ROW EXECUTE FUNCTION logistics.forbid_delete();
