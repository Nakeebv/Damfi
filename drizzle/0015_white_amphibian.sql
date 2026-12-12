CREATE TABLE "chain_provider_health" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"environment" text NOT NULL,
	"network" text NOT NULL,
	"configured" boolean DEFAULT false NOT NULL,
	"healthy" boolean DEFAULT false NOT NULL,
	"latency_ms" integer,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"last_block" bigint,
	"last_success_at" timestamp with time zone,
	"last_failure_at" timestamp with time zone,
	"last_error" text,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "chain_provider_health_key" ON "chain_provider_health" USING btree ("provider","environment","network");--> statement-breakpoint
CREATE INDEX "chain_provider_health_checked_idx" ON "chain_provider_health" USING btree ("checked_at");