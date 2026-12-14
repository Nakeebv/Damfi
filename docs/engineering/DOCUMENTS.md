# Financial document architecture

## Generation

PDFs are generated server-side with `pdf-lib` using the project's Plex/Manrope fonts and the DamFi logo. The browser print view remains available.

- **Statements:** ledger-derived rows; A4; dynamic pagination; repeated table headings; page numbering.
- **Receipts:** actual transaction/chain fields; A4 one page.

## Statement accounting policy

`available_ledger_v1`: only posted entries on `customer:<user>:<currency>:available`. Reserved funds are excluded and labelled. Opening is the sum before the period; closing is opening + credits − debits. Entries are ordered by `posted_at`, then journal-entry ID. Pending/failed transactions are not posted and are excluded. Reversal journals remain visible as posted accounting movements.

## Bounds

- Maximum period: `STATEMENT_MAX_PERIOD_DAYS` (default 366).
- Maximum rows: `STATEMENT_MAX_ROWS` (default 1000).
- Retrieval uses `LIMIT max+1`; exceeding it returns a split-period error, never a truncated statement.
- Fee totals use a single aggregate query.

## Storage and integrity

- PDF bytes are stored in `financial_documents.pdf_base64` in PostgreSQL; no public bucket.
- `financial_documents.sha256` and `account_statements.pdf_sha256` bind the delivered bytes.
- `account_statements.integrity_hash` binds the ledger-derived snapshot.
- Delivery re-verifies both hashes and records a refused delivery on mismatch.
- PDF downloads require an authenticated session and customer ownership; responses are `private, no-store` with `attachment`.
- Generation success/failure, duration, category, correlation ID and delivery events are persisted.

## Known limitations

- Database PDF storage is private but not an external object store; size/retention management is not automated.
- No signed short-lived URL; delivery is authenticated streaming.
- Statement replacement/supersession is modelled with `superseded_by` but no replacement UI/endpoint exists.
- Automated PDF text extraction is not installed; verification uses page count/structure and rendered visual inspection.
- PDF assets are traced for deployment, but standalone deployment was not exercised.

## Immutability and idempotency (2026 milestone)

- Receipts are stored on first issuance with a PDF, snapshot, hash and version.
- Repeated customer downloads return the stored PDF; they do not rebuild from changed transaction state.
- Admin reissue requires a reason, creates a new version linked by `previous_document_id`, and marks the prior version `superseded`.
- Statement generation uses a SHA-256 idempotency key over customer, currency, UTC range, policy and generation version. A unique database index resolves concurrent identical requests to one statement.
- Failed statements clear their idempotency key so a later retry can create a new, auditable reference.
- Statements support a controlled admin supersession: new reference, `supersedes`/`superseded_by`, reason, actor and retained PDFs.
- Lifecycle: requested → generating → issued; failures → failed; replacements → superseded.
- Stale requested/generating records can be recovered to failed without issuing a document.
