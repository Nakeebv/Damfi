"use client";

import { createPortal } from "react-dom";
import { useSyncExternalStore } from "react";
import { Download, Printer } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { BRAND } from "@/lib/brand";
import type { StatementRow } from "@/lib/statements";

export type StatementViewData = {
  statementId: string;
  reference: string;
  currency: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  openingBalance: string;
  closingBalance: string;
  totalCredits: string;
  totalDebits: string;
  totalFees: string;
  transactionCount: number;
  integrityHash: string;
  holderName: string;
  maskedAccount: string;
  pages: StatementRow[][];
};

const money = (value: string, currency: string) => `${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
const day = (value: string) => value.slice(0, 10);

function Document({ data }: { data: StatementViewData }) {
  const totalPages = data.pages.length;
  return (
    <div className="statement-print mx-auto w-full max-w-[210mm] bg-white text-black">
      {data.pages.map((rows, pageIndex) => (
        <section key={pageIndex} className="statement-page relative mx-auto flex min-h-[277mm] w-[190mm] flex-col px-[4mm] py-[2mm] print:break-after-page print:last:break-after-auto">
          <header className="border-b border-black/20 pb-3">
            <div className="flex items-start justify-between gap-6">
              <div className="text-black"><Logo size={30} showParent tone="mono" /></div>
              <div className="text-right">
                <div className="text-[9px] uppercase tracking-[0.22em] text-black/55">DamFi · Damcospace</div>
                <h1 className="mt-1 text-[20px] font-semibold tracking-[0.06em]">ACCOUNT STATEMENT</h1>
                <div className="mt-1 font-mono text-[8px] text-black/55">Reference {data.reference}</div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-3 text-[8px]">
              <div><div className="uppercase tracking-[0.12em] text-black/45">Statement period</div><div className="mt-0.5 font-medium">{day(data.periodStart)} → {day(data.periodEnd)} (UTC)</div></div>
              <div><div className="uppercase tracking-[0.12em] text-black/45">Currency</div><div className="mt-0.5 font-medium">{data.currency}</div></div>
              <div><div className="uppercase tracking-[0.12em] text-black/45">Issued</div><div className="mt-0.5 font-medium">{new Date(data.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC</div></div>
              <div className="text-right"><div className="uppercase tracking-[0.12em] text-black/45">Page</div><div className="mt-0.5 font-medium">{pageIndex + 1} of {totalPages}</div></div>
            </div>
          </header>

          {pageIndex === 0 ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <section className="border border-black/15 p-3">
                  <div className="mb-2 text-[8px] font-semibold uppercase tracking-[0.16em] text-black/55">Account holder</div>
                  <div className="text-[10px] font-semibold">{data.holderName}</div>
                  <div className="mt-1 font-mono text-[8px] text-black/60">Account {data.maskedAccount}</div>
                  <div className="mt-1 text-[8px] text-black/60">DamFi {data.currency} account</div>
                  <div className="mt-1 text-[8px] text-black/60">Address not supplied</div>
                  <div className="mt-1 text-[8px] text-black/60">Available funds statement · reserved funds excluded</div>
                </section>
                <section className="border border-black/15 p-3">
                  <div className="mb-2 text-[8px] font-semibold uppercase tracking-[0.16em] text-black/55">Statement summary</div>
                  <dl className="space-y-1">
                    {[
                      ["Opening balance", money(data.openingBalance, data.currency)],
                      ["Money received", money(data.totalCredits, data.currency)],
                      ["Money sent", money(data.totalDebits, data.currency)],
                      ["Fees charged (included in debits)", money(data.totalFees, data.currency)],
                      ["Closing balance", money(data.closingBalance, data.currency)],
                    ].map(([k, v]) => <div key={k} className="flex justify-between gap-3 text-[8.5px]"><dt className="text-black/60">{k}</dt><dd className="font-medium">{v}</dd></div>)}
                  </dl>
                </section>
              </div>
              <div className="mt-3 border border-black/15 p-3 text-[8px] leading-relaxed text-black/60">
                <div className="font-semibold uppercase tracking-[0.12em] text-black/55">Issuer</div>
                <div className="mt-1">DamFi, a product of Damcospace · {BRAND.supportEmail}</div>
                {/^https:\/\//.test(BRAND.url) && !/localhost|127\.0\.0\.1/.test(BRAND.url) ? <div>{BRAND.url}</div> : null}
              </div>
            </>
          ) : (
            <div className="mt-3 flex justify-between border-b border-black/15 pb-1 text-[8px] text-black/60"><span>{data.holderName} · {data.maskedAccount}</span><span>{day(data.periodStart)} → {day(data.periodEnd)} ({data.currency})</span></div>
          )}

          <div className="mt-3 flex-1">
            <table className="w-full table-fixed border-collapse text-left text-[7.5px]">
              <thead>
                <tr className="border-b border-black/40 text-[7px] uppercase tracking-[0.08em] text-black/55">
                  <th className="w-[16%] py-1.5 pr-2 font-semibold">Date</th>
                  <th className="w-[38%] py-1.5 pr-2 font-semibold">Description</th>
                  <th className="w-[20%] py-1.5 pr-2 font-semibold">Reference</th>
                  <th className="w-[8%] py-1.5 pr-2 text-right font-semibold">Debit</th>
                  <th className="w-[8%] py-1.5 pr-2 text-right font-semibold">Credit</th>
                  <th className="w-[10%] py-1.5 text-right font-semibold">Balance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={`${row.reference}-${index}`} className="border-b border-black/10 align-top">
                    <td className="py-1.5 pr-2 font-mono text-[6.8px]">{day(row.date)}</td>
                    <td className="break-words py-1.5 pr-2">{row.description}</td>
                    <td className="break-all py-1.5 pr-2 font-mono text-[6.3px] text-black/65">{row.reference}</td>
                    <td className="py-1.5 pr-2 text-right font-mono">{Number(row.debit) > 0 ? Number(row.debit).toFixed(2) : ""}</td>
                    <td className="py-1.5 pr-2 text-right font-mono">{Number(row.credit) > 0 ? Number(row.credit).toFixed(2) : ""}</td>
                    <td className="py-1.5 text-right font-mono">{Number(row.balance).toFixed(2)}</td>
                  </tr>
                ))}
                {!rows.length ? <tr><td colSpan={6} className="py-4 text-center text-black/50">No posted transactions in this period.</td></tr> : null}
              </tbody>
            </table>
          </div>

          <footer className="mt-3 border-t border-black/20 pt-2 text-[7px] leading-relaxed text-black/55">
            <div className="flex justify-between gap-4">
              <span>{BRAND.product}, a product of {BRAND.parent}. This statement reflects DamFi&apos;s recorded account activity for the period shown. It is not a bank-issued statement.</span>
              <span className="shrink-0 text-right">Page {pageIndex + 1} of {totalPages}</span>
            </div>
            <div className="mt-1 flex justify-between gap-4"><span>Generated {new Date(data.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC</span><span>{data.reference} · {data.integrityHash.slice(0, 16)}</span></div>
          </footer>
        </section>
      ))}
    </div>
  );
}

export function StatementDocument({ data }: { data: StatementViewData }) {
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  if (!mounted) return null;
  return createPortal(
    <>
      <div className="print:hidden print:!hidden flex justify-end gap-2 p-4"><a href={`/api/documents/statements/${data.statementId}`} className="inline-flex items-center gap-2 border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-[0.75rem] font-semibold"><Download size={14} /> Download PDF</a><button onClick={() => window.print()} className="inline-flex items-center gap-2 border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-[0.75rem] font-semibold"><Printer size={14} /> Print</button></div>
      <Document data={data} />
    </>,
    document.body,
  );
}
