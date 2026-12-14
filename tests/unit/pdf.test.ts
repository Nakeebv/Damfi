import { describe, expect, it } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { renderStatementPdf, pdfPageCount, type StatementPdfData } from "@/lib/documents/pdf";
import type { StatementRow } from "@/lib/statements";

function fixture(count: number): StatementPdfData {
  let balance = 0;
  const rows: StatementRow[] = Array.from({ length: count }, (_, index) => {
    const credit = index === 0 ? 123_456_789_000_000 : index % 3 === 0 ? 1_000_000 + index * 7919 : 0;
    const debit = index % 3 === 1 ? 250_000 + index * 3571 : 0;
    balance += credit - debit;
    return {
      date: new Date(Date.UTC(2026, 0, 1 + (index % 27), 12, index % 60)).toISOString(),
      description: index === 4 ? "International supplier settlement with an unusually long verified narrative that must wrap safely without clipping" : `Synthetic ledger movement ${index + 1}`,
      reference: `synthetic:statement:${index + 1}:${"x".repeat(index === 7 ? 48 : 4)}`,
      debit: debit ? (debit / 1e8).toFixed(8) : "0",
      credit: credit ? (credit / 1e8).toFixed(8) : "0",
      balance: (balance / 1e8).toFixed(8),
    };
  });
  return {
    reference: "DF-STM-TEST-0001",
    currency: "USD",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2026-01-31T23:59:59.999Z",
    generatedAt: "2026-02-01T00:00:00.000Z",
    openingBalance: "0.00000000",
    closingBalance: (balance / 1e8).toFixed(8),
    totalCredits: (rows.reduce((sum, row) => sum + Number(row.credit) * 1e8, 0) / 1e8).toFixed(8),
    totalDebits: (rows.reduce((sum, row) => sum + Number(row.debit) * 1e8, 0) / 1e8).toFixed(8),
    totalFees: "0.00000000",
    holderName: "Synthetic Statement Holder",
    maskedAccount: "DF-SYNTH01",
    rows,
    accountingPolicy: "available_ledger_v1",
  };
}

describe("server PDF statement rendering", () => {
  for (const count of [1, 20, 45, 100, 1000]) {
    it(`renders ${count} rows without losing a row`, async () => {
      const data = fixture(count);
      const result = await renderStatementPdf(data);
      expect(result.pages.flat()).toHaveLength(count);
      expect(result.pages.flat().at(-1)?.balance).toBe(data.closingBalance);
      expect(result.pageCount).toBeGreaterThanOrEqual(1);
      expect(await pdfPageCount(result.bytes)).toBe(result.pageCount);
      expect(result.bytes.byteLength).toBeGreaterThan(1000);
      if (count === 45 || count === 100) {
        await mkdir(path.join(process.cwd(), "docs/evidence"), { recursive: true });
        await writeFile(path.join(process.cwd(), `docs/evidence/statement-${count}-rows.pdf`), result.bytes);
      }
    });
  }

  it("renders an empty period truthfully", async () => {
    const result = await renderStatementPdf(fixture(0));
    expect(result.pages).toEqual([[]]);
    expect(await pdfPageCount(result.bytes)).toBe(1);
  });
});
