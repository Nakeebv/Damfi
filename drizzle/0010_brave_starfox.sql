ALTER TABLE "virtual_accounts" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "virtual_accounts" ADD COLUMN "last_synced_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "virtual_accounts_user_currency_active_key" ON "virtual_accounts" USING btree ("user_id","currency") WHERE "virtual_accounts"."demo" = 'false';