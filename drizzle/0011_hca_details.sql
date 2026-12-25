CREATE TABLE "hca_details_access" (
	"user_id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"shared_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "asked_for_details" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "hca_details_access" ADD CONSTRAINT "hca_details_access_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;