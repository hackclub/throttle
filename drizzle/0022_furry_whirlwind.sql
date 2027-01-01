CREATE TABLE "help_reminders" (
	"day" date PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "help_tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"channel_id" text NOT NULL,
	"question_ts" text NOT NULL,
	"asker_slack_id" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"claimed_by_slack_id" text,
	"claimed_at" timestamp with time zone,
	"first_reply_at" timestamp with time zone,
	"resolved_by_slack_id" text,
	"resolved_at" timestamp with time zone,
	"reply_ts" text,
	"card_ts" text,
	"answer_id" text,
	"answer_wrong" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "help_tickets_status" CHECK ("help_tickets"."status" in ('open', 'claimed', 'resolved'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "help_tickets_question_idx" ON "help_tickets" USING btree ("channel_id","question_ts");--> statement-breakpoint
CREATE INDEX "help_tickets_status_idx" ON "help_tickets" USING btree ("status");