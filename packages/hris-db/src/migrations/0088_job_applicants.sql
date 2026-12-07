CREATE TYPE "hris"."job_application_status" AS ENUM('NEW', 'INTERVIEW', 'ACCEPTED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "hris"."job_test_section" AS ENUM('ADD', 'SUBTRACT', 'MULTIPLY');--> statement-breakpoint
CREATE TABLE "hris"."job_application_tests" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"section" "hris"."job_test_section" NOT NULL,
	"seconds" smallint NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"questions" jsonb NOT NULL,
	"answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"answered" smallint DEFAULT 0 NOT NULL,
	"correct" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "job_application_tests_counts" CHECK ("hris"."job_application_tests"."correct" between 0 and "hris"."job_application_tests"."answered")
);
--> statement-breakpoint
CREATE TABLE "hris"."job_applications" (
	"id" serial PRIMARY KEY NOT NULL,
	"status" "hris"."job_application_status" DEFAULT 'NEW' NOT NULL,
	"name" text NOT NULL,
	"birth_place" text NOT NULL,
	"birth_date" date NOT NULL,
	"gender" "hris"."gender" NOT NULL,
	"religion" text NOT NULL,
	"marital_status" text NOT NULL,
	"education" text NOT NULL,
	"phone" text NOT NULL,
	"address" text NOT NULL,
	"position" text NOT NULL,
	"photo_file_id" uuid NOT NULL,
	"test_token_hash" text,
	"no_experience" boolean DEFAULT false NOT NULL,
	"experiences" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"posting_snapshot" jsonb NOT NULL,
	"interview_at" timestamp with time zone,
	"interview_place" text,
	"applicant_note" text,
	"internal_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status_changed_at" timestamp with time zone,
	"status_changed_by_account_id" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_applications_phone_format" CHECK ("hris"."job_applications"."phone" ~ '^0[0-9]{8,13}$'),
	CONSTRAINT "job_applications_experience_list" CHECK (jsonb_typeof("hris"."job_applications"."experiences") = 'array' and jsonb_array_length("hris"."job_applications"."experiences") <= 5),
	CONSTRAINT "job_applications_experience_or_none" CHECK ("hris"."job_applications"."no_experience" = (jsonb_array_length("hris"."job_applications"."experiences") = 0)),
	CONSTRAINT "job_applications_interview_has_time" CHECK ("hris"."job_applications"."status" <> 'INTERVIEW' or "hris"."job_applications"."interview_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "hris"."job_posting" (
	"id" smallint PRIMARY KEY NOT NULL,
	"opens_on" date,
	"closes_on" date,
	"positions" text[] DEFAULT '{}'::text[] NOT NULL,
	"operating_hours" text DEFAULT '' NOT NULL,
	"training_months" smallint DEFAULT 0 NOT NULL,
	"training_wages" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"training_bonus" integer DEFAULT 0 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"updated_by_account_id" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_posting_single_row" CHECK ("hris"."job_posting"."id" = 1),
	CONSTRAINT "job_posting_dates_order" CHECK ("hris"."job_posting"."opens_on" is null or "hris"."job_posting"."closes_on" is null or "hris"."job_posting"."opens_on" <= "hris"."job_posting"."closes_on"),
	CONSTRAINT "job_posting_training_months_range" CHECK ("hris"."job_posting"."training_months" between 0 and 24),
	CONSTRAINT "job_posting_wages_match_months" CHECK (coalesce(array_length("hris"."job_posting"."training_wages", 1), 0) = "hris"."job_posting"."training_months"),
	CONSTRAINT "job_posting_bonus_not_negative" CHECK ("hris"."job_posting"."training_bonus" >= 0)
);
--> statement-breakpoint
ALTER TABLE "hris"."job_application_tests" ADD CONSTRAINT "job_application_tests_application_id_job_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "hris"."job_applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."job_applications" ADD CONSTRAINT "job_applications_photo_file_id_files_id_fk" FOREIGN KEY ("photo_file_id") REFERENCES "hris"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_application_tests_section_unique" ON "hris"."job_application_tests" USING btree ("application_id","section");--> statement-breakpoint
CREATE INDEX "job_applications_phone_idx" ON "hris"."job_applications" USING btree ("phone","birth_date");--> statement-breakpoint
CREATE INDEX "job_applications_status_idx" ON "hris"."job_applications" USING btree ("status","submitted_at");--> statement-breakpoint
INSERT INTO "hris"."job_posting" ("id", "positions") VALUES (1, ARRAY['Kasir', 'Pramuniaga', 'Helper Gudang']) ON CONFLICT DO NOTHING;
