CREATE TABLE "hris"."registration_link" (
	"id" smallint PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"code" text,
	"updated_by_account_id" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registration_link_single_row" CHECK ("hris"."registration_link"."id" = 1),
	CONSTRAINT "registration_link_enabled_has_code" CHECK (not "hris"."registration_link"."enabled" or "hris"."registration_link"."code" is not null)
);
--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ALTER COLUMN "account_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "hris"."files" ALTER COLUMN "uploaded_by_account_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD COLUMN "via_registration" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD COLUMN "registration_password_hash" text;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD COLUMN "joined_on" date;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD CONSTRAINT "onboarding_submissions_has_owner" CHECK ("hris"."onboarding_submissions"."account_id" is not null or ("hris"."onboarding_submissions"."via_registration" and "hris"."onboarding_submissions"."registration_password_hash" is not null));--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD CONSTRAINT "onboarding_submissions_approved_has_account" CHECK ("hris"."onboarding_submissions"."status" <> 'APPROVED' or "hris"."onboarding_submissions"."account_id" is not null);--> statement-breakpoint
INSERT INTO "hris"."registration_link" ("id") VALUES (1) ON CONFLICT DO NOTHING;
