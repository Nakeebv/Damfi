import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    fullName: text("full_name").notNull(),
    tag: text("tag").notNull().unique(),
    country: text("country").notNull().default("US"),
    // unverified | pending | verified | declined
    kycStatus: text("kyc_status").notNull().default("unverified"),
    // LEGACY (audit only): Noah customer reference from the retired integration.
    // No active code reads or writes this column. Retained so historical KYC
    // provenance is not destroyed. Circle Wallets do not use a provider customer
    // record; ownership is tracked in circle_wallets.
    noahCustomerId: text("noah_customer_id"),
    // Hosted KYC session audit. Only a SHA-256 fingerprint of the bearer session
    // token is stored — never the hosted URL or a document.
    kycSessionHash: text("kyc_session_hash"),
    kycSessionCreatedAt: timestamp("kyc_session_created_at", { withTimezone: true }),
    kycSessionExpiresAt: timestamp("kyc_session_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_noah_customer_id_key")
      .on(t.noahCustomerId)
      .where(sql`${t.noahCustomerId} is not null`),
  ],
);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the session token
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const balances = pgTable(
  "balances",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    asset: text("asset").notNull(), // USD | EUR | USDC | BTC | ETH
    amount: numeric("amount", { precision: 30, scale: 8 }).notNull().default("0"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.asset] })],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // deposit | send | receive | swap | withdraw | payout | bill | funding
    kind: text("kind").notNull(),
    asset: text("asset").notNull(),
    // signed: positive = credit, negative = debit
    amount: numeric("amount", { precision: 30, scale: 8 }).notNull(),
    fee: numeric("fee", { precision: 30, scale: 8 }).notNull().default("0"),
    // pending | completed | failed
    status: text("status").notNull().default("completed"),
    title: text("title").notNull(),
    counterparty: text("counterparty"),
    // LEGACY (audit only): Noah object id (FiatDeposit.ID or Transaction.ID).
    // Retained for historical reconciliation evidence. New Circle references
    // live in transactions.circle_ref and circle_transactions.
    noahRef: text("noah_ref").unique(),
    // Active provider reference. Only "circle" rows can be created by the
    // current application; historical rows are marked "noah" by migration 0008.
    provider: text("provider"),
    // Circle transaction id (UUID) for traceability. Unique when present.
    circleRef: text("circle_ref"),
    // Client/operator idempotency key. Unique when present so a retried transfer
    // or funding operation can never post a second ledger entry.
    idempotencyKey: text("idempotency_key"),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("transactions_user_created_idx").on(t.userId, t.createdAt),
    uniqueIndex("transactions_idempotency_key_key")
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
    uniqueIndex("transactions_circle_ref_key")
      .on(t.circleRef)
      .where(sql`${t.circleRef} is not null`),
    index("transactions_provider_idx").on(t.provider),
  ],
);

export const virtualAccounts = pgTable(
  "virtual_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    currency: text("currency").notNull(), // USD | EUR
    rail: text("rail").notNull(), // BankAch | BankSepa | ...
    accountNumber: text("account_number").notNull(),
    bankCode: text("bank_code"),
    bankName: text("bank_name"),
    holderName: text("holder_name"),
    bankAddress: text("bank_address"),
    paymentMethodId: text("payment_method_id"),
    // LEGACY (audit only): Noah virtual account id. No active code writes this.
    noahVirtualAccountId: text("noah_virtual_account_id"),
    // Provider that issued this account. Noah is the fiat provider; Circle
    // Wallets never issues customer bank accounts.
    provider: text("provider").notNull().default("noah"),
    // active | restricted | closed. Provider policy remains authoritative.
    status: text("status").notNull().default("active"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    related: jsonb("related").$type<Record<string, unknown>[]>().notNull().default([]),
    demo: text("demo").notNull().default("false"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("virtual_accounts_user_idx").on(t.userId),
    uniqueIndex("virtual_accounts_user_currency_active_key")
      .on(t.userId, t.currency)
      .where(sql`${t.demo} = 'false'`),
  ],
);

export const webhookEvents = pgTable("webhook_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("received"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * DamFi customer pricing. Each save appends a new version and deactivates the
 * previous rule; completed transactions keep their own fee snapshot.
 */
export const pricingRules = pgTable(
  "pricing_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    service: text("service").notNull(), // ach | fednow | wire_domestic | wire_international | fx_conversion | crypto_conversion | crypto_withdrawal
    currency: text("currency").notNull().default("USD"),
    country: text("country"), // null = default
    pct: numeric("pct", { precision: 8, scale: 4 }).notNull().default("0"),
    flat: numeric("flat", { precision: 30, scale: 8 }).notNull().default("0"),
    minFee: numeric("min_fee", { precision: 30, scale: 8 }),
    maxFee: numeric("max_fee", { precision: 30, scale: 8 }),
    minAmount: numeric("min_amount", { precision: 30, scale: 8 }),
    maxAmount: numeric("max_amount", { precision: 30, scale: 8 }),
    version: integer("version").notNull().default(1),
    active: boolean("active").notNull().default(true),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull().defaultNow(),
    createdBy: text("created_by").notNull(),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    replacedAt: timestamp("replaced_at", { withTimezone: true }),
  },
  (t) => [index("pricing_rules_service_idx").on(t.service, t.currency, t.active)],
);

/**
 * Double-entry ledger. A journal stores a balanced set of entries; customer
 * liabilities are separate from provider/treasury assets. Journal rows and
 * entries are append-only; corrections use reversing journals.
 */
export const ledgerAccounts = pgTable(
  "ledger_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    type: text("type").notNull(), // asset | liability | equity | revenue | expense
    currency: text("currency").notNull(),
    ownerUserId: uuid("owner_user_id").references(() => users.id, { onDelete: "restrict" }),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ledger_accounts_owner_idx").on(t.ownerUserId, t.currency)],
);

export const journals = pgTable(
  "journals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    kind: text("kind").notNull(),
    description: text("description").notNull(),
    status: text("status").notNull().default("posted"), // posted | reversed
    idempotencyKey: text("idempotency_key").unique(),
    reversalOf: uuid("reversal_of"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    postedAt: timestamp("posted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("journals_kind_created_idx").on(t.kind, t.createdAt), index("journals_posted_idx").on(t.postedAt)],
);

export const journalEntries = pgTable(
  "journal_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    journalId: uuid("journal_id")
      .notNull()
      .references(() => journals.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: "restrict" }),
    currency: text("currency").notNull(),
    debit: numeric("debit", { precision: 30, scale: 8 }).notNull().default("0"),
    credit: numeric("credit", { precision: 30, scale: 8 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("journal_entries_journal_idx").on(t.journalId),
    index("journal_entries_account_idx").on(t.accountId),
    index("journal_entries_account_journal_idx").on(t.accountId, t.journalId),
    check("journal_entries_positive", sql`${t.debit} >= 0 AND ${t.credit} >= 0`),
    check("journal_entries_one_side", sql`(${t.debit} > 0) <> (${t.credit} > 0)`),
  ],
);

/** Fixed-rate provider quotes. SignedQuote is opaque and never rendered in admin. */
export const providerQuotes = pgTable(
  "provider_quotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    channelId: text("channel_id").notNull(),
    formSessionId: text("form_session_id").notNull(),
    paymentMethodId: text("payment_method_id"),
    cryptoCurrency: text("crypto_currency").notNull(),
    cryptoAmount: text("crypto_amount"),
    fiatCurrency: text("fiat_currency"),
    fiatAmount: text("fiat_amount"),
    rate: text("rate"),
    totalFee: text("total_fee"),
    breakdown: jsonb("breakdown").$type<Record<string, unknown>[]>(),
    signedQuote: text("signed_quote").notNull(),
    expiry: timestamp("expiry", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (t) => [index("provider_quotes_user_idx").on(t.userId, t.status)],
);

/** Persisted Standard automated-payout workflow from genuine provider responses. */
export const providerWorkflows = pgTable(
  "provider_workflows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    quoteId: uuid("quote_id").references(() => providerQuotes.id, { onDelete: "restrict" }),
    externalId: text("external_id").notNull().unique(),
    ruleId: text("rule_id"),
    workflowReference: text("workflow_reference"),
    cryptoCurrency: text("crypto_currency").notNull(),
    network: text("network").notNull(),
    sourceAddress: text("source_address").notNull(),
    depositAddress: text("deposit_address"),
    paymentMethodId: text("payment_method_id"),
    formSessionId: text("form_session_id"),
    status: text("status").notNull().default("submitting"),
    failureClassification: text("failure_classification"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    lastWebhookAt: timestamp("last_webhook_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("provider_workflows_user_idx").on(t.userId, t.status)],
);

/** Shared rate-limit buckets. Safe to prune by reset_at. */
export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull().default(0),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("rate_limit_reset_idx").on(t.resetAt)],
);

/** Immutable administration audit trail. */
export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorEmail: text("actor_email").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    before: jsonb("before").$type<Record<string, unknown> | null>(),
    after: jsonb("after").$type<Record<string, unknown> | null>(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_audit_logs_created_idx").on(t.createdAt)],
);

/* -------------------------------------------------------------------------- */
/* Circle infrastructure                                                       */
/* -------------------------------------------------------------------------- */

/**
 * One Circle wallet set per environment. A wallet set groups every customer
 * wallet under the entity secret; it is an operational boundary, not a
 * per-customer container.
 */
export const circleWalletSets = pgTable(
  "circle_wallet_sets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    environment: text("environment").notNull(), // sandbox | production
    circleWalletSetId: text("circle_wallet_set_id").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("circle_wallet_sets_environment_key").on(t.environment),
    uniqueIndex("circle_wallet_sets_circle_id_key").on(t.circleWalletSetId),
  ],
);

/**
 * A DamFi customer's Circle developer-controlled wallet on one blockchain.
 *
 * Ownership is resolved through this table — never from a webhook-supplied
 * customer id. One DamFi user may have one wallet per supported blockchain;
 * EVM wallets in the same wallet set can share an address across chains.
 */
export const circleWallets = pgTable(
  "circle_wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Null for DamFi treasury wallets; customer wallets always carry an owner.
    userId: uuid("user_id").references(() => users.id, { onDelete: "restrict" }),
    purpose: text("purpose").notNull().default("customer"), // customer | treasury
    walletSetId: uuid("wallet_set_id")
      .notNull()
      .references(() => circleWalletSets.id, { onDelete: "restrict" }),
    circleWalletId: text("circle_wallet_id").notNull(),
    circleWalletSetId: text("circle_wallet_set_id").notNull(),
    blockchain: text("blockchain").notNull(),
    address: text("address").notNull(),
    accountType: text("account_type").notNull().default("EOA"),
    custodyType: text("custody_type").notNull().default("DEVELOPER"),
    state: text("state").notNull().default("LIVE"),
    refId: text("ref_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("circle_wallets_circle_id_key").on(t.circleWalletId),
    uniqueIndex("circle_wallets_user_blockchain_key")
      .on(t.userId, t.blockchain)
      .where(sql`${t.userId} is not null`),
    index("circle_wallets_address_idx").on(t.address),
  ],
);

/**
 * Centralized DamFi treasury registry. Each row points at a real
 * developer-controlled Circle wallet controlled by DamFi, never a customer
 * wallet. Selection is deterministic by environment, blockchain, asset,
 * status and priority.
 */
export const circleTreasuries = pgTable(
  "circle_treasuries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    environment: text("environment").notNull(),
    blockchain: text("blockchain").notNull(),
    network: text("network").notNull(),
    asset: text("asset").notNull().default("USDC"),
    tokenId: text("token_id").notNull(),
    walletRecordId: uuid("wallet_record_id")
      .notNull()
      .references(() => circleWallets.id, { onDelete: "restrict" }),
    circleWalletId: text("circle_wallet_id").notNull(),
    address: text("address").notNull(),
    label: text("label"),
    status: text("status").notNull().default("inactive"),
    priority: integer("priority").notNull().default(0),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedBy: text("verified_by"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("circle_treasuries_wallet_key").on(t.walletRecordId),
    uniqueIndex("circle_treasuries_env_chain_asset_wallet_key").on(t.environment, t.blockchain, t.asset, t.circleWalletId),
    index("circle_treasuries_lookup_idx").on(t.environment, t.blockchain, t.asset, t.status, t.priority),
    check("circle_treasuries_status_check", sql`${t.status} in ('active','inactive','restricted')`),
  ],
);

/**
 * One customer-wallet creation attempt per user/blockchain. The row lets the
 * dashboard show pending/failed creation without pretending a wallet exists.
 * A successful attempt is linked to circle_wallets by circleWalletId.
 */
export const circleWalletCreationRequests = pgTable(
  "circle_wallet_creation_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    network: text("network").notNull(),
    blockchain: text("blockchain").notNull(),
    status: text("status").notNull().default("pending"), // pending | succeeded | failed
    idempotencyKey: text("idempotency_key").notNull(),
    circleWalletId: text("circle_wallet_id"),
    address: text("address"),
    errorCode: text("error_code"),
    errorDetail: text("error_detail"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("circle_wallet_creation_user_blockchain_key").on(t.userId, t.blockchain),
    index("circle_wallet_creation_status_idx").on(t.status, t.updatedAt),
    check(
      "circle_wallet_creation_status_check",
      sql`${t.status} in ('pending','succeeded','failed')`,
    ),
  ],
);

/**
 * Provider-side Circle transactions observed through the API or a verified
 * webhook. This table is evidence, not the customer ledger.
 */
export const circleTransactions = pgTable(
  "circle_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Null only for treasury-wallet activity, which is never a customer balance.
    userId: uuid("user_id").references(() => users.id, { onDelete: "restrict" }),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => circleWallets.id, { onDelete: "restrict" }),
    circleTransactionId: text("circle_transaction_id").notNull(),
    transactionType: text("transaction_type"), // INBOUND | OUTBOUND
    state: text("state").notNull(),
    blockchain: text("blockchain").notNull(),
    tokenId: text("token_id"),
    asset: text("asset").notNull(),
    // Exact provider decimal string (USDC/EURC use 6 decimals).
    amount: text("amount").notNull().default("0"),
    destinationAddress: text("destination_address"),
    sourceAddress: text("source_address"),
    txHash: text("tx_hash"),
    networkFee: text("network_fee"),
    failureReason: text("failure_reason"),
    // Blockchain observation is deliberately separate from Circle's state.
    chainState: text("chain_state"), // submitted | pending | included | confirming | finalized | failed | reorged
    chainBlockNumber: bigint("chain_block_number", { mode: "number" }),
    chainBlockHash: text("chain_block_hash"),
    chainConfirmations: integer("chain_confirmations"),
    chainRequiredConfirmations: integer("chain_required_confirmations"),
    chainFinalized: boolean("chain_finalized").notNull().default(false),
    chainCommitment: text("chain_commitment"),
    chainSlot: bigint("chain_slot", { mode: "number" }),
    chainLogIndex: integer("chain_log_index"),
    chainGasUsed: text("chain_gas_used"),
    chainFee: text("chain_fee"),
    chainFailureReason: text("chain_failure_reason"),
    chainLastCheckedAt: timestamp("chain_last_checked_at", { withTimezone: true }),
    chainObservedAt: timestamp("chain_observed_at", { withTimezone: true }),
    chainEvidence: jsonb("chain_evidence").$type<Record<string, unknown>>().notNull().default({}),
    // DamFi transaction created for this provider transaction, when one exists.
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "restrict" }),
    webhookEventId: text("webhook_event_id"),
    raw: jsonb("raw").$type<Record<string, unknown>>().notNull().default({}),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("circle_transactions_circle_id_key").on(t.circleTransactionId),
    index("circle_transactions_user_idx").on(t.userId, t.firstSeenAt),
    index("circle_transactions_state_idx").on(t.state),
    index("circle_transactions_chain_track_idx").on(t.chainFinalized, t.chainLastCheckedAt),
  ],
);

/**
 * Customer withdrawal request and its approval / execution lifecycle.
 *
 * Funds are reserved in the DamFi ledger when the request is accepted and are
 * only recognised as settled after Circle reports a terminal success. A Circle
 * API submission is never a completed withdrawal.
 */
export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    asset: text("asset").notNull(),
    network: text("network").notNull(),
    blockchain: text("blockchain").notNull(),
    destinationAddress: text("destination_address").notNull(),
    amount: numeric("amount", { precision: 30, scale: 8 }).notNull(),
    fee: numeric("fee", { precision: 30, scale: 8 }).notNull().default("0"),
    total: numeric("total", { precision: 30, scale: 8 }).notNull(),
    status: text("status").notNull().default("awaiting_approval"),
    idempotencyKey: text("idempotency_key").unique(),
    // DamFi wallet record, not a client-supplied Circle id.
    circleWalletRecordId: uuid("circle_wallet_record_id").references(() => circleWallets.id, { onDelete: "restrict" }),
    treasuryId: uuid("treasury_id").references(() => circleTreasuries.id, { onDelete: "restrict" }),
    circleTransactionId: text("circle_transaction_id"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failureCode: text("failure_code"),
    failureDetail: text("failure_detail"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    index("withdrawal_requests_user_idx").on(t.userId, t.requestedAt),
    index("withdrawal_requests_status_idx").on(t.status),
    check(
      "withdrawal_requests_status_check",
      sql`${t.status} in ('awaiting_approval','approved','submitting','submitted','submission_uncertain','completed','failed','cancelled')`,
    ),
    check("withdrawal_requests_amount_positive", sql`${t.amount} > 0 AND ${t.fee} >= 0 AND ${t.total} = ${t.amount} + ${t.fee}`),
  ],
);

/** Independent blockchain provider health observations. */
export const chainProviderHealth = pgTable(
  "chain_provider_health",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    environment: text("environment").notNull(),
    network: text("network").notNull(),
    configured: boolean("configured").notNull().default(false),
    healthy: boolean("healthy").notNull().default(false),
    latencyMs: integer("latency_ms"),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    lastBlock: bigint("last_block", { mode: "number" }),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
    lastError: text("last_error"),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("chain_provider_health_key").on(t.provider, t.environment, t.network),
    index("chain_provider_health_checked_idx").on(t.checkedAt),
  ],
);

/**
 * Circle webhook subscriptions registered for an environment. The provider id
 * is the durable reference; the endpoint must be public HTTPS.
 */
export const circleWebhookSubscriptions = pgTable(
  "circle_webhook_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    environment: text("environment").notNull(),
    providerSubscriptionId: text("provider_subscription_id").notNull(),
    endpoint: text("endpoint").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("circle_webhook_subscriptions_provider_id_key").on(t.providerSubscriptionId),
    index("circle_webhook_subscriptions_environment_idx").on(t.environment),
  ],
);

/**
 * Verified Circle webhook deliveries. The notification id is the idempotency
 * key; the original signed body is retained as audit evidence.
 */
export const circleWebhookEvents = pgTable(
  "circle_webhook_events",
  {
    notificationId: text("notification_id").primaryKey(),
    subscriptionId: text("subscription_id"),
    notificationType: text("notification_type").notNull(),
    notificationVersion: integer("notification_version"),
    notificationTimestamp: timestamp("notification_timestamp", { withTimezone: true }),
    payload: jsonb("payload").notNull(),
    signatureKeyId: text("signature_key_id"),
    status: text("status").notNull().default("received"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    index("circle_webhook_events_status_idx").on(t.status, t.receivedAt),
    index("circle_webhook_events_type_idx").on(t.notificationType),
    check(
      "circle_webhook_events_status_check",
      sql`${t.status} in ('received','verified','processing','processed','duplicate','ignored','failed')`,
    ),
  ],
);

/** Generated account statements; ledger-derived metadata and private ownership. */
export const accountStatements = pgTable(
  "account_statements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    currency: text("currency").notNull(),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    openingBalance: numeric("opening_balance", { precision: 30, scale: 8 }).notNull(),
    closingBalance: numeric("closing_balance", { precision: 30, scale: 8 }).notNull(),
    totalCredits: numeric("total_credits", { precision: 30, scale: 8 }).notNull(),
    totalDebits: numeric("total_debits", { precision: 30, scale: 8 }).notNull(),
    totalFees: numeric("total_fees", { precision: 30, scale: 8 }).notNull().default("0"),
    transactionCount: integer("transaction_count").notNull().default(0),
    integrityHash: text("integrity_hash").notNull(),
    rows: jsonb("rows").$type<{ date: string; description: string; reference: string; debit: string; credit: string; balance: string }[]>().notNull().default([]),
    status: text("status").notNull().default("issued"), // generating | issued | failed | superseded
    accountingPolicy: text("accounting_policy").notNull().default("available_ledger_v1"),
    generationVersion: text("generation_version").notNull().default("statement-html-v1"),
    pdfDocumentId: uuid("pdf_document_id"),
    pdfSha256: text("pdf_sha256"),
    pdfByteSize: integer("pdf_byte_size"),
    supersededBy: uuid("superseded_by"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
    idempotencyKey: text("idempotency_key"),
    generationOwner: text("generation_owner"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    supersedes: uuid("supersedes"),
    supersessionReason: text("supersession_reason"),
    supersededByActor: text("superseded_by_actor"),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
  },
  (t) => [
    index("account_statements_user_idx").on(t.userId, t.periodStart),
    uniqueIndex("account_statements_idempotency_key")
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
  ],
);

/** Private generated PDF bytes; delivered only through authenticated routes. */
export const financialDocuments = pgTable(
  "financial_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    documentType: text("document_type").notNull(), // statement | receipt
    reference: text("reference").notNull(),
    statementId: uuid("statement_id"),
    transactionId: uuid("transaction_id"),
    contentType: text("content_type").notNull().default("application/pdf"),
    pdfBase64: text("pdf_base64").notNull(),
    sha256: text("sha256").notNull(),
    byteSize: integer("byte_size").notNull(),
    generationVersion: text("generation_version").notNull().default("pdf-v1"),
    status: text("status").notNull().default("issued"), // issued | superseded
    version: integer("version").notNull().default(1),
    previousDocumentId: uuid("previous_document_id"),
    supersededBy: uuid("superseded_by"),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    supersededByActor: text("superseded_by_actor"),
    supersessionReason: text("supersession_reason"),
    snapshot: jsonb("snapshot").$type<Record<string, unknown> | null>(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("financial_documents_user_idx").on(t.userId, t.createdAt),
    index("financial_documents_statement_idx").on(t.statementId),
    uniqueIndex("financial_documents_statement_issued_key")
      .on(t.statementId)
      .where(sql`${t.statementId} is not null and ${t.status} = 'issued'`),
    uniqueIndex("financial_documents_receipt_current_key")
      .on(t.transactionId)
      .where(sql`${t.transactionId} is not null and ${t.documentType} = 'receipt' and ${t.status} = 'issued'`),
  ],
);

/** Durable attempt log for document generation, including failures. */
export const documentGenerationEvents = pgTable(
  "document_generation_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    documentType: text("document_type").notNull(),
    reference: text("reference"),
    statementId: uuid("statement_id"),
    transactionId: uuid("transaction_id"),
    currency: text("currency"),
    periodStart: timestamp("period_start", { withTimezone: true }),
    periodEnd: timestamp("period_end", { withTimezone: true }),
    status: text("status").notNull(), // succeeded | failed
    failureCategory: text("failure_category"),
    diagnostic: text("diagnostic"),
    correlationId: text("correlation_id").notNull(),
    durationMs: integer("duration_ms").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("document_generation_events_user_idx").on(t.userId, t.createdAt)],
);

/** Document delivery events; no object paths or credentials are stored. */
export const documentDeliveryEvents = pgTable(
  "document_delivery_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id").notNull().references(() => financialDocuments.id, { onDelete: "restrict" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    status: text("status").notNull(), // delivered | refused
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("document_delivery_events_document_idx").on(t.documentId, t.createdAt)],
);

/** Administrator roles and active assignments. */
export const adminRoles = pgTable("admin_roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  permissions: jsonb("permissions").$type<string[]>().notNull().default([]),
  system: boolean("system").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adminRoleAssignments = pgTable("admin_role_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  roleId: uuid("role_id").notNull().references(() => adminRoles.id, { onDelete: "restrict" }),
  assignedBy: text("assigned_by").notNull(),
  assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
  revokedBy: text("revoked_by"),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [
  index("admin_role_assignments_user_idx").on(t.userId),
  index("admin_role_assignments_role_idx").on(t.roleId),
  uniqueIndex("admin_role_assignments_active_key").on(t.userId, t.roleId).where(sql`${t.revokedAt} is null`),
]);

/** Central feature availability overrides, enforced server-side. */
export const featureControls = pgTable("feature_controls", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(true),
  maintenance: boolean("maintenance").notNull().default(false),
  reason: text("reason"),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Business-level Circle Mint bank accounts (wire funding). Never customer accounts. */
export const circleMintBankAccounts = pgTable(
  "circle_mint_bank_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    environment: text("environment").notNull(),
    circleBankAccountId: text("circle_bank_account_id").notNull(),
    type: text("type").notNull().default("wire"),
    status: text("status").notNull(),
    description: text("description"),
    trackingRef: text("tracking_ref"),
    currencies: jsonb("currencies").$type<string[]>().notNull().default([]),
    instructions: jsonb("instructions").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("circle_mint_bank_accounts_circle_id_key").on(t.circleBankAccountId),
    index("circle_mint_bank_accounts_env_idx").on(t.environment),
  ],
);

/**
 * Business-level fiat receipts from Circle Mint. These are treasury receipts,
 * not customer deposits. Allocation to a customer is an explicit, audited
 * operation and unmatched receipts stay in the exception queue.
 */
export const circleMintDeposits = pgTable(
  "circle_mint_deposits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    environment: text("environment").notNull(),
    circleDepositId: text("circle_deposit_id").notNull(),
    amount: text("amount").notNull(),
    currency: text("currency").notNull(),
    status: text("status").notNull(),
    bankAccountId: text("bank_account_id"),
    senderName: text("sender_name"),
    trackingRef: text("tracking_ref"),
    customerExternalRef: text("customer_external_ref"),
    allocationStatus: text("allocation_status").notNull().default("unmatched"),
    allocatedUserId: uuid("allocated_user_id").references(() => users.id, { onDelete: "restrict" }),
    journalId: uuid("journal_id").references(() => journals.id, { onDelete: "restrict" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "restrict" }),
    raw: jsonb("raw").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("circle_mint_deposits_circle_id_key").on(t.circleDepositId),
    index("circle_mint_deposits_allocation_idx").on(t.allocationStatus, t.createdAt),
    check(
      "circle_mint_deposits_allocation_check",
      sql`${t.allocationStatus} in ('unmatched','allocated','ignored')`,
    ),
  ],
);

/** Reconciliation findings. Nothing is auto-resolved into a customer balance. */
export const circleReconciliationIssues = pgTable(
  "circle_reconciliation_issues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    environment: text("environment").notNull(),
    kind: text("kind").notNull(),
    severity: text("severity").notNull().default("medium"),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    providerRef: text("provider_ref"),
    detail: text("detail").notNull(),
    status: text("status").notNull().default("open"),
    detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: text("resolved_by"),
  },
  (t) => [
    index("circle_reconciliation_issues_status_idx").on(t.status, t.detectedAt),
    check("circle_reconciliation_issues_status_check", sql`${t.status} in ('open','resolved','ignored')`),
  ],
);
