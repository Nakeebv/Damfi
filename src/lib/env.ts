/**
 * Server-side runtime environment contract.
 *
 * Circle configuration is validated separately in src/lib/circle/config.ts and
 * Noah fiat configuration in src/lib/noah/config.ts. This module covers the
 * database, app origin and access allowlists.
 */

export type RuntimeConfig = {
  databaseUrl: string;
  appUrl: string;
  cookieSecure: boolean;
  internalEmails: string[];
};

const clean = (value: string | undefined) => {
  const next = value?.trim();
  return next ? next : null;
};

let cached: RuntimeConfig | null = null;

function readRuntimeConfig(): RuntimeConfig {
  const databaseUrl = clean(process.env.DATABASE_URL);
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) throw new Error("DATABASE_URL must be a PostgreSQL URL");

  const rawAppUrl = clean(process.env.APP_URL) ?? "http://localhost:3000";
  let appUrl: URL;
  try {
    appUrl = new URL(rawAppUrl);
  } catch {
    throw new Error("APP_URL must be an absolute URL");
  }
  if (appUrl.protocol !== "http:" && appUrl.protocol !== "https:") {
    throw new Error("APP_URL must use HTTP or HTTPS");
  }

  const internalEmails = (clean(process.env.DAMFI_INTERNAL_EMAILS) ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  for (const email of internalEmails) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("DAMFI_INTERNAL_EMAILS contains an invalid email address");
    }
  }

  return {
    databaseUrl,
    appUrl: appUrl.origin,
    cookieSecure: process.env.COOKIE_SECURE === "true",
    internalEmails,
  };
}

export function getRuntimeConfig(): RuntimeConfig {
  cached ??= readRuntimeConfig();
  return cached;
}

/** Runs once when the Node.js server starts. Invalid configuration fails closed. */
export function validateRuntimeEnv(): void {
  const config = getRuntimeConfig();
  console.info(`[damfi] runtime environment valid · app=${config.appUrl}`);
  if (process.env.NODE_ENV === "production" && !config.cookieSecure) {
    console.warn("[damfi] COOKIE_SECURE is not true; set it before serving HTTPS traffic");
  }
}
