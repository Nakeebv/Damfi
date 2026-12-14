CREATE TABLE "document_delivery_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_generation_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"document_type" text NOT NULL,
	"reference" text,
	"statement_id" uuid,
	"transaction_id" uuid,
	"currency" text,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone,
	"status" text NOT NULL,
	"failure_category" text,
	"diagnostic" text,
	"correlation_id" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financial_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"document_type" text NOT NULL,
	"reference" text NOT NULL,
	"statement_id" uuid,
	"transaction_id" uuid,
	"content_type" text DEFAULT 'application/pdf' NOT NULL,
	"pdf_base64" text NOT NULL,
	"sha256" text NOT NULL,
	"byte_size" integer NOT NULL,
	"generation_version" text DEFAULT 'pdf-v1' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "status" text DEFAULT 'issued' NOT NULL;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "accounting_policy" text DEFAULT 'available_ledger_v1' NOT NULL;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "generation_version" text DEFAULT 'statement-html-v1' NOT NULL;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "pdf_document_id" uuid;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "pdf_sha256" text;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "pdf_byte_size" integer;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "superseded_by" uuid;--> statement-breakpoint
ALTER TABLE "account_statements" ADD COLUMN "issued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "document_delivery_events" ADD CONSTRAINT "document_delivery_events_document_id_financial_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."financial_documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_delivery_events" ADD CONSTRAINT "document_delivery_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_generation_events" ADD CONSTRAINT "document_generation_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_documents" ADD CONSTRAINT "financial_documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_delivery_events_document_idx" ON "document_delivery_events" USING btree ("document_id","created_at");--> statement-breakpoint
CREATE INDEX "document_generation_events_user_idx" ON "document_generation_events" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "financial_documents_user_idx" ON "financial_documents" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "financial_documents_statement_idx" ON "financial_documents" USING btree ("statement_id");--> statement-breakpoint
CREATE INDEX "journal_entries_account_journal_idx" ON "journal_entries" USING btree ("account_id","journal_id");--> statement-breakpoint
CREATE INDEX "journals_posted_idx" ON "journals" USING btree ("posted_at");