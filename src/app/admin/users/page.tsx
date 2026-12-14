import { desc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  await requireAdminPage("users.view");
  const rows = await db.select({ id: users.id, email: users.email, fullName: users.fullName, country: users.country, kycStatus: users.kycStatus, createdAt: users.createdAt }).from(users).orderBy(desc(users.createdAt)).limit(500);
  return (
    <div className="max-w-[88rem]">
      <div className="eyebrow">Customers</div>
      <h1 className="mt-3 type-h1">Customer access</h1>
      <p className="mt-3 max-w-[60rem] text-[0.9375rem] leading-relaxed text-ink-muted">Read-only customer identity and verification status. Financial balances remain in the ledger diagnostic views.</p>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]"><div className="overflow-x-auto"><table className="w-full min-w-[58rem] text-left text-[0.8125rem]"><thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Customer", "Country", "Verification", "Created", "Reference"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y divide-[var(--line)]">{rows.map((user) => <tr key={user.id}><td className="p-3"><div className="font-medium">{user.fullName}</div><div className="text-[0.6875rem] text-ink-muted">{user.email}</div></td><td className="p-3">{user.country}</td><td className="p-3">{user.kycStatus}</td><td className="p-3 text-[0.6875rem] text-ink-muted">{user.createdAt.toISOString().slice(0, 10)}</td><td className="p-3 font-mono text-[0.5625rem] text-ink-muted">{user.id.slice(0, 8)}…</td></tr>)}</tbody></table></div></section>
    </div>
  );
}
