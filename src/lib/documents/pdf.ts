import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { StatementRow } from "@/lib/statements";

const W = 595.28;
const H = 841.89;
const M = 40;
const INK = rgb(0.059, 0.122, 0.09);
const MUTED = rgb(0.36, 0.4, 0.35);
const LINE = rgb(0.78, 0.79, 0.74);
const PAPER = rgb(1, 1, 1);

export type StatementPdfData = {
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
  holderName: string;
  maskedAccount: string;
  rows: StatementRow[];
  accountingPolicy: string;
};

export type PdfResult = { bytes: Uint8Array; pageCount: number };

function fontFile(name: string) {
  return readFile(path.join(process.cwd(), "src/fonts/pdf", name));
}

async function assets(doc: PDFDocument) {
  const [sans, serif, mono, logo] = await Promise.all([
    fontFile("manrope.ttf"),
    fontFile("plex-serif-600.ttf"),
    fontFile("plex-mono-400.ttf"),
    readFile(path.join(process.cwd(), "public/brand/lockup-light.png")),
  ]);
  return {
    sans: await doc.embedFont(sans, { subset: true }),
    serif: await doc.embedFont(serif, { subset: true }),
    mono: await doc.embedFont(mono, { subset: true }),
    logo: await doc.embedPng(logo),
  };
}

function money(value: string, currency: string): string {
  const n = Number(value);
  return `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}
const date = (value: string) => value.slice(0, 10);
const stamp = (value: string) => value.slice(0, 16).replace("T", " ");

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = String(text ?? "").replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) line = next;
    else {
      if (line) lines.push(line);
      line = word;
    }
    while (line && font.widthOfTextAtSize(line, size) > width) {
      let cut = line.length - 1;
      while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > width) cut -= 1;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function header(page: PDFPage, a: Awaited<ReturnType<typeof assets>>, data: StatementPdfData, pageNo: number, total: number, first: boolean) {
  page.drawImage(a.logo, { x: M, y: H - 66, width: 96, height: 24 });
  page.drawText("ACCOUNT STATEMENT", { x: W - M - a.serif.widthOfTextAtSize("ACCOUNT STATEMENT", 17), y: H - 52, size: 17, font: a.serif, color: INK });
  page.drawText(`Reference ${data.reference}`, { x: W - M - a.mono.widthOfTextAtSize(`Reference ${data.reference}`, 7), y: H - 65, size: 7, font: a.mono, color: MUTED });
  page.drawLine({ start: { x: M, y: H - 80 }, end: { x: W - M, y: H - 80 }, thickness: 0.7, color: LINE });
  const metaY = H - 96;
  const cols = [
    ["Statement period", `${date(data.periodStart)} - ${date(data.periodEnd)} (UTC)`],
    ["Currency", data.currency],
    ["Issued", `${stamp(data.generatedAt)} UTC`],
  ];
  cols.forEach(([label, value], index) => {
    const x = M + index * 160;
    page.drawText(label.toUpperCase(), { x, y: metaY, size: 6, font: a.sans, color: MUTED });
    page.drawText(value, { x, y: metaY - 11, size: 7.5, font: a.sans, color: INK });
  });
  page.drawText(`Page ${pageNo} of ${total}`, { x: W - M - 60, y: metaY - 11, size: 7, font: a.sans, color: INK });
  if (!first) {
    page.drawLine({ start: { x: M, y: H - 116 }, end: { x: W - M, y: H - 116 }, thickness: 0.4, color: LINE });
  }
}

function boxes(page: PDFPage, a: Awaited<ReturnType<typeof assets>>, data: StatementPdfData) {
  const top = H - 118;
  const boxW = (W - M * 2 - 12) / 2;
  const boxH = 106;
  for (const x of [M, M + boxW + 12]) {
    page.drawRectangle({ x, y: top - boxH, width: boxW, height: boxH, borderColor: LINE, borderWidth: 0.6 });
  }
  page.drawText("ACCOUNT HOLDER", { x: M + 10, y: top - 18, size: 6.5, font: a.sans, color: MUTED });
  page.drawText(data.holderName.slice(0, 60), { x: M + 10, y: top - 35, size: 9, font: a.sans, color: INK });
  page.drawText(`Account ${data.maskedAccount}`, { x: M + 10, y: top - 50, size: 7, font: a.mono, color: MUTED });
  page.drawText(`DamFi ${data.currency} account`, { x: M + 10, y: top - 63, size: 7, font: a.sans, color: MUTED });
  page.drawText("Address not supplied", { x: M + 10, y: top - 76, size: 7, font: a.sans, color: MUTED });
  page.drawText("Available funds statement", { x: M + 10, y: top - 91, size: 6.5, font: a.sans, color: MUTED });

  const sx = M + boxW + 22;
  page.drawText("STATEMENT SUMMARY", { x: sx, y: top - 18, size: 6.5, font: a.sans, color: MUTED });
  const rows = [
    ["Opening balance", money(data.openingBalance, data.currency)],
    ["Money received", money(data.totalCredits, data.currency)],
    ["Money sent", money(data.totalDebits, data.currency)],
    ["Fees charged (included in debits)", money(data.totalFees, data.currency)],
    ["Closing balance", money(data.closingBalance, data.currency)],
  ];
  rows.forEach(([label, value], i) => {
    const y = top - 33 - i * 13;
    page.drawText(label, { x: sx, y, size: 7, font: a.sans, color: MUTED });
    const w = a.sans.widthOfTextAtSize(value, 7);
    page.drawText(value, { x: M + boxW * 2 + 12 - 10 - w, y, size: 7, font: a.sans, color: INK });
  });

  const iy = top - boxH - 30;
  page.drawRectangle({ x: M, y: iy, width: W - M * 2, height: 30, borderColor: LINE, borderWidth: 0.6 });
  page.drawText(`Issuer: DamFi, a product of Damcospace  ·  ${process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@damcospace.com"}`, { x: M + 8, y: iy + 13, size: 6.5, font: a.sans, color: MUTED });
  page.drawText("Accounting policy: available ledger funds; reserved funds are excluded from this statement.", { x: M + 8, y: iy + 5, size: 6, font: a.sans, color: MUTED });
  return iy - 18;
}

const COLS = [M, M + 52, M + 208, M + 323, M + 381, M + 439, W - M];

function rowLines(row: StatementRow, a: Awaited<ReturnType<typeof assets>>) {
  const desc = wrap(row.description, a.sans, 6.8, 145);
  const ref = wrap(row.reference, a.mono, 5.8, 105);
  return { desc, ref, height: Math.max(16, Math.max(desc.length, ref.length) * 8 + 6) };
}

function tableHeader(page: PDFPage, a: Awaited<ReturnType<typeof assets>>, y: number) {
  page.drawLine({ start: { x: M, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.6, color: LINE });
  const heads = ["DATE", "DESCRIPTION", "REFERENCE", "DEBIT", "CREDIT", "BALANCE"];
  heads.forEach((head, i) => {
    const right = i >= 3;
    const x = right ? COLS[i + 1] - a.sans.widthOfTextAtSize(head, 5.8) : COLS[i];
    page.drawText(head, { x, y, size: 5.8, font: a.sans, color: MUTED });
  });
  page.drawLine({ start: { x: M, y: y - 4 }, end: { x: W - M, y: y - 4 }, thickness: 0.4, color: LINE });
  return y - 14;
}

function rowDraw(page: PDFPage, a: Awaited<ReturnType<typeof assets>>, row: StatementRow, y: number, height: number) {
  const { desc, ref } = rowLines(row, a);
  page.drawText(date(row.date), { x: COLS[0], y: y - 9, size: 6.2, font: a.mono, color: MUTED });
  desc.forEach((line, i) => page.drawText(line, { x: COLS[1], y: y - 9 - i * 8, size: 6.8, font: a.sans, color: INK }));
  ref.forEach((line, i) => page.drawText(line, { x: COLS[2], y: y - 9 - i * 8, size: 5.8, font: a.mono, color: MUTED }));
  const fmt = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amounts = [
    Number(row.debit) > 0 ? fmt(Number(row.debit)) : "",
    Number(row.credit) > 0 ? fmt(Number(row.credit)) : "",
    fmt(Number(row.balance)),
  ];
  amounts.forEach((value, i) => {
    if (!value) return;
    const size = value.length > 18 ? 4.4 : value.length > 14 ? 5.2 : 6.4;
    page.drawText(value, { x: COLS[i + 4] - a.mono.widthOfTextAtSize(value, size), y: y - 9, size, font: a.mono, color: INK });
  });
  page.drawLine({ start: { x: M, y: y - height }, end: { x: W - M, y: y - height }, thickness: 0.25, color: LINE });
  return y - height;
}

function footer(page: PDFPage, a: Awaited<ReturnType<typeof assets>>, data: StatementPdfData, pageNo: number, total: number) {
  page.drawLine({ start: { x: M, y: 45 }, end: { x: W - M, y: 45 }, thickness: 0.5, color: LINE });
  page.drawText(`${data.reference}  ·  Page ${pageNo} of ${total}`, { x: M, y: 32, size: 6.2, font: a.mono, color: MUTED });
  page.drawText("This statement reflects DamFi recorded account activity. It is not a bank-issued statement.", { x: M, y: 22, size: 5.8, font: a.sans, color: MUTED });
  page.drawText(`Generated ${stamp(data.generatedAt)} UTC`, { x: W - M - 126, y: 32, size: 5.8, font: a.sans, color: MUTED });
}

export async function renderStatementPdf(data: StatementPdfData): Promise<PdfResult & { pages: StatementRow[][] }> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const a = await assets(doc);
  const pagesRows: StatementRow[][] = [];
  let remaining: number | null = null;
  const rowH = data.rows.map((row) => rowLines(row, a).height);
  let current: StatementRow[] = [];
  let used = 0;
  let capacity = 445;
  for (let i = 0; i < data.rows.length; i++) {
    const h = rowH[i];
    if (current.length && used + h > capacity) {
      pagesRows.push(current);
      current = [];
      used = 0;
      capacity = 555;
    }
    current.push(data.rows[i]);
    used += h;
  }
  if (current.length || !data.rows.length) pagesRows.push(current);
  const total = pagesRows.length;
  pagesRows.forEach((rows, index) => {
    const page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER });
    header(page, a, data, index + 1, total, index === 0);
    let y: number;
    if (index === 0) {
      y = boxes(page, a, data);
    } else {
      page.drawText(`${data.holderName} · ${data.maskedAccount} · ${data.currency}`, { x: M, y: H - 130, size: 7, font: a.sans, color: MUTED });
      y = H - 150;
    }
    y = tableHeader(page, a, y);
    if (!rows.length) {
      page.drawText("No posted transactions in this period.", { x: M, y: y - 18, size: 7.5, font: a.sans, color: MUTED });
    } else {
      for (const row of rows) {
        const h = rowLines(row, a).height;
        if (y - h < 85) break;
        y = rowDraw(page, a, row, y, h);
      }
    }
    footer(page, a, data, index + 1, total);
  });
  const bytes = await doc.save();
  return { bytes, pageCount: total, pages: pagesRows };
}

export async function pdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

export type ReceiptPdfData = {
  reference: string;
  type: string;
  currency: string;
  amount: string;
  status: string;
  date: string;
  direction: "credit" | "debit";
  principal: string;
  fee: string | null;
  total: string;
  counterparty: string | null;
  rail: string | null;
  providerReference: string | null;
  hash: string | null;
  source: string | null;
  destination: string | null;
  block: string | null;
  confirmations: string | null;
  finality: string | null;
  explorer: string | null;
  providerState: string | null;
  chainState: string | null;
};

function pair(page: PDFPage, a: Awaited<ReturnType<typeof assets>>, label: string, value: string, x: number, y: number, width: number) {
  page.drawText(label, { x, y, size: 6.5, font: a.sans, color: MUTED });
  const lines = wrap(value, a.sans, 7, width);
  lines.slice(0, 4).forEach((line, i) => page.drawText(line, { x, y: y - 10 - i * 8, size: 7, font: i === 0 ? a.sans : a.sans, color: INK }));
  return y - 10 - Math.min(4, lines.length) * 8;
}

export async function renderReceiptPdf(data: ReceiptPdfData): Promise<PdfResult> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const a = await assets(doc);
  const page = doc.addPage([W, H]);
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER });
  page.drawImage(a.logo, { x: M, y: H - 66, width: 96, height: 24 });
  page.drawText("Transaction Receipt", { x: W - M - a.serif.widthOfTextAtSize("Transaction Receipt", 18), y: H - 52, size: 18, font: a.serif, color: INK });
  page.drawText(data.type, { x: W - M - a.sans.widthOfTextAtSize(data.type, 7.5), y: H - 64, size: 7.5, font: a.sans, color: MUTED });
  page.drawLine({ start: { x: M, y: H - 80 }, end: { x: W - M, y: H - 80 }, thickness: 0.7, color: LINE });

  const drawBox = (x: number, yTop: number, width: number, height: number) => {
    page.drawRectangle({ x, y: yTop - height, width, height, borderColor: LINE, borderWidth: 0.6 });
  };
  const drawHeading = (text: string, x: number, y: number) => page.drawText(text, { x, y, size: 6.5, font: a.sans, color: MUTED });
  const drawRow = (label: string, value: string, x: number, y: number, width: number, alignRight = false) => {
    page.drawText(label, { x, y, size: 6.6, font: a.sans, color: MUTED });
    const lines = wrap(value, a.sans, 6.8, width - 72);
    if (alignRight && lines.length === 1 && a.sans.widthOfTextAtSize(lines[0], 6.8) < width - 72) {
      page.drawText(lines[0], { x: x + width - 8 - a.sans.widthOfTextAtSize(lines[0], 6.8), y, size: 6.8, font: a.sans, color: INK });
      return y - 15;
    }
    lines.forEach((line, i) => page.drawText(line, { x: x + 72, y: y - i * 8, size: 6.8, font: a.sans, color: INK }));
    return y - 10 - Math.max(0, lines.length - 1) * 8 - 5;
  };

  const summaryRows: [string, string][] = [
    ["Type", data.type],
    ["Currency", data.currency],
    ["Amount", `${data.amount} ${data.currency}`],
    ["Status", data.status],
    ["Date and time", data.date.slice(0, 19).replace("T", " ") + " UTC"],
    ["DamFi reference", data.reference],
  ];
  const financialRows: [string, string][] = [
    ["Principal", `${data.principal} ${data.currency}`],
    ["DamFi fee", data.fee ? `${data.fee} ${data.currency}` : "Not applicable"],
    [data.direction === "debit" ? "Total debit" : "Net credit", `${data.total} ${data.currency}`],
  ];
  const summaryHeight = 26 + summaryRows.length * 16;
  const financialHeight = 26 + financialRows.length * 16;
  const top = H - 96;
  const leftW = 245;
  const rightW = W - M * 2 - leftW - 12;
  const rightX = M + leftW + 12;
  const h = Math.max(summaryHeight, financialHeight);
  drawBox(M, top, leftW, h);
  drawBox(rightX, top, rightW, h);
  drawHeading("TRANSACTION SUMMARY", M + 9, top - 15);
  drawHeading("FINANCIAL BREAKDOWN", rightX + 9, top - 15);
  let ly = top - 32;
  let ry = top - 32;
  for (const [label, value] of summaryRows) ly = drawRow(label, value, M + 9, ly, leftW - 18, label !== "DamFi reference");
  for (const [label, value] of financialRows) ry = drawRow(label, value, rightX + 9, ry, rightW - 18, true);

  const detailRows: [string, string][] = [];
  if (data.counterparty) detailRows.push(["Counterparty", data.counterparty]);
  if (data.rail) detailRows.push(["Payment rail", data.rail]);
  if (data.providerReference) detailRows.push(["Provider reference", data.providerReference]);
  if (data.hash) detailRows.push(["Transaction hash", data.hash]);
  if (data.source) detailRows.push(["Source address", data.source]);
  if (data.destination) detailRows.push(["Destination address", data.destination]);
  if (data.block) detailRows.push(["Block / slot", data.block]);
  if (data.confirmations) detailRows.push(["Confirmations", data.confirmations]);
  if (data.finality) detailRows.push(["Finality", data.finality]);
  if (data.providerState) detailRows.push(["Provider state", data.providerState]);
  if (data.chainState) detailRows.push(["Chain state", data.chainState]);
  if (data.explorer) detailRows.push(["Explorer", data.explorer]);
  if (detailRows.length) {
    const detailTop = top - h - 14;
    let detailHeight = 26;
    for (const [, value] of detailRows) detailHeight += Math.max(16, wrap(value, a.sans, 6.8, W - M * 2 - 105).length * 8 + 8);
    drawBox(M, detailTop, W - M * 2, detailHeight);
    drawHeading("PAYMENT / BLOCKCHAIN DETAILS", M + 9, detailTop - 15);
    let dy = detailTop - 32;
    for (const [label, value] of detailRows) dy = drawRow(label, value, M + 9, dy, W - M * 2 - 18);
  }

  page.drawLine({ start: { x: M, y: 52 }, end: { x: W - M, y: 52 }, thickness: 0.5, color: LINE });
  page.drawText("DamFi, a product of Damcospace. This receipt reflects the transaction information recorded by DamFi at the time shown.", { x: M, y: 38, size: 6, font: a.sans, color: MUTED });
  page.drawText(process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@damcospace.com", { x: W - M - 120, y: 38, size: 6, font: a.sans, color: MUTED });
  page.drawText(data.reference, { x: M, y: 26, size: 5.8, font: a.mono, color: MUTED });
  return { bytes: await doc.save(), pageCount: 1 };
}
