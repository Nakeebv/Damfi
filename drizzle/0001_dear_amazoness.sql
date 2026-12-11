ALTER TABLE "users" ADD COLUMN "kyc_session_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "kyc_session_created_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "kyc_session_expires_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "users_noah_customer_id_key" ON "users" USING btree ("noah_customer_id") WHERE "users"."noah_customer_id" is not null;