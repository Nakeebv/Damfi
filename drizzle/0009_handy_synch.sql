CREATE TABLE "circle_wallet_creation_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"network" text NOT NULL,
	"blockchain" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"idempotency_key" text NOT NULL,
	"circle_wallet_id" text,
	"address" text,
	"error_code" text,
	"error_detail" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "circle_wallet_creation_status_check" CHECK ("circle_wallet_creation_requests"."status" in ('pending','succeeded','failed'))
);
--> statement-breakpoint
ALTER TABLE "circle_wallet_creation_requests" ADD CONSTRAINT "circle_wallet_creation_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "circle_wallet_creation_user_blockchain_key" ON "circle_wallet_creation_requests" USING btree ("user_id","blockchain");--> statement-breakpoint
CREATE INDEX "circle_wallet_creation_status_idx" ON "circle_wallet_creation_requests" USING btree ("status","updated_at");