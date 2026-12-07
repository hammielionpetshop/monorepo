ALTER TABLE "hris"."onboarding_submissions" ADD COLUMN "job_application_id" integer;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD COLUMN "applicant_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "hris"."job_applications" ADD COLUMN "hire_token_hash" text;--> statement-breakpoint
ALTER TABLE "hris"."job_applications" ADD COLUMN "hire_token_expires_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_submissions_job_application_unique" ON "hris"."onboarding_submissions" USING btree ("job_application_id") WHERE "hris"."onboarding_submissions"."job_application_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "job_applications_hire_token_unique" ON "hris"."job_applications" USING btree ("hire_token_hash") WHERE "hris"."job_applications"."hire_token_hash" is not null;--> statement-breakpoint
ALTER TABLE "hris"."onboarding_submissions" ADD CONSTRAINT "onboarding_submissions_applicant_pair" CHECK (("hris"."onboarding_submissions"."job_application_id" is null) = ("hris"."onboarding_submissions"."applicant_snapshot" is null));--> statement-breakpoint
ALTER TABLE "hris"."job_applications" ADD CONSTRAINT "job_applications_hire_token_pair" CHECK (("hris"."job_applications"."hire_token_hash" is null) = ("hris"."job_applications"."hire_token_expires_at" is null));