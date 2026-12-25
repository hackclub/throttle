CREATE TABLE "hackatime_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"hackatime_id" integer NOT NULL,
	"token" text NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_hackatime" (
	"hackatime_id" integer NOT NULL,
	"name" text NOT NULL,
	"project_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"design_until" timestamp with time zone NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"design_seconds" integer DEFAULT 0 NOT NULL,
	"design_ai_seconds" integer DEFAULT 0 NOT NULL,
	"build_seconds" integer DEFAULT 0 NOT NULL,
	"build_ai_seconds" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "project_hackatime_hackatime_id_name_pk" PRIMARY KEY("hackatime_id","name")
);
--> statement-breakpoint
ALTER TABLE "hackatime_accounts" ADD CONSTRAINT "hackatime_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_hackatime" ADD CONSTRAINT "project_hackatime_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "project_hackatime_project" ON "project_hackatime" USING btree ("project_id");