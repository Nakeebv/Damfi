import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-access";
import { getCustomerBalanceSnapshot } from "@/lib/customer-balances";
import { getRates } from "@/lib/rates";
import { ASSET_CODES } from "@/lib/assets";

export const dynamic = "force-dynamic";

export default async function CustomerBalancesPage() {
  await requireAdminPage("finance.view");
  const [members, market] = await Promise.all([db.select({ id: users.id, email: users.email, name: users.fullName }).from(users), getRates()]);
  const rows = await Promise.all(members.map(async (member) => ({ member, snapshot: await getCustomerBalanceSnapshot(member.id, market.rates) })));
  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Financial operations</div>
      <h1 className="mt-3 type-h1">Customer balances</h1>
      <p className="mt-3 max-w-[64rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Posted customer liability balances from the DamFi ledger. Available plus reserved equals the ledger balance. Provider
        custody balances are never included.
      </p>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[76rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Customer", "Asset", "Available", "Reserved", "Ledger balance", "Mismatch"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.flatMap(({ member, snapshot }) => ASSET_CODES.filter((asset) => snapshot.available[asset] !== 0 || snapshot.reserved[asset] !== 0).map((asset) => (
                <tr key={`${member.id}-${asset}`}>
                  <td className="p-3"><div className="font-medium">{member.name}</div><div className="text-[0.6875rem] text-ink-muted">{member.email}</div></td>
                  <td className="p-3 font-mono">{asset}</td>
                  <td className="p-3 font-mono">{snapshot.available[asset].toFixed(8)}</td>
                  <td className="p-3 font-mono">{snapshot.reserved[asset].toFixed(8)}</td>
                  <td className="p-3 font-mono">{snapshot.ledger[asset].toFixed(8)}</td>
                  <td className="p-3">{Math.abs(snapshot.available[asset] + snapshot.reserved[asset] - snapshot.ledger[asset]) < 0.00000001 ? "—" : "CHECK"}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
        {rows.every(({ snapshot }) => ASSET_CODES.every((asset) => snapshot.available[asset] === 0 && snapshot.reserved[asset] === 0)) ? <p className="p-4 text-[0.8125rem] text-ink-muted">No posted customer balances.</p> : null}
      </section>
    </div>
  );
}
