import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getStatement, paginateStatementRows, statementAccountHolder, type StatementRow } from "@/lib/statements";
import { StatementDocument, type StatementViewData } from "./statement-view";

export const dynamic = "force-dynamic";

export default async function StatementPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [statement, holder] = await Promise.all([getStatement(user.id, id), statementAccountHolder(user.id)]);
  if (!statement || !holder) notFound();
  const rows = (statement.rows ?? []) as StatementRow[];
  const data: StatementViewData = {
    statementId: statement.id,
    reference: statement.reference,
    currency: statement.currency,
    periodStart: statement.periodStart.toISOString(),
    periodEnd: new Date(statement.periodEnd.getTime() - 1).toISOString(),
    generatedAt: statement.generatedAt.toISOString(),
    openingBalance: statement.openingBalance,
    closingBalance: statement.closingBalance,
    totalCredits: statement.totalCredits,
    totalDebits: statement.totalDebits,
    totalFees: statement.totalFees,
    transactionCount: statement.transactionCount,
    integrityHash: statement.integrityHash,
    holderName: holder.fullName,
    maskedAccount: `DF-${user.id.slice(0, 8).toUpperCase()}`,
    pages: paginateStatementRows(rows),
  };
  return <StatementDocument data={data} />;
}
