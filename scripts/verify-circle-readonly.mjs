/**
 * Controlled, read-only Circle sandbox credential verification.
 *
 * This is the ONLY script in the repository that is allowed to contact Circle
 * in this milestone, and only when explicitly authorized:
 *
 *   CIRCLE_READONLY_VERIFY=1 npm run verify:circle-readonly
 *
 * It performs GET-only requests through the official SDK:
 *   - public key (authentication proof)
 *   - wallet-set list/get
 *   - wallet list for the configured set
 *   - token lookup for a known USDC token id
 * and locally generates an entity-secret ciphertext WITHOUT sending it to any
 * mutation endpoint.
 *
 * It never creates a wallet set or wallet, never registers webhooks, never
 * transfers or signs a blockchain transaction, and never writes to the DamFi
 * database or ledger.
 *
 * The script refuses:
 *   - without the explicit flag
 *   - outside sandbox
 *   - with a non-TEST key
 *   - when NODE_ENV=production
 */
import fs from "node:fs";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

const refuse = (message) => {
  console.error(`REFUSED: ${message}`);
  process.exit(2);
};

if (process.env.CIRCLE_READONLY_VERIFY !== "1") {
  refuse("CIRCLE_READONLY_VERIFY=1 is required; this script contacts Circle sandbox");
}
if (process.env.NODE_ENV === "production") refuse("NODE_ENV=production is not permitted");
if ((process.env.CIRCLE_ENV || "").toLowerCase() !== "sandbox") refuse("CIRCLE_ENV must be sandbox");

const apiKey = process.env.CIRCLE_API_KEY || "";
const entitySecret = process.env.CIRCLE_ENTITY_SECRET || "";
const walletSetId = process.env.CIRCLE_WALLET_SET_ID || "";

if (!/^TEST_API_KEY:[^:]+:[^:]+$/.test(apiKey)) refuse("CIRCLE_API_KEY must be a TEST_API_KEY:ID:SECRET sandbox key");
if (!/^[0-9a-f]{64}$/i.test(entitySecret)) refuse("CIRCLE_ENTITY_SECRET must be 64 hex characters");
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(walletSetId)) {
  refuse("CIRCLE_WALLET_SET_ID must be a UUID");
}

// Guard against accidentally using a credential left in a tracked template.
for (const file of [".env.example", ".env.local.example"]) {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8").includes(apiKey)) {
    refuse(`${file} contains the API key; scrub it before any live request`);
  }
}

const mask = (value) => (typeof value === "string" && value.length > 10 ? `${value.slice(0, 4)}…${value.slice(-4)}` : "—");
const result = {
  generatedAt: new Date().toISOString(),
  environment: "sandbox",
  baseUrl: "https://api.circle.com",
  authentication: null,
  walletSet: null,
  wallets: null,
  tokenLookup: null,
  entitySecretCiphertext: null,
  entitySecretPairingVerified: false,
  mutationsPerformed: 0,
  limitations: [],
};

let sdk;
try {
  sdk = await import("@circle-fin/developer-controlled-wallets");
} catch {
  console.error("FAIL  official SDK is not installed");
  process.exit(1);
}

const client = sdk.initiateDeveloperControlledWalletsClient({
  apiKey,
  entitySecret,
  baseUrl: "https://api.circle.com",
});

const sanitizeError = (error) => ({
  name: error?.name ?? "Error",
  code: error?.code ?? null,
  status: error?.status ?? null,
  message: typeof error?.message === "string" ? error.message.slice(0, 200) : "request failed",
});

try {
  const publicKey = await client.getPublicKey();
  result.authentication = {
    ok: Boolean(publicKey?.data?.publicKey),
    algorithm: publicKey?.data?.algorithm ?? null,
    keyId: publicKey?.data?.id ? mask(publicKey.data.id) : null,
  };
} catch (error) {
  result.authentication = { ok: false, error: sanitizeError(error) };
}

if (result.authentication?.ok) {
  try {
    const sets = await client.listWalletSets({ pageSize: 10 });
    const items = sets?.data?.walletSets ?? [];
    const configured = items.find((set) => set.id === walletSetId) ?? null;
    result.walletSet = {
      accessibleCount: items.length,
      configuredIdMasked: mask(walletSetId),
      configuredFoundInFirstPage: Boolean(configured),
      configured: configured ? { id: mask(configured.id), name: configured.name ?? null, custodyType: configured.custodyType ?? null } : null,
    };

    if (!configured) {
      try {
        const direct = await client.getWalletSet({ id: walletSetId });
        result.walletSet.directGet = direct?.data?.walletSet
          ? { id: mask(direct.data.walletSet.id), name: direct.data.walletSet.name ?? null }
          : null;
      } catch (error) {
        result.walletSet.directGetError = sanitizeError(error);
      }
    }

    const walletResponse = await client.listWallets({ walletSetId, pageSize: 20 });
    const wallets = walletResponse?.data?.wallets ?? [];
    result.wallets = {
      count: wallets.length,
      items: wallets.map((wallet) => ({
        id: mask(wallet.id),
        blockchain: wallet.blockchain ?? null,
        address: mask(wallet.address),
        state: wallet.state ?? null,
        accountType: wallet.accountType ?? null,
      })),
    };

    try {
      const token = await client.getToken({ id: "bdf128b4-827b-5267-8f9e-243694989b5f" });
      result.tokenLookup = {
        ok: Boolean(token?.data?.token),
        symbol: token?.data?.token?.symbol ?? null,
        blockchain: token?.data?.token?.blockchain ?? null,
        decimals: token?.data?.token?.decimals ?? null,
      };
    } catch (error) {
      result.tokenLookup = { ok: false, error: sanitizeError(error) };
    }
  } catch (error) {
    result.walletSet = { error: sanitizeError(error) };
  }

  try {
    // Reads Circle's public key and encrypts locally. The ciphertext is NOT sent
    // anywhere and does not prove registration.
    const ciphertext = await client.generateEntitySecretCiphertext();
    result.entitySecretCiphertext = { generated: typeof ciphertext === "string" && ciphertext.length > 0, sentToCircle: false };
    result.limitations.push(
      "Ciphertext generation proves the Entity Secret can be encrypted with the account public key; it does not prove registration to the same Circle entity.",
    );
  } catch (error) {
    result.entitySecretCiphertext = { generated: false, error: sanitizeError(error) };
  }
}

result.limitations.push(
  "No documented read-only endpoint proves Entity Secret registration/pairing; a sensitive mutation or Circle support confirmation would be required.",
);
result.limitations.push("No wallet, wallet set, webhook, transfer, signature or ledger write was performed.");

console.log(JSON.stringify(result, null, 2));
