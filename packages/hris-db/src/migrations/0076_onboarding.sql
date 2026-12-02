CREATE TYPE "hris"."onboarding_status" AS ENUM('PENDING', 'NEEDS_FIX', 'APPROVED');--> statement-breakpoint
CREATE TABLE "hris"."onboarding_submissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL,
	"status" "hris"."onboarding_status" DEFAULT 'PENDING' NOT NULL,
	"name" text NOT NULL,
	"birth_place" text NOT NULL,
	"birth_date" date NOT NULL,
	"gender" "hris"."gender" NOT NULL,
	"religion" text NOT NULL,
	"marital_status" text NOT NULL,
	"dependents" integer NOT NULL,
	"education" text NOT NULL,
	"national_id" text NOT NULL,
	"phone" text NOT NULL,
	"address" text NOT NULL,
	"emergency_contact_name" text NOT NULL,
	"emergency_contact_phone" text NOT NULL,
	"emergency_contact_relation" text NOT NULL,
	"bank_name" text NOT NULL,
	"bank_account_number" text NOT NULL,
	"bank_account_holder" text NOT NULL,
	"branch_id" integer NOT NULL,
	"photo_file_id" uuid NOT NULL,
	"proposed_login_email" text NOT NULL,
	"fix_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_notice_seen_at" timestamp with time zone,
	"decided_by_account_id" integer,
	"decided_at" timestamp with time zone,
	"employee_id" integer,
	"updated_by_account_id" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "onboarding_submissions_national_id_format" CHECK ("hris"."onboarding_submissions"."national_id" ~ '^[0-9]{16}$'),
	CONSTRAINT "onboarding_submissions_dependents_range" CHECK ("hris"."onboarding_submissions"."dependents" between 0 and 50),
	CONSTRAINT "onboarding_submissions_login_email_format" CHECK ("hris"."onboarding_submissions"."proposed_login_email" ~ '^[a-z]{2,40}[0-9]*@hammielion[.]com$'),
	CONSTRAINT "onboarding_submissions_approved_complete" CHECK (("hris"."onboarding_submissions"."status" = 'APPROVED') = ("hris"."onboarding_submissions"."employee_id" is not null and "hris"."onboarding_submissions"."decided_by_account_id" is not null and "hris"."onboarding_submissions"."decided_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "hris"."employees" ADD COLUMN "photo_file_id" uuid;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD CONSTRAINT "onboarding_submissions_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD CONSTRAINT "onboarding_submissions_photo_file_id_files_id_fk" FOREIGN KEY ("photo_file_id") REFERENCES "hris"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD CONSTRAINT "onboarding_submissions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_submissions_account_unique" ON "hris"."onboarding_submissions" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_submissions_national_id_unique" ON "hris"."onboarding_submissions" USING btree ("national_id");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_submissions_phone_unique" ON "hris"."onboarding_submissions" USING btree ("phone");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_submissions_login_email_unique" ON "hris"."onboarding_submissions" USING btree ("proposed_login_email");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_submissions_employee_unique" ON "hris"."onboarding_submissions" USING btree ("employee_id") WHERE "hris"."onboarding_submissions"."employee_id" is not null;--> statement-breakpoint
ALTER TABLE "hris"."employees" ADD CONSTRAINT "employees_photo_file_id_files_id_fk" FOREIGN KEY ("photo_file_id") REFERENCES "hris"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- HR dan Admin HR memperbaiki formulir yang ditandai salah oleh penyetuju (keputusan owner 2026-12-02).
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'onboarding.correct', 'ALL'::hris.access_scope
FROM hris.positions p WHERE NOT p.full_access AND lower(p.name) IN ('hr', 'admin hr')
ON CONFLICT DO NOTHING;
