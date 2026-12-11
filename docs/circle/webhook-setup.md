# Webhook processing

## Endpoint

`POST https://YOUR_DOMAIN/api/webhooks/circle`

Circle requires a public HTTPS endpoint that answers `HEAD` (subscription validation) and `POST`. DamFi returns `200` only
after the event is processed or identified as a duplicate; a processing failure returns `500` so Circle retries.

Subscribe to `transactions.inbound` and `transactions.outbound`. Subscriptions can be created with
`POST /v2/notifications/subscriptions`; DamFi does not create one automatically at boot.

## Verification

Circle signs each v2 notification with ECDSA-SHA256 over the raw request body.

| Header | Meaning |
| --- | --- |
| `X-Circle-Signature` | Base64 DER ECDSA signature of the raw bytes |
| `X-Circle-Key-Id` | UUID of the public key |

Steps:

1. Read the raw body **before** parsing JSON.
2. Fetch `GET /v2/notifications/publicKey/{keyId}` with the Wallets API key; cache the decoded SPKI key by key id.
3. `crypto.createVerify("SHA256").update(rawBody).verify(publicKey, signature, "base64")`.
4. Reject with `401` on any failure.
5. Only then parse the v2 envelope.

Do not re-serialize JSON before verification. Do not accept a missing key id. Do not use a hardcoded key.

## Persistence

`circle_webhook_events` stores:

- `notification_id` (primary key; the dedupe key reused across retries)
- `subscription_id`, `notification_type`, `notification_version`, `notification_timestamp`
- the complete signed payload as JSON
- `signature_key_id`, `received_at`, `verified_at`
- `status` (`received`, `verified`, `processing`, `processed`, `ignored`, `failed`, `duplicate`)
- `attempts`, `last_error`, `processed_at`

The event is stored before processing. A failed handler marks `failed` with a bounded error string. An admin can retry by id.

## Processing separation

| Stage | Guarantee |
| --- | --- |
| Receipt | Rate-limited; no database write |
| Verification | Raw-body signature over Circle's key |
| Persistence | Durable row with the signed payload |
| Processing | Status transitions; dispatch by notification type |
| Financial posting | Only after an authoritative `GET /transactions/{id}` and only in a DB transaction |
| Completion | Event marked processed only after the handler commits |

## Idempotency and ordering

- Duplicate `notification_id` is a no-op.
- Provider transactions are unique by `circle_transaction_id`; deposits lock the row `FOR UPDATE` before posting.
- Journal idempotency keys are derived from the provider transaction or withdrawal id.
- State never regresses: a completed withdrawal ignores a later non-terminal event.
- A missing `CONFIRMED` does not block a later `COMPLETE`.
- An out-of-order `CONFIRMED` after `COMPLETE` does not credit twice.

## Outbound events

The notification id is the Circle transaction id. DamFi looks up the withdrawal by `circle_transaction_id`, fetches the
authoritative transaction, and applies the terminal state. If the withdrawal is not found yet (webhook racing the submission
commit), the event is stored as ignored and reconciliation resolves it.

## Replay and audit

- The full signed payload is retained for audit.
- Replays with the same notification id are ignored.
- An admin retry reprocesses the stored payload; it cannot alter the original signature or event id.
- The provider key is cached; a key rotation is picked up by id.

## Source IP allowlisting

Circle publishes webhook source IPs. DamFi does not hardcode them because they can change; if an operator adds an allowlist at
the proxy, it must include both production and sandbox ranges and must not replace signature verification.

## Failure matrix

| Condition | Response | State |
| --- | --- | --- |
| Wallets disabled | 503 | No row |
| Missing/invalid signature | 401 | No row |
| Invalid JSON/version/id | 400 | No row |
| Duplicate processed event | 200 | No change |
| Circle API read fails | 500 | `failed`, retryable |
| Wallet unknown | 409/500 | `failed`, needs mapping |
| Ledger posting fails | 500 | Transaction rolled back, `failed` |
| Unhandled event type | 200 | `ignored` |

## Required public endpoint

- Public HTTPS URL. In sandbox, local HTTP is permitted for development only.
- Must answer **HEAD** (Circle validates the endpoint when subscribing) and **POST**.
- POST must return 2XX after persistence/processing, or Circle retries.
- DamFi route: `/api/webhooks/circle`; default URL `${APP_URL}/api/webhooks/circle`, overridable with
  `CIRCLE_WEBHOOK_ENDPOINT`.
- A Wallets API key is required to fetch the verification public key.

## Events and lifecycle

Subscribe to `transactions.inbound` and `transactions.outbound`. Do not subscribe to challenges/contracts events; DamFi
does not use them. Circle v2 envelope fields: `subscriptionId`, `notificationId`, `notificationType`, `notification`,
`timestamp`, `version: 2`.

## Signature verification details

- `X-Circle-Signature`: base64 ECDSA-SHA256 over the **raw** body.
- `X-Circle-Key-Id`: UUID used at `GET /v2/notifications/publicKey/{id}`.
- The public key is base64 DER SPKI (P-256), cached by key id.
- Verify before parsing JSON. Do not re-serialize the body.
- Missing headers, invalid signatures and unsupported versions are rejected before any database write.

## Retry and idempotency

- `notificationId` is stable across Circle retries and is the primary dedupe key.
- Delivery is at-least-once and unordered. `CONFIRMED` may be omitted or arrive after `COMPLETE`.
- A duplicate processed event is a no-op.
- A failed handler stores `failed`, keeps the payload and can be retried by an admin.
- Circle controls delivery retries; DamFi does not auto-repost financial writes.

## Authoritative transaction verification

A webhook is a signal, not evidence. DamFi fetches `GET /v1/w3s/transactions/{id}` and validates wallet ownership, type,
token, destination, amount and terminal state before credit. The provider transaction id and journal idempotency key prevent
double posting.

## Registration (future phase)

This pre-API milestone does **not** create a subscription. The later controlled phase must:

1. deploy the endpoint and verify HEAD;
2. create the subscription with the Wallets key;
3. send/observe one signed sandbox delivery;
4. verify signature, dedupe and processing;
5. confirm webhook logs and operator visibility.

No registration call exists in the current admin UI.

## Monitoring

- Admin `/admin/circle/webhooks`: received, verified, processed, failed, duplicate, ignored, attempts and bounded error.
- Reconciliation re-reads `CONFIRMED`/`SENT` inbound transactions and pending outbound withdrawals.
- Alert on failed-event growth, repeated signature failures, unknown wallet ids and stale submissions.
- Retain the original signed payload for audit; never log secrets.
