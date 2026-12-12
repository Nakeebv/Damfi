CREATE TABLE "circle_treasuries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"environment" text NOT NULL,
	"blockchain" text NOT NULL,
	"network" text NOT NULL,
	"asset" text DEFAULT 'USDC' NOT NULL,
	"token_id" text NOT NULL,
	"wallet_record_id" uuid NOT NULL,
	"circle_wallet_id" text NOT NULL,
	"address" text NOT NULL,
	"label" text,
	"status" text DEFAULT 'inactive' NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"verified_at" timestamp with time zone,
	"verified_by" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "circle_treasuries_status_check" CHECK ("circle_treasuries"."status" in ('active','inactive','restricted'))
);
--> statement-breakpoint
DROP INDEX "circle_wallets_treasury_blockchain_key";--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD COLUMN "treasury_id" uuid;--> statement-breakpoint
ALTER TABLE "circle_treasuries" ADD CONSTRAINT "circle_treasuries_wallet_record_id_circle_wallets_id_fk" FOREIGN KEY ("wallet_record_id") REFERENCES "public"."circle_wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "circle_treasuries_wallet_key" ON "circle_treasuries" USING btree ("wallet_record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "circle_treasuries_env_chain_asset_wallet_key" ON "circle_treasuries" USING btree ("environment","blockchain","asset","circle_wallet_id");--> statement-breakpoint
CREATE INDEX "circle_treasuries_lookup_idx" ON "circle_treasuries" USING btree ("environment","blockchain","asset","status","priority");--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_treasury_id_circle_treasuries_id_fk" FOREIGN KEY ("treasury_id") REFERENCES "public"."circle_treasuries"("id") ON DELETE restrict ON UPDATE no action;