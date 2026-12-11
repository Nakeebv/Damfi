import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, route } from "@/lib/http";
import { UNAVAILABLE_MESSAGE } from "@/lib/capabilities";
import { NoahError, isNoahLive, noahApi } from "@/lib/noah";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** GET /api/kyc → sync verification status from Noah (GET /customers/{id}). */
export const GET = route(async () => {
  const user = await requireUser();
  if (!isNoahLive()) {
    return NextResponse.json({ status: user.kycStatus, available: false });
  }
  try {
    const customer = await noahApi.customer(user.noahCustomerId ?? user.id);
    const s = customer.Verifications?.Status;
    const status = s === "Approved" ? "verified" : s === "Declined" ? "declined" : "pending";
    if (status !== user.kycStatus || (customer.CustomerID && customer.CustomerID !== user.noahCustomerId)) {
      await db
        .update(users)
        .set({ kycStatus: status, ...(customer.CustomerID ? { noahCustomerId: customer.CustomerID } : {}) })
        .where(eq(users.id, user.id));
    }
    return NextResponse.json({ status, available: true });
  } catch (e) {
    if (e instanceof NoahError && e.status === 404) return NextResponse.json({ status: user.kycStatus, available: true });
    throw e;
  }
});

/**
 * POST /api/kyc → Noah Standard-model hosted onboarding.
 * There is no "instant verify" shortcut: verification is a provider decision.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "kyc-init"), 5, 60_000);
  if (!isNoahLive()) {
    return NextResponse.json(
      {
        error: UNAVAILABLE_MESSAGE,
        code: "provider_unavailable",
      },
      { status: 503 },
    );
  }

  // Verification is a provider decision and cannot be replaced by a shortcut.
  if (user.kycStatus === "verified") {
    return NextResponse.json({ status: "verified", available: true, alreadyVerified: true, hostedUrl: null });
  }

  const origin = process.env.APP_URL || new URL(req.url).origin;
  // Noah requires a full HTTPS ReturnURL for hosted onboarding. Refuse before
  // making a provider call when the deployment origin cannot satisfy that.
  if (!origin.startsWith("https://")) {
    console.error("[kyc] APP_URL must be HTTPS for Noah hosted onboarding");
    throw new ApiError(503, "Verification is temporarily unavailable. Contact support if it continues.");
  }

  const res = await noahApi.onboarding(user.id, {
    ReturnURL: `${origin}/app/settings?kyc=return`,
    FiatOptions: [{ FiatCurrencyCode: "USD" }, { FiatCurrencyCode: "EUR" }],
    CustomerType: "Individual",
    Locale: "en",
    Metadata: { email: user.email, tag: user.tag },
  });

  // The hosted URL is a bearer credential. Persist only a SHA-256 fingerprint
  // and the provider's documented 24-hour session lifetime for audit.
  let sessionHash: string | null = null;
  let hosted: URL | null = null;
  try {
    hosted = new URL(res.HostedURL);
    if (hosted.protocol !== "https:") throw new Error("not https");
    const token = hosted.searchParams.get("session") ?? res.HostedURL;
    sessionHash = crypto.createHash("sha256").update(token).digest("hex");
  } catch {
    console.error("[kyc] provider returned an invalid hosted onboarding URL");
    throw new ApiError(502, "Verification could not be started. Try again, or contact support.");
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  await db
    .update(users)
    .set({
      kycStatus: "pending",
      noahCustomerId: user.id,
      kycSessionHash: sessionHash,
      kycSessionCreatedAt: now,
      kycSessionExpiresAt: expiresAt,
    })
    .where(eq(users.id, user.id));

  console.info(`[kyc] hosted session created · customer=${user.id} · expires=${expiresAt.toISOString()}`);
  return NextResponse.json({ hostedUrl: res.HostedURL, status: "pending", expiresAt: expiresAt.toISOString() });
});