ALTER TABLE "hris"."job_application_tests" ADD COLUMN "interrupted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "hris"."job_applications" ADD COLUMN "test_token_issued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hris"."job_posting" ADD COLUMN "gender_preference" text DEFAULT 'ALL' NOT NULL;--> statement-breakpoint
ALTER TABLE "hris"."job_posting" ADD CONSTRAINT "job_posting_gender_preference" CHECK ("hris"."job_posting"."gender_preference" in ('ALL', 'FEMALE', 'MALE'));