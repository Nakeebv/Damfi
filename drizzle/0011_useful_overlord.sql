CREATE TABLE "circle_webhook_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"environment" text NOT NULL,
	"provider_subscription_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "circle_webhook_subscriptions_provider_id_key" ON "circle_webhook_subscriptions" USING btree ("provider_subscription_id");--> statement-breakpoint
CREATE INDEX "circle_webhook_subscriptions_environment_idx" ON "circle_webhook_subscriptions" USING btree ("environment");