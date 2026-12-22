CREATE SEQUENCE "public"."project_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
ALTER TABLE "log_entries" DROP CONSTRAINT "log_entries_project_id_projects_id_fk";
--> statement-breakpoint
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_project_id_projects_id_fk";
--> statement-breakpoint
ALTER TABLE "submissions" DROP CONSTRAINT "submissions_project_id_projects_id_fk";
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "id" SET DEFAULT nextval('project_number')::text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "legacy_id" text;--> statement-breakpoint
ALTER TABLE "log_entries" ADD CONSTRAINT "log_entries_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_legacy_id_unique" UNIQUE("legacy_id");--> statement-breakpoint
-- Number the existing projects, oldest first, and keep each old id for old links.
-- Journal entries, submissions and reviews follow through ON UPDATE CASCADE.
UPDATE "projects" SET "legacy_id" = "id", "id" = n.num
FROM (SELECT "id" AS old_id, (row_number() OVER (ORDER BY "created_at", "id"))::text AS num FROM "projects") n
WHERE "projects"."id" = n.old_id;--> statement-breakpoint
SELECT setval('project_number', GREATEST(count(*), 1), count(*) > 0) FROM "projects";--> statement-breakpoint
UPDATE "audit_log" SET "target_id" = p."id" FROM "projects" p
WHERE "audit_log"."target_type" = 'project' AND "audit_log"."target_id" = p."legacy_id";--> statement-breakpoint
UPDATE "audit_log" SET "meta" = jsonb_set("audit_log"."meta", '{projectId}', to_jsonb(p."id")) FROM "projects" p
WHERE "audit_log"."meta"->>'projectId' = p."legacy_id";
