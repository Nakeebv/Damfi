CREATE TABLE "feature_controls" (
	"key" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"maintenance" boolean DEFAULT false NOT NULL,
	"reason" text,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "supersedes" uuid;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "supersession_reason" text;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "superseded_by_actor" text;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "superseded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "status" text DEFAULT 'issued' NOT NULL;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "previous_document_id" uuid;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "superseded_by" uuid;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "superseded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "superseded_by_actor" text;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "supersession_reason" text;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD COLUMN "issued_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "account_statements_idempotency_key" ON "account_statements" USING btree ("idempotency_key") WHERE "account_statements"."idempotency_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "financial_documents_statement_issued_key" ON "financial_documents" USING btree ("statement_id") WHERE "financial_documents"."statement_id" is not null and "financial_documents"."status" = 'issued';--> statement-breakpoint
CREATE UNIQUE INDEX "financial_documents_receipt_current_key" ON "financial_documents" USING btree ("transaction_id") WHERE "financial_documents"."transaction_id" is not null and "financial_documents"."document_type" = 'receipt' and "financial_documents"."status" = 'issued';