ALTER TABLE "account_statements" ADD COLUMN "generation_owner" text;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "lease_until" timestamp with time zone;