import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getStatementCurrencies, listStatements, STATEMENT_MAX_PERIOD_DAYS, STATEMENT_MAX_ROWS } from "@/lib/statements";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { StatementForm } from "./statement-form";
import { getFeatureState } from "@/lib/features";

export const dynamic = "force-dynamic";
export const metadata = { title: "Statements" };

export default async function StatementsPage() {
  const user = await requireUser();
  const [currencies, statements, feature] = await Promise.all([getStatementCurrencies(user.id), listStatements(user.id), getFeatureState("statements")]);
  if (!feature.available) return (
    <div>
      <PageHeader eyebrow="Documents" title="Account statements" description="Ledger-backed statements for your DamFi account." actions={<Button asChild variant="outline"><Link href="/app/activity">Activity</Link></Button>} />
      <section className="panel mt-6 p-6"><div className="text-[0.9375rem] font-semibold">Statements are temporarily unavailable</div><p className="mt-2 max-w-[34rem] text-[0.8125rem] leading-relaxed text-ink-muted">{feature.maintenance ? "Statement generation is under maintenance. Existing documents remain authoritative." : feature.reason ?? "Statement generation is currently disabled."}</p></section>
    </div>
  );
  return (
    <div>
      <PageHeader eyebrow="Documents" title="Account statements" description="Ledger-backed statements for your DamFi account." actions={<Button asChild variant="outline"><Link href="/app/activity">Activity</Link></Button>} />
      <StatementForm limits={{ maxDays: STATEMENT_MAX_PERIOD_DAYS, maxRows: STATEMENT_MAX_ROWS }} currencies={currencies.length ? currencies : ["USD"]} history={statements.map((s) => ({ id: s.id, reference: s.reference, currency: s.currency, periodStart: s.periodStart.toISOString(), periodEnd: s.periodEnd.toISOString(), generatedAt: s.generatedAt.toISOString(), transactionCount: s.transactionCount }))} />
    </div>
  );
}
