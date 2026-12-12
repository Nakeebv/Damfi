import {
  CIRCLE_CONFIG_VERSION,
  circleEnvironmentLabel,
  type CircleConfig,
} from "./config";
import { CIRCLE_ASSETS, circleNetworks, circleAssetPrecision, isEnabledCircleAsset, LEDGER_COMPATIBLE_CIRCLE_ASSETS } from "./catalog";
import { LEDGER_DECIMAL_SCALE } from "@/lib/decimal";

/**
 * Local Circle readiness evaluation.
 *
 * This module is pure and MUST NOT contact Circle. It separates seven states
 * that are commonly conflated:
 *
 *   1. code implemented
 *   2. configuration complete
 *   3. credentials present
 *   4. product enabled by Circle
 *   5. account approved
 *   6. external connection verified
 *   7. operationally ready
 *
 * In the pre-API milestone, external connection verification is always
 * `not_attempted` and operationally ready is always false.
 */

export type CapabilityStatus =
  | "IMPLEMENTED"
  | "IMPLEMENTED_NOT_CONFIGURED"
  | "DOCUMENTED_NOT_IMPLEMENTED"
  | "REQUIRES_CIRCLE_APPROVAL"
  | "UNAVAILABLE"
  | "NOT_APPLICABLE";

export type ApprovalState = "approved" | "not_approved" | "unknown" | "not_required";
export type ExternalVerification = "not_attempted" | "verified";

export type CapabilityReadiness = {
  id: string;
  name: string;
  status: CapabilityStatus;
  implemented: boolean;
  configured: boolean;
  credentialsPresent: boolean;
  accountApproval: ApprovalState;
  externalVerification: ExternalVerification;
  readyForExternalVerification: boolean;
  readyForActivation: boolean;
  missing: string[];
  approvalDependencies: string[];
  blockers: string[];
  remediation: string[];
  documentation: string[];
};

export type DatabaseFacts = {
  connected: boolean;
  tables: Record<string, boolean>;
  migrationCount: number | null;
  customerWallets: number;
  treasuryWallets: number;
  error: string | null;
};

export type ReadinessInput = {
  config: CircleConfig;
  database: DatabaseFacts;
  /** Present only if the deployment has an absolute APP_URL. */
  appUrl: string | null;
  cookieSecure: boolean;
};

export type CircleReadinessReport = {
  schemaVersion: number;
  generatedAt: string;
  environment: "sandbox" | "production";
  environmentLabel: string;
  overall: "BLOCKED" | "CONFIGURATION_INCOMPLETE" | "AWAITING_EXTERNAL_ACTIVATION" | "VERIFIED";
  externalVerification: ExternalVerification;
  codeImplemented: boolean;
  configurationComplete: boolean;
  credentialsPresent: boolean;
  productEnabled: boolean;
  accountApproved: boolean;
  operationalReady: boolean;
  emergencyDisabled: boolean;
  walletsReady: boolean;
  depositsReady: boolean;
  withdrawalsReady: boolean;
  mintReady: boolean;
  webhookReady: boolean;
  reconciliationReady: boolean;
  capabilities: CapabilityReadiness[];
  database: DatabaseFacts & {
    requiredTables: string[];
    missingTables: string[];
    schemaReady: boolean;
  };
  webhook: {
    endpointConfigured: boolean;
    endpoint: string | null;
    path: string;
    verification: string;
    publicKeyRetrieval: "configured_at_receipt";
    registration: "not_registered";
    deliveryVerified: false;
  };
  productionSafeguards: { id: string; satisfied: boolean; detail: string }[];
  blockers: string[];
  warnings: string[];
  remediation: string[];
  noExternalCalls: true;
};

export const REQUIRED_CIRCLE_TABLES = [
  "circle_wallet_sets",
  "circle_wallets",
  "circle_transactions",
  "circle_webhook_events",
  "withdrawal_requests",
  "circle_reconciliation_issues",
  "circle_wallet_creation_requests",
  "circle_webhook_subscriptions",
  "circle_mint_bank_accounts",
  "circle_mint_deposits",
] as const;

/** drizzle/0011 adds persisted webhook subscriptions; later migrations keep this true. */
export const REQUIRED_MIGRATION_COUNT = 12;

const cap = (input: {
  id: string;
  name: string;
  implemented: boolean;
  configured: boolean;
  credentialsPresent?: boolean;
  approval?: { required: boolean; state: ApprovalState; dependency?: string };
  missing?: string[];
  blockers?: string[];
  remediation?: string[];
  documentation?: string[];
  unavailableStatus?: CapabilityStatus;
  externalVerification?: ExternalVerification;
}): CapabilityReadiness => {
  const approval = input.approval ?? { required: false, state: "not_required" as ApprovalState };
  const approvalState: ApprovalState = approval.required ? approval.state : "not_required";
  const credentialsPresent = input.credentialsPresent ?? input.implemented;
  const externalVerification = input.externalVerification ?? "not_attempted";
  const missing = [...(input.missing ?? [])];
  const blockers = [...(input.blockers ?? [])];
  const remediation = [...(input.remediation ?? [])];
  const approvalDependencies = approval.required
    ? [approval.dependency ?? "Circle account approval is required"]
    : [];

  let status: CapabilityStatus;
  if (!input.implemented) {
    status = approval.required && approvalState !== "approved"
      ? "REQUIRES_CIRCLE_APPROVAL"
      : input.unavailableStatus ?? "DOCUMENTED_NOT_IMPLEMENTED";
  } else if (approval.required && approvalState !== "approved") {
    status = "REQUIRES_CIRCLE_APPROVAL";
  } else if (!input.configured || blockers.length > 0) {
    status = "IMPLEMENTED_NOT_CONFIGURED";
  } else {
    status = "IMPLEMENTED";
  }

  const readyForExternalVerification =
    input.implemented &&
    input.configured &&
    credentialsPresent &&
    (approvalState === "approved" || approvalState === "not_required") &&
    blockers.length === 0;

  return {
    id: input.id,
    name: input.name,
    status,
    implemented: input.implemented,
    configured: input.configured,
    credentialsPresent,
    accountApproval: approvalState,
    externalVerification,
    readyForExternalVerification,
    // External verification has never happened in this milestone.
    readyForActivation: readyForExternalVerification && externalVerification === "verified",
    missing,
    approvalDependencies,
    blockers,
    remediation,
    documentation: input.documentation ?? [],
  };
};

function tokenConfigurationIssues(config: CircleConfig): string[] {
  const issues: string[] = [];
  for (const asset of Object.values(CIRCLE_ASSETS)) {
    if (!asset.enabled) continue;
    const precision = circleAssetPrecision(asset.code);
    if (!precision.compatible) issues.push(`${asset.code}: ${precision.reason}`);
  }
  for (const network of circleNetworks()) {
    if (!network.blockchain[config.environment]) issues.push(`${network.id}: missing ${config.environment} chain code`);
    if (!network.tokenId[config.environment]) issues.push(`${network.id}: missing ${config.environment} USDC token id`);
    if (!network.tokenAddress[config.environment]) issues.push(`${network.id}: missing ${config.environment} token address`);
  }
  if (LEDGER_COMPATIBLE_CIRCLE_ASSETS.length === 0) issues.push("No Circle asset is compatible with the ledger precision");
  return issues;
}

export function evaluateCircleReadiness(input: ReadinessInput): CircleReadinessReport {
  const { config, database } = input;
  const walletsCredentials = Boolean(config.wallets.apiKey && config.wallets.entitySecret);
  const mintCredentials = Boolean(config.mint.apiKey);
  const walletsApproved = config.wallets.accountApproved;
  const mintApproved = config.mint.accountApproved;
  const production = config.environment === "production";
  const tokenIssues = tokenConfigurationIssues(config);
  const webhookEndpoint = config.webhook.endpoint;
  const dbTables = database.tables ?? {};
  const missingTables = REQUIRED_CIRCLE_TABLES.filter((table) => !dbTables[table]);
  const schemaReady = database.connected && missingTables.length === 0 && (database.migrationCount ?? 0) >= REQUIRED_MIGRATION_COUNT;
  const treasuryConfigured = database.treasuryWallets > 0;

  const capabilities: CapabilityReadiness[] = [
    cap({
      id: "wallets.wallet_sets",
      name: "Wallet sets",
      implemented: true,
      configured: walletsCredentials && config.wallets.enabled && config.wallets.readonlyVerificationPassed,
      credentialsPresent: walletsCredentials,
      missing: walletsCredentials ? [] : ["CIRCLE_API_KEY and CIRCLE_ENTITY_SECRET"],
      blockers: schemaReady ? [] : ["Required Circle database tables are missing"],
      remediation: walletsCredentials ? [] : ["Configure Wallets credentials; then provision or allow a wallet set on the first wallet."],
      documentation: ["docs/circle/wallets.md"],
    }),
    cap({
      id: "wallets.customer_wallets",
      name: "Customer wallets",
      implemented: true,
      configured: walletsCredentials && config.wallets.enabled && config.wallets.readonlyVerificationPassed && schemaReady,
      credentialsPresent: walletsCredentials,
      approval: { required: production, state: walletsApproved ? "approved" : production ? "not_approved" : "unknown" },
      missing: [
        ...(walletsCredentials ? [] : ["CIRCLE_API_KEY and CIRCLE_ENTITY_SECRET"]),
        ...(config.wallets.enabled ? [] : ["CIRCLE_WALLETS_ENABLED=true"]),
        ...(config.wallets.readonlyVerificationPassed ? [] : ["CIRCLE_READONLY_VERIFICATION_PASSED=true"]),
      ],
      blockers: schemaReady ? [] : ["Required Circle database tables are missing"],
      remediation: ["Complete sandbox configuration; production also requires account approval and activation."],
      documentation: ["docs/circle/wallets.md", "docs/circle/sandbox-setup.md"],
    }),
    cap({
      id: "wallets.treasury_wallets",
      name: "Treasury wallets",
      implemented: true,
      configured: walletsCredentials && treasuryConfigured,
      credentialsPresent: walletsCredentials,
      missing: treasuryConfigured ? [] : ["No treasury wallet row registered"],
      blockers: treasuryConfigured ? [] : ["Withdrawals can fall back to a customer wallet, but segmented provider liquidity needs a funded treasury wallet."],
      remediation: ["After activation, create a treasury wallet through the admin route; do not create one in this phase."],
      documentation: ["docs/circle/wallets.md", "docs/circle/operations-runbook.md"],
    }),
    cap({
      id: "wallets.addresses",
      name: "Address generation and ownership",
      implemented: true,
      configured: walletsCredentials && schemaReady && config.wallets.enabled && config.wallets.readonlyVerificationPassed,
      credentialsPresent: walletsCredentials,
      missing: schemaReady ? [] : ["Circle wallet mapping tables"],
      documentation: ["docs/circle/wallets.md"],
    }),
    cap({
      id: "wallets.balances",
      name: "Wallet balances",
      implemented: true,
      configured: walletsCredentials && config.wallets.enabled && config.wallets.readonlyVerificationPassed,
      credentialsPresent: walletsCredentials,
      documentation: ["docs/circle/wallets.md"],
    }),
    cap({
      id: "wallets.transfers",
      name: "USDC transfer submission",
      implemented: true,
      configured:
        walletsCredentials &&
        config.wallets.enabled &&
        config.wallets.readonlyVerificationPassed &&
        config.wallets.withdrawalsEnabled &&
        schemaReady,
      credentialsPresent: walletsCredentials,
      approval: { required: production, state: walletsApproved ? "approved" : production ? "not_approved" : "unknown" },
      missing: config.wallets.withdrawalsEnabled ? [] : ["CIRCLE_WITHDRAWALS_ENABLED"],
      blockers: [
        ...(schemaReady ? [] : ["Required Circle database tables are missing"]),
        ...(treasuryConfigured ? [] : ["No treasury wallet is registered"]),
      ],
      documentation: ["docs/circle/withdrawals.md", "docs/circle/gas-station.md"],
    }),
    cap({
      id: "wallets.transaction_status",
      name: "Transaction status and settlement",
      implemented: true,
      configured: walletsCredentials && config.wallets.enabled && config.wallets.readonlyVerificationPassed,
      credentialsPresent: walletsCredentials,
      documentation: ["docs/circle/withdrawals.md", "docs/circle/webhook-setup.md"],
    }),
    cap({
      id: "wallets.address_validation",
      name: "Address validation",
      implemented: true,
      configured: true,
      documentation: ["docs/circle/wallets.md"],
    }),
    cap({
      id: "wallets.signing_apis",
      name: "Sign message / typed data / raw transaction APIs",
      implemented: false,
      configured: false,
      unavailableStatus: "NOT_APPLICABLE",
      documentation: ["docs/circle/wallets.md"],
    }),
    cap({
      id: "wallets.entity_secret",
      name: "Entity secret encryption",
      implemented: true,
      configured: Boolean(config.wallets.entitySecret),
      credentialsPresent: Boolean(config.wallets.entitySecret),
      missing: config.wallets.entitySecret ? [] : ["CIRCLE_ENTITY_SECRET"],
      remediation: ["Register an entity secret in the Circle Console and store the recovery file offline."],
      documentation: ["docs/circle/configuration-reference.md"],
    }),
    cap({
      id: "wallets.recovery",
      name: "Entity secret recovery file",
      implemented: false,
      configured: false,
      unavailableStatus: "NOT_APPLICABLE",
      blockers: ["Recovery is an operator procedure, not application code."],
      remediation: ["Store the Circle-issued recovery file offline before activation."],
      documentation: ["docs/circle/operations-runbook.md"],
    }),
    cap({
      id: "gas_station",
      name: "Gas Station",
      implemented: true,
      configured: config.wallets.gasStationEnabled && walletsCredentials,
      credentialsPresent: walletsCredentials,
      approval: {
        required: true,
        state: config.wallets.gasStationEnabled ? "approved" : "not_approved",
        dependency: "Gas Station policy must be created and activated in the Circle Console for each EVM network",
      },
      missing: config.wallets.gasStationEnabled ? [] : ["CIRCLE_GAS_STATION_ENABLED=true after policies exist"],
      blockers: config.wallets.gasStationEnabled ? [] : ["No Gas Station policy is acknowledged"],
      remediation: ["Activate a policy in Circle Console; then acknowledge it with CIRCLE_GAS_STATION_ENABLED."],
      documentation: ["docs/circle/gas-station.md"],
    }),
    cap({
      id: "mint.balances",
      name: "Circle Mint business balances",
      implemented: true,
      configured: config.mint.enabled && mintCredentials && mintApproved,
      credentialsPresent: mintCredentials,
      approval: { required: true, state: mintApproved ? "approved" : "not_approved", dependency: "Circle Mint institutional account approval" },
      missing: mintCredentials ? [] : ["CIRCLE_MINT_API_KEY"],
      documentation: ["docs/circle/mint.md"],
    }),
    cap({
      id: "mint.funding",
      name: "Circle Mint funding instructions",
      implemented: true,
      configured: config.mint.enabled && mintCredentials && mintApproved,
      credentialsPresent: mintCredentials,
      approval: { required: true, state: mintApproved ? "approved" : "not_approved", dependency: "Circle Mint account and verified bank account" },
      documentation: ["docs/circle/mint.md"],
    }),
    cap({
      id: "mint.allocation",
      name: "Business receipt allocation",
      implemented: true,
      configured: config.mint.enabled && mintCredentials && mintApproved && schemaReady,
      credentialsPresent: mintCredentials,
      approval: { required: true, state: mintApproved ? "approved" : "not_approved", dependency: "Circle Mint account approval" },
      documentation: ["docs/circle/mint.md"],
    }),
    cap({
      id: "mint.redemption",
      name: "Circle Mint redemption",
      implemented: true,
      configured: config.mint.redemptionsEnabled && mintCredentials && mintApproved,
      credentialsPresent: mintCredentials,
      approval: { required: true, state: mintApproved ? "approved" : "not_approved", dependency: "Circle Mint approval and verified bank account" },
      missing: config.mint.redemptionsEnabled ? [] : ["CIRCLE_MINT_REDEMPTIONS_ENABLED=true after verification"],
      documentation: ["docs/circle/mint.md"],
    }),
    cap({
      id: "mint.customer_virtual_accounts",
      name: "Customer USD virtual accounts",
      implemented: false,
      configured: false,
      unavailableStatus: "UNAVAILABLE",
      blockers: ["Circle Mint does not provide per-customer virtual accounts."],
      documentation: ["docs/circle/mint.md"],
    }),
    cap({
      id: "cpn.fiat_payouts",
      name: "CPN fiat payouts",
      implemented: false,
      configured: false,
      credentialsPresent: false,
      approval: { required: true, state: config.cpn.accountApproved ? "approved" : "not_approved", dependency: "CPN onboarding as an OFI/BFI and per-account corridor enablement" },
      blockers: ["No CPN integration exists in DamFi."],
      documentation: ["docs/circle/cpn.md"],
    }),
    cap({
      id: "cpn.ngn_payouts",
      name: "CPN NGN payouts",
      implemented: false,
      configured: false,
      credentialsPresent: false,
      approval: { required: true, state: config.cpn.accountApproved ? "approved" : "not_approved", dependency: "CPN Nigeria corridor enabled for the account" },
      blockers: ["No CPN integration exists; NGN availability is account-specific."],
      documentation: ["docs/circle/cpn.md"],
    }),
    cap({
      id: "cctp",
      name: "CCTP cross-chain transfer",
      implemented: false,
      configured: false,
      unavailableStatus: "DOCUMENTED_NOT_IMPLEMENTED",
      documentation: ["docs/circle/cctp-status.md"],
    }),
    cap({
      id: "conversion",
      name: "Customer conversion",
      implemented: false,
      configured: false,
      unavailableStatus: "UNAVAILABLE",
      blockers: ["Circle Mint FX is a business treasury product and cannot settle customer balances."],
      documentation: ["docs/circle/mint.md"],
    }),
    cap({
      id: "webhooks.verification",
      name: "Webhook signature verification",
      implemented: true,
      configured: walletsCredentials && Boolean(webhookEndpoint) && schemaReady,
      credentialsPresent: walletsCredentials,
      missing: webhookEndpoint ? [] : ["A public webhook endpoint or APP_URL"],
      documentation: ["docs/circle/webhook-setup.md"],
    }),
    cap({
      id: "webhooks.processing",
      name: "Webhook processing and deposit crediting",
      implemented: true,
      configured: walletsCredentials && Boolean(webhookEndpoint) && schemaReady,
      credentialsPresent: walletsCredentials,
      missing: schemaReady ? [] : ["Circle webhook and transaction tables"],
      documentation: ["docs/circle/webhook-setup.md", "docs/circle/deposit-lifecycle.md"],
    }),
    cap({
      id: "reconciliation",
      name: "Reconciliation",
      implemented: true,
      configured: walletsCredentials && schemaReady && config.operational.cronSecretConfigured,
      credentialsPresent: walletsCredentials,
      missing: config.operational.cronSecretConfigured ? [] : ["CRON_SECRET for scheduled reconciliation"],
      blockers: schemaReady ? [] : ["Reconciliation tables are missing"],
      documentation: ["docs/circle/operations-runbook.md"],
    }),
    cap({
      id: "assets.eurc",
      name: "EURC custody",
      implemented: false,
      configured: false,
      unavailableStatus: "DOCUMENTED_NOT_IMPLEMENTED",
      blockers: [
        isEnabledCircleAsset("EURC")
          ? "EURC is enabled without a completed verification decision"
          : "EURC is documented by Circle but not enabled for DamFi custody",
      ],
      remediation: ["Verify EURC contracts, operations and accounting before enabling customer custody."],
      documentation: ["docs/circle/supported-assets-and-networks.md"],
    }),
    cap({
      id: "precision",
      name: "Ledger precision compatibility gate",
      implemented: true,
      configured: tokenIssues.length === 0,
      missing: tokenIssues,
      documentation: ["docs/circle/supported-assets-and-networks.md"],
    }),
    cap({
      id: "emergency_disable",
      name: "Emergency disable switch",
      implemented: true,
      configured: true,
      documentation: ["docs/circle/operations-runbook.md"],
    }),
    cap({
      id: "internal_transfers",
      name: "Internal DamFi transfers",
      implemented: true,
      configured: true,
      documentation: ["docs/circle/architecture.md"],
    }),
  ];

  const walletsReady = capabilities
    .filter((entry) => entry.id.startsWith("wallets."))
    .every((entry) => entry.status === "IMPLEMENTED" || entry.status === "NOT_APPLICABLE");
  const depositsReady = capabilities.find((entry) => entry.id === "webhooks.processing")?.configured ?? false;
  const withdrawalsReady = capabilities.find((entry) => entry.id === "wallets.transfers")?.configured ?? false;
  const mintReady = capabilities.filter((entry) => entry.id.startsWith("mint.") && !entry.id.includes("virtual")).every((entry) => entry.configured || !entry.implemented);
  const webhookReady = capabilities.find((entry) => entry.id === "webhooks.verification")?.configured ?? false;
  const reconciliationReady = capabilities.find((entry) => entry.id === "reconciliation")?.configured ?? false;

  const productionSafeguards = [
    { id: "environment", satisfied: !production, detail: production ? "Production environment selected." : "Sandbox environment selected." },
    { id: "activation", satisfied: !production || config.activationEnabled, detail: "CIRCLE_ACTIVATION_ENABLED must be true before production flows." },
    { id: "wallet-approval", satisfied: !production || walletsApproved, detail: "CIRCLE_WALLETS_ACCOUNT_APPROVED records account approval." },
    { id: "mint-approval", satisfied: !config.mint.enabled || mintApproved, detail: "Mint cannot be enabled without account approval." },
    { id: "secure-cookies", satisfied: !production || input.cookieSecure, detail: "COOKIE_SECURE must be true behind HTTPS." },
    { id: "https-origin", satisfied: !production || Boolean(input.appUrl?.startsWith("https://")), detail: "APP_URL must be HTTPS in production." },
    { id: "webhook-endpoint", satisfied: Boolean(webhookEndpoint), detail: "A public webhook endpoint must be configured." },
    { id: "readonly-verification", satisfied: config.wallets.readonlyVerificationPassed, detail: "CIRCLE_READONLY_VERIFICATION_PASSED must be true before wallet mutations." },
    { id: "emergency-stop", satisfied: !config.emergencyDisabled, detail: "Emergency disable must be off for activation." },
    { id: "external-probes", satisfied: !config.externalProbesEnabled, detail: "External probes stay disabled during the pre-API phase." },
  ];

  const blockers: string[] = [];
  if (!database.connected) blockers.push(`Database facts unavailable: ${database.error ?? "not connected"}`);
  if (!schemaReady) blockers.push("Required Circle tables or migrations are missing.");
  if (config.emergencyDisabled) blockers.push("Emergency disable switch is on.");
  if (!walletsCredentials) blockers.push("Circle Wallets credentials are not configured.");
  if (!config.wallets.enabled) blockers.push("Circle Wallets are not enabled by the operator.");
  if (!config.wallets.readonlyVerificationPassed) {
    blockers.push("Read-only Circle sandbox verification has not passed; wallet creation and other mutations are locked.");
  }
  if (!webhookEndpoint) blockers.push("No public webhook endpoint is configured.");
  if (!treasuryConfigured) blockers.push("No treasury wallet is registered.");
  if (production && !config.activationEnabled) blockers.push("Production activation flag is off.");
  if (production && !walletsApproved) blockers.push("Circle Wallets account approval is not recorded.");
  if (production && !input.cookieSecure) blockers.push("COOKIE_SECURE is not enabled.");
  if (production && !input.appUrl?.startsWith("https://")) blockers.push("APP_URL is not HTTPS.");
  if (tokenIssues.length) blockers.push(...tokenIssues);

  const warnings: string[] = [];
  if (!config.wallets.gasStationEnabled) warnings.push("Gas Station is not acknowledged; EVM withdrawals will need native gas.");
  if (!config.operational.cronSecretConfigured) warnings.push("CRON_SECRET is not configured; scheduled reconciliation cannot run.");
  if (config.externalProbesEnabled) warnings.push("External probes are enabled. This phase must not use them.");
  if (walletsCredentials) {
    warnings.push("The recovered Entity Secret's association with the selected API key is unverified without an approved API check.");
  }
  if (config.wallets.walletSetId) {
    warnings.push("The configured wallet-set id is recovered from an old project; its association with the selected account is unverified.");
  }
  if (!database.connected) warnings.push("Readiness was evaluated without database facts.");

  const configurationComplete =
    walletsCredentials &&
    Boolean(webhookEndpoint) &&
    schemaReady &&
    tokenIssues.length === 0 &&
    !config.emergencyDisabled &&
    capabilities
      .filter((entry) => entry.implemented && entry.id !== "mint.redemption")
      .every((entry) => entry.status === "IMPLEMENTED" || entry.status === "NOT_APPLICABLE" || entry.status === "REQUIRES_CIRCLE_APPROVAL");

  const overall: CircleReadinessReport["overall"] = !database.connected || !schemaReady || config.emergencyDisabled
    ? "BLOCKED"
    : configurationComplete
      ? "AWAITING_EXTERNAL_ACTIVATION"
      : "CONFIGURATION_INCOMPLETE";

  return {
    schemaVersion: CIRCLE_CONFIG_VERSION,
    generatedAt: new Date().toISOString(),
    environment: config.environment,
    environmentLabel: circleEnvironmentLabel(config.environment),
    overall,
    externalVerification: "not_attempted",
    codeImplemented: true,
    configurationComplete,
    credentialsPresent: walletsCredentials,
    productEnabled: config.wallets.enabled || config.mint.enabled,
    accountApproved: walletsApproved || mintApproved,
    operationalReady: false,
    emergencyDisabled: config.emergencyDisabled,
    capabilities,
    database: {
      ...database,
      requiredTables: [...REQUIRED_CIRCLE_TABLES],
      missingTables,
      schemaReady,
    },
    webhook: {
      endpointConfigured: Boolean(webhookEndpoint),
      endpoint: webhookEndpoint,
      path: config.webhook.path,
      verification: config.webhook.verification,
      publicKeyRetrieval: "configured_at_receipt",
      registration: "not_registered",
      deliveryVerified: false,
    },
    productionSafeguards,
    blockers,
    warnings,
    remediation: [
      "Configure the deployment environment and secret store; commit no credentials.",
      "Apply additive migrations and verify the ledger with the safe isolated command.",
      "Obtain Circle account approval and activate Gas Station policies where required.",
      "Complete the sandbox setup and a separate API/webhook activation phase before enabling production.",
    ],
    noExternalCalls: true,
    walletsReady,
    depositsReady,
    withdrawalsReady,
    mintReady,
    webhookReady,
    reconciliationReady,
  };
}
