ALTER TYPE "public"."order_status" ADD VALUE 'ordered' BEFORE 'fulfilled';--> statement-breakpoint
CREATE TABLE "order_sourcing" (
	"order_id" text PRIMARY KEY NOT NULL,
	"item_id" text NOT NULL,
	"country" text NOT NULL,
	"status" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"problem" text,
	"run_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "ordered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "ordered_by_id" text;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "via" text;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "seller" text;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "seller_url" text;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "cost_cents" integer;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "tracking_url" text;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "buying_by_id" text;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD COLUMN "buying_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "order_sourcing" ADD CONSTRAINT "order_sourcing_order_id_shop_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."shop_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_sourcing_reuse_idx" ON "order_sourcing" USING btree ("item_id","country","finished_at");--> statement-breakpoint
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_ordered_by_id_users_id_fk" FOREIGN KEY ("ordered_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_buying_by_id_users_id_fk" FOREIGN KEY ("buying_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_cost_not_negative" CHECK ("shop_orders"."cost_cents" >= 0);