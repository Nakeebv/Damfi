import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { providerQuotes, providerWorkflows } from "@/db/schema";
import { requireKyc, requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { NoahError, isNoahLive, noahApi, noahNetwork } from "@/lib/noah";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

const NETWORKS = new Set(["Base", "Celo", "Ethereum", "FlowEvm", "Gnosis", "PolygonPos", "Solana"]);
const schema = z.object({
  quoteId: z.string().uuid(),
  sourceAddress: z.string().min(10).max(200),
  network: z.string().min(2).max(40),
});

/**
 * POST /api/crypto/workflows — Standard automated payout rule.
 *
 * This is the only documented workflow that returns a generated deposit address
 * and RuleID. It requires a funded prepare quote/FormSessionID; without one the
 * route returns BLOCKED_PROVIDER_BALANCE and never fabricates a rule/address.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "crypto-workflow"), 10, 60_000);
  requireKyc(user);
  if (!isNoahLive()) {
    return NextResponse.json({ error: "Provider isn't configured.", code: "provider_unavailable" }, { status: 503 });
  }

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid workflow request");
  const body = parsed.data;
  if (!NETWORKS.has(body.network)) throw new ApiError(400, "Network isn't supported for the automated-payout workflow");

  const [quote] = await db
    .select()
    .from(providerQuotes)
    .where(and(eq(providerQuotes.id, body.quoteId), eq(providerQuotes.userId, user.id)))
    .limit(1);
  if (!quote) throw new ApiError(404, "Quote not found");
  if (quote.status !== "active") throw new ApiError(409, "Quote is no longer active");
  if (quote.expiry.getTime() <= Date.now()) throw new ApiError(409, "Quote has expired. Request a new quote.");

  const [intent] = await db
    .insert(providerWorkflows)
    .values({
      userId: user.id,
      quoteId: quote.id,
      externalId: quote.id,
      cryptoCurrency: quote.cryptoCurrency,
      network: body.network,
      sourceAddress: body.sourceAddress,
      paymentMethodId: quote.paymentMethodId,
      formSessionId: quote.formSessionId,
      status: "submitting",
    })
    .onConflictDoNothing({ target: providerWorkflows.externalId })
    .returning();
  if (!intent) {
    const [existing] = await db
      .select()
      .from(providerWorkflows)
      .where(and(eq(providerWorkflows.externalId, quote.id), eq(providerWorkflows.userId, user.id)))
      .limit(1);
    return NextResponse.json({ ok: true, duplicate: true, workflow: existing ?? null });
  }

  try {
    const response = await noahApi.onchainDepositWorkflow({
      Trigger: {
        Type: "QuotedOnchainDepositSourceTriggerInput",
        SignedQuote: quote.signedQuote,
        SourceAddress: body.sourceAddress,
        Conditions: [{ Network: noahNetwork(body.network) }],
      },
      CustomerID: user.id,
      CryptoCurrency: quote.cryptoCurrency,
      FormSessionID: quote.formSessionId,
      ExternalID: quote.id,
    });
    const destinationAddress = response.Conditions?.find((c) => c.DestinationAddress?.Address)?.DestinationAddress?.Address ?? null;
    const [updated] = await db.transaction(async (tx) => {
      const rows = await tx
        .update(providerWorkflows)
        .set({
          ruleId: response.RuleID ?? null,
          depositAddress: destinationAddress,
          status: "active",
          metadata: { conditions: response.Conditions ?? [], sourceAddress: response.SourceAddress ?? body.sourceAddress },
          lastSyncedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(providerWorkflows.id, intent.id))
        .returning();
      await tx.update(providerQuotes).set({ status: "consumed", consumedAt: new Date() }).where(eq(providerQuotes.id, quote.id));
      return rows;
    });
    return NextResponse.json({ ok: true, workflow: updated });
  } catch (error) {
    const definite = error instanceof NoahError && [400, 401, 403, 404, 422].includes(error.status);
    await db
      .update(providerWorkflows)
      .set({
        status: definite ? "failed" : "uncertain",
        failureClassification: definite ? "provider_rejection" : "uncertain_provider_outcome",
        updatedAt: new Date(),
      })
      .where(eq(providerWorkflows.id, intent.id));
    if (definite) throw error;
    return NextResponse.json({ ok: true, workflowId: intent.id, status: "uncertain" }, { status: 202 });
  }
});

export const GET = route(async () => {
  const user = await requireUser();
  const rows = await db.select().from(providerWorkflows).where(eq(providerWorkflows.userId, user.id));
  return NextResponse.json({
    items: rows.map((row) => ({
      id: row.id,
      ruleId: row.ruleId,
      cryptoCurrency: row.cryptoCurrency,
      network: row.network,
      depositAddress: row.depositAddress,
      status: row.status,
      createdAt: row.createdAt,
    })),
  });
});
