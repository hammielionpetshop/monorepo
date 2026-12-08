-- Logistik Tahap 2 "Surat Jalan mulai pakai" (owner 2026-12-09, spec LT1 §12.4): tanggal mulai pakai di config,
-- tanda nota lama sudah dicek admin, dan tiga kejadian baru. Tidak mengubah data lama; tanggal kosong = perilaku lama.
ALTER TABLE "logistics"."delivery_note_events" DROP CONSTRAINT "delivery_note_events_kind";--> statement-breakpoint
ALTER TABLE "logistics"."config" ADD COLUMN "go_live_on" date;--> statement-breakpoint
ALTER TABLE "logistics"."config" ADD COLUMN "paid_late_days" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "logistics"."config" ADD COLUMN "go_live_by_account_id" integer;--> statement-breakpoint
ALTER TABLE "logistics"."config" ADD COLUMN "go_live_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "logistics"."delivery_notes" ADD COLUMN "cutover_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "logistics"."delivery_note_events" ADD CONSTRAINT "delivery_note_events_kind" CHECK ("logistics"."delivery_note_events"."kind" in ('ON_TRIP', 'RELEASED', 'TRIP_CANCELLED', 'TRIP_CLOSED', 'LOADED', 'NOT_READY', 'DELIVERED', 'TOMORROW', 'FAILED', 'RETRY', 'RESENT', 'DROPPED', 'REOPENED', 'PENDING_CLOSED', 'KASIR_CHANGED', 'KASIR_KEPT', 'OUTSIDE_DELIVERED', 'CUTOVER_WAITING', 'CUTOVER_UNDONE'));