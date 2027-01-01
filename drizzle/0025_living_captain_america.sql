ALTER TABLE "deleted_projects" ALTER COLUMN "category" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "category" DROP NOT NULL;