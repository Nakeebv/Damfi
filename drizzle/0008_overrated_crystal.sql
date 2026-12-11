CREATE TABLE "circle_mint_bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"environment" text NOT NULL,
	"circle_bank_account_id" text NOT NULL,
	"type" text DEFAULT 'wire' NOT NULL,
	"status" text NOT NULL,
	"description" text,
	"tracking_ref" text,
	"currencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"instructions" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "circle_mint_deposits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"environment" text NOT NULL,
	"circle_deposit_id" text NOT NULL,
	"amount" text NOT NULL,
	"currency" text NOT NULL,
	"status" text NOT NULL,
	"bank_account_id" text,
	"sender_name" text,
	"tracking_ref" text,
	"customer_external_ref" text,
	"allocation_status" text DEFAULT 'unmatched' NOT NULL,
	"allocated_user_id" uuid,
	"journal_id" uuid,
	"transaction_id" uuid,
	"raw" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "circle_mint_deposits_allocation_check" CHECK ("circle_mint_deposits"."allocation_status" in ('unmatched','allocated','ignored'))
);
--> statement-breakpoint
CREATE TABLE "circle_reconciliation_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"environment" text NOT NULL,
	"kind" text NOT NULL,
	"severity" text DEFAULT 'medium' NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"provider_ref" text,
	"detail" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"detected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" text,
	CONSTRAINT "circle_reconciliation_issues_status_check" CHECK ("circle_reconciliation_issues"."status" in ('open','resolved','ignored'))
);
--> statement-breakpoint
CREATE TABLE "circle_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"wallet_id" uuid NOT NULL,
	"circle_transaction_id" text NOT NULL,
	"transaction_type" text,
	"state" text NOT NULL,
	"blockchain" text NOT NULL,
	"token_id" text,
	"asset" text NOT NULL,
	"amount" text DEFAULT '0' NOT NULL,
	"destination_address" text,
	"source_address" text,
	"tx_hash" text,
	"network_fee" text,
	"failure_reason" text,
	"transaction_id" uuid,
	"webhook_event_id" text,
	"raw" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_synced_at" timestamp with time zone,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "circle_wallet_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"environment" text NOT NULL,
	"circle_wallet_set_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "circle_wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"purpose" text DEFAULT 'customer' NOT NULL,
	"wallet_set_id" uuid NOT NULL,
	"circle_wallet_id" text NOT NULL,
	"circle_wallet_set_id" text NOT NULL,
	"blockchain" text NOT NULL,
	"address" text NOT NULL,
	"account_type" text DEFAULT 'EOA' NOT NULL,
	"custody_type" text DEFAULT 'DEVELOPER' NOT NULL,
	"state" text DEFAULT 'LIVE' NOT NULL,
	"ref_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "circle_webhook_events" (
	"notification_id" text PRIMARY KEY NOT NULL,
	"subscription_id" text,
	"notification_type" text NOT NULL,
	"notification_version" integer,
	"notification_timestamp" timestamp with time zone,
	"payload" jsonb NOT NULL,
	"signature_key_id" text,
	"status" text DEFAULT 'received' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_at" timestamp with time zone,
	"processed_at" timestamp with time zone,
	CONSTRAINT "circle_webhook_events_status_check" CHECK ("circle_webhook_events"."status" in ('received','verified','processing','processed','duplicate','ignored','failed'))
);
--> statement-breakpoint
CREATE TABLE "withdrawal_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"asset" text NOT NULL,
	"network" text NOT NULL,
	"blockchain" text NOT NULL,
	"destination_address" text NOT NULL,
	"amount" numeric(30, 8) NOT NULL,
	"fee" numeric(30, 8) DEFAULT '0' NOT NULL,
	"total" numeric(30, 8) NOT NULL,
	"status" text DEFAULT 'awaiting_approval' NOT NULL,
	"idempotency_key" text,
	"circle_wallet_record_id" uuid,
	"circle_transaction_id" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"approved_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failure_code" text,
	"failure_detail" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "withdrawal_requests_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "withdrawal_requests_status_check" CHECK ("withdrawal_requests"."status" in ('awaiting_approval','approved','submitting','submitted','submission_uncertain','completed','failed','cancelled')),
	CONSTRAINT "withdrawal_requests_amount_positive" CHECK ("withdrawal_requests"."amount" > 0 AND "withdrawal_requests"."fee" >= 0 AND "withdrawal_requests"."total" = "withdrawal_requests"."amount" + "withdrawal_requests"."fee")
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "provider" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "circle_ref" text;--> statement-breakpoint
ALTER TABLE "virtual_accounts" ADD COLUMN "provider" text DEFAULT 'noah' NOT NULL;--> statement-breakpoint
ALTER TABLE "circle_mint_deposits" ADD CONSTRAINT "circle_mint_deposits_allocated_user_id_users_id_fk" FOREIGN KEY ("allocated_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "circle_mint_deposits" ADD CONSTRAINT "circle_mint_deposits_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "circle_mint_deposits" ADD CONSTRAINT "circle_mint_deposits_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD CONSTRAINT "circle_transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD CONSTRAINT "circle_transactions_wallet_id_circle_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."circle_wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "circle_transactions" ADD CONSTRAINT "circle_transactions_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "circle_wallets" ADD CONSTRAINT "circle_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "circle_wallets" ADD CONSTRAINT "circle_wallets_wallet_set_id_circle_wallet_sets_id_fk" FOREIGN KEY ("wallet_set_id") REFERENCES "public"."circle_wallet_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawal_requests" ADD CONSTRAINT "withdrawal_requests_circle_wallet_record_id_circle_wallets_id_fk" FOREIGN KEY ("circle_wallet_record_id") REFERENCES "public"."circle_wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "circle_mint_bank_accounts_circle_id_key" ON "circle_mint_bank_accounts" USING btree ("circle_bank_account_id");--> statement-breakpoint
CREATE INDEX "circle_mint_bank_accounts_env_idx" ON "circle_mint_bank_accounts" USING btree ("environment");--> statement-breakpoint
CREATE UNIQUE INDEX "circle_mint_deposits_circle_id_key" ON "circle_mint_deposits" USING btree ("circle_deposit_id");--> statement-breakpoint
CREATE INDEX "circle_mint_deposits_allocation_idx" ON "circle_mint_deposits" USING btree ("allocation_status","created_at");--> statement-breakpoint
CREATE INDEX "circle_reconciliation_issues_status_idx" ON "circle_reconciliation_issues" USING btree ("status","detected_at");--> statement-breakpoint
CREATE UNIQUE INDEX "circle_transactions_circle_id_key" ON "circle_transactions" USING btree ("circle_transaction_id");--> statement-breakpoint
CREATE INDEX "circle_transactions_user_idx" ON "circle_transactions" USING btree ("user_id","first_seen_at");--> statement-breakpoint
CREATE INDEX "circle_transactions_state_idx" ON "circle_transactions" USING btree ("state");--> statement-breakpoint
CREATE UNIQUE INDEX "circle_wallet_sets_environment_key" ON "circle_wallet_sets" USING btree ("environment");--> statement-breakpoint
CREATE UNIQUE INDEX "circle_wallet_sets_circle_id_key" ON "circle_wallet_sets" USING btree ("circle_wallet_set_id");--> statement-breakpoint
CREATE UNIQUE INDEX "circle_wallets_circle_id_key" ON "circle_wallets" USING btree ("circle_wallet_id");--> statement-breakpoint
CREATE UNIQUE INDEX "circle_wallets_user_blockchain_key" ON "circle_wallets" USING btree ("user_id","blockchain") WHERE "circle_wallets"."user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "circle_wallets_treasury_blockchain_key" ON "circle_wallets" USING btree ("blockchain") WHERE "circle_wallets"."purpose" = 'treasury';--> statement-breakpoint
CREATE INDEX "circle_wallets_address_idx" ON "circle_wallets" USING btree ("address");--> statement-breakpoint
CREATE INDEX "circle_webhook_events_status_idx" ON "circle_webhook_events" USING btree ("status","received_at");--> statement-breakpoint
CREATE INDEX "circle_webhook_events_type_idx" ON "circle_webhook_events" USING btree ("notification_type");--> statement-breakpoint
CREATE INDEX "withdrawal_requests_user_idx" ON "withdrawal_requests" USING btree ("user_id","requested_at");--> statement-breakpoint
CREATE INDEX "withdrawal_requests_status_idx" ON "withdrawal_requests" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_circle_ref_key" ON "transactions" USING btree ("circle_ref") WHERE "transactions"."circle_ref" is not null;--> statement-breakpoint
CREATE INDEX "transactions_provider_idx" ON "transactions" USING btree ("provider");--> statement-breakpoint
-- Backfill historical provider provenance without changing any financial row.
UPDATE "transactions" SET "provider" = 'noah' WHERE "noah_ref" IS NOT NULL AND "provider" IS NULL;--> statement-breakpoint
UPDATE "virtual_accounts" SET "provider" = 'noah' WHERE "provider" IS NULL;
