import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { virtualAccounts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { publicAccount } from "@/lib/accounts";
import { Logo } from "@/components/brand/logo";
import { PrintDocumentButton } from "@/components/print-document-button";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Legacy account reference", robots: { index: false, follow: false } };

/**
 * Historical bank-account document. The issuing integration has been retired;
 * this page preserves the record for the customer but explicitly marks it as
 * inactive so nobody sends new funds to a method DamFi no longer processes.
 */
export default async function AccountDocumentPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [row] = await db
    .select()
    .from(virtualAccounts)
    .where(and(eq(virtualAccounts.userId, user.id), eq(virtualAccounts.currency, "USD"), eq(virtualAccounts.demo, "false")))
    .limit(1);
  if (!row) notFound();
  const account = publicAccount(row);
  const issued = new Date();

  return (
    <div className="min-h-dvh bg-[var(--canvas)] py-10 print:bg-white print:py-0">
      <div className="mx-auto max-w-[46rem] px-4 print:max-w-none print:px-0">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link href="/app/receive" className="font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-muted hover:text-ink">Back to Receive</Link>
          <PrintDocumentButton />
        </div>

        <article className="border border-[var(--line)] bg-white p-8 text-[#0F1F17] print:border-0 print:p-10">
          <header className="flex items-start justify-between gap-6 border-b border-[rgba(15,31,23,0.15)] pb-6">
            <div>
              <Logo size={30} showParent />
              <div className="mt-4 font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-[#5C6759]">Legacy account reference</div>
            </div>
            <div className="text-right font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-[#5C6759]">
              <div>Issued {issued.toISOString().slice(0, 10)}</div>
              <div>Reference {account.id.slice(0, 8).toUpperCase()}</div>
            </div>
          </header>

          <div className="mt-6 border border-[rgba(140,90,0,0.35)] bg-[rgba(255,244,220,0.6)] p-4">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-[#7A4A00]">Inactive — do not send funds</div>
            <p className="mt-2 text-[0.8125rem] leading-relaxed text-[#5C4200]">
              These details were issued by the retired banking provider. DamFi has removed that provider and no longer processes
              deposits or withdrawals against this account. Contact support before sending anything to these details.
            </p>
          </div>

          <h1 className="mt-8 font-display text-[2.2rem] font-semibold leading-[1.05] tracking-[-0.03em]">USD bank account record</h1>
          <p className="mt-2 max-w-[32rem] text-[0.8125rem] leading-relaxed text-[#5C6759]">
            Historical record for {user.fullName}. It is not a spendable DamFi balance, not a current receiving method, and not a
            bank statement.
          </p>

          <dl className="mt-8 divide-y divide-[rgba(15,31,23,0.12)] border-y border-[rgba(15,31,23,0.12)]">
            {[
              ["Account holder", account.holderName ?? user.fullName],
              ["Account number", account.accountNumber],
              ["Routing number (ACH / wire)", account.bankCode ?? "—"],
              ["Bank", account.bankName ?? "—"],
              ["Bank address", account.bankAddress ?? "—"],
              ["Rail", String(account.rail).replace("Bank", "")],
              ["Status", "Inactive (legacy record)"],
              ["Currency", "USD"],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[11rem_minmax(0,1fr)] gap-4 py-3.5">
                <dt className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-[#5C6759]">{k}</dt>
                <dd className="mono text-[0.9375rem] font-medium">{v}</dd>
              </div>
            ))}
          </dl>

          <footer className="mt-8 border-t border-[rgba(15,31,23,0.15)] pt-5 text-[0.6875rem] leading-relaxed text-[#5C6759]">
            <p>{BRAND.disclaimer}</p>
            <p className="mt-2">Retained for historical and audit purposes only. DamFi no longer supports this receiving method.</p>
          </footer>
        </article>
      </div>
    </div>
  );
}
