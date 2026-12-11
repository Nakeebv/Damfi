CREATE TABLE "provider_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"channel_id" text NOT NULL,
	"form_session_id" text NOT NULL,
	"payment_method_id" text,
	"crypto_currency" text NOT NULL,
	"crypto_amount" text,
	"fiat_currency" text,
	"fiat_amount" text,
	"rate" text,
	"total_fee" text,
	"breakdown" jsonb,
	"signed_quote" text NOT NULL,
	"expiry" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"consumed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "provider_workflows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"quote_id" uuid,
	"external_id" text NOT NULL,
	"rule_id" text,
	"workflow_reference" text,
	"crypto_currency" text NOT NULL,
	"network" text NOT NULL,
	"source_address" text NOT NULL,
	"deposit_address" text,
	"payment_method_id" text,
	"form_session_id" text,
	"status" text DEFAULT 'submitting' NOT NULL,
	"failure_classification" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_synced_at" timestamp with time zone,
	"last_webhook_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_workflows_external_id_unique" UNIQUE("external_id")
);
--> statement-breakpoint
ALTER TABLE "provider_quotes" ADD CONSTRAINT "provider_quotes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_workflows" ADD CONSTRAINT "provider_workflows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_workflows" ADD CONSTRAINT "provider_workflows_quote_id_provider_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."provider_quotes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_quotes_user_idx" ON "provider_quotes" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "provider_workflows_user_idx" ON "provider_workflows" USING btree ("user_id","status");