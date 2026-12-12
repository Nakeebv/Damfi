import { eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { noahApi, NoahError } from "@/lib/noah";

export type NoahReconciliationSummary = {
  checked: number;
  updated: number;
  failed: number;
  providerConfigured: boolean;
  notes: string[];
};

/**
 * Read-only Noah reconciliation. It refreshes customer verification state from
 * the provider; it never creates accounts, credits balances or sends payouts.
 */
export async function runNoahReconciliation(limit = 100): Promise<NoahReconciliationSummary> {
  const notes: string[] = [];
  const customers = await db
    .select({ id: users.id, email: users.email, noahCustomerId: users.noahCustomerId, kycStatus: users.kycStatus })
    .from(users)
    .where(isNotNull(users.noahCustomerId))
    .limit(limit);
  let checked = 0;
  let updated = 0;
  let failed = 0;
  for (const customer of customers) {
    checked += 1;
    try {
      const provider = await noahApi.customer(customer.noahCustomerId!);
      const status = provider.Verifications?.Status;
      const mapped = status === "Approved" ? "verified" : status === "Declined" ? "declined" : status ? "pending" : null;
      if (mapped && mapped !== customer.kycStatus) {
        await db.update(users).set({ kycStatus: mapped }).where(eq(users.id, customer.id));
        updated += 1;
      }
    } catch (error) {
      failed += 1;
      if (error instanceof NoahError && error.status === 404) notes.push(`Customer ${customer.id} was not found at Noah.`);
    }
  }
  return { checked, updated, failed, providerConfigured: Boolean(process.env.NOAH_API_KEY), notes };
}
