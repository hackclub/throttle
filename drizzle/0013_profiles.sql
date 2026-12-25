CREATE SEQUENCE "public"."profile_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "number" integer DEFAULT nextval('profile_number') NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "name_is_custom" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "bio" text;--> statement-breakpoint
-- Number everyone who already signed up, oldest first.
UPDATE "users" SET "number" = n.num
FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS num FROM "users") n
WHERE "users"."id" = n."id";--> statement-breakpoint
SELECT setval('profile_number', GREATEST(count(*), 1), count(*) > 0) FROM "users";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_number_unique" UNIQUE("number");