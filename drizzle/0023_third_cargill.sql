CREATE TABLE "fuel_bonuses" (
	"review_id" text NOT NULL,
	"kind" text NOT NULL,
	"user_id" text NOT NULL,
	"percent" integer NOT NULL,
	"fuel" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fuel_bonuses_review_id_kind_pk" PRIMARY KEY("review_id","kind"),
	CONSTRAINT "fuel_bonuses_kind" CHECK ("fuel_bonuses"."kind" in ('streak', 'resolution')),
	CONSTRAINT "fuel_bonuses_positive" CHECK ("fuel_bonuses"."fuel" > 0)
);
--> statement-breakpoint
CREATE TABLE "resolutions" (
	"user_id" text PRIMARY KEY NOT NULL,
	"goal_days" integer NOT NULL,
	"note" text,
	"starts_on" date NOT NULL,
	"kept_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resolutions_goal" CHECK ("resolutions"."goal_days" between 1 and 366)
);
--> statement-breakpoint
CREATE TABLE "streak_notices" (
	"key" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "log_entries" ADD COLUMN "day" date;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "streak_dms" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "fuel_bonuses" ADD CONSTRAINT "fuel_bonuses_review_id_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_bonuses" ADD CONSTRAINT "fuel_bonuses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resolutions" ADD CONSTRAINT "resolutions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fuel_bonuses_user_idx" ON "fuel_bonuses" USING btree ("user_id");