CREATE TABLE "airtable_records" (
	"review_id" text PRIMARY KEY NOT NULL,
	"record_id" text,
	"problem" text,
	"started_at" timestamp with time zone,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "airtable_records" ADD CONSTRAINT "airtable_records_review_id_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."reviews"("id") ON DELETE cascade ON UPDATE no action;