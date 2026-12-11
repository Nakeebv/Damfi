DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'journal_entries_positive') THEN
    ALTER TABLE journal_entries ADD CONSTRAINT journal_entries_positive CHECK (debit >= 0 AND credit >= 0);
  END IF;
END
$do$;--> statement-breakpoint
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'journal_entries_one_side') THEN
    ALTER TABLE journal_entries ADD CONSTRAINT journal_entries_one_side CHECK ((debit > 0) <> (credit > 0));
  END IF;
END
$do$;
