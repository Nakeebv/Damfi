ALTER TABLE "circle_transactions" ADD COLUMN "chain_state" text;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_block_number" bigint;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_block_hash" text;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_confirmations" integer;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_required_confirmations" integer;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_finalized" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_commitment" text;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_slot" bigint;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_log_index" integer;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_gas_used" text;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_fee" text;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_failure_reason" text;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_last_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_observed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD COLUMN "chain_evidence" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "circle_transactions_chain_track_idx" ON "circle_transactions" USING btree ("chain_finalized","chain_last_checked_at");