import { sql } from "drizzle-orm";
import {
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
    // Noah CustomerID (we use the user's uuid) once the customer exists in Noah.
    // Unique when present: one DamFi customer maps to at most one provider customer.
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
    // Noah object id (FiatDeposit.ID or Transaction.ID) for reconciliation
    noahRef: text("noah_ref").unique(),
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
    noahVirtualAccountId: text("noah_virtual_account_id"),
    related: jsonb("related").$type<Record<string, unknown>[]>().notNull().default([]),
    demo: text("demo").notNull().default("false"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("virtual_accounts_user_idx").on(t.userId)],
);

export const webhookEvents = pgTable("webhook_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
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
  (t) => [index("journals_kind_created_idx").on(t.kind, t.createdAt)],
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
