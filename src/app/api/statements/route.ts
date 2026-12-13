import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, readJson, route } from "@/lib/http";
import { createStatement, getStatementCurrencies, listStatements } from "@/lib/statements";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";
import { writeAdminAudit } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

const date = (value: unknown): Date | null => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const GET = route(async () => {
  const user = await requireUser();
  const [currencies, items] = await Promise.all([getStatementCurrencies(user.id), listStatements(user.id)]);
  return NextResponse.json({ currencies, items, timezone: "UTC" });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "statement-generate"), 10, 60_000);
  const body = await readJson(req);
  const currency = typeof body.currency === "string" ? body.currency : "";
  const start = date(body.start);
  const end = date(body.end);
  if (!start || !end) throw new ApiError(400, "Choose a valid start and end date");
  if (end < start) throw new ApiError(400, "End date cannot be before the start date");
  const endExclusive = new Date(end.getTime() + 24 * 60 * 60 * 1000);
  try {
    const statement = await createStatement({ userId: user.id, currency, start, endExclusive });
    await writeAdminAudit({ actorEmail: user.email, action: "statement.generate", entity: "account_statement", entityId: statement.id, after: { currency, start: start.toISOString(), end: end.toISOString(), reference: statement.reference } });
    return NextResponse.json({ ok: true, statement }, { status: 201 });
  } catch (error) {
    throw new ApiError(400, error instanceof Error ? error.message : "Statement could not be generated");
  }
});
