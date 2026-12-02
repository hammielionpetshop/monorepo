CREATE TABLE "auth"."login_policy" (
	"id" smallint PRIMARY KEY NOT NULL,
	"legacy_login_disabled" boolean DEFAULT false NOT NULL,
	"changed_by_account_id" integer,
	"changed_at" timestamp with time zone,
	CONSTRAINT "login_policy_single_row" CHECK (id = 1)
);
--> statement-breakpoint
ALTER TABLE "auth"."accounts" ADD COLUMN "login_email" varchar(255);--> statement-breakpoint
ALTER TABLE "auth"."accounts" ADD COLUMN "legacy_login_exempt" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_login_email_unique" ON "auth"."accounts" USING btree ("login_email");--> statement-breakpoint
ALTER TABLE "auth"."accounts" ADD CONSTRAINT "accounts_login_email_format" CHECK ("auth"."accounts"."login_email" IS NULL OR "auth"."accounts"."login_email" ~ '^[a-z]{2,40}[0-9]*@hammielion[.]com$');--> statement-breakpoint
-- Satu baris sakelar; bawaan MATI (login lama tetap berlaku).
INSERT INTO "auth"."login_policy" ("id") VALUES (1) ON CONFLICT DO NOTHING;
